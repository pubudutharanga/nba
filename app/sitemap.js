import { SITE, GUIDES, IMAGES, UPDATED } from "../lib/site";

export default function sitemap() {
  const pages = [["", [1, 2, 3, 4]], ["/guides", []], ["/compatibility", []], ["/about", []], ...GUIDES.map((g, i) => [`/guides/${g.slug}`, [i + 5]])];
  return pages.map(([p, ns]) => ({ url: SITE + p, lastModified: UPDATED, images: ns.map((n) => `${SITE}/images/${IMAGES[n - 1][0]}.jpg`) }));
}
