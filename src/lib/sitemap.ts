import { execFileSync } from "node:child_process";
import { SITE } from "./site";

export interface SitemapUrl {
  path: string;
  lastmod?: Date;
  /**
   * Root-relative paths of the images this page renders. Only <image:loc> is
   * emitted: Google deprecated <image:title>, <image:caption>, <image:license>
   * and <image:geo_location> in 2022 and ignores them, so alt text stays in the
   * markup where it is actually read.
   */
  images?: string[];
}

export interface SitemapFile {
  path: string;
  lastmod?: Date;
}

const xml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const absolute = (path: string) => new URL(path, SITE.url).href;
const date = (value: Date) => value.toISOString();

export function newest(dates: (Date | undefined)[]): Date | undefined {
  const known = dates.filter((value): value is Date => value !== undefined);
  return known.length
    ? new Date(Math.max(...known.map((value) => value.valueOf())))
    : undefined;
}

/**
 * When any of these files last changed: the date of the newest commit that touched
 * them. The server builds from a full clone, so this is the day the change went
 * live. CI's shallow clone gives every file its one commit's date, which only the
 * check build sees; with no git at all there is no date and no <lastmod>.
 */
export function committed(...paths: string[]): Date | undefined {
  try {
    const when = execFileSync("git", ["log", "-1", "--format=%cI", "--", ...paths], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return when ? new Date(when) : undefined;
  } catch {
    return undefined;
  }
}

export function sitemapResponse(entries: SitemapUrl[]): Response {
  const hasImage = entries.some((entry) => entry.images?.length);
  const urls = entries
    .map((entry) => {
      const images = (entry.images ?? [])
        .map(
          (image) =>
            `<image:image><image:loc>${xml(absolute(image))}</image:loc></image:image>`,
        )
        .join("");
      return `<url><loc>${xml(absolute(entry.path))}</loc>${entry.lastmod ? `<lastmod>${date(entry.lastmod)}</lastmod>` : ""}${images}</url>`;
    })
    .join("");

  return response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${hasImage ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"' : ""}>${urls}</urlset>`,
  );
}

export function sitemapIndexResponse(entries: SitemapFile[]): Response {
  const sitemaps = entries
    .map(
      (entry) =>
        `<sitemap><loc>${xml(absolute(entry.path))}</loc>${entry.lastmod ? `<lastmod>${date(entry.lastmod)}</lastmod>` : ""}</sitemap>`,
    )
    .join("");
  return response(
    `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemaps}</sitemapindex>`,
  );
}

function response(body: string): Response {
  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
