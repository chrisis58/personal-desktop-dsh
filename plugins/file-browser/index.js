/**
 * Host half of the file-browser bundle.
 *
 * The page is browser-only: it reads files through dsh-better-sidebar's host
 * routes, which that bundle already mounts. Nothing model-facing is registered,
 * so this entry only marks the package as loaded.
 */
export function apply() {}
