import type { APIContext } from "astro";
import { getCollection } from "astro:content";
import { BOOKING, COMPANY, PROJECTS, SERVICES_HREF, SITE, SOCIALS, VENTURES } from "../lib/site";

/** A plain-text map of the site for language models — see llmstxt.org. */
export async function GET(context: APIContext) {
  const site = (context.site ?? new URL(SITE.url)).origin;

  const posts = (await getCollection("blog", ({ data }) => !data.draft)).sort(
    (a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf()
  );

  const list = (items: { url: string; name: string; note: string }[]) =>
    items.map((i) => `- [${i.name}](${site}${i.url}): ${i.note}`).join("\n");

  const body = `# ${SITE.name}

> ${SITE.description}

${SITE.jobTitle}, based in ${SITE.based}.

Founder of ${COMPANY.legalName} and of ${PROJECTS[0].name}. This is a personal site: the blog, the projects and a way to book a call. The services, pricing, case studies and courses that used to be here are on ${VENTURES.company.href} now.

The full text of every post is at ${site}/llms-full.txt.

## Start here

${list([
  { url: "/", name: "Home", note: SITE.tagline },
  {
    url: "/projects/",
    name: "Projects",
    note: "What I'm building: a product, a company and a community, with what each one does.",
  },
  {
    url: "/about/",
    name: "About",
    note: "Who I am, what I'm building, results from client work, and where to follow along.",
  },
])}

## Projects

${PROJECTS.map((p) => `- [${p.name}](${p.href}): ${p.role}. ${p.summary}`).join("\n")}

## Writing

${list([
  {
    url: "/blog/",
    name: "Blog",
    note: "Field-tested ideas for business owners and marketers who want more search visibility and less manual work.",
  },
  {
    url: "/newsletter/",
    name: "Newsletter",
    note: "Short, practical emails on SEO, digital marketing and AI automation — no fixed schedule, one-click unsubscribe.",
  },
  ...posts.map((p) => ({
    url: `/blog/${p.id}/`,
    // metaTitle is the label written for a discovery surface; the on-page
    // title can be a hook that reads strangely as a bare link name.
    name: p.data.metaTitle ?? p.data.title,
    note: p.data.description,
  })),
])}

## Contact

- [${BOOKING.label}](${BOOKING.href}): A call with ${SITE.name}, booked on ${BOOKING.via}.
- [Email](mailto:${SITE.email}): ${SITE.email}
- [SEO services](${SERVICES_HREF}): Services, pricing and case studies, at ${COMPANY.legalName}.
${SOCIALS.map((social) => `- [${social.label}](${social.href})`).join("\n")}

## Legal

- [Privacy Policy](${site}/privacy/): What the site collects, why, which processors see it, how long it is kept, and the rights you have over it.
- [Terms & Conditions](${site}/terms/): The terms for using the site, and how they relate to paid work, courses and the newsletter.
- [Imprint](${site}/imprint/): Who operates the site — ${COMPANY.legalName}, a ${COMPANY.jurisdiction} ${COMPANY.entityType} — with its contact details and registered agent.
`;

  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
