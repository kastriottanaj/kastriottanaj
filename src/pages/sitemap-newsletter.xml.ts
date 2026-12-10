import { sitemapResponse } from "../lib/sitemap";
import { newsletterUrls } from "../lib/sitemap-urls";

export async function GET() {
  return sitemapResponse(await newsletterUrls());
}
