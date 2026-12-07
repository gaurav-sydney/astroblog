// The reading experience (FE-129 M4): everything a post page and the listing pages derive from the post collection at
// build time (D-6). No store, no dependency. Pure functions of the posts, so the content gate can recompute them.
import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'posts'>;

/** Non-draft posts, newest first (ties by issue, highest first, so the order is stable). */
export async function published(): Promise<Post[]> {
  const posts = await getCollection('posts', ({ data }) => !data.draft);
  return posts.sort(byNewest);
}

export function byNewest(a: Post, b: Post) {
  return b.data.date.valueOf() - a.data.date.valueOf() || b.data.issue - a.data.issue;
}

/**
 * C2: the related posts. Explicit `related` slugs when set (unknown or draft slugs are dropped, self never appears);
 * otherwise the top 3 by shared-tag count, ties to the newer post. Empty only when no other post shares a tag.
 */
export function relatedPosts(post: Post, all: Post[], max = 3): Post[] {
  const others = all.filter((p) => p.id !== post.id);
  if (post.data.related?.length) {
    return post.data.related
      .filter((slug, i, list) => list.indexOf(slug) === i)
      .map((slug) => others.find((p) => p.id === slug))
      .filter((p): p is Post => Boolean(p));
  }
  const tags = new Set(post.data.tags);
  return others
    .map((p) => ({ p, shared: p.data.tags.filter((t) => tags.has(t)).length }))
    .filter((x) => x.shared > 0)
    .sort((a, b) => b.shared - a.shared || byNewest(a.p, b.p))
    .slice(0, max)
    .map((x) => x.p);
}

/** C1: the neighbours by date. `previous` is the next-older post, `next` the next-newer; either is absent at the ends. */
export function neighbours(post: Post, all: Post[]): { previous?: Post; next?: Post } {
  const i = all.findIndex((p) => p.id === post.id);
  return { next: i > 0 ? all[i - 1] : undefined, previous: i >= 0 && i < all.length - 1 ? all[i + 1] : undefined };
}

/** C3: "N min read", from the words a reader sees (Markdown syntax, link targets and HTML tags removed), 200 a minute. */
export function readingTime(markdown: string): string {
  const text = markdown
    .replace(/```[^\n]*\n/g, '')               // fence lines (the code inside is read, so it counts)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // links and images: their text, not their target
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_`|~-]+/g, ' ');
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return `${Math.max(1, Math.round(words / 200))} min read`;
}

/** C4: every tag on a published post, with its posts (newest first), tags sorted by name. */
export function tagIndex(all: Post[]): { tag: string; posts: Post[] }[] {
  const map = new Map<string, Post[]>();
  for (const p of all) for (const t of p.data.tags) map.set(t, [...(map.get(t) || []), p]);
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([tag, posts]) => ({ tag, posts: posts.sort(byNewest) }));
}

/** C5: published posts grouped by year, newest year first. */
export function byYear(all: Post[]): { year: number; posts: Post[] }[] {
  const map = new Map<number, Post[]>();
  for (const p of all) map.set(p.data.date.getUTCFullYear(), [...(map.get(p.data.date.getUTCFullYear()) || []), p]);
  return [...map.entries()].sort(([a], [b]) => b - a).map(([year, posts]) => ({ year, posts: posts.sort(byNewest) }));
}

export const postPath = (p: Post) => `/posts/${p.id}/`;
export const tagPath = (tag: string) => `/tags/${tag}/`;
export const formatDate = (d: Date) => d.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
