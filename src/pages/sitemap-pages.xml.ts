import { sitemapResponse } from "../lib/sitemap";
import { pageUrls } from "../lib/sitemap-urls";

export async function GET() {
  return sitemapResponse(await pageUrls());
}
