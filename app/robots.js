import { SITE } from "../lib/site";
export default function robots() {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/game.mp4"] },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
