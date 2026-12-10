/* Kastriot Tanaj — site behaviour.
   Cookie consent and the analytics behind it, the mobile nav, the newsletter
   form, and the Meta Pixel conversion events. Everything here is optional — the
   site is fully usable with this file blocked. */
(() => {
  "use strict";

  /* ── Meta Pixel events ─────────────────────────────────────────────────── */
  /* Safe to call unconditionally: with PUBLIC_META_PIXEL_ID unset the component
     renders nothing and fbq is undefined. Consent is the pixel's own business —
     before the visitor accepts, fbevents.js has not been fetched, so these land
     in the stub's queue and go nowhere unless they later accept. */
  const track = (event, params, options) => {
    if (typeof window.fbq !== "function") return;
    if (options) window.fbq("track", event, params, options);
    else window.fbq("track", event, params);
  };

  /* ── Google Analytics ──────────────────────────────────────────────────── */
  /* Not a byte is requested from Google until the visitor accepts, which is what
     /privacy/ promises. Rejecting later stops it on the page they are on, and the
     next page never loads it. */
  const GA_ID = "G-9Q01WMYX5J";

  const setAnalytics = (granted) => {
    // gtag.js looks at this flag before every hit, so a visitor who changes their
    // mind is not even sent off with a last one.
    window[`ga-disable-${GA_ID}`] = !granted;

    const value = granted ? "granted" : "denied";
    const consent = {
      ad_storage: value,
      ad_user_data: value,
      ad_personalization: value,
      analytics_storage: value,
      functionality_storage: value,
      personalization_storage: value,
    };

    if (typeof window.gtag === "function") {
      window.gtag("consent", "update", consent);
      return;
    }
    if (!granted) return;

    window.dataLayer = window.dataLayer || [];
    // gtag.js wants the arguments object itself, so no arrow function here.
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
    window.gtag("consent", "default", { ...consent, security_storage: "granted" });
    window.gtag("js", new Date());
    window.gtag("config", GA_ID);

    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
    document.head.append(script);
  };

  /* ── Cookie consent ────────────────────────────────────────────────────── */
  const consentPanel = document.querySelector("[data-cookie-consent]");
  const consentSettings = document.querySelector("[data-cookie-settings]");

  if (consentPanel) {
    const acceptButton = consentPanel.querySelector("[data-cookie-accept]");
    const rejectButton = consentPanel.querySelector("[data-cookie-reject]");

    const readChoice = () => {
      try {
        return localStorage.getItem("cookie-consent");
      } catch (_) {
        return null;
      }
    };

    const saveChoice = (choice) => {
      try {
        localStorage.setItem("cookie-consent", choice);
      } catch (_) {}
    };

    const updateConsent = (granted) => {
      setAnalytics(granted);

      /* Accepting is what fetches fbevents.js in the first place — until then
         only the queueing stub exists (MetaPixel.astro). The loader guards
         itself, so re-accepting from the settings link costs nothing. */
      if (granted) window.__loadMetaPixel?.();

      /* Still worth sending: 'revoke' matters to a visitor who accepted, got
         the pixel loaded, and has now changed their mind. Before any load it
         just queues, and a queue that never flushes harms nothing. */
      if (typeof window.fbq === "function") {
        window.fbq("consent", granted ? "grant" : "revoke");
      }
    };

    const closePanel = () => {
      consentPanel.hidden = true;
    };

    const choose = (choice) => {
      saveChoice(choice);
      updateConsent(choice === "accepted");
      closePanel();
    };

    acceptButton?.addEventListener("click", () => choose("accepted"));
    rejectButton?.addEventListener("click", () => choose("rejected"));
    consentSettings?.addEventListener("click", () => {
      consentPanel.hidden = false;
      acceptButton?.focus();
    });

    /* The pixel's stub reads this choice for itself (MetaPixel.astro). */
    const choice = readChoice();
    if (choice === "accepted") setAnalytics(true);
    if (!choice) consentPanel.hidden = false;
  }

  /* ── Mobile navigation ─────────────────────────────────────────────────── */
  /* Every page has the same header (Masthead.astro). Its button is the one that
     controls #nav-menu. */
  const toggle = document.querySelector('[aria-controls="nav-menu"]');
  const menu = document.getElementById("nav-menu");

  if (toggle && menu) {
    const isOpen = () => toggle.getAttribute("aria-expanded") === "true";
    const setMenu = (open) => {
      menu.dataset.open = String(open);
      toggle.setAttribute("aria-expanded", String(open));
    };

    toggle.addEventListener("click", () => {
      setMenu(!isOpen());
    });

    // Tapping a link closes the panel; Escape does too.
    menu.addEventListener("click", (e) => {
      if (e.target.closest("a")) setMenu(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && isOpen()) {
        setMenu(false);
        toggle.focus();
      }
    });

    // A window wide enough to hide the button shows the links anyway, so clear the
    // toggled state. The header's media query decides where that is.
    window.addEventListener("resize", () => {
      if (isOpen() && !toggle.offsetWidth) setMenu(false);
    });

    // The panel lies over the page instead of pushing it down, so moving on to
    // anything else puts it away.
    if (menu.hasAttribute("data-overlay")) {
      const leave = (e) => {
        if (isOpen() && !menu.contains(e.target) && !toggle.contains(e.target)) setMenu(false);
      };
      document.addEventListener("pointerdown", leave);
      document.addEventListener("focusin", leave);
    }
  }

  /* ── Newsletter subscribe ──────────────────────────────────────────────── */
  /* The same form can appear more than once on a page (the opening of
     /newsletter/, plus the band at its foot), so everything here is per-form. */
  const SUBSCRIBE_MESSAGES = {
    email: "That email doesn't look right.",
    rate_limited: "That's a few tries in a row. Give it ten minutes and try again.",
    captcha: "The spam check didn't pass. Reload the page and try once more.",
    mail: "I couldn't send the confirmation email just then. Try again in a minute.",
    link: "That link has expired. Drop your email in again and I'll send a fresh one.",
    server: "Something broke on my side. Try again in a minute.",
  };

  /* Turnstile earns its token in the background, and unless it wants a click it
     does so out of sight, so a quick visitor can reach the button first. Wait for
     it rather than post a form the server is bound to refuse. The wait is over
     when the token is in, when the script turns out to be blocked, or after 30
     seconds: from there the server's answer is the right one to show. */
  const spamCheck = (form) =>
    new Promise((resolve) => {
      if (!form.querySelector(".cf-turnstile")) return resolve();
      const deadline = Date.now() + 30_000;
      const look = () => {
        const token = form.elements["cf-turnstile-response"]?.value;
        const blocked = document.readyState === "complete" && !window.turnstile;
        if (token || blocked || Date.now() > deadline) resolve();
        else setTimeout(look, 150);
      };
      look();
    });

  const newsletterForms = document.querySelectorAll("[data-newsletter-form]");

  newsletterForms.forEach((form) => {
    const section = form.closest(".newsletter");
    const status = section?.querySelector("[data-newsletter-status]");
    if (!status) return;

    const statusTitle = status.querySelector(".newsletter__status-title");
    const statusBody = status.querySelector(".newsletter__status-body");
    const emailField = form.elements.email;
    const errorSlot = form.querySelector('[data-error-for="email"]');

    // Validation moves here now that we know this file runs.
    form.setAttribute("novalidate", "");

    const showStatus = (title, body, isError) => {
      status.classList.toggle("newsletter__status--error", Boolean(isError));
      if (statusTitle) statusTitle.textContent = title;
      if (statusBody) statusBody.textContent = body || "";
      status.hidden = false;
    };

    const showFieldError = (message) => {
      emailField.setAttribute("aria-invalid", "true");
      if (!errorSlot) return;
      // The slot is given its id in the markup, so it is unique per form.
      emailField.setAttribute("aria-describedby", errorSlot.id);
      errorSlot.textContent = message;
      errorSlot.hidden = false;
    };

    const clearFieldError = () => {
      emailField.removeAttribute("aria-invalid");
      emailField.removeAttribute("aria-describedby");
      if (!errorSlot) return;
      errorSlot.hidden = true;
      errorSlot.textContent = "";
    };

    form.addEventListener("input", () => {
      if (emailField.getAttribute("aria-invalid") === "true") clearFieldError();
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearFieldError();
      status.hidden = true;

      const email = emailField.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        showFieldError(SUBSCRIBE_MESSAGES.email);
        emailField.focus();
        return;
      }

      const button = form.querySelector('button[type="submit"]');
      // The nodes rather than the text: the button has an arrow in it.
      const label = [...button.childNodes];
      button.disabled = true;
      button.textContent = "Sending…";

      try {
        await spamCheck(form);
        const response = await fetch(form.action, {
          method: "POST",
          headers: { Accept: "application/json" },
          body: new FormData(form),
        });
        const result = await response.json().catch(() => ({}));

        if (!response.ok || !result.ok) {
          throw Object.assign(new Error("subscribe failed"), { code: result.error });
        }

        // Nothing is subscribed yet — the confirmation click is what counts, so
        // the wording has to send them to their inbox rather than celebrate.
        form.hidden = true;
        showStatus(
          "Check your inbox.",
          "I've sent you a short email — click the link inside and you're on the list."
        );

        // Double opt-in, so this is the request rather than the confirmed
        // subscriber — the confirm route is a separate page load.
        track("CompleteRegistration", { content_name: "Newsletter" });
      } catch (error) {
        button.disabled = false;
        button.replaceChildren(...label);
        // A token is good for one try, so the next one needs a new one.
        const widget = form.querySelector(".cf-turnstile");
        if (widget) window.turnstile?.reset(widget);

        const code = error.code;
        if (code === "email") {
          showFieldError(SUBSCRIBE_MESSAGES.email);
          emailField.focus();
          return;
        }

        showStatus("That didn't go through.", SUBSCRIBE_MESSAGES[code] || SUBSCRIBE_MESSAGES.server, true);
      }
    });
  });

  /* A no-JS post that failed comes back as /newsletter/?error=… — surface it
     next to the form rather than leaving the visitor to guess. */
  if (newsletterForms.length) {
    const failure = new URLSearchParams(location.search).get("error");
    if (failure) {
      const first = newsletterForms[0].closest(".newsletter");
      const status = first?.querySelector("[data-newsletter-status]");
      if (status) {
        status.classList.add("newsletter__status--error");
        const title = status.querySelector(".newsletter__status-title");
        const body = status.querySelector(".newsletter__status-body");
        if (title) title.textContent = "That didn't go through.";
        if (body) body.textContent = SUBSCRIBE_MESSAGES[failure] || SUBSCRIBE_MESSAGES.server;
        status.hidden = false;
      }
    }
  }

  /* ── Outbound contact taps ─────────────────────────────────────────────── */
  /* WhatsApp, a booking page, phone and email all hand the visitor to another
     app or site, so the click is the only signal this side ever gets. Delegated
     from the document because these links appear in the footer, on /about/, the
     404 and the legal pages, and inside post bodies. A "Book a call" button that
     points at WhatsApp counts as WhatsApp; once it points at a scheduling page it
     counts as Booking. */
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const link = target?.closest("a[href]");
    const href = link?.getAttribute("href") || "";

    let channel = null;
    if (href.includes("wa.me")) channel = "WhatsApp";
    else if (link?.hasAttribute("data-booking")) channel = "Booking";
    else if (href.startsWith("tel:")) channel = "Phone";
    else if (href.startsWith("mailto:")) channel = "Email";

    if (channel) track("Contact", { content_name: channel });
  });
})();
