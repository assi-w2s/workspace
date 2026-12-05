// Reads local branch names from the repos listed in settings. No network, no GitHub API.
import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { basename } from 'node:path';
import { promisify } from 'node:util';
import { githubBranchUrl, matchBranches } from '../core/git.ts';

const run = promisify(execFile);

export interface BranchLink {
  repo: string; // folder name, e.g. "dinner-table"
  branch: string;
  url: string | null; // GitHub page when the repo's origin is on github.com
}

export type BranchReader = (id: string, repos: string[]) => Promise<BranchLink[]>;

const expand = (p: string) => (p.startsWith('~/') ? homedir() + p.slice(1) : p);

async function git(repo: string, args: string[]): Promise<string> {
  const { stdout } = await run('git', ['-C', repo, ...args], { timeout: 5000 });
  return stdout;
}

export const readBranches: BranchReader = async (id, repos) => {
  const out: BranchLink[] = [];
  for (const raw of repos) {
    const repo = expand(raw);
    try {
      const names = (await git(repo, ['for-each-ref', '--format=%(refname:short)', 'refs/heads'])).split('\n').filter(Boolean);
      const hits = matchBranches(id, names);
      if (!hits.length) continue;
      const remote = (await git(repo, ['remote', 'get-url', 'origin']).catch(() => '')).trim();
      for (const branch of hits) out.push({ repo: basename(repo), branch, url: remote ? githubBranchUrl(remote, branch) : null });
    } catch {
      // A missing folder or a non-repo is skipped; Settings shows which repos are readable.
    }
  }
  return out;
};
