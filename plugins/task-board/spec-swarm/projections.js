// Adapted from dsh-antigravity-preset 0.8.7 and 0.9.3 (MIT). See LICENSE.
// DSH can keep a previous registration alive during an upgrade. A new key
// forces replay of the existing event log instead of reusing a v1 checkpoint.
export const SWARM_PROJECTION_KEY = 'specSwarmV2';
export const SWARM_MAX_POSTS = 120;
export const SWARM_EVENTS = Object.freeze({
  config: 'plugin:spec-swarm/config',
  member: 'plugin:spec-swarm/member',
  post: 'plugin:spec-swarm/post',
});

function createRouteSchema(zod) {
  return zod.object({
    provider: zod.string().min(1),
    model: zod.string().min(1),
    reasoningEffort: zod.string().min(1).optional(),
  }).strict();
}

/**
 * Return a detached route snapshot, omitting `reasoningEffort` when absent.
 * @param route - `{ provider, model, reasoningEffort? }`.
 * @returns normalized route object.
 */
export function normalizeRoute(route) {
  if (!route || typeof route !== 'object') {
    throw new TypeError('route must be an object with provider and model');
  }
  const provider = typeof route.provider === 'string' ? route.provider.trim() : '';
  const model = typeof route.model === 'string' ? route.model.trim() : '';
  if (!provider || !model) {
    throw new Error('route requires non-empty provider and model');
  }
  const effort = typeof route.reasoningEffort === 'string' && route.reasoningEffort.trim() !== ''
    ? route.reasoningEffort.trim()
    : undefined;
  return {
    provider,
    model,
    ...(effort === undefined ? {} : { reasoningEffort: effort }),
  };
}

function normalizeNullableRoute(route) {
  return route == null ? null : normalizeRoute(route);
}

/**
 * Compare two routes by `provider` and `model` only (ignoring reasoning effort).
 * @param a - first route.
 * @param b - second route.
 * @returns whether both refer to the same provider/model pair.
 */
export function sameRoute(a, b) {
  return Boolean(a && b && a.provider === b.provider && a.model === b.model);
}

/**
 * Compare complete model selections including `reasoningEffort`.
 * @param a - first selection.
 * @param b - second selection.
 * @returns whether provider, model, and reasoningEffort match identically.
 */
export function sameSelection(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.provider === b.provider
    && a.model === b.model
    && (a.reasoningEffort ?? undefined) === (b.reasoningEffort ?? undefined);
}

/**
 * Render a route for status messages, prompt directives, and tool output.
 * @param route - route object or null/undefined.
 * @returns formatted string like `provider/model@effort` or `(unset)`.
 */
export function formatRoute(route) {
  if (!route) return '(unset)';
  return route.reasoningEffort
    ? `${route.provider}/${route.model}@${route.reasoningEffort}`
    : `${route.provider}/${route.model}`;
}

const MUTATING_SHELL_CMDS = new Set([
  'rm', 'rmdir', 'mv', 'cp', 'mkdir', 'touch', 'tee', 'chmod', 'chown', 'ln', 'dd', 'truncate', 'patch', 'install',
  'del', 'erase', 'rd', 'md', 'ren', 'rename', 'move', 'copy', 'xcopy', 'robocopy',
  'set-content', 'add-content', 'clear-content', 'out-file', 'new-item', 'remove-item', 'move-item',
  'copy-item', 'rename-item', 'tee-object', 'ni', 'ri', 'mi', 'cpi', 'rni', 'sc', 'ac',
]);
const MUTATING_GIT_SUBCMDS = new Set([
  'add', 'commit', 'push', 'pull', 'fetch', 'merge', 'rebase', 'cherry-pick', 'reset',
  'checkout', 'switch', 'restore', 'clean', 'revert', 'apply', 'am', 'rm', 'mv', 'init', 'clone',
]);
const MUTATING_PKG_SUBCMDS = new Set([
  'install', 'i', 'add', 'remove', 'rm', 'uninstall', 'update', 'up', 'upgrade', 'publish',
  'unpublish', 'version', 'link', 'unlink', 'ci', 'init',
]);
const SCRIPT_ENGINES = new Set(['node', 'nodejs', 'python', 'python3', 'py', 'deno', 'bun', 'ruby', 'perl']);
const SHELL_WRAPPERS = new Set(['bash', 'sh', 'zsh', 'dash', 'pwsh', 'powershell', 'cmd']);

