/**
 * Pages retired when the services moved to marketingchains.com.
 *
 * kastriottanaj.com is a personal site now: the blog, /about/, the projects
 * and a "Book a call" button. The services, pricing, case studies and courses
 * live on the company's own site, so every URL that used to carry them is sent
 * to the closest page there rather than left to 404.
 *
 * src/pages/[...retired].astro builds one redirect stub per entry. Astro's
 * `redirects` config emits nothing into dist/client, and Caddy serves that
 * directory straight from disk, so the redirect has to be a real file — the
 * same reason public/blog/aeo-geo-ai-seo-is-just-seo/ exists. An instant meta
 * refresh is read by Google as a permanent redirect.
 *
 * Keys are paths on this site with the trailing slash the site uses; values are
 * absolute URLs. The three case studies marketingchains.com does not carry yet
 * (Faralda, Gerti Foods, STS Bau) go to its case-study index — point them at
 * their own pages there once they exist.
 */
const MC = "https://marketingchains.com";

export const RETIRED: Readonly<Record<string, string>> = {
  "/services/": `${MC}/services`,
  "/services/seo/": `${MC}/seo-services`,
  "/services/web-development/": `${MC}/website-design`,
  "/services/digital-marketing/": `${MC}/services`,
  "/services/ai-automation/": `${MC}/services`,
  "/pricing/": `${MC}/pricing`,
  "/process/": `${MC}/services`,
  "/contact/": `${MC}/contact`,

  "/use-cases/": `${MC}/case-studies`,
  "/use-cases/albanien-shop/": `${MC}/case-studies/albanien-shop`,
  "/use-cases/at-bau/": `${MC}/case-studies/at-bau`,
  "/use-cases/real-estate/": `${MC}/case-studies/as-real-estate`,
  // Each slug shipped briefly before the page took the client's name.
  "/use-cases/ecommerce/": `${MC}/case-studies/albanien-shop`,
  "/use-cases/construction/": `${MC}/case-studies/at-bau`,

  "/work/": `${MC}/case-studies`,
  "/work/faralda-crane-hotel/": `${MC}/case-studies`,
  "/work/gerti-foods/": `${MC}/case-studies`,
  "/work/sts-company/": `${MC}/case-studies`,

  // The bootcamps became the SEO and WordPress courses in the Skool community,
  // which the company sells and describes on its training page.
  "/bootcamps/": `${MC}/training`,
  "/bootcamps/seo-bootcamp/": `${MC}/training`,
  "/bootcamps/wordpress-bootcamp/": `${MC}/training`,
};
