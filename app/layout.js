import "./globals.css";
import Link from "next/link";
import { Barlow, Barlow_Condensed } from "next/font/google";
import AdScripts from "../components/AdScripts";
import { SITE, SITE_NAME, SITE_TITLE, SITE_DESCRIPTION, ogImage } from "../lib/site";

const body = Barlow({ subsets: ["latin"], weight: ["400", "600"], variable: "--body", display: "swap", preload: true });
const head = Barlow_Condensed({ subsets: ["latin"], weight: ["700"], variable: "--head", display: "swap", preload: true });

export const viewport = {
  themeColor: "#0f1b2d",
  colorScheme: "dark",
};

export const metadata = {
  metadataBase: new URL(SITE),
  title: { default: SITE_TITLE, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
  openGraph: { type: "website", locale: "en_US", siteName: SITE_NAME, images: [ogImage(1)] },
  twitter: { card: "summary_large_image" },
  verification: {
    google: process.env.GOOGLE_VERIFICATION || "-V0RKnDbdKZRh-fAsPHmz3mZXuzZtEjYbXh0m-s5NOk",
    ...(process.env.BING_VERIFICATION && { other: { "msvalidate.01": process.env.BING_VERIFICATION } }),
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en-US" className={`${body.variable} ${head.variable}`}>
      <head><meta httpEquiv="content-language" content="en-us" /></head>
      <body>
        <header>
          <Link href="/" className="brand">
            <img src="/logo.svg" alt="" width="32" height="32" className="logo" />
            <span>{SITE_NAME}</span>
          </Link>
          <nav><Link href="/guides">Guides</Link><Link href="/compatibility">Compatibility</Link><Link href="/about">About</Link></nav>
        </header>
        <main>{children}</main>
        <footer>Unofficial fan site. Not affiliated with or endorsed by 2K, Take-Two or the NBA. NBA 2K27 is a trademark of its owner. Game artwork and screenshots belong to 2K and their respective owners. Supported by third-party ads; see <Link href="/about#privacy">privacy &amp; ad disclosure</Link>.</footer>
        <AdScripts />
      </body>
    </html>
  );
}
