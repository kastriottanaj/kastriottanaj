import type { APIContext } from "astro";
import { getCollection } from "astro:content";
import { SITE, COMPANY, COMMUNITY, VENTURES, LEGAL_UPDATED } from "../lib/site";
import { ENQUIRY_MONTHS, UNCONFIRMED_DAYS } from "../lib/retention-periods.mjs";

/**
 * The full text of the site's content pages, as one markdown file — the
 * companion to llms.txt (see llmstxt.org). llms.txt is a map; this is the
 * territory. A model that can read this does not have to fetch and strip
 * every page to find the sentence it wants to cite.
 *
 * Each entry leads with its canonical URL so a citation has somewhere to
 * point. Bodies are the source markdown, verbatim: the whole point of the
 * file is to hand a model the writing exactly as published.
 */
export async function GET(context: APIContext) {
  const site = (context.site ?? new URL(SITE.url)).origin;

  const posts = (await getCollection("blog", ({ data }) => !data.draft)).sort(
    (a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf()
  );

  const iso = (d: Date) => d.toISOString().slice(0, 10);

  /**
   * One entry. Title is the page's own H1 — this file reproduces pages, so a
   * heading here should match the heading a reader sees there.
   */
  const entry = (opts: {
    title: string;
    url: string;
    meta: string[];
    lede?: string;
    body?: string;
  }) => {
    const head = [`# ${opts.title}`, "", `Source: ${site}${opts.url}`, ...opts.meta];
    // HTML comments are notes to whoever edits the file — where the real page
    // lives, what is and is not read from frontmatter. A browser never shows
    // them; this file must not either.
    const body = (opts.body ?? "").replace(/<!--[\s\S]*?-->/g, "").trim();
    const lede = opts.lede?.trim();
    const parts = [head.join("\n")];
    // A post whose description *is* its first paragraph would print it twice.
    if (lede && !body.startsWith(lede)) parts.push(lede);
    if (body) parts.push(body);
    return parts.join("\n\n");
  };

  const divider = "\n\n---\n\n";

  const body = `# ${SITE.name} — full text

> ${SITE.description}

${SITE.jobTitle}, based in ${SITE.based}.

This file is the full text of every blog post on ${site}, newest first, followed by the legal pages. The services, pricing, case studies and courses are on ${VENTURES.company.href}. The site map with one line per page is at ${site}/llms.txt. Each entry below opens with its canonical URL.
${divider}${[
    ...posts.map((p) =>
      entry({
        title: p.data.title,
        url: `/blog/${p.id}/`,
        meta: [
          "Type: Blog post",
          `Published: ${iso(p.data.pubDate)}`,
          ...(p.data.updatedDate ? [`Updated: ${iso(p.data.updatedDate)}`] : []),
          ...(p.data.tags.length ? [`Tags: ${p.data.tags.join(", ")}`] : []),
        ],
        lede: p.data.description,
        body: p.body,
      })
    ),
    // Unlike everything above, these three are not content-collection markdown —
    // the prose lives in src/pages/privacy.astro, terms.astro and imprint.astro
    // as JSX, so there is no `body` to read. These summaries are therefore
    // maintained by hand: change any of the pages and change the matching entry
    // here. Entity details and the date come from src/lib/site.ts, so those
    // cannot drift.
    entry({
      title: "Privacy Policy",
      url: "/privacy/",
      meta: ["Type: Legal", `Last updated: ${LEGAL_UPDATED}`],
      lede: "What this site collects, why it collects it, who else sees it, and what you can ask us to do about it.",
      body: `## Who is responsible

${COMPANY.legalName}, a ${COMPANY.jurisdiction} ${COMPANY.entityType} trading as ${SITE.name} at kastriottanaj.com, is the data controller. ${SITE.name} runs it from ${SITE.locality}, ${SITE.countryName}, and the servers are in Germany. Contact: kastriot@kastriottanaj.com or ${SITE.phoneDisplay}. Registered office: ${COMPANY.registeredOffice}, c/o ${COMPANY.registeredAgent} — post there reaches the registered agent rather than us, so email is faster.

## When you contact us

By email, phone or WhatsApp; the "Book a call" buttons open a WhatsApp chat. We receive what is sent and the address, number or profile it comes from. Emails are kept in a mailbox hosted by Hostinger. WhatsApp belongs to Meta and runs under its own terms and privacy policy, and receives nothing from the site until a link is opened. Lawful basis: steps taken at your request before a possible contract, and otherwise a legitimate interest in replying.

## The old contact form

The site had a contact form until 9 December 2026. Enquiries sent through it may still be held: name, email, the service selected and the message, with IP address, user-agent and referrer, in a database on our own server and as a copy in the mailbox. With advertising consent, an enquiry was also reported to Meta's Conversions API when it was sent, with name and email hashed first and IP address, user-agent and Meta's cookies sent as they were. Lawful basis: following up on the request, with the technical fields recorded for security and abuse prevention as a legitimate interest.

## The newsletter

Stores the email address, the page subscribed from, IP address, user-agent and timestamps. Double opt-in — nothing is sent to an address that has not confirmed itself. The email address, the page subscribed from and the IP address are also passed to MailerLite, which delivers the emails; that can happen before confirmation, because MailerLite may send the confirmation link. Lawful basis: consent, withdrawable at any time, and every email carries a working unsubscribe link.

## Analytics and advertising cookies

Nothing is loaded from Google or Meta until you press Accept in the cookie banner. Without that, the browser contacts neither of them and no analytics or advertising cookie is set. Accepting switches on Google Analytics 4 and the Meta Pixel, which also reports newsletter sign-ups and opened email, phone or WhatsApp links. Lawful basis: consent, which can be changed at any time through the Cookie settings link in the footer.

## Spam protection and server logs

The newsletter form carries a hidden field real people never fill in, and sign-ups are rate-limited per IP address. Pages with that form load Cloudflare Turnstile, which tells people from bots: Cloudflare receives the IP address and browser details when such a page opens, and checks a token on sign-up. The web server keeps standard access logs — IP, timestamp, URL, referrer, user-agent — which roll over automatically. Lawful basis: legitimate interest in keeping the site usable and free of abuse.

## What this site does not do

Fonts are served from this domain, so visiting a page sends no request to Google Fonts. Personal data is neither sold nor bought. There is no automated decision-making and no profiling producing legal effects.

## Who else processes the data

Hetzner hosts the server and database in Germany. MailerLite delivers the newsletter from Lithuania, with EU-only sub-processors. Hostinger hosts the mailbox and relays the emails the site sends. Google (Analytics), Meta (Pixel, and WhatsApp for those who write there) and Cloudflare (Turnstile) are in the United States. The server and the newsletter platform are in the EU, so the database and the subscriber list are held inside it; the analytics, advertising and bot-check transfers rest on the Standard Contractual Clauses in each provider's published processing terms. The site sends nothing to Google or Meta without consent. Article 28 agreements are in force with Hetzner, MailerLite and Hostinger.

## How long it is kept

Messages sent to us: 24 months after the last contact, then deleted. Enquiries from the old contact form: deleted from our database ${ENQUIRY_MONTHS} months after they were sent, while the copy in the mailbox is kept as long as any other message. Newsletter subscribers: until they unsubscribe, after which the address is kept marked as unsubscribed so it is not mailed again, unless deletion is requested. Sign-ups that were never confirmed: deleted ${UNCONFIRMED_DAYS} days after the last confirmation email, with MailerLite erasing its copy within another 30 days. Database backups: kept on our own server for about a month, so what is deleted is gone from them by then too. Server access logs roll over on a short cycle and are not archived. Analytics and advertising data sit under Google's and Meta's own retention settings.

## Your rights

Access, rectification, erasure, restriction, objection and portability, plus withdrawal of consent at any time — through the footer link for cookies, through any unsubscribe link for the newsletter — without affecting what was lawful beforehand. Requests to kastriot@kastriottanaj.com are answered within one month. Complaints can go to a data protection supervisory authority, in the EU the one where you live or work.`,
    }),
    entry({
      title: "Terms & Conditions",
      url: "/terms/",
      meta: ["Type: Legal", `Last updated: ${LEGAL_UPDATED}`],
      lede: "The terms you accept by using this site, and where a separate agreement takes over instead.",
      body: `## Who these terms are with

${COMPANY.legalName}, a ${COMPANY.jurisdiction} ${COMPANY.entityType} trading as ${SITE.name} at kastriottanaj.com. Formal legal notices may be served on the registered agent, ${COMPANY.registeredAgent}, ${COMPANY.registeredOffice}; anything that is not formal service should go to kastriot@kastriottanaj.com, which reaches a person.

## The site is information, not an offer

This is a personal site: articles, projects and ways to get in touch. The articles are general information, not advice on a particular situation, and nothing on the site is a binding offer. Services and prices are on ${VENTURES.company.href}. Paid work begins only once a scope is agreed in writing, and where that agreement and these terms disagree, the agreement wins.

## Client results

The client results shown on the site happened for those clients, in their markets, with their budgets and constraints. They are evidence of past work, not a forecast. Search and advertising results depend on factors outside our control, and no rankings, traffic or revenue are guaranteed.

## Using the site

You agree not to submit false information or another person's details, attempt to break, overload or gain unauthorised access to the site or its server, scrape it in ways that degrade it for others, or use the newsletter form or our contact details to send unsolicited commercial messages. The newsletter form is rate-limited and protected against automated abuse, and access that breaches these terms may be blocked.

## Intellectual property

Text, design, code, images and video are ours or used with permission, and are protected by copyright. Client names and logos belong to their owners and appear with agreement. Reading, linking and short quotation with attribution are fine; republishing substantial parts is not. Rights in work produced under a client engagement are governed by that engagement.

## Newsletter, services, courses, the community and ${VENTURES.visifluent.name}

Subscribing is free and confirmed by email first, with a working unsubscribe link in every issue. The site links to what ${COMPANY.legalName} sells, but none of it is bought here: the services, the training and courses, the ${COMMUNITY.name} community on Skool and ${VENTURES.visifluent.name} are covered by the terms at ${VENTURES.company.href}/terms. Skool's own terms and privacy policy also apply to an account there.

## Links, availability and liability

Our own sites, ${VENTURES.company.href} and ${VENTURES.visifluent.href}, have their own terms and privacy policies. Other linked sites are not under our control and we are not responsible for their content or data handling. The site is provided as it is, with no promise that it will be uninterrupted or error-free. To the extent the law allows, we are not liable for indirect or consequential loss, lost profit, lost revenue or lost data. Nothing limits liability for death or personal injury caused by negligence, for fraud, or for anything else that cannot lawfully be limited. Liability for paid work is governed by the written agreement.

## Governing law

The laws of the State of ${COMPANY.jurisdiction}, ${COMPANY.country}, with the courts of ${COMPANY.jurisdiction} having jurisdiction. Consumers in the EU or the UK keep the mandatory protections of the country they live in whatever this page says, and may be able to bring proceedings in their own local courts.

## Privacy

How the site handles personal data is set out in the Privacy Policy at ${site}/privacy/, which forms part of these terms.`,
    }),
    entry({
      title: "Imprint",
      url: "/imprint/",
      // No date: the imprint changes when COMPANY does, not on its own schedule.
      meta: ["Type: Legal"],
      lede: "Who operates this site, and how to reach them.",
      body: `## Who operates this site

${COMPANY.legalName}, a ${COMPANY.jurisdiction} ${COMPANY.entityType} trading as ${SITE.name} at kastriottanaj.com. ${SITE.name} is its founder and managing member. Commercial services, courses, and SaaS products are operated and billed through ${COMPANY.legalName} (${COMPANY.jurisdiction}, USA): the services described on the company's own site, the training and courses sold through the ${COMMUNITY.name} community on Skool, and ${VENTURES.visifluent.name} (${VENTURES.visifluent.domain}), the platform the company owns. The company's own site is ${VENTURES.company.href}.

## Contact

kastriot@kastriottanaj.com, ${SITE.phoneDisplay}. Based in ${SITE.based}.

## Registered office

${COMPANY.registeredAgent}, ${COMPANY.registeredOffice}. Formal legal notices may be served on the registered agent at that address; email is much the faster route for anything else.

## Legal pages

Terms & Conditions at ${site}/terms/ and Privacy Policy at ${site}/privacy/.`,
    }),
  ].join(divider)}
`;

  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
