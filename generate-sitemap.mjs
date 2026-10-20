import { writeFile } from "node:fs/promises";

const siteUrl = process.argv[2] || process.env.SITE_URL;
if (!siteUrl) {
  console.error("Provide the deployed site URL as an argument or set SITE_URL.");
  process.exitCode = 1;
} else {
  let baseUrl;
  try {
    const url = new URL(siteUrl);
    if (!["http:", "https:"].includes(url.protocol)) throw new Error();
    if (url.search || url.hash || url.username || url.password) throw new Error();
    baseUrl = url.href.replace(/\/+$/, "");
  } catch {
    console.error("SITE_URL must be an absolute HTTP or HTTPS URL without credentials, query, or fragment.");
    process.exitCode = 1;
  }

  if (baseUrl) {
    const escapeXml = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${escapeXml(`${baseUrl}/`)}</loc></url>\n</urlset>\n`;
    const robots = `User-agent: *\nAllow: /\n\nSitemap: ${baseUrl}/sitemap.xml\n`;
    await Promise.all([
      writeFile(new URL("./sitemap.xml", import.meta.url), sitemap, "utf8"),
      writeFile(new URL("./robots.txt", import.meta.url), robots, "utf8"),
    ]);
    console.log(`Generated sitemap and robots.txt for ${baseUrl}`);
  }
}
