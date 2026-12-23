import Link from "next/link";
import { GUIDES, breadcrumbLd, pageOg, safeJson } from "../../lib/site";

export const metadata = {
  title: "Device Setup Guides",
  description: "Step-by-step guides to play NBA 2K27 free in your browser on Chromebook, Mac, iPhone, iPad, Android and older Windows PCs.",
  alternates: { canonical: "/guides" },
  openGraph: pageOg("/guides", 1),
};

export default function Guides() {
  const ld = { "@context": "https://schema.org", ...breadcrumbLd([["Home", "/"], ["Guides", "/guides"]]) };
  return (
    <>
      <h1>Browser play guides</h1>
      {GUIDES.map((g) => <section className="row" key={g.slug}><h2><Link href={`/guides/${g.slug}`}>{g.title}</Link></h2><p>{g.description}</p></section>)}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(ld) }} />
    </>
  );
}
