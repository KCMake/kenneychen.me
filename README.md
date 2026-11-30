# kenneychen.me

Kenney Chen's personal site: Home, Experience, Projects and Photos.

Design after dundeezhang.com by Dundee Zhang. Written from scratch from the build spec; no code was copied from the original.

## Run

```bash
npm install
npm run dev      # http://localhost:3000 (the signature check page is at /dev/signature)
npm run build    # static prerender of every route
npm start        # serve the production build
npm test         # unit tests: ASCII renderer math, signature data, pen-stroke coverage
```

Stack: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4 (preflight only), `motion`, `matter-js`, `lucide-react`. Fonts come from `next/font/google`, so builds need internet access.

## Deploy (Vercel)

Live at **https://kenneychen.me** (Vercel project `kenneychen-me`, Hobby plan, from `KCMake/kenneychen.me`). Every push to `main` deploys automatically; other branches get preview URLs.

- DNS at Namecheap: `A @ 216.198.79.1` and `CNAME www 2f18f051863babba.vercel-dns-017.com.`
- `www.kenneychen.me` redirects (308) to `kenneychen.me`, which is the canonical URL used by the sitemap, robots.txt and social tags.
- Fallback URL: https://kenneychen-me.vercel.app

## Editing content

| What | Where |
| --- | --- |
| Name, bio, links, hero caption | `src/content/site.ts` |
| Experience | `src/data/experiences.ts` |
| Projects | `src/data/works.json` |
| Photos | images in `public/images/photography/`, entries in `src/data/photography.json` |
| Web badges | images in `public/badges/`, entries in `src/data/badges.json` (the first one is yours) |

### Swapping the hero image

1. Export the image at 480 px wide as `src/assets/home-banner-preview.webp` (WebP, quality about 80). The banner is always ASCII art, and this file is its pixel source.
2. Update `site.hero.caption` (a place and year for a photo, a title for artwork) and `site.hero.asciiLabel`.
3. If the subject sits higher or lower than the middle, change `site.hero.focalY` (it sets the ASCII crop; 0.45 now).
4. `site.hero.blackIsEmpty`: `true` for artwork on a solid black background (the black draws no characters and the light theme switches to "ink" mode, where bright parts are dense and colors are darkened to read on the page); `false` for an ordinary photo.
5. Check both themes, then retake the social card (below).

### Replacing the signature

