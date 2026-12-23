import Link from "next/link";
import Photo from "../components/Photo";
import PlayExperience from "../components/PlayExperience";
import { SITE, SITE_NAME, SITE_DESCRIPTION, STEPS, FAQS, GUIDES, pageOg, safeJson } from "../lib/site";

export const metadata = { alternates: { canonical: "/" }, openGraph: pageOg("/", 1) };

export default function Home() {
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: SITE_NAME,
        url: SITE,
        logo: { "@type": "ImageObject", url: `${SITE}/icon-512.png`, width: 512, height: 512 },
      },
      { "@type": "WebSite", name: SITE_NAME, url: SITE, description: SITE_DESCRIPTION, inLanguage: "en-US" },
      { "@type": "FAQPage", mainEntity: FAQS.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    ],
  };
  return (
    <>
      <h1>Play NBA 2K27 free in your browser</h1>
      <p>Play free on a Chromebook, Mac, phone or basic PC. This is an unofficial fan site.</p>
      <PlayExperience className="play" />
      <p><Link href="/compatibility">Check that your browser is ready</Link></p>
      <Photo n={1} first />
      <h2>Start in three steps</h2>
      {STEPS.map(([t, d], i) => (
        <section key={t}><h3>{i + 1}. {t}</h3><p>{d}</p><Photo n={i + 2} /></section>
      ))}
      <h2>Guides for your device</h2>
      <ul>{GUIDES.map((g) => <li key={g.slug}><Link href={`/guides/${g.slug}`}>{g.title}</Link></li>)}</ul>
      <h2>Common questions</h2>
      {FAQS.map(([q, a]) => <section className="row" key={q}><h3>{q}</h3><p>{a}</p></section>)}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(ld) }} />
    </>
  );
}
