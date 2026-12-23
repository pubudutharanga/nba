import Link from "next/link";
import Photo from "../../../components/Photo";
import { GUIDES, PLAY_URL, SITE, SITE_NAME, UPDATED, breadcrumbLd, ogImage, pageOg, safeJson } from "../../../lib/site";

export const dynamicParams = false;
export const generateStaticParams = () => GUIDES.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const i = GUIDES.findIndex((x) => x.slug === slug);
  const g = GUIDES[i];
  return {
    title: g.title,
    description: g.description,
    alternates: { canonical: `/guides/${slug}` },
    openGraph: {
      ...pageOg(`/guides/${slug}`, i + 5, "article"),
      publishedTime: UPDATED,
      modifiedTime: UPDATED,
    },
  };
}

export default async function Guide({ params }) {
  const { slug } = await params;
  const i = GUIDES.findIndex((x) => x.slug === slug);
  const g = GUIDES[i];
  const img = ogImage(i + 5);
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbLd([["Home", "/"], ["Guides", "/guides"], [g.title, `/guides/${slug}`]]),
      {
        "@type": "TechArticle",
        headline: g.title,
        description: g.description,
        image: { "@type": "ImageObject", url: SITE + img.url, width: img.width, height: img.height },
        datePublished: UPDATED,
        dateModified: UPDATED,
        inLanguage: "en-US",
        mainEntityOfPage: `${SITE}/guides/${slug}`,
        author: { "@type": "Organization", name: SITE_NAME, url: SITE },
        publisher: {
          "@type": "Organization",
          name: SITE_NAME,
          url: SITE,
          logo: { "@type": "ImageObject", url: `${SITE}/icon-512.png`, width: 512, height: 512 },
        },
      },
    ],
  };
  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(ld) }} />
      <h1>{g.title}</h1>
      <p>{g.description}</p>
      <Photo n={i + 5} first />
      <ol>{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      <p>You need at least 15 Mbps for 720p or 25 Mbps for 1080p at 60 FPS.</p>
      <Link className="play" href={PLAY_URL}>Play Now</Link>
      <p><Link href="/compatibility">Run the compatibility check</Link> or see <Link href="/guides">all guides</Link>.</p>
    </article>
  );
}
