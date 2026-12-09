/** Single source of truth for site-wide copy, URLs and nav. */

export const SITE = {
  url: "https://kastriottanaj.com",
  name: "Kastriot Tanaj",
  title: "Kastriot Tanaj — SEO Specialist and Founder of Visifluent",
  description:
    "Notes on SEO, AI search and automation from Kastriot Tanaj, founder of Marketing Chains and of Visifluent, the SEO and AI visibility platform.",
  tagline: "Notes on SEO, AI search and automation, and the products I'm building.",
  jobTitle: "SEO Specialist & AI Automation Builder",
  /** Already published on /imprint/, /privacy/ and /terms/. */
  email: "kastriot@kastriottanaj.com",
  locality: "Pristina",
  country: "XK",
  countryName: "Kosovo",
  based: "Pristina, Kosovo — working remotely worldwide",
  phone: "+38348111611",
  phoneDisplay: "+383 48 111 611",
  /** Digits only, country code first — the format wa.me expects (+383 48 111 611). */
  whatsapp: "38348111611",
  whatsappGreeting: "Hi Kastriot — I came from kastriottanaj.com and I'd like to talk about a project.",
  whatsappUrl:
    "https://wa.me/38348111611?text=Hi%20Kastriot%20%E2%80%94%20I%20came%20from%20kastriottanaj.com%20and%20I%27d%20like%20to%20talk%20about%20a%20project.",
  linkedin: "https://www.linkedin.com/in/seo-kastriot-tanaj/",
  ogImage: "/assets/ai-seo.webp",
  /** Alt text for that card, for every page that does not bring its own. */
  ogImageAlt:
    "A laptop on a dark desk showing an organic traffic chart climbing, beside a notebook and a mug",
} as const;

/** The legal entity behind the site. The Delaware certificate of formation
    names Marketing Chains LLC; kastriottanaj.com is how it trades.

    `registeredOffice` is the registered agent's address, which exists to accept
    service of process. It is NOT a business address and must not be published
    as a contact address — a data subject writing there reaches a mail-handling
    company, not Kastriot. */
export const COMPANY = {
  legalName: "Marketing Chains LLC",
  entityType: "limited liability company",
  jurisdiction: "Delaware",
  country: "United States",
  registeredAgent: "Resident Agents Inc.",
  registeredOffice: "8 The Green STE R, Dover, DE 19901, United States",
} as const;

/** The company's site and the product it owns. The services, pricing, case
    studies and courses that used to live on this site are on the company's
    site now, so an address is changed here and nowhere else. */
export const VENTURES = {
  company: { name: COMPANY.legalName, href: "https://marketingchains.com" },
  visifluent: { name: "Visifluent", domain: "visifluent.com", href: "https://visifluent.com" },
} as const;

/** Where the "Services ↗" nav link and every "SEO services" link go. */
export const SERVICES_HREF = `${VENTURES.company.href}/services`;

/** The date shown on /privacy/ and /terms/, and repeated in llms-full.txt.
    Bump it whenever either page's substance changes. */
export const LEGAL_UPDATED = "23 September 2026";

/** Social profiles, in the order they're shown everywhere. The nav, the footer,
    /about/ and every schema.org `sameAs` read this one list, so a new channel
    is added here and nowhere else. `icon` is a sprite id from IconSprite. */
export const SOCIALS = [
  {
    label: "LinkedIn",
    handle: "/in/seo-kastriot-tanaj",
    href: SITE.linkedin,
    icon: "#i-linkedin",
  },
  {
    label: "YouTube",
    handle: "@Kastriot-Tanaj",
    href: "https://www.youtube.com/@Kastriot-Tanaj",
    icon: "#i-youtube",
  },
  {
    label: "Instagram",
    handle: "@kastriot.tanajj",
    href: "https://www.instagram.com/kastriot.tanajj/",
    icon: "#i-instagram",
  },
  {
    label: "Facebook",
    // A numeric profile URL rather than a vanity one — there is no handle to show.
    handle: "Kastriot Tanaj",
    href: "https://www.facebook.com/profile.php?id=61593745180902",
    icon: "#i-facebook",
  },
] as const;

