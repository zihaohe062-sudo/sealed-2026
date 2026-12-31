<div align="center">

# Sealed 2026

### Some years deserve more than a chat bubble.

Turn the year-end letter your AI wrote — or the one you've been meaning to write — into a letterpress-style A4 keepsake you can print, share, and keep.

[**Open the studio →**](https://sealed2026.deed.page/) &nbsp;·&nbsp; [Read a sample](https://sealed2026.deed.page/#/read?sample=1&lang=en) &nbsp;·&nbsp; [Open books](https://sealed2026.deed.page/#/mission) &nbsp;·&nbsp; [GitHub](https://github.com/zihaohe062-sudo/sealed-2026) &nbsp;·&nbsp; [Pages mirror](https://zihaohe062-sudo.github.io/sealed-2026/)

<sub>Free to make · $9 to keep and print · No sign-up · Nothing uploaded · EN / 简体 / 繁體</sub>

</div>

![Sealed 2026 — home](docs/screenshots/home.jpg)

---

## The short version

December 2026: a lot of people asked ChatGPT, Claude, Doubao or Gemini to write their year-end letter. The good ones were specific, funny, a little bruised. They made people cry in the group chat — then the tab closed, and something that felt like a keepsake went back to being a message.

**Sealed gives those words a place to live.** Paste the letter your AI wrote (or answer seven questions, or start from a blank page), choose paper, a wax seal, a monogram and a photo, and get a real A4 letter. Share it as a private link that opens like a sealed envelope, or unlock watermark-free print files.

It is a **typesetter, not a chatbot**: no model runs in the page. Your words and photos never leave your browser; a shared letter is compressed into the link itself. No accounts, no database, no uploads.

> **Built in one night** by an AI agent and a very tired human, on a public $1,000-by-morning experiment. The ledger is live at [/mission](https://sealed2026.deed.page/#/mission).
>
> [**Read the full overnight build log →**](docs/STORY.md)

---

## What's inside

| | |
|---|---|
| ![Studio](docs/screenshots/studio.jpg) | ![Envelope](docs/screenshots/envelope.jpg) |
| **A real A4 studio.** Paste a letter, answer seven questions, or write freely. Five papers, four wax seals, an optional photo, monogram, date and text size. Automatic pagination. | **A link that opens like a letter.** The recipient sees a sealed envelope, breaks the wax, and reads. The whole letter travels in the URL fragment — no server copy. |
| ![Letter](docs/screenshots/letter.jpg) | ![Share card](docs/screenshots/share-card-zh.png) |
| **Made for paper.** A4 PDF and high-resolution PNG, with a print-ready layout, C6 envelope template and a 2027 card. | **Share cards.** 1080 × 1080 and 1080 × 1920 cards, generated in the browser from your quote, paper and seal. |

### Features

- **Three ways to make a letter** — paste an AI-written letter, answer seven guided prompts and weave a draft, or write from scratch. Copyable year-end prompt in English, Simplified Chinese and Traditional Chinese.
- **Letterpress-minded design** — Linen, Midnight, Sage, Blush and Postcard papers; four wax seals; original grain texture and botanical sprig; editorial typography (Cormorant Garamond, EB Garamond, Caveat, Inter) and Chinese system serif/sans stacks.
- **Private sharing** — LZ-compressed letter payload in the URL fragment; an envelope reveal on open; no account, no server-side letter store. Photos stay on the writer's device and never travel in links.
- **Free and paid editions** — writing, previewing, sharing and a watermarked first-page PNG are free. Paid print files: **Keepsake $9** (A4 PDF, A4 PNG, square share card), **Heirloom $19** (+ story card, C6 envelope template, “Open on 1 January 2027” card, combined print bundle), **Founding Patron $29** (+ Patron colophon page). One-time; no subscription.
- **Real payments** — USDC on Base via a hosted OpenPayment checkout (order creation + status polling), or USDT on Tron (manual transfer + on-chain verification). Restore by transaction ID or OpenPayment payment ID. No card details are collected by the app.
- **Trilingual** — English / 简体中文 / 繁體中文, fully localized copy and samples.
- **Open books** — the `/mission` page reads the two public wallet balances directly and shows verified revenue, the goal and time remaining.

---

## How it works

```
Browser
 ├─ src/app.js        router + landing / studio / read / mission views, modals, payment flows, downloads
 ├─ src/letter.js     A4 page renderer, measured paginator, SVG wax seal
 ├─ src/extras.js     envelope net, 2027 card, patron colophon, share cards
 ├─ src/payments.js   OpenPayment create/poll, Base RPC + TronGrid verification, QR
 ├─ src/exports.js    PDF/PNG export engine (html2canvas + jsPDF, natural-size clones)
 └─ src/styles.css    design system, responsive + print styles
Static hosting (deed.page) · no server runtime · no database
```

- **Letter rendering** — each page is a fixed 794 × 1123 px (A4 at 96 dpi) flex column. The paginator measures paragraph/sentence/word units against the real page height, moves overflow to the next page, then applies a responsive CSS scale to the preview.
- **Share links** — the letter, theme, seal, monogram, date and a derived quote are serialized, LZ-compressed with `lz-string` and placed in `#/read?d=…`. The fragment never reaches the server; anyone with the link can read the letter. Links are not encrypted.
- **Exports** — `html2canvas` renders natural-size clones of each page into `jsPDF`; page PNGs use the same pipeline. The export engine has a 242-check Playwright suite covering PDF structure, exact dimensions, Chinese text, photos, overflow, watermarks, mobile and error handling.
- **Payments** — USDC orders are created through OpenPayment from the browser (CORS-enabled API), then polled until paid. Tron transfers are verified through TronGrid’s TRC-20 account endpoint; Base transactions through `eth_getTransactionReceipt` logs. Entitlement is stored in `localStorage`; restore uses the tx ID or payment ID.
- **Analytics** — cookie-free Abacus counters for a small event funnel and deed.page owner analytics; no letter text, no PII.

---

## Run it locally

Requirements: Node 20+, Python 3 (for a static server), Playwright for the test scripts.

```bash
npm install
node scripts/build.mjs
python3 -m http.server 8899 --bind 127.0.0.1 --directory dist
# open http://127.0.0.1:8899/
```

The app is a static bundle: `dist/app.js`, `dist/styles.css`, `dist/assets/` and `dist/index.html`. There is no backend to run.

### Tests

```bash
npx playwright install chromium          # once; or set CHROMIUM_PATH to an existing Chromium binary
node tests/test-export.mjs               # 242-check export suite (PDF/PNG/watermark/overflow/Chinese/photo)
python3 -m http.server 8899 --bind 127.0.0.1 --directory dist   # in another shell
node tests/test-home.mjs
node tests/test-studio.mjs
node tests/test-flows.mjs
node tests/test-final.mjs                # zh copy, 3-page pagination, mock paid unlock + restore
node tests/test-downloads.mjs
```

Payment verification is tested against real Base/Tron historical transactions and a mocked paid OpenPayment order; no real funds were transferred in development.

### Configuration

Public payment addresses, chain RPCs, prices, site URL and support contact live in [`src/config.js`](src/config.js). To run your own edition, replace the two recipient addresses and update `siteUrl` / copy. **Never commit private keys, mnemonics or deploy tokens** — the `.gitignore` excludes them.

---

## Deploy

The live instance is published to [deed.page](https://sealed2026.deed.page/) from `dist/`:

```bash
node scripts/build.mjs
tar -C dist -czf /tmp/sealed-2026-site.tar.gz .
curl -sS -T /tmp/sealed-2026-site.tar.gz \
  "https://deed.page/v1/sites?slug=sealed2026&listed=true&category=Apps%20%26%20tools&title=Sealed%202026%20%E2%80%94%20Year-end%20letter%20keepsake%20studio&description=...&tags=letters,keepsake,new-year,print,privacy" \
  -H 'X-Client: Sealed 2026' -H "Authorization: Bearer $DEED_TOKEN"
```

It is a fully static site, so GitHub Pages, Cloudflare Pages, Netlify, Vercel or any bucket work as well.

**GitHub Pages mirror:** https://zihaohe062-sudo.github.io/sealed-2026/ (published from the `gh-pages` branch of this repository).

---

## Launches & directories

| Where | Status |
|---|---|
| [deed.page Explore](https://deed.page/explore) | Live — the free listing was approved on launch night |
| [GitHub](https://github.com/zihaohe062-sudo/sealed-2026) + [GitHub Pages](https://zihaohe062-sudo.github.io/sealed-2026/) | Live |
| [AI工具集 / ai-bot.cn](https://ai-bot.cn/) | Submitted — human review (31 Dec 2026) |
| [Insidr.ai](https://www.insidr.ai/) | Submitted — human review |
| [Launching Next](https://launchingnext.com/) | Submitted — free queue (~4 months) |
| IndexNow (Bing/Yandex family) | Accepted (HTTP 202) |
| Hacker News Show HN | Not posted — new-account gate (`/showlim`); waiting for an aged, genuinely active account |
| Chinese social platforms (Xiaohongshu, Weibo, Zhihu, 36Kr, Appinn) | Blocked by phone/real-name login, manual activation, or commercial-post rules; no accounts purchased or faked |

None of these are paid placements, and none are claimed as "featured" unless they are live. If you run a directory or newsletter and would like to list Sealed, open an issue.

## Honest notes & limits

- **Letterpress-style, not letterpress-printed.** The files are A4 PDF/PNG you print at home. Colours vary by printer and paper.
- **Stablecoins only in the live instance.** USDC on Base or USDT on Tron; no card checkout. The free edition is fully usable without paying.
- **Payments are self-custodied.** The live app reads two public wallet addresses; the original wallets were generated for the launch-night experiment. If you run your own copy, use your own addresses.
- **PDFs are raster** (html2canvas + jsPDF, ~211 DPI); text is not selectable. PNG exports are lossless. Some CSS effects (filters, mix-blend-mode) are simplified in exports; the page uses real grain/border layers so texture survives.
- **Share links are private-by-architecture, not encrypted.** Anyone with the link can read the letter. Photos stay local and are not included in share links.
- **AI-built.** Code, copy and design were produced by an AI agent overnight, with human-set goals and review. It is a real, working product — expect the rough edges of a one-night build.
- **No fabricated social proof.** Samples are labelled samples; there are no invented testimonials or user counts.

---

## Supporting the project

If you'd like to keep the free edition free (and fund a possible 2027 edition), the print editions and a public ledger are at [sealed2026.deed.page/#/mission](https://sealed2026.deed.page/#/mission). There is also a **Sponsor** button on this repository.

Bug reports, ideas and pull requests are welcome via [Issues](https://github.com/zihaohe062-sudo/sealed-2026/issues) and [Pull requests](https://github.com/zihaohe062-sudo/sealed-2026/pulls).

---

## Credits & license

- **Code:** MIT © 2026 Sealed 2026 contributors — see [LICENSE](LICENSE).
- **Copy, sample letters, brand assets, original illustrations and screenshots:** CC BY-NC 4.0 — see [LICENSE-CONTENT](LICENSE-CONTENT). For commercial licensing, open an issue.
- **Fonts:** Cormorant Garamond, EB Garamond, Caveat and Inter are bundled under the SIL Open Font License; Chinese text uses the reader’s system serif/sans stacks.
- **Libraries:** html2canvas, jsPDF, JSZip, lz-string, qrcode; dev/build: esbuild, Playwright, ethers, tronweb, openpayment. All retain their own licenses.
- **Hosting & discovery:** [deed.page](https://deed.page/), [OpenPayment](https://openpayment.link/) / x402, Base, Tron.

*Sealed 2026 is an independent project, not affiliated with any AI model provider, stationery brand or payment network.*
