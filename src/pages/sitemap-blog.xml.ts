import { sitemapResponse } from "../lib/sitemap";
import { blogUrls } from "../lib/sitemap-urls";

export async function GET() {
  return sitemapResponse(await blogUrls());
}
