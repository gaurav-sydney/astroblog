// M4 C10: inline images in posts are optional and never break a page. A Markdown image pointing at a site path
// (/images/...) whose file is not in public/ renders as a labelled, brand-styled placeholder instead of a broken image
// (and the content gate's link check stays green). Images on other hosts are left alone. No dependency: it walks the
// HTML tree that Astro's Markdown pipeline hands to rehype plugins.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PUBLIC = fileURLToPath(new URL('../../public/', import.meta.url));

export default function rehypeImageFallback() {
  return (tree) => walk(tree);
}

function walk(node) {
  if (!node.children) return;
  node.children = node.children.map((child) => {
    if (child.type === 'element' && child.tagName === 'img') {
      const src = String(child.properties?.src || '');
      if (src.startsWith('/') && !src.startsWith('//') && !existsSync(PUBLIC + decodeURIComponent(src.split(/[?#]/)[0]).slice(1))) {
        return placeholder(String(child.properties?.alt || ''));
      }
      return child;
    }
    walk(child);
    return child;
  });
}

function placeholder(alt) {
  const label = alt ? `Image not available: ${alt}` : 'Image not available';
  return {
    type: 'element', tagName: 'span',
    properties: { className: ['img-missing'], role: 'img', ariaLabel: label, dataImageMissing: '' },
    children: [{ type: 'text', value: label }],
  };
}
