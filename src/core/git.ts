import { PREFIX } from './model.ts';

/** "WS-12" for a numbered Page. */
export function visibleId(n: number): string {
  return `${PREFIX}-${n}`;
}

/** Branch names (from one repo) that contain the id, case-insensitive, not part of a longer number. */
export function matchBranches(id: string, branches: string[]): string[] {
  const re = new RegExp(`(^|[^0-9a-z])${escapeRe(id)}(?![0-9])`, 'i');
  return branches.filter((b) => re.test(b));
}

/** "ws-12-picture-reuse-across-recipes", cut to a sensible length. */
export function branchName(n: number, title: string): string {
  const slug = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '');
  const id = visibleId(n).toLowerCase();
  return slug ? `${id}-${slug}` : id;
}

/**
 * The GitHub page of a branch, built from the repo's remote address alone
 * (no API). Null when the remote is not on github.com.
 */
export function githubBranchUrl(remote: string, branch: string): string | null {
  const m =
    remote.match(/^git@github\.com:([^/]+)\/(.+?)(\.git)?$/) ??
    remote.match(/^https?:\/\/(?:[^@/]+@)?github\.com\/([^/]+)\/(.+?)(\.git)?\/?$/) ??
    remote.match(/^ssh:\/\/git@github\.com\/([^/]+)\/(.+?)(\.git)?$/);
  if (!m) return null;
  return `https://github.com/${m[1]}/${m[2]}/tree/${branch.split('/').map(encodeURIComponent).join('/')}`;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