function blankQuotedText(command) {
  let out = '';
  let quote = '';
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    if (quote) {
      if (ch === '\\' && quote !== "'" && i + 1 < command.length) {
        out += '  ';
        i += 1;
        continue;
      }
      if (ch === quote) {
        if (quote === "'" && command[i + 1] === "'") {
          out += '  ';
          i += 1;
          continue;
        }
        quote = '';
        out += ' ';
        continue;
      }
      out += ch === '\n' || ch === '\r' ? ch : ' ';
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      out += ' ';
    } else {
      out += ch;
    }
  }
  return out;
}

function unquoteShellArg(token) {
  if (!token || token.length < 2) return token;
  const first = token[0];
  const last = token[token.length - 1];
  if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
    return token.slice(1, -1).replace(/\\(["\\])/g, '$1').replace(/''/g, "'");
  }
  return token;
}

function normalizeCmdHead(blankedSegment) {
  let s = blankedSegment.trimStart();
  while (s.startsWith('(') || s.startsWith('&') || s.startsWith('. ')) {
    s = s.replace(/^[(&.\s]+/, '');
  }
  while (true) {
    const envMatch = /^[A-Za-z_][A-Za-z0-9_]*=\S+\s+/.exec(s);
    if (envMatch) {
      s = s.slice(envMatch[0].length);
      continue;
    }
    const sudoMatch = /^(?:sudo|env|command|nohup)\s+/i.exec(s);
    if (sudoMatch) {
      s = s.slice(sudoMatch[0].length);
      continue;
    }
    break;
  }
  return s.trim();
}

function detectGitMutation(tokens) {
  let i = 1;
  while (i < tokens.length) {
    const t = tokens[i];
    if (t === '-C' || t === '-c' || t === '--git-dir' || t === '--work-tree' || t === '--namespace') {
      i += 2;
      continue;
    }
    if (t.startsWith('-')) {
      i += 1;
      continue;
    }
    break;
  }
  const sub = tokens[i]?.toLowerCase();
  if (!sub) return null;
  if (MUTATING_GIT_SUBCMDS.has(sub)) return `mutating git subcommand (${sub})`;
  const rest = tokens.slice(i + 1).map((t) => t.toLowerCase());
  if (sub === 'stash' && ['push', 'pop', 'apply', 'drop', 'clear', 'save'].includes(rest[0])) {
    return 'mutating git stash command';
  }
  if (sub === 'branch' && rest.some((t) => /^-(?:[dDmMcC]|-delete|-move|-copy)$/.test(t))) {
    return 'mutating git branch command';
  }
  if (sub === 'tag' && rest.length > 0 && rest.some((t) => /^-[adsf]$/.test(t) || !t.startsWith('-'))) {
    if (!rest.includes('-l') && !rest.includes('--list') && !rest.includes('-v') && !rest.includes('--verify')) {
      return 'mutating git tag command';
    }
  }
  if (sub === 'worktree' && ['add', 'remove', 'prune', 'move'].includes(rest[0])) {
    return 'mutating git worktree command';
  }
  if (sub === 'config' && rest.some((t) => /^--(?:global|local|system|unset|unset-all|add|replace-all)$/.test(t))) {
    return 'mutating git config command';
  }
  return null;
}

/**
 * Heuristic detector for shell commands that likely mutate workspace files, VCS state,
 * or packages. Used as a read-only defense layer during planning/reviewing/verifier turns.
 * Not a formal OS sandbox.
 * @param command - shell command string.
 * @param depth - recursion depth for wrapped subshells.
 * @returns short reason string if likely mutating, otherwise `null`.
 */
export function findShellMutationReason(command, depth = 0) {
  if (typeof command !== 'string' || !command.trim() || depth > 2) return null;
  const blanked = blankQuotedText(command);
  const withoutSafeRedirects = blanked.replace(/(?:[12&*]?>>?\s*(?:&\s*[12]|\/dev\/null|\$null)\b)/gi, ' ');
  if (/(?:^|[\s;|&])(?:[12&*]?>>?)\s*[^\s&|;]/u.test(withoutSafeRedirects)) {
    return 'shell file redirection';
  }

  const sepRe = /(?:&&|\|\||[;\r\n|])+/g;
  const ranges = [];
  let cursor = 0;
  let sepMatch;
  while ((sepMatch = sepRe.exec(blanked)) !== null) {
    ranges.push([cursor, sepMatch.index]);
    cursor = sepMatch.index + sepMatch[0].length;
  }
  ranges.push([cursor, blanked.length]);

  for (const [start, end] of ranges) {
    const rawSeg = command.slice(start, end);
    const blankSeg = blanked.slice(start, end);
    const normalized = normalizeCmdHead(blankSeg);
    if (!normalized) continue;

    const tokens = normalized.split(/\s+/);
    const rawHead = (tokens[0] ?? '').toLowerCase();
    const cmdName = rawHead.replace(/\.exe$/i, '');

    if (MUTATING_SHELL_CMDS.has(cmdName)) {
      return `mutating shell command (${cmdName})`;
    }
    if ((cmdName === 'sed' || cmdName === 'perl') && /\s-i(?:\b|$|[a-zA-Z0-9.])/u.test(normalized)) {
      return `in-place file edit (${cmdName} -i)`;
    }
    if (cmdName === 'git') {
      const gitReason = detectGitMutation(tokens);
      if (gitReason) return gitReason;
    }
    if ((cmdName === 'npm' || cmdName === 'pnpm' || cmdName === 'yarn') && tokens[1] && MUTATING_PKG_SUBCMDS.has(tokens[1].toLowerCase())) {
      return `package manager mutation (${cmdName} ${tokens[1]})`;
    }
    if (cmdName === 'gh' && /^(?:pr\s+(?:create|merge|close|edit|comment)|issue\s+(?:create|close|edit|comment)|release\s+(?:create|delete|edit|upload)|repo\s+(?:create|delete|edit))/i.test(tokens.slice(1).join(' '))) {
      return 'mutating gh CLI command';
    }
    if (SCRIPT_ENGINES.has(cmdName)) {
      if (/\b(?:writeFileSync|writeFile|appendFileSync|appendFile|unlinkSync|rmSync|rmdirSync|mkdirSync|renameSync|copyFileSync|chmodSync|chownSync|truncateSync|createWriteStream)\s*\(|\bopen\s*\([^)]*,\s*['"][wa+x]/i.test(rawSeg)) {
        return `scripted file write (${cmdName})`;
      }
    }
    if (SHELL_WRAPPERS.has(cmdName)) {
      const nestedMatch = /(?:^|\s)(?:-c|-lc|-command|\/c|\/k)\s+("(?:[^"\\]|\\.)*"|'(?:[^']|'')*')/i.exec(rawSeg);
      if (nestedMatch) {
        const innerReason = findShellMutationReason(unquoteShellArg(nestedMatch[1]), depth + 1);
        if (innerReason) return innerReason;
      }
    }
  }

  return null;
}
export function createSwarmProjection(zod) {
  const routeSchema = createRouteSchema(zod);

  const memberSchema = zod.object({
    name: zod.string().min(1),
    sessionId: zod.string().nullable(),
    parent: zod.string().min(1),
    roleName: zod.string(),
    changeId: zod.string().nullable(),
    role: zod.enum(['worker', 'verifier', 'monitor']),
    model: routeSchema.nullable(),
    workspace: zod.enum(['inherit', 'worktree', 'share', 'branch']),
    worktreePath: zod.string().nullable(),
    worktreeBranch: zod.string().nullable(),
    state: zod.enum(['working', 'waiting', 'paused', 'stopped', 'killed']),
    brief: zod.string(),
    updatedAt: zod.number(),
  }).strict();

  const postSchema = zod.object({
    id: zod.string().min(1),
    from: zod.string().min(1),
    to: zod.array(zod.string()),
    body: zod.string(),
    kind: zod.enum(['brief', 'post', 'status', 'system']),
    ts: zod.number(),
  }).strict();

  const swarmStateSchema = zod.object({
    presetActive: zod.boolean(),
    teamEpoch: zod.number().int().nonnegative(),
    enabled: zod.boolean(),
    coordinator: zod.object({
      revision: zod.string(),
      original: routeSchema,
      applied: zod.string().nullable(),
    }).strict().nullable().optional(),
    title: zod.string(),
    defaultWorktree: zod.boolean(),
    maxWorkers: zod.number().int().min(1).max(16),

    members: zod.record(zod.string(), memberSchema),
    posts: zod.array(postSchema),
    totalPosts: zod.number().int().min(0),
  }).strict();

  const initial = (header) => ({
    // Older sessions may first record their already composed preset at turn start.
    presetActive: header?.agentPreset == null || header.agentPreset === 'spec-manager',
    teamEpoch: 0,
    enabled: false,
    coordinator: null,
    title: '',
    defaultWorktree: false,
    maxWorkers: 8,
    members: {},
    posts: [],
    totalPosts: 0,
  });
  return {
    key: SWARM_PROJECTION_KEY,
    stateVersion: 2,
    stateSchema: swarmStateSchema,
    init: initial,
    apply: (state, event) => {
      if (event.type === 'agent-preset/selected') {
        const preset = event.data?.agentPreset;
        if (typeof preset !== 'string' || !preset) return state;
        const presetActive = preset === 'spec-manager';
        if (presetActive === state.presetActive) return state;
        if (presetActive) return { ...state, presetActive };
        return {
          ...initial(event.data),
          teamEpoch: state.teamEpoch + 1,
          defaultWorktree: state.defaultWorktree,
          maxWorkers: state.maxWorkers,
        };
      }
      if (!state.presetActive) return state;
      switch (event.type) {
        case SWARM_EVENTS.config: {
          const data = event.data ?? {};
          return {
            ...state,
            enabled: data.enabled !== undefined ? Boolean(data.enabled) : state.enabled,
            teamEpoch: data.enabled === false ? state.teamEpoch + 1 : state.teamEpoch,
            // Earlier sessions have no baseline. Never infer one from a later step.
            coordinator: data.enabled === false ? null : (data.coordinator ?? state.coordinator ?? null),
            title: data.title !== undefined ? String(data.title) : state.title,
            defaultWorktree: data.defaultWorktree !== undefined ? Boolean(data.defaultWorktree) : state.defaultWorktree,
            maxWorkers: Number.isInteger(data.maxWorkers) && data.maxWorkers >= 1 && data.maxWorkers <= 16
              ? data.maxWorkers
              : state.maxWorkers,

          };
        }

        case SWARM_EVENTS.member: {
          const data = event.data ?? {};
          const memberName = typeof data.name === 'string' ? data.name.trim() : '';
          if (!memberName) return state;
          const prev = state.members[memberName];
          const nextMember = {
            name: memberName,
            sessionId: data.sessionId !== undefined ? (data.sessionId ?? null) : (prev?.sessionId ?? null),
            parent: typeof data.parent === 'string' && data.parent ? data.parent : (prev?.parent ?? 'coordinator'),
            roleName: data.roleName ?? prev?.roleName ?? '',
            changeId: data.changeId !== undefined ? data.changeId : (prev?.changeId ?? null),
            role: ['worker', 'verifier', 'monitor'].includes(data.role)
              ? data.role
              : (prev?.role ?? 'worker'),
            model: data.model !== undefined ? normalizeNullableRoute(data.model) : (prev?.model ?? null),
            workspace: ['inherit', 'worktree', 'share', 'branch'].includes(data.workspace)
              ? data.workspace
              : (prev?.workspace ?? 'inherit'),
            worktreePath: data.worktreePath !== undefined ? (data.worktreePath ?? null) : (prev?.worktreePath ?? null),
            worktreeBranch: data.worktreeBranch !== undefined ? (data.worktreeBranch ?? null) : (prev?.worktreeBranch ?? null),
            state: ['working', 'waiting', 'paused', 'stopped', 'killed'].includes(data.state)
              ? data.state
              : (prev?.state ?? 'waiting'),
            brief: data.brief !== undefined ? String(data.brief) : (prev?.brief ?? ''),
            updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : (typeof event.time === 'number' ? event.time : (prev?.updatedAt ?? 0)),
          };
          return {
            ...state,
            members: {
              ...state.members,
              [memberName]: nextMember,
            },
          };
        }

        case SWARM_EVENTS.post: {
          const data = event.data ?? {};
          const post = {
            id: typeof data.id === 'string' && data.id ? data.id : `post-${event.seq ?? state.totalPosts + 1}`,
            from: typeof data.from === 'string' && data.from ? data.from : 'coordinator',
            to: Array.isArray(data.to) ? data.to.map(String) : [],
            body: typeof data.body === 'string' ? data.body : '',
            kind: ['brief', 'post', 'status', 'system'].includes(data.kind) ? data.kind : 'post',
            ts: typeof data.ts === 'number' ? data.ts : (typeof event.time === 'number' ? event.time : 0),
          };
          const combined = [...state.posts, post];
          return {
            ...state,
            posts: combined.length > SWARM_MAX_POSTS ? combined.slice(-SWARM_MAX_POSTS) : combined,
            totalPosts: state.totalPosts + 1,
          };
        }

        default:
          return state;
      }
    },
    wire: {
      viewSchema: swarmStateSchema,
      view: (state) => state,
      summary: false,
    },
  };
}
