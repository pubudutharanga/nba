export const SITE = "https://nba2k27.vercel.app";
export const SITE_NAME = "NBA 2K27 Browser Play";
export const SITE_TITLE = "Play NBA 2K27 Free in Your Browser (Unofficial)";
export const SITE_DESCRIPTION = "Play NBA 2K27 free in your web browser with no purchase or subscription. Check browser compatibility and follow guides for Chromebook, Mac, phone and PC.";
// Point PLAY_URL to "/play" (app/play/page.js) or replace with your external game backend URL.
export const PLAY_URL = "/play";
export const PRIVACY_NOTICE = "This site is supported by third-party advertising (including popunder and social bar scripts) loaded after interaction or a short delay. Ad partners may set cookies or read standard browser signals. To improve usability and performance, this site uses browser storage (Cache API / IndexedDB) to cache media after you click Play Now and sessionStorage to cap popunder frequency to once every 30 minutes per tab session.";
export const UPDATED = "2026-12-23";
export const STEPS = [
  ["Check your browser", "Run the quick compatibility check to confirm WebRTC, H.264 video and full screen support."],
  ["Connect a controller", "Plug in or pair a Bluetooth controller before starting for the smoothest gameplay."],
  ["Play free", "Click Play Now to launch NBA 2K27 directly in your web browser."],
];
export const FAQS = [
  ["Can I play NBA 2K27 in a browser?", "Yes. Click Play Now to launch NBA 2K27 directly in your web browser on supported devices."],
  ["Is it free?", "Yes, playing here is free. No purchase or subscription required."],
  ["What internet speed do I need?", "At least 15 Mbps for 720p at 60 FPS or 25 Mbps for 1080p at 60 FPS, with latency under 80 ms."],
  ["Do I need a controller?", "It is strongly recommended, especially on phones and tablets."],
];
const check = "Run our compatibility check to confirm your browser is ready.";
const play = "Click Play Now to launch NBA 2K27 free in your browser.";
const g = (slug, title, description, steps) => ({ slug, title, description, steps });
export const GUIDES = [
  g("chromebook", "Play NBA 2K27 on a Chromebook", "Play NBA 2K27 free on a Chromebook in Chrome. Update ChromeOS, check your browser and internet speed, connect a controller and start playing.", ["Update ChromeOS and open Chrome.", check, "Plug in or pair a controller, then switch to full screen.", play]),
  g("mac", "Play NBA 2K27 on Mac in Your Browser", "Play NBA 2K27 free on a Mac without Windows in Safari or Chrome. Setup steps, internet speed tips and lag fixes.", ["Use an up-to-date Safari or Chrome.", check, "Close background downloads and video calls to reduce lag.", play]),
  g("iphone-ipad", "Play NBA 2K27 on iPhone and iPad", "Play NBA 2K27 free on an iPhone or iPad in Safari. Pair a Bluetooth controller, add the site to your Home Screen and start playing.", ["Pair a Bluetooth controller.", "Open this site in Safari, tap Share, then Add to Home Screen.", "Launch from the Home Screen icon and tap Play Now."]),
  g("android", "Play NBA 2K27 on Android", "Play NBA 2K27 free on an Android phone or tablet in Chrome. Pair a controller, connect to 5 GHz Wi-Fi and start playing.", ["Pair a controller and join 5 GHz Wi-Fi.", "Open the latest version of Chrome.", check, play]),
  g("low-end-pc", "Play NBA 2K27 on a Low-End Windows PC", "No gaming PC? Play NBA 2K27 free on an older Windows laptop in Chrome, Edge or Firefox. Setup steps and tips for smooth play.", ["Update Chrome, Edge or Firefox.", check, "Use Ethernet if possible and close heavy background tabs.", play]),
  g("controller-setup", "NBA 2K27 Browser Controller Setup", "Set up an Xbox or PlayStation controller for NBA 2K27 in your browser. Connect by USB or Bluetooth, verify detection and start playing.", ["Connect the controller by USB or Bluetooth before you launch the game.", "Press a button, then run our compatibility check to confirm it is detected.", play]),
];
// [file, width, height, alt] in photo slot order
export const IMAGES = [
 [
  "nba-2k27-cover-art",
  1366,
  768,
  "NBA 2K27 cover art with a neon 2K27 logo and a player in a white jersey"
 ],
 [
  "nba-2k27-key-art",
  1280,
  720,
  "NBA 2K27 red key art with three basketball players"
 ],
 [
  "nba-2k27-philadelphia-screenshot",
  1600,
  900,
  "NBA 2K27 screenshot of a Philadelphia player in a packed arena"
 ],
 [
  "nba-2k27-spurs-arena-screenshot",
  1600,
  900,
  "NBA 2K27 screenshot of a Spurs player under arena lights"
 ],
 [
  "nba-2k27-pistons-screenshot",
  1600,
  900,
  "NBA 2K27 screenshot of a Pistons player with a basketball"
 ],
 [
  "nba-2k27-dallas-screenshot",
  1600,
  900,
  "NBA 2K27 screenshot of a Dallas player in a blue jersey"
 ],
 [
  "nba-2k27-las-vegas-screenshot",
  1600,
  900,
  "NBA 2K27 screenshot of a Las Vegas WNBA player in a black jersey"
 ],
 [
  "nba-2k27-indiana-screenshot",
  1600,
  900,
  "NBA 2K27 screenshot of an Indiana WNBA player near the hoop"
 ],
 [
  "nba-2k27-vice-city-art",
  1600,
  675,
  "NBA 2K27 Vice City Edition art with a Heat player dribbling"
 ],
 [
  "nba-2k27-spurs-dribble-screenshot",
  1600,
  900,
  "NBA 2K27 screenshot of a Spurs player dribbling the ball"
 ]
];
export const ogImage = (n) => {
  const [file, width, height, alt] = IMAGES[n - 1];
  return { url: `/images/${file}.jpg`, width, height, alt };
};
export const pageOg = (url, n = 1, type = "website") => ({
  type,
  locale: "en_US",
  siteName: SITE_NAME,
  url,
  images: [ogImage(n)],
});
export const breadcrumbLd = (trail) => ({
  "@type": "BreadcrumbList",
  itemListElement: trail.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + path })),
});
export const safeJson = (data) => JSON.stringify(data).replace(/</g, "\\u003c");
