import { sitemapResponse } from "../lib/sitemap";
import { homeImage } from "../lib/home-images";

export function GET() {
  return sitemapResponse([
    { path: "/", images: [homeImage("kastriot-chess").src] },
    { path: "/projects/" },
    { path: "/about/" },
    { path: "/privacy/" },
    { path: "/terms/" },
    { path: "/imprint/" },
  ]);
}
