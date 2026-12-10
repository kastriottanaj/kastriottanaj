import { sitemapIndexResponse } from "../lib/sitemap";
import { blogUrls, newestOf, newsletterUrls, pageUrls } from "../lib/sitemap-urls";

export async function GET() {
  return sitemapIndexResponse([
    { path: "/sitemap-pages.xml", lastmod: newestOf(await pageUrls()) },
    { path: "/sitemap-blog.xml", lastmod: newestOf(await blogUrls()) },
    { path: "/sitemap-newsletter.xml", lastmod: newestOf(await newsletterUrls()) },
  ]);
}