1. Put a scan at `src/assets/signature-source.png`: black pen on white (or black on transparent), at least 1400 px wide if you can.
2. `python3 scripts/trace-signature.py scripts/.cache/signature-trace.json --branches`, then open `scripts/.cache/signature-branches.png` and `signature-letters.png`. Adjust `LETTER_SEEDS` in the script until every letter has its own tint, and rerun.
3. `npm run signature` (trace + build), then `python3 scripts/suggest-strokes.py`.
4. Check `/dev/signature` in `npm run dev` (no gray left after each letter's strokes) and run `npm test`.
5. `npm run badge` to rebuild your 88 × 31 badge from the new signature.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run signature` | `trace-signature.py` + `build-signature.ts`: writes `src/data/signature-animation.json` and `public/images/signature.svg` |
| `python3 scripts/suggest-strokes.py` | Drafts the intro's pen strokes (`src/data/signature-strokes.ts`) from the traced letters |
| `npm run badge` | Rebuilds `public/badges/kenneychen.gif` from the signature SVG |
| `npm run favicons` | Rebuilds the "K" favicon set (Anonymous Pro) |
| `python3 scripts/make-og-card.py` | Retakes `public/og-card.jpg` from a running `npm start` (needs `pip install playwright`) |

Python scripts need `numpy scipy scikit-image pillow fonttools` (`pip install …`). Fonts are downloaded from the google/fonts repository into `scripts/.cache/` on first run.

## Placeholders still in use

- `site.description`: draft
- `site.social`: no X account
- `site.webring`: none, so the webring slot stays empty
- Experience: no websites found for Osho Sushi & Hibachi, Hong Kong City, BuildForge, PEP Georgia, ACBA or VEX 1961Z, so those rows have no "Visit site" link (add an `href` to show one). South Forsyth TSA and FIRST LEGO League mentoring are left out because they have no dates.
- Projects: AgriNexus 2.0, ITrade and Portify have no public repo or live link.
- Photos: four generated placeholder images
- Friends' badges: none yet, so both "+" toggles are hidden
- `public/robots.txt`: allows everything; the original's AI-crawler block is included but commented out for you to decide

## Changes requested after the build

- The banner is always ASCII art (no photo toggle).
- The hero is a generated render of two koi in a yin-yang (Higgsfield, Nano Banana Pro, 2752 × 1536; the full-size original stays in your Higgsfield library). Its black backdrop is left empty in the ASCII art, so the koi float on the page in both themes (`site.hero.blackIsEmpty`).
- Your own badge in the footer is the signature drawn inline in the text color, with no tile, so it blends into either theme. `public/badges/kenneychen.gif` is still the 88 × 31 badge for other sites to use.

## Reference

`reference/live-layout.json` holds the live site's layout, measured on Nov 28, 2026 at 1440, 1024, 768 and 375 px (top of page and scrolled) with `reference/measure.js`. The browser used to capture it could not save screenshot files, so drop PNG screenshots into `reference/` yourself if you want them; they are git-ignored.

## Notes and differences from the spec

- **Masthead width N (section 4).** "Kenney Chen.me" measures 5.42 em in EB Garamond with the masthead's letter-spacing. The spec's 6.1 for "Dundee Zhang.com" is the measured 6.03 rounded up, so the same headroom gives `--masthead-em-width: 5.5`. Re-measure if the domain suffix changes.
- **Footer height.** The live site writes `--site-footer-height` in whole pixels; this build does the same.
- **Theme icon before hydration.** The button renders both icons and CSS shows the right one until React takes over, so dark-theme loads don't spin the moon into a sun.
- **Friends' badges.** Section 3 says the placeholder is an empty list, the data-file notes say three fakes. This build ships the empty list. With no "+" button the desktop footer is 1 px shorter than the original until friends' badges are added.
- **Icons.** `lucide-react` is pinned to 0.577 because version 1 removed the GitHub icon.
- **Route styles load with the shell.** Prefetching a route otherwise preloads its stylesheet and Chrome warns that it went unused (the live site logs these warnings).
- **Experience rows' accessible names** include the years ("Company, Years, Role") so they match the visible text.
- **Signature tracing (section 7).** The signature is one connected stroke and letters overlap horizontally, so x-ranges can't split it. The script skeletonizes the ink, cuts it into branches at junctions, assigns branches to letters with seed points (`LETTER_SEEDS`), and gives every ink pixel to its nearest branch's letter. Small scans are upscaled (3× here) before tracing.
- **Pen strokes** are drafted by `scripts/suggest-strokes.py` (16 strokes, writing time 1.05 s) instead of by hand. A unit test checks the spec's pass condition: every letter's ink is fully uncovered by its strokes.
- **Overlay baseline.** Browsers snap the text baseline to whole pixels, so the spec's baseline formula can be up to 1 px off at fractional font sizes. The overlay reads the real baseline from a zero-size inline-block probe instead. The overlay sits within one device pixel of the text at every tested width and scroll position (the last pixel is the platform's text snapping).
- **Hover handwriting width.** Handwriting is scaled to the printed letter's height as specified, but never wider than 2× the printed letter. Without the cap, letters that carry a long connecting stroke or the signature's tail (the final n) turn into thick bars several letters wide.
- **Intro writing** runs all strokes from one timeline with the spec's per-stroke timings, so no frames are lost between strokes (2.74 s in total).
- **EB Garamond kerning** is zero for every pair in "Kenney Chen", so the per-letter buttons (which can't kern across each other) match the traced layout exactly.
