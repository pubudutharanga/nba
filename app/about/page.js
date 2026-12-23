import { PRIVACY_NOTICE, breadcrumbLd, pageOg, safeJson } from "../../lib/site";

export const metadata = {
  title: "About This Site",
  description: "About this unofficial NBA 2K27 browser play site: an independent fan site with free browser play, compatibility checks, setup guides and ad disclosures.",
  alternates: { canonical: "/about" },
  openGraph: pageOg("/about", 1),
};

export default function About() {
  const ld = { "@context": "https://schema.org", ...breadcrumbLd([["Home", "/"], ["About", "/about"]]) };
  return (
    <>
      <h1>About this site</h1>
      <p>This is an independent fan site for playing NBA 2K27 free in your web browser. It is not affiliated with 2K, Take-Two or the NBA.</p>
      <p>Use the compatibility checker to test your browser before launching, and follow the device guides for controller and speed tips.</p>
      <h2 id="privacy">Privacy, storage &amp; ad disclosure</h2>
      <p>{PRIVACY_NOTICE}</p>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(ld) }} />
    </>
  );
}
