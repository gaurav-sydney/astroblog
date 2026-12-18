// The Agentic Software Directory (AW-DIR-001): the projects being watched, from the committed snapshot of the
// factory's experiments watchlist (scripts/watchlist-sync.mjs writes it; only public entries and fields are in it).
// Pure functions of the snapshot and the posts, so the build is reproducible and the directory gate can recompute it.
import snapshot from '../data/agentic-directory.json';
import type { Post } from './related';

export const DIRECTORY_PATH = '/agentic-software-directory/';
export const DIRECTORY_NAME = 'Agentic Software Directory';

export type Status = 'watching' | 'trialling' | 'adopted' | 'parked' | 'rejected';
export type Alternative = { id: string } | { name: string; url: string };
export interface Tool {
  id: string; name: string; url: string; what: string; why_watching: string; status: Status;
  license?: string; category?: string; verdict?: string; first_watched?: string; last_reviewed?: string;
  alternatives: Alternative[]; experiment_posts: string[];
}

export const STATUS_LABEL: Record<Status, string> = {
  watching: 'Watching', trialling: 'Trialling', adopted: 'Adopted', parked: 'Parked', rejected: 'Rejected',
};

/** Every public project, sorted by name (the sync sorts; this keeps the order if the snapshot is edited by hand). */
export function tools(): Tool[] {
  return [...(snapshot.entries as Tool[])].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
}

export const toolPath = (t: Pick<Tool, 'id'>) => `${DIRECTORY_PATH}${t.id}/`;

/** The projects grouped by category, categories by name, uncategorised last. */
export function byCategory(list: Tool[]): { category: string | null; tools: Tool[] }[] {
  const map = new Map<string | null, Tool[]>();
  for (const t of list) map.set(t.category ?? null, [...(map.get(t.category ?? null) || []), t]);
  return [...map.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)))
    .map(([category, tools]) => ({ category, tools }));
}

/** A project's experiment posts: the published posts that name it in `tools`, plus its `experiment_posts`, newest first. */
export function experimentsFor(tool: Tool, posts: Post[]): Post[] {
  return posts.filter((p) => (p.data.tools ?? []).includes(tool.id) || tool.experiment_posts.includes(p.id));
}

/** The projects a post is an experiment for: those it names in `tools`, plus those that list it in experiment_posts. */
export function toolsForPost(post: Post, list: Tool[]): Tool[] {
  return list.filter((t) => (post.data.tools ?? []).includes(t.id) || t.experiment_posts.includes(post.id));
}

/** An alternative as a link: its directory page when it is listed, else the outside project's own site. */
export function alternativeLink(a: Alternative, list: Tool[]): { name: string; href: string; external: boolean } | null {
  if ('id' in a) {
    const t = list.find((x) => x.id === a.id);
    return t ? { name: t.name, href: toolPath(t), external: false } : null;
  }
  return { name: a.name, href: a.url, external: true };
}
