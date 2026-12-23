import Checker from "./Checker";
import { breadcrumbLd, pageOg, safeJson } from "../../lib/site";

export const metadata = {
  title: "Browser Compatibility Check",
  description: "Check if your browser can play NBA 2K27 free: test WebRTC, H.264 video, controller support, full screen and screen size before clicking Play Now.",
  alternates: { canonical: "/compatibility" },
  openGraph: pageOg("/compatibility", 1),
};

export default function Page() {
  const ld = { "@context": "https://schema.org", ...breadcrumbLd([["Home", "/"], ["Compatibility", "/compatibility"]]) };
  return (
    <>
      <h1>Can your browser play NBA 2K27?</h1>
      <p>This checks browser features only. It does not test your internet speed or guarantee support on every device.</p>
      <Checker />
      <h2>Check your speed</h2>
      <p>Run a speed test such as <a href="https://fast.com">fast.com</a>. Aim for 25 Mbps or more for 1080p.</p>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(ld) }} />
    </>
  );
}
