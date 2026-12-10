import { getCollection, type CollectionEntry } from "astro:content";
import { homeImage } from "./home-images";
import { PROJECTS } from "./site";
import { committed, newest, type SitemapUrl } from "./sitemap";

/*
 * What each sitemap lists. They live here rather than in the sitemap routes so that
 * sitemap-index.xml can date every file by its newest entry.
 *
 * A page's <lastmod> is the last commit to the files its words and pictures come from,
 * or the newest post or issue it lists when that is later. Base.astro and the
 * stylesheets are left out on purpose: a restyle alone does not change what a page
 * says. Posts and issues keep the dates written in their front matter.
 *
 * Each page lists the photograph it opens with (all three on /projects/). The paths
 * are written out by hand, so check-sitemap.mjs fails the build if one stops being
 * built or stops appearing on its page.
 */

const posts = () => getCollection("blog", ({ data }) => !data.draft);
const issues = () => getCollection("newsletter", ({ data }) => !data.draft);
const postDate = (post: CollectionEntry<"blog">) => post.data.updatedDate ?? post.data.pubDate;

export async function pageUrls(): Promise<SitemapUrl[]> {
  // The homepage lists the latest posts, so a new one is a change to it.
  const latestPost = newest((await posts()).map(postDate));
  return [
    {
      path: "/",
      lastmod: newest([committed("src/pages/index.astro", "src/components/HomeStory.astro"), latestPost]),
      images: [homeImage("kastriot-chess").src],
    },
    {
      path: "/projects/",
      lastmod: committed("src/pages/projects.astro", "src/components/ProjectRow.astro", "src/lib/site.ts"),
      images: PROJECTS.map((project) => project.image),
    },
    {
      path: "/about/",
      lastmod: committed("src/pages/about.astro", "src/lib/site.ts"),
      images: ["/assets/about/kastriot-about-hero.webp"],
    },
    { path: "/privacy/", lastmod: committed("src/pages/privacy.astro") },
    { path: "/terms/", lastmod: committed("src/pages/terms.astro") },
    { path: "/imprint/", lastmod: committed("src/pages/imprint.astro") },
  ];
}

export async function blogUrls(): Promise<SitemapUrl[]> {
  const entries = (await posts()).map((post) => ({ path: `/blog/${post.id}/`, lastmod: postDate(post) }));
  return [
    {
      path: "/blog/",
      lastmod: newest([committed("src/pages/blog/index.astro"), ...entries.map((entry) => entry.lastmod)]),
      images: ["/assets/blog/kastriot-tanaj-blog.webp"],
    },
    ...entries,
  ];
}

export async function newsletterUrls(): Promise<SitemapUrl[]> {
  const entries = (await issues()).map((issue) => ({
    path: `/newsletter/archive/${issue.id}/`,
    lastmod: issue.data.pubDate,
  }));
  return [
    {
      path: "/newsletter/",
      lastmod: newest([committed("src/pages/newsletter/index.astro"), ...entries.map((entry) => entry.lastmod)]),
      images: ["/assets/newsletter/kastriot-tanaj-newsletter.webp"],
    },
    ...entries,
  ];
}

/** A sitemap file's own <lastmod> in the index: its newest entry. */
export const newestOf = (urls: SitemapUrl[]) => newest(urls.map((url) => url.lastmod));
