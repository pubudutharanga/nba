# NBA 2K27 Browser Guide (unofficial)
Run: `npm install && npm run dev`
1. Images are in public/images; their alt text is in lib/site.js.
2. Import the repo in Vercel with project name `nba2k27`.
3. Add the site in Bing Webmaster Tools, set the `BING_VERIFICATION` env var to the msvalidate.01 code, redeploy, submit `/sitemap.xml`. Google Search Console verification is built into `app/layout.js` (override with the `GOOGLE_VERIFICATION` env var).
4. Run `npm run indexnow` after each deploy that changes pages.
