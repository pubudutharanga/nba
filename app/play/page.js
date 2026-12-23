import Link from "next/link";
import PlayExperience from "../../components/PlayExperience";
import { breadcrumbLd, pageOg, safeJson } from "../../lib/site";

export const metadata = {
  title: "Play NBA 2K27 Free",
  description: "Launch NBA 2K27 free in your web browser on Chromebook, Mac, iPhone, iPad, Android or Windows PC. Check browser readiness and click Play Now.",
  alternates: { canonical: "/play" },
  openGraph: pageOg("/play", 1),
  // Keep noindex on /play; remove this and add "/play" to app/sitemap.js only if you want it indexed.
  robots: { index: false, follow: true },
};

export default function Play() {
  const ld = { "@context": "https://schema.org", ...breadcrumbLd([["Home", "/"], ["Play", "/play"]]) };
  return (
    <>
      <h1>Play NBA 2K27</h1>
      <p>Click Play Now to launch NBA 2K27 fullscreen in your browser. Press Esc (or use your browser’s Back button on mobile) to exit early.</p>
      <p>
        <PlayExperience className="play" isPlayPage />
      </p>
      <p>
        <Link href="/compatibility">Check my browser</Link>, browse <Link href="/guides">device setup guides</Link>, or go <Link href="/">back to home</Link>.
      </p>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(ld) }} />
    </>
  );
}
