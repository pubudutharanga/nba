// Tells Bing about your pages. Run after deploying: npm run indexnow
const host = "nba2k27.vercel.app", key = "e34cf9beb19607ad8d6d0497cc6c8557";
const xml = await (await fetch(`https://${host}/sitemap.xml`)).text();
const urlList = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
const r = await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify({ host, key, keyLocation: `https://${host}/${key}.txt`, urlList }) });
console.log(r.status, urlList.length, "URLs");
