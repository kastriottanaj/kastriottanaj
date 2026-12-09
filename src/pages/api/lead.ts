import type { APIRoute } from "astro";

/* The contact form went on 9 December 2026, and this answers whatever still
   posts to its address. Nothing is read, stored or sent on.

   DELETE THIS FILE once the release that added it is live. It exists only
   because a deploy runs the deploy.sh that is already on the server: that one
   still checks the site's health by posting here, and anything but a 400 would
   make it roll the release back. The new deploy.sh asks /api/subscribe. */
export const prerender = false;

export const ALL: APIRoute = () =>
  new Response(JSON.stringify({ ok: false, error: "form_removed" }), {
    status: 400,
    headers: { "Content-Type": "application/json" },
  });
