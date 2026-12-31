// Adapted from dsh-antigravity-preset 0.8.7 and 0.9.3 (MIT). See LICENSE.

import { integration, workerPolicy } from './integration.js';
import { randomUUID } from 'node:crypto';
import { loadDefineTool, loadSessionRecordApi, registerConditionalTool, resolveHostModule } from './adapters.js';

import {
  formatAvailableRoutes,
  listAvailableRoutes,
  parseRouteSpec,
  validateRoute,
} from './llm-routes.js';
import {
  SWARM_EVENTS,
  createSwarmProjection,
  findShellMutationReason,
  formatRoute,
  normalizeRoute,
  sameSelection,
} from './projections.js';

import {
  createWorkerWorktree,
  getWorktreeAheadCommits,
  getWorktreeDirtyFiles,
  landWorkerWorktree,
  removeWorkerWorktree,
  validateWorkerName,
} from './swarm-worktree.js';

export const name = 'spec-swarm';
export const inject = ['agentPresets', 'commands', 'tools', 'systemPrompt', 'sessionProjections', 'agents', 'subagents', 'llm'];

const MUTATION_TOOLS = new Set([
  'write_file',
  'edit_file',
  'write',
  'edit',
  'apply_patch',
  'str_replace_editor',
]);
const SIDE_EFFECT_TOOLS = new Set([
  'workflow',
  'schedule_create',
  'schedule_cancel',
  'update_goal',
  'plugin_install',
  'plugin_uninstall',
  'plugin_update',
  'plugin_enable',
  'plugin_disable',
]);
const READ_ONLY_BLOCKED_SWARM_ACTIONS = new Set(['add', 'land', 'kill', 'title']);
const SHELL_TOOLS = new Set(['run_command', 'pwsh', 'bash']);
const SWARM_COMMAND_USAGE = [
  'Usage:',
  '  /spec-swarm status                          Show roster, settings, and board count',
  '  /spec-swarm stop                             Stop active workers and disable Spec Swarm',
  '  /spec-swarm title <title>                   Set Spec Swarm display title',
  '  /spec-swarm config worktree on|off          Toggle default git worktree isolation (default off)',
  '  /spec-swarm config max-workers <1-16>       Set max concurrent non-killed workers',

  '  /spec-swarm board [limit]                   Show recent board posts',
  '  /spec-swarm land <name> [auto|ff-only|no-ff]  Merge worker worktree branch into root repo',
  '  /spec-swarm kill <name|all>         Stop a worker (or all) and remove clean worktree',
].join('\n');

function isRootSession(session) {
  return session?.header?.origin !== 'subagent';
}

function tokenizeArgs(rawInput) {
  const tokens = [];
  const pattern = /"([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)'|(\S+)/g;
  let match;
  while ((match = pattern.exec(rawInput)) !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3]);
  }
  return tokens;
}

function clipText(text, max = 140) {
  const singleLine = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (singleLine.length <= max) return singleLine;
  return `${singleLine.slice(0, max - 1)}…`;
}

function activeMembers(state) {
  return Object.values(state.members).filter((member) => member.state !== 'killed');
}

// Names are unique across a team. A Manager is at depth zero.
function memberDepth(state, name) {
  const seen = new Set();
  while (name !== 'coordinator' && state.members[name] && !seen.has(name)) {
    seen.add(name);
    name = state.members[name].parent;
  }
  return seen.size;
}

function leavesFirst(state) {
  return activeMembers(state).sort((a, b) => memberDepth(state, b.name) - memberDepth(state, a.name));
}

function extractMentions(text, explicitMentions, state) {
  const active = new Set(activeMembers(state).map((member) => member.name));
  const knownTargets = new Set(['coordinator', ...Object.keys(state.members)]);
  const rawTargets = [];

  if (Array.isArray(explicitMentions)) {
    for (const item of explicitMentions) {
      if (typeof item === 'string' && item.trim()) {
        rawTargets.push(item.trim().replace(/^@+/, '').toLowerCase());
      }
    }
  }

  const mentionRegex = /@([a-z0-9][a-z0-9_-]*)/gi;
  let match;
  while ((match = mentionRegex.exec(String(text ?? ''))) !== null) {
    rawTargets.push(match[1].toLowerCase());
  }

  const resolved = new Set();
  for (const target of rawTargets) {
    if (target === 'all') {
      resolved.add('coordinator');
      for (const workerName of active) resolved.add(workerName);
    } else if (knownTargets.has(target)) {
      resolved.add(target);
    }
  }
  return [...resolved];
}

function isQuotaOrRateLimitFailure(failure) {
  if (!failure || typeof failure !== 'object') return false;
  const status = failure.status ?? failure.statusCode ?? failure.httpStatus;
  if (status === 429) return true;
  const text = [
    failure.code,
    failure.kind,
    failure.type,
    failure.message,
    failure.reason,
  ].filter(Boolean).join(' ');
  return /\b429\b|quota|rate[_ -]?limit|too many requests|insufficient[_ -]?quota|capacity|overloaded|exhausted/i.test(text);
}

function buildWorkerPrompt({ workerName, parentName, role = 'worker', brief, workspace, cwd, swarmTitle }) {
  const titleLine = swarmTitle ? ` (${swarmTitle})` : '';
  const workspaceNote = workspace === 'inherit'
    ? 'Workspace: inherited working directory (edits are immediately visible to all members; stay strictly inside your assigned file scope).'
    : `Workspace: isolated git worktree (${workspace}) at ${cwd || 'assigned directory'}. Commit changes before reporting done so @coordinator can land them.`;

  const roleNote = role === 'verifier'
    ? `Role: VERIFIER (READ-ONLY — file editing tools, mutating shell commands, and add/land/kill actions are blocked). Try to break the implementation: inspect diffs, inspect recent board posts via \`spec_swarm(action="board")\`, run tests/checks, look for edge cases or missed requirements, and send concrete bug reports or pass/fail evidence via \`spec_swarm_post\` directly to the author and @${parentName}.`
    : role === 'monitor'
      ? `Role: MONITOR (READ-ONLY — file editing tools, mutating shell commands, and add/land/kill actions are blocked). Inspect recent board state via \`spec_swarm(action="board")\` when woken, spot stalled or conflicting workers, and alert @${parentName} cleanly via \`spec_swarm_post\`.`
      : 'Role: worker. Complete only your assigned slice cleanly and verify your edits before reporting.';

  const swarmCapabilitiesLine = role === 'verifier' || role === 'monitor'
    ? '- You may call `spec_swarm` with action `status`, `board`, `models`, or `model` (on yourself).'
    : '- Use spec_swarm status or board to discover teammates. Decide whether a helper would improve your assigned slice. Keep helper briefs within scope and consolidate their evidence.';

  return [
    `You are Spec Swarm worker "@${workerName}" (role: ${role}) spawned by @${parentName}${titleLine}.`,
    roleNote,
    workspaceNote,
    '',
    'Collaboration rules:',
    '- Use `spec_swarm_post` with `@' + parentName + '` (or `@coordinator`) to report findings, blockers, or completion.',
    '- Do NOT poll `spec_swarm status` in a loop waiting for replies; end your turn cleanly after reporting or asking and you will be woken if messaged.',
    swarmCapabilitiesLine,
    '',
    'Assignment brief:',
    brief,
  ].join('\n');
}

function formatSwarmStatus(state, hostMaxWorkers) {
  const active = state.enabled ? activeMembers(state) : [];
  const working = active.filter((m) => m.state === 'working').length;
  const defaultWorktree = state.defaultWorktree;
  const maxWorkers = state.maxWorkers;
  const capLabel = Number.isInteger(hostMaxWorkers)
    ? (hostMaxWorkers < maxWorkers
      ? `${hostMaxWorkers} (configured ${maxWorkers}, host cap ${hostMaxWorkers})`
      : `${maxWorkers} (host cap ${hostMaxWorkers})`)
    : String(maxWorkers);

  const head = state.enabled
    ? `Spec Swarm: ON${state.title ? ` (${state.title})` : ''} | Workers: ${active.length} active (${working} working) | Posts: ${state.totalPosts}`
    : `Spec Swarm: ready for a bound Change | Default worktree: ${defaultWorktree ? 'on' : 'off'} | Max workers: ${capLabel}`;

  const workers = Object.values(state.members);
  const roster = workers.length === 0
    ? ['Members: (none)']
    : [
      'Members:',
      ...workers.map((m) => `  - ${m.name} [${m.state}${m.role && m.role !== 'worker' ? `/${m.role}` : ''}] parent=${m.parent} model=${formatRoute(m.model)} workspace=${m.workspace}${m.worktreeBranch ? ` branch=${m.worktreeBranch}` : ''}`),
    ];

  return [
    head,
    `Settings: worktree=${defaultWorktree ? 'on' : 'off'} | max-workers=${capLabel}`,
    ...roster,
    '',
    SWARM_COMMAND_USAGE,
  ].join('\n');
}

