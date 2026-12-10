import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
// Astro 7 deprecates the `z` re-export from astro:content — it ships zod v4 here.
import { z } from "astro/zod";

const blog = defineCollection({
  loader: glob({ base: "./src/content/blog", pattern: "**/*.md" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    /**
     * SERP copy, for posts whose on-page title and lede read differently from
     * what should sell the click. `title` and `description` stay the H1, the
     * card copy and the RSS summary; these two override the meta tags alone.
     */
    metaTitle: z.string().optional(),
    metaDescription: z.string().optional(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    tags: z.array(z.string()).default([]),
    /**
     * Card art for /blog/, served from public/assets/blog/: the featured card,
     * and the picture beside each note. A post without one shows its homepage
     * photograph (`home.image`) there instead, and one with neither a plain box.
     */
    image: z.string().optional(),
    /** Required alongside `image`: the pictures carry meaning, not decoration. */
    imageAlt: z.string().optional(),
    /**
     * Topic cluster this post belongs to, e.g. "seo-bootcamp". A grouping key
     * only: posts in one cluster fill each other's "Keep reading" links.
     */
    cluster: z.string().optional(),
    /**
     * Sibling posts to link, most relevant first, by slug. Editorial order —
     * the rest of the cluster fills in behind them. A slug that matches no
     * post fails the build; one that matches an unpublished post is skipped
     * until it ships, so a cluster can be scaffolded before it is written.
     */
    related: z.array(z.string()).default([]),
    /**
     * How the post looks under "Latest articles" on the homepage. Only `image`
     * reaches further: /blog/ shows it for a post without card art. Everything
     * is optional: a new post appears there on its own, newest first, under its
     * own title, last tag and picture.
     */
    home: z
      .object({
        /** Holds the large spot for this post, however many newer ones follow. */
        featured: z.boolean().default(false),
        /** Leaves the post out of the section. */
        hide: z.boolean().default(false),
        /** A shorter headline. The post keeps its own. */
        title: z.string().optional(),
        /** The red label. Without one it is the post's last tag. */
        category: z.string().optional(),
        /** A photograph from src/assets/home/, by name and without the extension
            (see scripts/build-home-images.mjs). Without one it is `image`. */
        image: z.string().optional(),
        /** Required alongside it, as `imageAlt` is alongside `image`. */
        imageAlt: z.string().optional(),
      })
      .refine((home) => !home.image || home.imageAlt, "home.image needs a home.imageAlt")
      .prefault({}),
    draft: z.boolean().default(false),
  }),
});

const newsletter = defineCollection({
  loader: glob({ base: "./src/content/newsletter", pattern: "**/*.md" }),
  schema: z.object({
    /** The subject line. Written for an inbox, so it can differ from the title. */
    subject: z.string(),
    /** Heading on the web version of the issue. */
    title: z.string(),
    /** The grey line an inbox shows after the subject. Keep it under ~90 chars. */
    preheader: z.string().default(""),
    /** Meta description for the archived web version. */
    description: z.string(),
    pubDate: z.coerce.date(),
    /** Drafts build no page and no email artifact, so they cannot be sent. */
    draft: z.boolean().default(false),
  }),
});

export const collections = { blog, newsletter };
