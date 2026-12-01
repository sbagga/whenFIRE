# whenFIRE.fyi — Launch & Viral Sharing Action Items (`todos.md`)

This document tracks the active registrations, DNS/hosting configurations, and social media accounts required to make **whenFIRE.fyi** and all of its viral shareable links live in production.

---

## 1. Domain & Hosting Registration
- [ ] **Register Domain `whenFIRE.fyi`**
  - Check availability and register `whenfire.fyi` via **Cloudflare Registrar**, **Porkbun**, or **Namecheap**.
  - Enable DNSSEC and auto-renew.
- [ ] **Deploy Production Frontend**
  - Connect repository to **Vercel**, **Cloudflare Pages**, or **Netlify**.
  - Set build command: `npm run build` and output directory: `dist`.
  - Bind custom domain `whenfire.fyi` and `www.whenfire.fyi` with automatic HTTPS/SSL certificates.
- [ ] **Configure SPA & Share URL Routing**
  - Add `vercel.json` or `_redirects` (`/* /index.html 200`) so shared URLs with query parameters (`https://whenfire.fyi/?share=...`) resolve cleanly.

---

## 2. Social Media Accounts & Handle Registration (Make Profile Links Alive)
Register the official brand handles so footer links, `@mentions` in shared posts, and bio links resolve to live pages:

- [ ] **Twitter / X (`@whenFIREfyi`)**
  - Register account at `https://x.com/signup` with handle **`@whenFIREfyi`**.
  - Upload `public/logo-whenfire.svg` (or PNG export) as profile avatar and `public/og-whenfire.svg` as header banner.
  - Set bio: *"Free forever multi-profile FIRE & FatFIRE drawdown simulator. Find the exact age your assets outlast your lifestyle. 🔥"*
  - Set website link to `https://whenfire.fyi`.
  - Update `SOCIAL_LINKS.twitterProfile` in `src/components/ViralShareModal.tsx` once live.
- [ ] **Instagram (`@whenfire.fyi`)**
  - Register creator/business account at `https://www.instagram.com/` with handle **`@whenfire.fyi`**.
  - Set bio link to `https://whenfire.fyi`.
  - Post 3 initial sample FIRE Scorecard carousels generated from the **whenFIRE.fyi Share Studio** (Frugal vs. Mod vs. FatFIRE).
- [ ] **Facebook Page (`facebook.com/whenFIREfyi`)**
  - Create a public page at `https://www.facebook.com/pages/create` named **whenFIRE.fyi**.
  - Claim vanity URL `https://www.facebook.com/whenFIREfyi`.
  - Configure "Use App" button pointing to `https://whenfire.fyi`.
- [ ] **Reddit Community & Account (`u/whenFIREfyi` / `r/whenFIRE`)**
  - Register `u/whenFIREfyi` to share interactive calculators on `r/fatFIRE`, `r/chubbyfire`, `r/financialindependence`, and `r/leanfire`.
- [ ] **LinkedIn Page (`linkedin.com/company/whenfire-fyi`)**
  - Create company page for **whenFIRE.fyi** so LinkedIn shares auto-tag the page.

---

## 3. OpenGraph, Twitter Cards & Viral Link Previews
To ensure links shared on Twitter/X, Facebook, iMessage, WhatsApp, Discord, Slack, and LinkedIn render a rich preview card:

- [ ] **Convert `public/og-whenfire.svg` to `public/og-whenfire.png` (1200×630 px)**
  - Social crawlers (`Twitterbot`, `facebookexternalhit`, `Slackbot`) require a raster `.png` or `.jpg` at `https://whenfire.fyi/og-whenfire.png`.
- [ ] **Verify Meta Tags in `index.html`**
  - `og:title`: `"whenFIRE.fyi — Free Forever FIRE & FatFIRE Drawdown Simulator"`
  - `og:description`: `"Compare Lean, Moderate & FatFIRE expenditure profiles, sequential asset withdrawals, and find your exact FIRE age."`
  - `og:image`: `"https://whenfire.fyi/og-whenfire.png"`
  - `og:url`: `"https://whenfire.fyi"`
  - `twitter:card`: `"summary_large_image"`
  - `twitter:site`: `"@whenFIREfyi"`
- [ ] **Validate Social Card Previews After Deployment**
  - Test URL on **Facebook Sharing Debugger**: `https://developers.facebook.com/tools/debug/`
  - Test URL on **X / Twitter Card Validator** & **LinkedIn Post Inspector**: `https://www.linkedin.com/post-inspector/`
  - Test URL on **opengraph.xyz**: `https://www.opengraph.xyz/`

---

## 4. Viral Loop & Growth Mechanics Checklist
- [ ] **Dynamic Edge OG Image Generation (Optional Phase 2)**
  - Add a Vercel Edge Function (`/api/og?frugal=38&mod=41&ultra=46&swr=3.75`) using `@vercel/og` so every shared `?share=...` link dynamically renders the sharer's custom FIRE ages right inside the Twitter/Facebook link preview image.
- [ ] **Privacy-Preserving Viral Analytics**
  - Connect **Plausible** or **Cloudflare Web Analytics** to track:
    - `share_modal_opened`
    - `share_clicked_twitter`, `share_clicked_facebook`, `share_clicked_instagram`, `share_clicked_reddit`, `share_clicked_whatsapp`
    - `scorecard_png_downloaded` & `scorecard_copied_to_clipboard`
    - Referral conversions from incoming `?share=...` links.
- [ ] **Product Hunt & Community Launch**
  - Prepare Product Hunt launch assets ("whenFIRE.fyi — Free forever visual FatFIRE & retirement drawdown planner").
  - Share launch thread on `r/fatFIRE` and `r/financialindependence`.