/** The profile URLs alone — what schema.org's `sameAs` wants. */
export const SOCIAL_URLS = SOCIALS.map((s) => s.href);

/** Meta Pixel / Conversions API dataset. A public identifier: it ships in the
    HTML, and the Conversions API posts server events against the same ID. */
export const META_PIXEL_ID = "1616830733405682";

/** The Skool community. Every link to it opens its Skool page in a new tab,
    since it is another site, so the address is changed here and nowhere else. */
export const COMMUNITY = {
  /** The community's name, as it is titled on Skool. */
  name: "AI SEO - Marketing Hub",
  href: "https://www.skool.com/ai-seo-marketing-club-6607/about",
} as const;

/** Where every "Book a call" button goes: the nav, the homepage hero, the
    footer, /about/ and the 404. WhatsApp for now. When a scheduling page exists
    (Calendly, Cal.com…), change `href` and `via` here and every button follows.
    `via` finishes the buttons' accessible name, "Book a call on WhatsApp". */
export const BOOKING = {
  label: "Book a call",
  href: SITE.whatsappUrl,
  via: "WhatsApp",
} as const;

/** What I'm building, in the order the homepage and /about/ show it. The first
    entry is the featured one: it gets the wide card. Images live in
    public/assets/projects/, all at the same 1.9:1 so no card crops its picture:
    the two company cards are their own sites' share images, copied here because
    the CSP only allows images from this origin, and the community card is the
    Skool preview padded to that ratio with its own near-black edge. */
export const PROJECTS = [
  {
    name: VENTURES.visifluent.name,
    href: VENTURES.visifluent.href,
    domain: VENTURES.visifluent.domain,
    role: "Founder & lead developer",
    tagline: "Google rankings and 5 AI engines, tracked together.",
    summary:
      "An all-in-one SEO and AI visibility platform built to audit websites, track daily Google rankings, and monitor brand mentions across ChatGPT, Perplexity, Claude, and Gemini.",
    image: "/assets/projects/visifluent.webp",
    imageWidth: 960,
    imageHeight: 504,
    imageAlt: "Visifluent: audit, track and grow your search traffic",
  },
  {
    name: COMPANY.legalName,
    href: VENTURES.company.href,
    domain: "marketingchains.com",
    role: "Founder & managing member",
    tagline: undefined,
    summary:
      "My company: SEO services, website design and AI search visibility for businesses. Pricing and case studies are on its site.",
    image: "/assets/projects/marketing-chains.webp",
    imageWidth: 960,
    imageHeight: 504,
    imageAlt: "Marketing Chains LLC: SEO, websites and AI search visibility",
  },
  {
    name: COMMUNITY.name,
    href: COMMUNITY.href,
    domain: "skool.com",
    role: "Community on Skool",
    tagline: undefined,
    summary:
      "A practical community for marketers, freelancers and business owners learning SEO, WordPress and AI automation, with SEO at the center.",
    image: "/assets/projects/skool-community.webp",
    imageWidth: 580,
    imageHeight: 305,
    imageAlt:
      "The community on Skool: a classroom of SEO, WordPress and automation modules beside the latest member discussions.",
  },
] as const;

export interface NavItem {
  href: string;
  label: string;
  /** Leaves the site: opens in a new tab and carries an outward arrow. */
  external?: boolean;
}

export const NAV: readonly NavItem[] = [
  { href: "/blog/", label: "Blog" },
  { href: "/#projects", label: "Projects" },
  { href: "/about/", label: "About" },
  { href: SERVICES_HREF, label: "Services", external: true },
];

/** The contact form is gone from the site, but /api/lead still validates
    against this list, so it stays until that endpoint is retired. */
export const SERVICE_OPTIONS = [
  "SEO",
  "Digital Marketing",
  "AI Automation",
  "Web Development",
  "Not sure yet",
] as const;