function formatSwarmBoard(state, limit = 12) {
  const shown = state.posts.slice(-limit);
  if (shown.length === 0) {
    return `Spec Swarm board (${state.totalPosts} total): (empty)`;
  }
  return [
    `Spec Swarm board (showing ${shown.length} of ${state.totalPosts}):`,
    ...shown.map((p) => {
      const targets = p.to.length > 0 ? ` -> ${p.to.map((t) => `@${t}`).join(', ')}` : '';
      return `  [${p.kind}] @${p.from}${targets}: ${clipText(p.body, 160)}`;
    }),
  ].join('\n');
}

/**
 * Register native Spec Swarm projection, prompt section, `spec_swarm` & `spec_swarm_post` tools,
 * subagent lifecycle observer, and `/spec-swarm` slash command.
 * @param ctx - Cordis Host plugin context.
 */
export async function apply(ctx, config = {}) {
  const [defineTool, { z: zod }, sessionMod] = await Promise.all([
    loadDefineTool(ctx),
    resolveHostModule(ctx, 'zod'),
    loadSessionRecordApi(ctx),
  ]);
  const SessionClass = sessionMod?.Session;
  const appendPluginRecord = sessionMod?.appendPluginRecord;

  const recordEvent = (session, type, data) => {
    if (SessionClass && typeof appendPluginRecord === 'function' && session instanceof SessionClass) {
      return appendPluginRecord(session, type, data);
    }
    return session.append(type, data);
  };

  const projectionHandle = await ctx.sessionProjections.register(createSwarmProjection(zod));
  let disposed = false;
  const worktreeRepos = new Map();
  const liveActivations = new Map();

  const toolDefinitions = [];
  const inFlightSpawns = new Map();
  const stopping = new Set();
  const stallTimers = new Map();
  const stallTimeoutMs = Number.isInteger(config?.stallWatchdogMs) && config.stallWatchdogMs > 0
    ? config.stallWatchdogMs
    : 120_000;

  const readState = (session) => projectionHandle.stateOf(session);
  const bridge = integration(ctx, readState, resolveRoot);

  // A session, preset or worker name can be reused while a host call is
  // awaiting a reply. Capture the values, not a mutable Change or a display name.
  function operationGuard(root, { caller = root, signal, changeId, cleanup = false } = {}) {
    const { teamEpoch } = readState(root.session);
    return function assertCurrent(member) {
      signal?.throwIfAborted();
      if (disposed || ctx.agents.get(root.id) !== root || ctx.agents.get(caller.id) !== caller ||
          !bridge.eligible(root) || !bridge.participates(caller, root)) {
        throw new Error('Spec Swarm session or preset changed during validation. Refresh status.');
      }
      const current = readState(root.session);
      if (!current.presetActive || current.teamEpoch !== teamEpoch ||
          (!cleanup && (stopping.has(root.id) || stopping.has(caller.id)))) {
        throw new Error('Spec Swarm team changed during validation. Refresh status.');
      }
      if (changeId && (bridge.change(root.id)?.change_id !== changeId ||
          activeMembers(current).some(m => m.changeId && m.changeId !== changeId))) {
        throw new Error('Change binding changed during validation. Refresh status.');
      }
      if (member) {
        const live = current.members[member.name];
        if (!live || live.sessionId !== member.sessionId || (live.state === 'killed' && member.state !== 'killed') ||
            (!cleanup && stopping.has(member.sessionId))) {
          throw new Error('Spec Swarm worker changed during validation. Refresh status.');
        }
      }
      return current;
    };
  }

  function enable(agent, state, title) {
    const route = !state.enabled && agent.model?.current();
    recordEvent(agent.session, SWARM_EVENTS.config, {
      enabled: true, title,
      ...(route ? { coordinator: { revision: randomUUID(), original: normalizeRoute(route), applied: null } } : {}),
    });
  }

  // Model.select is session-scoped and takes effect on the next step. Treat
  // any intervening user selection as authoritative, including on /spec-swarm stop.
  function ownsSelection(agent, snapshot) {
    if (!snapshot) return false;
    const { original, applied } = snapshot;
    return sameSelection(agent.model.current(), applied === null ? original : { ...original, reasoningEffort: applied });
  }

  async function effortOptions(agent, snapshot, signal) {
    if (!ownsSelection(agent, snapshot)) return [];
    const { provider, model } = snapshot.original;
    try {
      const info = await ctx.llm.resolveModelInfo(provider, model, signal);
      return info.reasoning?.efforts.map(item => item.id) ?? [];
    } catch {
      signal?.throwIfAborted();
      return [];
    }
  }

  async function adjustEffort(agent, snapshot, args, signal, assertCurrent) {
    const effort = args.reasoning_effort?.trim();
    const reason = args.reason?.trim();
    if (args.model !== undefined || args.name !== undefined || !effort || !reason || reason.length > 240) {
      throw new Error('Use effort with reasoning_effort and a short reason (1-240 characters). Omit name and model.');
    }
    if (!ownsSelection(agent, snapshot)) throw new Error('No active Spec Swarm baseline or user selection changed. Keep current settings.');
    if (!(await effortOptions(agent, snapshot, signal)).includes(effort)) {
      throw new Error('Unsupported reasoning_effort. See spec_swarm status for the current model.');
    }
    const next = { ...snapshot.original, reasoningEffort: effort };
    assertCurrent();
    await ctx.llm.resolveCallConfig(next, signal);
    if (assertCurrent().coordinator?.revision !== snapshot.revision || !ownsSelection(agent, snapshot)) {
      throw new Error('Spec Swarm or model selection changed during validation. Refresh status.');
    }
    const previous = agent.model.current();
    if (sameSelection(previous, next)) {
      return { ok: true, action: 'effort', summary: 'Coordinator already uses ' + effort };
    }
    agent.model.select(next);
    try {
      recordEvent(agent.session, SWARM_EVENTS.config, {
        coordinator: { ...snapshot, revision: randomUUID(), applied: effort },
      });
    } catch (error) {
      agent.model.select(previous);
      throw error;
    }
    const summary = 'Coordinator reasoning: ' + (previous.reasoningEffort ?? 'default') + ' → ' + effort + ' · ' + reason;
    recordEvent(agent.session, SWARM_EVENTS.post, {
      id: 'post-' + randomUUID().slice(0, 8), from: 'coordinator', to: [], kind: 'status', body: summary, ts: Date.now(),
    });
    return { ok: true, action: 'effort', reasoning_effort: effort, summary };
  }

  function restoreEffort(agent) {
    const snapshot = readState(agent.session).coordinator;
    if (!snapshot?.applied) return '';
    if (!ownsSelection(agent, snapshot)) return 'Kept the manual model selection.';
    if (!sameSelection(agent.model.current(), snapshot.original)) agent.model.select(snapshot.original);
    return 'Coordinator reasoning restored to ' + (snapshot.original.reasoningEffort ?? 'default') + '.';
  }

  function getHostMaxActiveSubagents() {
    const direct = ctx.subagents?.maxActiveSubagents;
    const cap = typeof direct === 'number' ? direct : ctx.subagents?.config?.maxActiveSubagents?.get?.();
    return Number.isInteger(cap) && cap > 0 ? cap : 8;
  }

  function clearStallTimer(rootId) {
    const existing = stallTimers.get(rootId);
    if (existing !== undefined) {
      clearTimeout(existing);
      stallTimers.delete(rootId);
    }
  }

  function scheduleStallCheck(rootAgent) {
    if (!rootAgent?.id || disposed) return;
    clearStallTimer(rootAgent.id);
    const state = readState(rootAgent.session);
    if (!state?.enabled) return;
    const active = activeMembers(state);
    if (active.length === 0 || active.some(m => m.state === 'working')) return;
    // A monitor's own wake-up and report must not start a recurring paid loop.
    const lastAlert = state.posts.findLast(post => post.kind === 'status' && post.body.startsWith('Spec Swarm idle alert:'));
    if (lastAlert && !active.some(m => m.role !== 'monitor' && m.updatedAt > lastAlert.ts)) return;

    const timer = setTimeout(() => {
      stallTimers.delete(rootAgent.id);
      if (disposed || ctx.agents.get(rootAgent.id) !== rootAgent || !bridge.eligible(rootAgent)) return;
      const latest = readState(rootAgent.session);
      if (!latest?.enabled || latest.teamEpoch !== state.teamEpoch) return;
      const stillActive = activeMembers(latest);
      if (stillActive.length === 0 || stillActive.some((m) => m.state === 'working')) return;

      // A tool awaiting user approval is still part of a running DSH turn.
      // Check live agents as well as the projection, which can trail a turn boundary.
      const busy = agent => agent && (agent.status !== 'idle' ||
        agent.inbox?.nextTurn.length || agent.inbox?.nextStep.length);
      if (busy(rootAgent) || stillActive.some(member => busy(ctx.agents.get(member.sessionId)))) return;
      const changeId = bridge.change(rootAgent.id)?.change_id;
      if (!changeId || stillActive.some(m => m.changeId && m.changeId !== changeId) || bridge.finished(rootAgent.id)) return;
      const summaryNames = stillActive.map((m) => `@${m.name}[${m.state}]`).join(', ');
      recordEvent(rootAgent.session, SWARM_EVENTS.post, {
        id: `post-${randomUUID().slice(0, 8)}`,
        from: 'coordinator',
        to: ['coordinator'],
        body: `Spec Swarm idle alert: all ${stillActive.length} active worker(s) are idle/paused (${summaryNames}). Review outputs or wake members via spec_swarm_post.`,
        kind: 'status',
        ts: Date.now(),
      });
      const monitor = stillActive.find((m) => m.role === 'monitor' && m.sessionId);
      if (monitor) {
        ctx.subagents?.sendMessage?.(
          rootAgent,
          monitor.sessionId,
          [{ type: 'text', text: `[spec_swarm stall check]\nAll ${stillActive.length} active members are idle/paused (${summaryNames}). Inspect board state and alert @coordinator if anything is stuck.` }],
          { signal: new AbortController().signal },
        ).catch(() => {});
      }
    }, stallTimeoutMs);
    timer.unref?.();
    stallTimers.set(rootAgent.id, timer);
  }

  function trackActivation(sessionId, activation) {
    if (!sessionId || !activation) return;
    liveActivations.set(sessionId, activation);
    const drop = () => {
      if (liveActivations.get(sessionId) === activation) {
        liveActivations.delete(sessionId);
      }
    };
    Promise.resolve(activation.result).then(drop, drop);
  }

  async function disposeActivation(sessionId) {
    if (!sessionId) return;
    const activation = liveActivations.get(sessionId);
    liveActivations.delete(sessionId);
    const liveAgent = ctx.agents.get(sessionId);
    try {
      liveAgent?.cancel?.({ kind: 'user' }, { keepInbox: false });
    } catch {
      // Ignore if agent is already cancelled or idle.
    }
    if (typeof liveAgent?.whenIdle === 'function') {
      try {
        await liveAgent.whenIdle();
      } catch {
        // Ignore idle wait failure on teardown.
      }
    }
    if (typeof activation?.dispose === 'function') {
      try {
        await activation.dispose();
      } catch {
        // Ignore teardown errors when closing/disposed.
      }
    }
  }

  function resolveRoot(agent) {
    if (!agent) return undefined;
    if (typeof ctx.subagents?.rootOf === 'function') {
      try {
        return ctx.subagents.rootOf(agent);
      } catch {
        // Fall through when operating on standalone/mock agents in tests.
      }
    }
    if (agent.session?.header?.origin === 'subagent') {
      const parentId = agent.session?.header?.parentSession;
      if (parentId) {
        const parentAgent = ctx.agents.get(parentId);
        if (parentAgent) return resolveRoot(parentAgent);
      }
    }
    return agent;
  }

  function workerNameOf(agent, state) {
    if (!agent) return undefined;
    if (bridge.pending(agent.id)) return bridge.pending(agent.id).name;
    for (const member of Object.values(state?.members ?? {})) {
      if (member.sessionId === agent.id) return member.name;
    }
    if (typeof ctx.subagents?.namesOf === 'function') {
      try {
        const names = ctx.subagents.namesOf(agent);
        const raw = typeof names?.self === 'string'
          ? names.self
          : (typeof names?.name === 'string' ? names.name : '');
        const leaf = raw.includes('/') ? raw.slice(raw.lastIndexOf('/') + 1) : raw;
        if (leaf && leaf !== 'lead') return leaf;
      } catch {
        // Ignore when not registered in live subagent tree.
      }
    }
    return undefined;
  }

  function callerIdentity(agent, root, state) {
    if (!agent || !root) return { isCoordinator: false, callerName: '' };
    if (agent.id === root.id) return { isCoordinator: true, callerName: 'coordinator' };
    return { isCoordinator: false, callerName: workerNameOf(agent, state) ?? agent.id };
  }

  function isSwarmActive(agent) {
    if (disposed) return false;
    const root = resolveRoot(agent);
    return Boolean(root && bridge.eligible(root) && bridge.participates(agent, root));
  }

  async function killWorker(options) {
    const { root, workerName, assertCurrent } = options;
    if (inFlightSpawns.get(root.id)?.size) throw new Error('Workers are starting. Retry after dispatch.');
    const state = assertCurrent(options.state.members[workerName]);
    const children = activeMembers(state).filter(m => m.parent === workerName);
    if (children.length) throw new Error('Stop child workers first: ' + children.map(m => '@' + m.name).join(', '));
    const id = state.members[workerName]?.sessionId;
    if (stopping.has(id)) throw new Error('Worker is already stopping.');
    stopping.add(id);
    try {
      return await stopMember({ ...options, state });
    } finally {
      stopping.delete(id);
    }
  }

  async function stopMember({ caller, callerName, isRoot, root, state, workerName, reason, assertCurrent, allowDirtyPreserve = false }) {
    const member = state.members[workerName];
    if (!member) {
      throw new Error(`Spec Swarm worker "${workerName}" does not exist.`);
    }
    if (member.state === 'killed') {
      throw new Error(`Spec Swarm worker "${workerName}" is already killed.`);
    }
    if (!isRoot && member.parent !== callerName) {
      throw new Error(`Worker "${callerName}" can only kill helper workers it added (owner of "${workerName}" is "${member.parent}").`);
    }

    if (member.worktreePath && !allowDirtyPreserve) {
      const dirtyFiles = await getWorktreeDirtyFiles(member.worktreePath).catch(() => null);
      if (Array.isArray(dirtyFiles) && dirtyFiles.length > 0) {
        throw new Error(
          `Cannot kill "@${workerName}": worktree has ${dirtyFiles.length} uncommitted file(s). Commit and run spec_swarm(action="land") first.`,
        );
      }
      const aheadCommits = await getWorktreeAheadCommits({
        repoRoot: worktreeRepos.get(member.worktreePath),
        worktreePath: member.worktreePath,
        branch: member.worktreeBranch,
      }).catch(() => 0);
      if (aheadCommits > 0) {
        throw new Error(
          `Cannot kill "@${workerName}": worktree branch "${member.worktreeBranch}" has ${aheadCommits} unmerged commit(s) ahead of HEAD. Run spec_swarm(action="land", name="${workerName}") first.`,
        );
      }
    }

    const checkMember = () => assertCurrent(member);
    checkMember();
    if (member.sessionId && typeof ctx.subagents?.interrupt === 'function') {
      try {
        ctx.subagents.interrupt(member.sessionId, { kind: 'ancestor', agent: caller });
      } catch {
        // Worker may already be inactive or unloaded.
      }
    }
    if (member.sessionId) {
      await disposeActivation(member.sessionId);
      checkMember();
    }

    let worktreeResult = { removed: true };
    if (member.worktreePath) {
      worktreeResult = await removeWorkerWorktree({
        assertCurrent: checkMember,
        repoRoot: worktreeRepos.get(member.worktreePath),
        worktreePath: member.worktreePath,
        branch: member.worktreeBranch,
      });
      checkMember();
      if (worktreeResult.removed) {
        worktreeRepos.delete(member.worktreePath);
      }
    }

    recordEvent(root.session, SWARM_EVENTS.member, {
      name: workerName,
      state: 'killed',
      ...(worktreeResult.removed ? { worktreePath: null, worktreeBranch: null } : {}),
      updatedAt: Date.now(),
    });
    const preserveNote = !worktreeResult.removed && member.worktreePath
      ? (worktreeResult.unmerged
        ? ` (unmerged worktree with ${worktreeResult.aheadCommits} commit(s) on ${member.worktreeBranch} preserved at ${member.worktreePath})`
        : ` (uncommitted worktree preserved at ${member.worktreePath})`)
      : '';
    recordEvent(root.session, SWARM_EVENTS.post, {
      id: `post-${randomUUID().slice(0, 8)}`,
      from: callerName,
      to: [workerName],
      body: (reason || `Terminated worker @${workerName}.`) + preserveNote,
      kind: 'status',
      ts: Date.now(),
    });

    bridge.refresh();
    return { member, worktreeResult };
  }

  // ── Exclusive Guard, Model Sync & Lifecycle Observers ─────

  ctx.on('tools/pre-execute', async (exec, next) => {
    if (!exec?.agent) return next();
    const root = resolveRoot(exec.agent);
    if (!root || !bridge.eligible(root) || !bridge.participates(exec.agent, root)) return next();
    const state = readState(root.session);
    if (exec.name === 'session_send_message') return { kind: 'deny', reason: 'Use spec_swarm and spec_swarm_post in this team.' };
    if (['subagent', 'subagent_fork'].includes(exec.name)) {
      return {
        kind: 'deny',
        reason: 'Spec Swarm is active in this session. Use `spec_swarm(action="add")` instead of generic subagent tools so workers appear on the shared board.',
      };
    }
    if (exec.name === 'send_message') {
      return {
        kind: 'deny',
        reason: 'Spec Swarm is active in this session. Use `spec_swarm_post` with @mentions instead of generic `send_message`.',
      };
    }
    if (exec.name === 'workflow') {
      return {
        kind: 'deny',
        reason: 'Spec Swarm is active in this session. Use `spec_swarm(action="add")` instead of `workflow` so workers share the Spec Swarm board and capacity pool.',
      };
    }

    if (exec.agent.id !== root.id) {
      const wName = workerNameOf(exec.agent, state);
      const member = bridge.pending(exec.agent.id) ?? (wName ? state.members[wName] : undefined);
      if (member && (member.role === 'verifier' || member.role === 'monitor')) {
        if (MUTATION_TOOLS.has(exec.name)) {
          return {
            kind: 'deny',
            reason: `Spec Swarm ${member.role} "@${member.name}" is read-only. Report issues via spec_swarm_post instead of editing files.`,
          };
        }
        if (SIDE_EFFECT_TOOLS.has(exec.name)) {
          return {
            kind: 'deny',
            reason: `Spec Swarm ${member.role} "@${member.name}" is read-only: blocked side-effect tool "${exec.name}".`,
          };
        }
        if (exec.name === 'spec_swarm' && READ_ONLY_BLOCKED_SWARM_ACTIONS.has(exec.arguments?.action)) {
          return {
            kind: 'deny',
            reason: `Spec Swarm ${member.role} "@${member.name}" is read-only: cannot run spec_swarm(action="${exec.arguments.action}").`,
          };
        }
        if (SHELL_TOOLS.has(exec.name)) {
          const cmd = exec.arguments?.command ?? exec.arguments?.script ?? exec.arguments?.CommandLine ?? '';
          const mutationReason = findShellMutationReason(cmd);
          if (mutationReason) {
            return {
              kind: 'deny',
              reason: `Spec Swarm ${member.role} "@${member.name}" is read-only: blocked ${mutationReason}.`,
            };
          }
        }
      }
    }

    return next();
  });

  ctx.on('agent/pre-step', async ({ agent, modelSelection }, next) => {
    if (agent && agent.session?.header?.origin === 'subagent') {
      const root = resolveRoot(agent);
      if (root && root.id !== agent.id && bridge.participates(agent, root)) {
        const state = readState(root.session);
        if (state?.enabled) {
          const wName = workerNameOf(agent, state);
          const member = wName ? state.members[wName] : undefined;
          if (member?.model && member.state !== 'killed' && !sameSelection(modelSelection, member.model)) {
            agent.model?.select?.(member.model);
          }
        }
      }
    }
    return next();
  });

  // request-finish runs per attempt. Even a listener outside our waterfall
  // can still retry. Only turn/end confirms the failure was terminal.
  const quotaAttempts = new WeakMap();
  ctx.on('agent/request-finish', async ({ agent, reason, turn, signal }, next) => {
    const decision = await next();
    if (disposed || agent?.session?.header?.origin !== 'subagent') return decision;
    quotaAttempts.delete(agent.session);
    const failure = reason?.kind === 'error' || reason?.kind === 'aborted' ? reason.failure : null;
    if (!signal?.aborted && decision?.kind !== 'retry' && isQuotaOrRateLimitFailure(failure)) {
      quotaAttempts.set(agent.session, { turn, failure });
    }
    return decision;
  });

  function reportQuota(root, name, failure) {
    const detail = clipText(failure.message || failure.code || '429', 90);
    recordEvent(root.session, SWARM_EVENTS.post, {
      id: 'post-' + randomUUID().slice(0, 8),
      from: name,
      to: ['coordinator'],
      body: `@coordinator Worker @${name} hit rate-limit/quota (${detail}) and is paused. Run spec_swarm(action="model", name="${name}", model="...") to switch models.`,
      kind: 'status',
      ts: Date.now(),
    });
  }

  ctx.on('session/event', (session, event) => {
    if (disposed) return;
    if (event?.type === 'agent-preset/selected' && isRootSession(session)) {
      if (event.data.agentPreset !== 'spec-manager') clearStallTimer(session.id);
      return;
    }
    if (event?.type !== 'turn/start' && event?.type !== 'turn/end') return;
    if (isRootSession(session)) {
      const root = ctx.agents.get(session.id);
      if (root && bridge.eligible(root)) {
        if (event.type === 'turn/start') clearStallTimer(root.id);
        else scheduleStallCheck(root);
      }
      return;
    }
    const attempt = quotaAttempts.get(session);
    quotaAttempts.delete(session);
    const reason = event.data?.reason;
    const failed = reason?.kind === 'error';
    const failure = failed && (reason.error ?? (attempt?.turn === event.data?.turn ? attempt?.failure : null));
    const quota = isQuotaOrRateLimitFailure(failure) ? failure : null;
    const nextWorkerState = event.type === 'turn/start' ? 'working' : quota ? 'paused' : failed ? 'stopped' : 'waiting';
    queueMicrotask(() => {
      if (disposed) return;
      const agent = ctx.agents.get(session.id);
      if (agent && agent.session !== session) return;
      const resolvedRoot = agent ? resolveRoot(agent) : null;
      bridge.observe(session.id, nextWorkerState, quota);
      const candidates = resolvedRoot
        ? [resolvedRoot]
        : (ctx.agents.list?.() ?? []).filter((a) => isRootSession(a.session));

      for (const rootCandidate of candidates) {
        if (!bridge.eligible(rootCandidate)) continue;
        const state = readState(rootCandidate.session);
        if (!state?.enabled) continue;
        for (const member of Object.values(state.members)) {
          if (member.sessionId !== session.id || member.state === 'killed') continue;
          if (nextWorkerState !== 'working' && member.state === 'paused') return;
          if (member.state !== nextWorkerState) {
            recordEvent(rootCandidate.session, SWARM_EVENTS.member, {
              name: member.name,
              state: nextWorkerState,
              updatedAt: Date.now(),
            });
            if (quota && member.changeId === bridge.change(rootCandidate.id)?.change_id) {
              reportQuota(rootCandidate, member.name, quota);
            }
          }
          if (nextWorkerState === 'working') clearStallTimer(rootCandidate.id);
          else scheduleStallCheck(rootCandidate);
          return;
        }
      }
    });
  });

  ctx.effect?.(() => () => {
    disposed = true;

    for (const timer of stallTimers.values()) clearTimeout(timer);
    stallTimers.clear();

    liveActivations.clear();
    inFlightSpawns.clear();
    worktreeRepos.clear();
  }, 'spec-swarm: lifecycle');

  // Only workers have standing rules. The Manager's team state is runtime context.
  ctx.systemPrompt.section({
    name: 'spec-swarm:policy',
    order: (ctx.systemPrompt.getSectionOrder?.('TEAM_POLICY') ?? 600) + 10,
    interpolate: false,
    text: ({ agent }) => agent?.session?.header?.origin === 'subagent' && isSwarmActive(agent) ? workerPolicy : '',
  });

  // ── Conditional Spec Swarm Tools (Manager and team descendants) ─────────────────────
  function registerClosedTool(definition, options) {
    const tool = defineTool(definition);
    tool.parameters.additionalProperties = false;
    toolDefinitions.push({ tool, when: options?.when });
  }

  registerClosedTool({
    name: 'spec_swarm',
    description: 'Manage the native Spec Swarm cluster: inspect status/board/models, spawn named workers (or n/tasks groups), switch models on waiting/paused workers, land worktree branches, set spec_swarm title, or kill finished workers.',
    parameters: {
      action: {
        type: 'string',
        required: true,
        enum: ['status', 'board', 'models', 'add', 'model', 'effort', 'kill', 'land', 'title'],
        description: 'Operation to perform on the Spec Swarm.',
      },
      name: {
        type: 'string',
        description: 'Worker roster name (for add, model, kill, land; base name when n > 1 or tasks is set).',
      },
      brief: {
        type: 'string',
        description: 'Public assignment for add: what the worker owns and what done looks like.',
      },
      model: {
        type: 'string',
        description: 'Route string like provider/model or provider/model@effort (for add or model).',
      },
      reasoning_effort: { type: 'string', description: 'Optional Worker override for add. Required for effort to adjust the coordinator on the same model.' },
      reason: { type: 'string', description: 'For effort, briefly explain the phase change in the user’s language (1-240 characters).' },
      workspace: {
        type: 'string',
        enum: ['inherit', 'worktree', 'share', 'branch'],
        description: 'Workspace mode for add: inherit (shared dir, default) or worktree/share/branch (isolated git worktree).',
      },
      role: {
        type: 'string',
        description: 'Role Library name, e.g. Developer, Reviewer. Omit for an ordinary worker.',
      },
      mode: {
        type: 'string',
        enum: ['worker', 'verifier', 'monitor'],
        description: 'Worker role for add: worker (default), verifier (read-only), or monitor (read-only stall watcher).',
      },
      n: {
        type: 'integer',
        description: 'Spawn N homogeneous worker copies (1-8, named <name>-1 .. <name>-N) sharing the brief.',
      },
      tasks: {
        type: 'array',
        items: { type: 'string' },
        description: 'Spawn sharded workers (<name>-1 .. <name>-K), combining each slice with brief.',
      },
      title: {
        type: 'string',
        description: 'Spec Swarm display title (coordinator-only, for action="title").',
      },

      strategy: {
        type: 'string',
        enum: ['auto', 'ff-only', 'no-ff'],
        description: 'For action="land": git merge strategy (default auto).',
      },
      all: {
        type: 'boolean',
        description: 'For action="models": list more models per provider.',
      },
      limit: {
        type: 'integer',
        description: 'For action="board": maximum number of recent posts to return (1-50, default 20).',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean', required: true },
          action: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: value.summary || JSON.stringify(value),
      }],
    },
    async execute(args, exec) {
      const caller = exec.agent;
      const root = resolveRoot(caller);
      if (!caller || !root || !isSwarmActive(caller)) {
        throw new Error('spec_swarm tool requires a calling live Agent');
      }
      const state = readState(root.session);
      const change = bridge.change(root.id);
      const needsChange = !['status', 'board', 'models', 'kill'].includes(args.action);
      if (needsChange && !change?.change_id) {
        throw new Error('Use spec_bind to bind one active Change before dispatching workers.');
      }
      const assertCurrent = operationGuard(root, {
        caller, signal: exec.signal, changeId: needsChange ? change.change_id : undefined,
        cleanup: args.action === 'kill',
      });
      assertCurrent();
      const { isCoordinator, callerName } = callerIdentity(caller, root, state);
      const callerRole = isCoordinator ? 'coordinator' : (bridge.pending(caller.id)?.role ?? state.members[callerName]?.role ?? 'worker');
      if ((callerRole === 'verifier' || callerRole === 'monitor') && READ_ONLY_BLOCKED_SWARM_ACTIONS.has(args.action)) {
        throw new Error(`Read-only Spec Swarm ${callerRole} "@${callerName}" cannot execute spec_swarm(action="${args.action}").`);
      }

      if (args.action === 'effort') {
        if (!isCoordinator) throw new Error('Only the coordinator may adjust its reasoning effort.');
        if (!state.enabled) enable(root, state, state.title || change.change_id);
        return adjustEffort(root, readState(root.session).coordinator, args, exec.signal, assertCurrent);
      }

      if (args.action === 'status') {
        const current = root.model?.current?.();
        const baseline = state.enabled ? state.coordinator : current && { original: current, applied: null };
        const efforts = isCoordinator ? await effortOptions(root, baseline, exec.signal) : [];
        assertCurrent();
        const configuredMaxWorkers = state.maxWorkers;
        const hostMaxActiveSubagents = getHostMaxActiveSubagents();
        const effectiveMaxWorkers = Math.min(configuredMaxWorkers, hostMaxActiveSubagents);
        const capSummary = hostMaxActiveSubagents < configuredMaxWorkers
          ? `maxWorkers=${effectiveMaxWorkers} (configured=${configuredMaxWorkers}, hostMaxActiveSubagents=${hostMaxActiveSubagents})`
          : `maxWorkers=${effectiveMaxWorkers} (hostMaxActiveSubagents=${hostMaxActiveSubagents})`;
        const depth = memberDepth(state, callerName);
        const maxDepth = ctx.subagents.resolveMaxDepth();
        const roles = bridge.roles().map(r => r.name);
        const roster = Object.values(state.members).map((m) => ({
          name: m.name,
          parent: m.parent,
          roleName: m.roleName,
          role: m.role ?? 'worker',
          state: m.state,
          model: formatRoute(m.model),
          workspace: m.workspace,
          ...(m.worktreePath ? { worktreePath: m.worktreePath } : {}),
          ...(m.worktreeBranch ? { worktreeBranch: m.worktreeBranch } : {}),
        }));
        const summary = [
          `Spec Swarm${state.title ? ` (${state.title})` : ''}: ${roster.length} member(s), ${state.totalPosts} post(s), ${capSummary}, defaultWorktree=${state.defaultWorktree}`,
          'Delegation depth: ' + depth + ' / ' + maxDepth + ' (DSH)',
          roles.length ? `Role Library: ${roles.join(', ')}` : 'Basic modes: worker, verifier, monitor',
          'Coordinator: ' + formatRoute(current) + ' · reasoning options: ' + (efforts.join(', ') || 'fixed'),
          ...roster.map((m) => `- @${m.name} ${m.roleName || m.role} [${m.state}${m.role !== 'worker' ? `/${m.role}` : ''}] parent=@${m.parent} model=${m.model} workspace=${m.workspace}`),
        ].join('\n');
        return {
          ok: true,
          action: 'status', depth, maxDepth,
          title: state.title,
          defaultWorktree: state.defaultWorktree,
          maxWorkers: effectiveMaxWorkers,
          configuredMaxWorkers,
          hostMaxActiveSubagents,
          effectiveMaxWorkers,
          totalPosts: state.totalPosts,
          available_roles: roles,
          reasoning_efforts: efforts,
          members: roster,
          summary,
        };
      }

      if (args.action === 'board') {
        const limit = Number.isInteger(args.limit) && args.limit > 0 ? Math.min(args.limit, 50) : 20;
        const posts = state.posts.slice(-limit);
        return {
          ok: true,
          action: 'board',
          totalPosts: state.totalPosts,
          shown: posts.length,
          posts,
          summary: formatSwarmBoard(state, limit),
        };
      }

      if (args.action === 'models') {
        const catalog = await listAvailableRoutes(ctx.llm);
        assertCurrent();
        const formatted = formatAvailableRoutes(catalog, args.all ? 40 : 12);
        return {
          ok: true,
          action: 'models',
          providers: catalog,
          summary: `Available Spec Swarm model routes:\n${formatted}`,
        };
      }

      if (args.action === 'title') {
        if (!isCoordinator) {
          throw new Error('Only the coordinator can change the Spec Swarm title.');
        }
        const title = typeof args.title === 'string' ? args.title.trim() : '';
        if (!title) {
          throw new Error('spec_swarm(action="title") requires a non-empty title.');
        }
        recordEvent(root.session, SWARM_EVENTS.config, { title });
        return {
          ok: true,
          action: 'title',
          title,
          summary: `Spec Swarm title set to "${title}".`,
        };
      }

      if (args.action === 'add') {
        const baseName = typeof args.name === 'string' ? args.name.trim() : '';
        const brief = typeof args.brief === 'string' ? args.brief.trim() : '';
        if (!baseName || !brief) {
          throw new Error('spec_swarm(action="add") requires non-empty `name` and `brief`.');
        }
        if (stopping.has(root.id) || stopping.has(caller.id) || bridge.pending(caller.id)) {
          throw new Error('Team membership is changing. Wait for the current batch to finish.');
        }
        const maxDepth = ctx.subagents.resolveMaxDepth();
        if (memberDepth(state, callerName) >= maxDepth) {
          throw new Error('DSH maxDepth ' + maxDepth + ' reached. Complete this slice directly or report to your parent.');
        }
        const { role, roleName, selection } = bridge.resolveRole(args);

        let targets;
        if (Array.isArray(args.tasks) && args.tasks.length > 0) {
          if (args.tasks.length > 8) {
            throw new Error('spec_swarm(action="add") supports at most 8 tasks at once.');
          }
          targets = args.tasks.map((slice, idx) => ({
            name: validateWorkerName(`${baseName}-${idx + 1}`),
            brief: `${brief}\n\nAssigned slice: ${String(slice).trim()}`,
          }));
        } else if (args.n !== undefined) {
          if (!Number.isInteger(args.n) || args.n < 1 || args.n > 8) {
            throw new Error('spec_swarm(action="add") requires `n` to be an integer between 1 and 8.');
          }
          targets = args.n > 1
            ? Array.from({ length: args.n }, (_, idx) => ({
              name: validateWorkerName(`${baseName}-${idx + 1}`),
              brief: `${brief}\n\n(Worker copy ${idx + 1} of ${args.n})`,
            }))
            : [{ name: validateWorkerName(baseName), brief }];
        } else {
          targets = [{ name: validateWorkerName(baseName), brief }];
        }

        const reservedSet = inFlightSpawns.get(root.id) ?? new Set();
        const currentActive = activeMembers(state);
        const hostCap = getHostMaxActiveSubagents();
        const effectiveCap = Math.min(state.maxWorkers, hostCap);
        const inFlightCount = reservedSet.size;
        if (currentActive.length + inFlightCount + targets.length > effectiveCap) {
          throw new Error(
            `Cannot spawn ${targets.length} worker(s): active count (${currentActive.length})${inFlightCount > 0 ? ` + in-flight (${inFlightCount})` : ''} + ${targets.length} exceeds cap (${effectiveCap}; maxWorkers=${state.maxWorkers}, hostMaxActiveSubagents=${hostCap}).`,
          );
        }

        const seenNew = new Set();
        for (const t of targets) {
          if (seenNew.has(t.name)) {
            throw new Error(`Duplicate worker name "${t.name}" in spawn batch.`);
          }
          seenNew.add(t.name);
          const existing = state.members[t.name];
          if ((existing && existing.state !== 'killed') || reservedSet.has(t.name)) {
            throw new Error(
              existing && existing.state !== 'killed'
                ? `Spec Swarm worker "@${t.name}" already exists (state: ${existing.state}).`
                : `Spec Swarm worker "@${t.name}" is already being spawned.`,
            );
          }
        }

        for (const t of targets) reservedSet.add(t.name);
        inFlightSpawns.set(root.id, reservedSet);

        try {
          // A temporary reduction for dispatch must not lower new workers' effort.
          const baseline = isCoordinator && ownsSelection(caller, state.coordinator) ? state.coordinator.original : caller.model?.current?.();
          let route = baseline ? normalizeRoute(baseline) : null;
          if (typeof args.model === 'string' && args.model.trim()) {
            route = await validateRoute(
              ctx.llm,
              parseRouteSpec(args.model, caller.model?.current?.()?.provider),
              exec.signal,
            );
          }

          if (selection && !args.model) route = await validateRoute(ctx.llm, selection, exec.signal);
          if (args.reasoning_effort) route = await validateRoute(ctx.llm, { ...route, reasoningEffort: args.reasoning_effort }, exec.signal);
          assertCurrent();
          const workspace = args.workspace ?? (state.defaultWorktree ? 'worktree' : 'inherit');
          const needsWorktree = workspace === 'worktree' || workspace === 'share' || workspace === 'branch';
          const workingDirSvc = typeof ctx.get === 'function' ? ctx.get('workingDirectory') : ctx.workingDirectory;
          const parentCwd = needsWorktree
            ? (typeof workingDirSvc?.ensure === 'function'
              ? await workingDirSvc.ensure(caller, exec.signal)
              : (caller.session?.header?.cwd || process.cwd()))
            : undefined;

          const latest = assertCurrent();
          if (!latest.enabled) enable(root, latest, latest.title || change.change_id);
          const createdBatch = [];
          const reservedIds = [];
          try {
            for (const target of targets) {
              let worktree = null;
              if (needsWorktree) {
                worktree = await createWorkerWorktree({
                  assertCurrent,
                  cwd: parentCwd,
                  workerName: target.name,
                  mode: workspace,
                });
                worktreeRepos.set(worktree.worktreePath, worktree.repoRoot);
              }

              let activation;
              const id = 'session-' + randomUUID();
              reservedIds.push(id);
              try {
                assertCurrent();
                bridge.reserve(id, root, target.name, role, roleName, change.change_id);
                activation = await ctx.subagents.startActivation({
                  provider: 'spawn',
                  parent: caller,
                  childId: id,
                  maxDepth,
                  agentPreset: 'standard',
                  name: target.name,
                  label: clipText(target.brief, 80),
                  ...(worktree ? { cwd: worktree.worktreePath } : {}),
                  prompt: [{
                    type: 'text',
                    text: buildWorkerPrompt({
                      workerName: target.name,
                      parentName: callerName,
                      role,
                      brief: [roleName && `Role: ${roleName}`, change && `OpenSpec: ${change.path}`, target.brief].filter(Boolean).join('\n'),
                      workspace,
                      cwd: worktree?.worktreePath ?? parentCwd,
                      swarmTitle: state.title,
                    }),
                  }],
                  // Explicit undefined clears native same-model parent inheritance.
                  ...(route ? { agentOptions: { ...route, reasoningEffort: route.reasoningEffort } } : {}),
                  signal: exec.signal,
                  delivery: 'parent',
                });
              } catch (error) {
                if (worktree) {
                  await removeWorkerWorktree({ ...worktree });
                  worktreeRepos.delete(worktree.worktreePath);
                }
                throw error;
              }

              const sessionId = activation.childId;
              trackActivation(sessionId, activation);
              createdBatch.push({ target, worktree, activation, sessionId });
              // Include the just-created child in rollback before testing the scope.
              assertCurrent();
            }
          } catch (batchError) {
            for (const id of reservedIds) bridge.release(id);
            if (!disposed) bridge.refresh();
            for (const item of createdBatch.reverse()) {
              if (item.sessionId && typeof ctx.subagents?.interrupt === 'function') {
                try {
                  ctx.subagents.interrupt(item.sessionId, { kind: 'ancestor', agent: caller });
                } catch {
                  // Best-effort interrupt on batch rollback.
                }
              }
              if (item.sessionId) await disposeActivation(item.sessionId);
              if (item.worktree) {
                await removeWorkerWorktree({ ...item.worktree }).catch(() => {});
                worktreeRepos.delete(item.worktree.worktreePath);
              }
            }
            throw batchError;
          }

          clearStallTimer(root.id);
          const spawned = [];
          for (const { target, worktree, sessionId } of createdBatch) {
            recordEvent(root.session, SWARM_EVENTS.member, {
              name: target.name,
              sessionId,
              parent: callerName,
              roleName,
              changeId: change?.change_id ?? null,
              role,
              model: route,
              workspace,
              worktreePath: worktree?.worktreePath ?? null,
              worktreeBranch: worktree?.branch ?? null,
              state: bridge.initialState(sessionId),
              brief: clipText(target.brief, 240),
              updatedAt: Date.now(),
            });
            recordEvent(root.session, SWARM_EVENTS.post, {
              id: `post-${randomUUID().slice(0, 8)}`,
              from: callerName,
              to: [target.name],
              body: `@${target.name} ${target.brief}`,
              kind: 'brief',
              ts: Date.now(),
            });
            const quota = bridge.pending(sessionId)?.quota;
            if (quota) reportQuota(root, target.name, quota);
            bridge.release(sessionId);
            spawned.push({
              name: target.name,
              roleName,
              role,
              sessionId,
              model: formatRoute(route),
              workspace,
              ...(worktree ? { worktreePath: worktree.worktreePath, worktreeBranch: worktree.branch } : {}),
            });
          }

          bridge.refresh();
          scheduleStallCheck(root);
          return {
            ok: true,
            action: 'add',
            spawned,
            summary: `Spawned ${spawned.length} worker(s): ${spawned.map((w) => `@${w.name} (${w.role}, ${w.model}, ${w.workspace})`).join(', ')}`,
          };
        } finally {
          for (const t of targets) reservedSet.delete(t.name);
          if (reservedSet.size === 0 && inFlightSpawns.get(root.id) === reservedSet) {
            inFlightSpawns.delete(root.id);
          }
        }
      }

      if (args.action === 'model') {
        if (typeof args.model !== 'string' || !args.model.trim()) {
          throw new Error('spec_swarm(action="model") requires a non-empty `model` route.');
        }
        const targetName = typeof args.name === 'string' && args.name.trim()
          ? args.name.trim().replace(/^@+/, '')
          : callerName;

        if (targetName === 'coordinator') throw new Error('Change the root model in DSH.');
        const original = state.members[targetName];
        if (!original) {
          throw new Error(`Spec Swarm worker "${targetName}" does not exist.`);
        }
        if (original.state === 'killed') {
          throw new Error(`Cannot switch model on killed worker "@${targetName}".`);
        }
        if (!isCoordinator && targetName !== callerName && original.parent !== callerName) {
          throw new Error(`Worker "${callerName}" cannot change model for "@${targetName}" (owner: @${original.parent}).`);
        }
        const nextRoute = await validateRoute(
          ctx.llm,
          parseRouteSpec(args.model, caller.model?.current?.()?.provider),
          exec.signal,
        );
        const member = assertCurrent(original).members[targetName];
        if (!sameSelection(member.model, original.model)) {
          throw new Error('Worker model changed during validation. Refresh status.');
        }
        if (targetName !== callerName && member.state === 'working') {
          throw new Error(`Cannot switch model while "@${targetName}" is working; wait until it is waiting, paused, or stopped.`);
        }

        const liveTarget = member.sessionId ? ctx.agents.get(member.sessionId) : undefined;
        liveTarget?.model?.select?.(nextRoute);

        recordEvent(root.session, SWARM_EVENTS.member, {
          name: targetName,
          model: nextRoute,
          ...(member.state === 'paused' ? { state: 'waiting' } : {}),
          updatedAt: Date.now(),
        });
        recordEvent(root.session, SWARM_EVENTS.post, {
          id: `post-${randomUUID().slice(0, 8)}`,
          from: callerName,
          to: [targetName],
          body: `Switched @${targetName} model to ${formatRoute(nextRoute)}.`,
          kind: 'status',
          ts: Date.now(),
        });

        return {
          ok: true,
          action: 'model',
          target: targetName,
          model: formatRoute(nextRoute),
          applied: liveTarget ? 'immediate' : 'on-next-wake',
          summary: `Switched @${targetName} to ${formatRoute(nextRoute)}.`,
        };
      }

      if (args.action === 'land') {
        if (!isCoordinator) {
          throw new Error('Only the coordinator can land worker branches into the root repository.');
        }
        const targetName = typeof args.name === 'string' ? args.name.trim().replace(/^@+/, '') : '';
        if (!targetName) {
          throw new Error('spec_swarm(action="land") requires a worker `name`.');
        }
        const member = state.members[targetName];
        if (!member) {
          throw new Error(`Spec Swarm worker "${targetName}" does not exist.`);
        }
        if (member.state === 'working') {
          throw new Error(`Cannot land "@${targetName}" while it is working; wait until it finishes.`);
        }
        if (!member.worktreeBranch) {
          throw new Error(`Worker "@${targetName}" has no worktree branch to land (workspace: ${member.workspace}).`);
        }
        const landed = await landMember(member, args.strategy ?? 'auto', assertCurrent);
        assertCurrent(member);
        if (!landed.landed) {
          throw new Error(landed.error || `Failed to land @${targetName} (${member.worktreeBranch}).`);
        }
        const targetHead = landed.targetBranch || 'HEAD';
        recordEvent(root.session, SWARM_EVENTS.post, {
          id: `post-${randomUUID().slice(0, 8)}`,
          from: 'coordinator',
          to: [targetName],
          body: landed.commits === 0
            ? `Checked @${targetName} (${landed.branch}) against ${targetHead}: no new commits ahead of HEAD.`
            : `Landed ${landed.commits} commit(s) from @${targetName} (${landed.branch}) into ${targetHead} (${landed.strategy}).`,
          kind: 'status',
          ts: Date.now(),
        });
        return {
          ok: true,
          action: 'land',
          target: targetName,
          branch: landed.branch,
          targetBranch: landed.targetBranch,
          commits: landed.commits,
          strategy: landed.strategy,
          summary: landed.commits === 0
            ? `Worker @${targetName} (${landed.branch}) had no new commits to merge into ${targetHead}.`
            : `Landed ${landed.commits} commit(s) from @${targetName} (${landed.branch}) into ${targetHead} (${landed.strategy}). Run spec_swarm(action="kill", name="${targetName}") to clean up its worktree.`,
        };
      }

      if (args.action === 'kill') {
        const targetName = typeof args.name === 'string' ? args.name.trim().replace(/^@+/, '') : '';
        if (!targetName) {
          throw new Error('spec_swarm(action="kill") requires a worker `name`.');
        }
        if (targetName === 'coordinator') {
          throw new Error('Cannot kill coordinator.');
        }
        await killWorker({
          assertCurrent,
          caller,
          callerName,
          isRoot: isCoordinator,
          root,
          state,
          workerName: targetName,
        });
        return {
          ok: true,
          action: 'kill',
          target: targetName,
          summary: `Killed worker @${targetName}.`,
        };
      }

      throw new Error(`Unsupported spec_swarm action "${String(args.action)}".`);
    },
    presentCall: (args) => ({
      card: 'generic',
      title: `Spec Swarm: ${args.action || 'manage'}`,
      kind: 'other',
      rawInput: args,
    }),
  }, { when: ({ agent }) => isSwarmActive(agent) });

  registerClosedTool({
    name: 'spec_swarm_post',
    description: 'Post a message to the Spec Swarm board and wake mentioned members (@worker, @coordinator, @all).',
    parameters: {
      message: {
        type: 'string',
        required: true,
        description: 'Message to publish on the shared Spec Swarm board; include @name or @all to notify targets.',
      },
      mentions: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional explicit list of member names to wake in addition to @mentions in message.',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean', required: true },
          postId: { type: 'string', required: true },
          from: { type: 'string', required: true },
          delivered: { type: 'array', required: true, items: { type: 'string' } },
          skipped: { type: 'array', required: true, items: { type: 'string' } },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: `Posted by @${value.from}${value.delivered.length ? ` (delivered to ${value.delivered.map((d) => `@${d}`).join(', ')})` : ''}`,
      }],
    },
    async execute(args, exec) {
      const caller = exec.agent;
      const root = resolveRoot(caller);
      if (!caller || !root || !isSwarmActive(caller)) {
        throw new Error('spec_swarm_post requires a calling live Agent');
      }
      const state = readState(root.session);
      const changeId = bridge.change(root.id)?.change_id;
      if (!state.enabled || !changeId) {
        throw new Error('An active Spec Swarm and Change are required.');
      }
      const assertCurrent = operationGuard(root, { caller, signal: exec.signal, changeId });
      assertCurrent();
      const message = typeof args.message === 'string' ? args.message.trim() : '';
      if (!message) {
        throw new Error('spec_swarm_post requires a non-empty `message`.');
      }

      const { callerName } = callerIdentity(caller, root, state);
      const targets = extractMentions(message, args.mentions, state);
      const postId = `post-${randomUUID().slice(0, 8)}`;

      recordEvent(root.session, SWARM_EVENTS.post, {
        id: postId,
        from: callerName,
        to: targets,
        body: message,
        kind: 'post',
        ts: Date.now(),
      });

      const delivered = [];
      const skipped = [];
      for (const target of targets) {
        if (target === callerName) {
          skipped.push(target);
          continue;
        }
        const member = target === 'coordinator' ? null : state.members[target];
        if (target !== 'coordinator' && (!member || member.state === 'killed' || !member.sessionId)) {
          skipped.push(target);
          continue;
        }
        const targetSessionId = target === 'coordinator' ? root.id : member.sessionId;
        assertCurrent(member);
        try {
          await ctx.subagents.sendMessage(
            caller,
            targetSessionId,
            [{ type: 'text', text: `[spec_swarm board | from @${callerName}]\n${message}` }],
            { signal: exec.signal },
          );
        } catch {
          assertCurrent(member);
          skipped.push(target);
          continue;
        }
        const latest = assertCurrent(member);
        delivered.push(target);
        if (target === 'coordinator') {
          clearStallTimer(root.id);
        } else if (member) {
          const current = latest.members[target];
          const woken = ctx.agents.get(targetSessionId);
          if (current.model && woken?.model?.select && !sameSelection(woken.model.current(), current.model)) {
            // Delivery already succeeded. The pre-step hook also reconciles
            // the route, so a disappearing Agent must not trigger a resend.
            try { woken.model.select(current.model); }
            catch { ctx.logger?.warn?.('Spec Swarm: unable to refresh model for @' + target); }
          }
          // A fast worker may already have completed its turn while sending.
          if (current === member && current.state !== 'working') {
            clearStallTimer(root.id);
            recordEvent(root.session, SWARM_EVENTS.member, {
              name: target,
              state: 'working',
              updatedAt: Date.now(),
            });
          }
        }
      }

      return {
        ok: true,
        postId,
        from: callerName,
        delivered,
        skipped,
      };
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Post to Spec Swarm board',
      kind: 'other',
      rawInput: args,
    }),
  }, { when: ({ agent }) => isSwarmActive(agent) });

  function landMember(member, strategy, assertCurrent) {
    return landWorkerWorktree({
      repoRoot: member.worktreePath ? worktreeRepos.get(member.worktreePath) : undefined,
      worktreePath: member.worktreePath,
      branch: member.worktreeBranch,
      strategy,
      assertCurrent() {
        if (assertCurrent(member).members[member.name].state === 'working') {
          throw new Error('Worker resumed before landing. Refresh status.');
        }
      },
    });
  }

  async function stopTeam(agent, state, disable, assertCurrent) {
    if (inFlightSpawns.get(agent.id)?.size) {
      return { kind: 'error', text: 'Workers are starting. Wait for the batch to settle, then run /spec-swarm stop again.' };
    }
    if (!disable) {
      const active = leavesFirst(state);
      let killedCount = 0;
      const failed = [];
      for (const member of active) {
        try {
          await killWorker({
            assertCurrent,
            caller: agent,
            callerName: 'coordinator',
            isRoot: true,
            root: agent,
            state,
            workerName: member.name,
          });
          killedCount += 1;
        } catch (error) {
          assertCurrent();
          failed.push(`@${member.name}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      if (failed.length > 0) {
        return {
          kind: 'error',
          text: `Killed ${killedCount} worker(s); skipped ${failed.length} dirty/locked worker(s):\n${failed.join('\n')}`,
        };
      }
      return { kind: 'success', text: `Killed ${killedCount} active worker(s).` };
    }
    clearStallTimer(agent.id);
    const active = leavesFirst(state);
    const preservedDirty = [];
    const preservedUnmerged = [];
    for (const member of active) {
      const killed = await killWorker({
        assertCurrent,
        caller: agent,
        callerName: 'coordinator',
        isRoot: true,
        root: agent,
        state,
        workerName: member.name,
        reason: 'Spec Swarm disabled via /spec-swarm stop.',
        allowDirtyPreserve: true,
      }).catch(() => null);
      assertCurrent();
      if (killed && !killed.worktreeResult?.removed && member.worktreePath) {
        if (killed.worktreeResult?.unmerged) {
          preservedUnmerged.push(`@${member.name} (${member.worktreeBranch}, ${killed.worktreeResult.aheadCommits} commit(s)): ${member.worktreePath}`);
        } else {
          preservedDirty.push(`@${member.name}: ${member.worktreePath}`);
        }
      }
    }
    if (activeMembers(assertCurrent()).length) {
      return { kind: 'error', text: 'Some workers could not be stopped. Check /spec-swarm status and retry.' };
    }
    const restored = restoreEffort(agent);
    recordEvent(agent.session, SWARM_EVENTS.config, { enabled: false });
    return {
      kind: 'success',
      text: [
        `Spec Swarm disabled. Stopped ${active.length} active worker(s).`,
        ...(restored ? [restored] : []),
        ...(preservedDirty.length > 0 ? [`Preserved uncommitted worktree(s): ${preservedDirty.join('; ')}`] : []),
        ...(preservedUnmerged.length > 0 ? [`Preserved unmerged worktree(s) (land before deleting): ${preservedUnmerged.join('; ')}`] : []),
      ].join('\n'),
    };
  }

  bridge.install(toolDefinitions, registerConditionalTool, {
    name: 'spec-swarm',
    description: 'Spec Swarm · 组织协作、查看成员和消息',
    input: { hint: '[status|board|config|title|kill|land|stop]' },
    handler: async ({ agent, rawInput, signal }) => {
      try {
        if (disposed || !bridge.eligible(agent)) return { kind: 'error', text: 'Spec Swarm is available in Spec Manager.' };

        if (!isRootSession(agent?.session)) {
          return { kind: 'error', text: '/spec-swarm can only be used in the root session.' };
        }
        const tokens = tokenizeArgs(rawInput);
        const sub = (tokens[0] ?? 'status').toLowerCase();

        const assertCurrent = operationGuard(agent, {
          signal, cleanup: sub === 'stop' || sub === 'kill',
          changeId: sub === 'land' ? bridge.change(agent.id)?.change_id : undefined,
        });
        const state = assertCurrent();
        const hostMax = getHostMaxActiveSubagents();

        if (sub === 'status' || sub === 'help') {
          const effort = state.enabled ? '\nCoordinator: ' + formatRoute(agent.model?.current?.()) : '';
          return { kind: 'success', text: formatSwarmStatus(state, hostMax) + '\nDSH maxDepth: ' + ctx.subagents.resolveMaxDepth() + effort };
        }

        if (sub === 'stop' || (sub === 'kill' && tokens[1]?.replace(/^@+/, '') === 'all')) {
          if (stopping.has(agent.id)) return { kind: 'error', text: 'Team is already stopping.' };
          stopping.add(agent.id);
          try {
            return await stopTeam(agent, state, sub === 'stop', assertCurrent);
          } finally {
            stopping.delete(agent.id);
          }
        }

        if (sub === 'title') {
          const title = tokens.slice(1).join(' ').trim();
          if (!title) {
            return { kind: 'error', text: 'Usage: /spec-swarm title <display title>' };
          }
          recordEvent(agent.session, SWARM_EVENTS.config, { title });
          return { kind: 'success', text: `Spec Swarm title set to "${title}".` };
        }

        if (sub === 'config') {
          const key = tokens[1]?.toLowerCase();
          const val = tokens[2]?.toLowerCase();
          if (key === 'worktree' && (val === 'on' || val === 'off')) {
            const defaultWorktree = val === 'on';

            recordEvent(agent.session, SWARM_EVENTS.config, { defaultWorktree });
            return { kind: 'success', text: `Spec Swarm default worktree set to ${val}.` };
          }
          if (key === 'max-workers') {
            const n = Number(val);
            if (!Number.isInteger(n) || n < 1 || n > 16) {
              return { kind: 'error', text: 'Spec Swarm max-workers must be an integer between 1 and 16.' };
            }

            recordEvent(agent.session, SWARM_EVENTS.config, { maxWorkers: n });
            const note = n > hostMax ? ` (effective spawn cap limited by host maxActiveSubagents=${hostMax})` : '';
            return { kind: 'success', text: `Spec Swarm max-workers set to ${n}${note}.` };
          }

          return {
            kind: 'error',
            text: 'Usage: /spec-swarm config worktree on|off | max-workers <1-16>',
          };
        }

        if (sub === 'board') {
          const rawLimit = tokens[1] ? Number(tokens[1]) : 12;
          const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 12;
          return { kind: 'success', text: formatSwarmBoard(state, limit) };
        }

        if (sub === 'land') {
          const target = tokens[1]?.trim().replace(/^@+/, '');
          const strategy = (tokens[2] ?? 'auto').toLowerCase();
          if (!target) {
            return { kind: 'error', text: 'Usage: /spec-swarm land <worker-name> [auto|ff-only|no-ff]' };
          }
          const member = state.members[target];
          if (!member) {
            return { kind: 'error', text: `Spec Swarm worker "${target}" does not exist.` };
          }
          if (member.state === 'working') {
            return { kind: 'error', text: `Cannot land "@${target}" while it is still working.` };
          }
          if (!member.worktreeBranch) {
            return { kind: 'error', text: `Worker "@${target}" has no worktree branch to land.` };
          }
          const landed = await landMember(member, strategy, assertCurrent);
          assertCurrent(member);
          if (!landed.landed) {
            return { kind: 'error', text: landed.error || `Failed to land "@${target}".` };
          }
          const targetHead = landed.targetBranch || 'HEAD';
          recordEvent(agent.session, SWARM_EVENTS.post, {
            id: `post-${randomUUID().slice(0, 8)}`,
            from: 'coordinator',
            to: [target],
            body: landed.commits === 0
              ? `Checked @${target} (${landed.branch}) against ${targetHead}: no new commits ahead of HEAD.`
              : `Landed ${landed.commits} commit(s) from @${target} (${landed.branch}) into ${targetHead} (${landed.strategy}).`,
            kind: 'status',
            ts: Date.now(),
          });
          return {
            kind: 'success',
            text: landed.commits === 0
              ? `Worker @${target} (${landed.branch}) has no new commits ahead of ${targetHead}.`
              : `Landed ${landed.commits} commit(s) from @${target} (${landed.branch}) into ${targetHead} (${landed.strategy}). Run /spec-swarm kill ${target} to clean up its worktree.`,
          };
        }

        if (sub === 'kill') {
          const target = tokens[1]?.trim().replace(/^@+/, '');
          if (!target) {
            return { kind: 'error', text: 'Usage: /spec-swarm kill <worker-name|all>' };
          }
          await killWorker({
            assertCurrent,
            caller: agent,
            callerName: 'coordinator',
            isRoot: true,
            root: agent,
            state,
            workerName: target,
          });
          return { kind: 'success', text: `Killed worker @${target}.` };
        }

        return { kind: 'error', text: `Unknown subcommand "${sub}".\n\n${SWARM_COMMAND_USAGE}` };
      } catch (error) {
        return { kind: 'error', text: error instanceof Error ? error.message : String(error) };
      }
    },
  });
}
