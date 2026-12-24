// Structured data and share metadata for the SEO capability (capabilities/experience/seo, FE-129 M2).
// Pure functions of the site config and a post, so the build output is deterministic and the seo gate can assert on it.
import { SITE } from '../config';

export const DEFAULT_IMAGE = '/og/default.png';
export const IMAGE_SIZE = { width: 1200, height: 630 };
const abs = (path: string) => new URL(path, SITE.url).href;

export interface PostMeta {
  title: string;
  excerpt: string;
  date: Date;
  tags: string[];
  url: string;
  image: string;
  /** The last substantive update (M4); dateModified falls back to the publish date. */
  updated?: Date;
  /** The page's breadcrumb trail (M4 C1), as shown on the page: name and site path, the last item the post itself. */
  breadcrumb?: Crumb[];
}

export interface Crumb { name: string; path: string }

export function organization() {
  return {
    '@type': 'Organization',
    '@id': abs('/#organization'),
    name: SITE.name,
    url: abs('/'),
    logo: { '@type': 'ImageObject', url: abs('/favicon.svg') },
    email: SITE.email,
  };
}

export function website() {
  return {
    '@type': 'WebSite',
    '@id': abs('/#website'),
    name: SITE.name,
    url: abs('/'),
    description: SITE.tagline,
    publisher: { '@id': abs('/#organization') },
  };
}

export function blogPosting(post: PostMeta) {
  return {
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    datePublished: post.date.toISOString(),
    dateModified: (post.updated ?? post.date).toISOString(),
    url: post.url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': post.url },
    image: abs(post.image),
    keywords: post.tags.join(', ') || undefined,
    author: { '@type': 'Person', name: SITE.author, url: abs('/about/') },
    publisher: { '@id': abs('/#organization'), '@type': 'Organization', name: SITE.name },
    isPartOf: { '@id': abs('/#website') },
  };
}

/** M4 C11: the breadcrumb trail as a BreadcrumbList, fed by the same trail the page shows (D-8). */
export function breadcrumbList(trail: Crumb[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: abs(c.path) })),
  };
}

/** The page's JSON-LD graph: the organisation and site on every page, plus the post and its breadcrumb on a post page,
 * plus any nodes a page adds (a directory project page adds SoftwareApplication and its BreadcrumbList, AW-DIR-001). */
export function graph(post?: PostMeta, nodes: object[] = []) {
  const extra = post ? [blogPosting(post), ...(post.breadcrumb?.length ? [breadcrumbList(post.breadcrumb)] : [])] : [];
  return { '@context': 'https://schema.org', '@graph': [organization(), website(), ...extra, ...nodes] };
}

/** AW-DIR-001: a watched project as SoftwareApplication, its page as the directory's. */
export function softwareApplication(tool: { name: string; url: string; what: string; category?: string; license?: string }, page: string) {
  return {
    '@type': 'SoftwareApplication',
    name: tool.name,
    url: tool.url,
    description: tool.what,
    applicationCategory: tool.category || 'DeveloperApplication',
    ...(tool.license ? { license: tool.license } : {}),
    mainEntityOfPage: { '@type': 'WebPage', '@id': abs(page) },
  };
}

export { abs };
