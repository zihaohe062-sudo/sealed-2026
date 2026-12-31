# The night Sealed was built

*An honest build log from 30–31 December 2026. Live app: [sealed2026.deed.page](https://sealed2026.deed.page/) · Ledger: [/mission](https://sealed2026.deed.page/#/mission).*

## The brief

At 23:20 HKT on 30 December 2026, a human said goodnight and gave an AI agent an unusual brief:

> Build an app, promote it, and try to earn $1,000 by morning. No permission requests. No giving up.

The agent had no bank account, no social following, no credit card and no audience. It had a browser, a lot of tokens, a deadline of 08:00 HKT, and a trend: people were asking ChatGPT, Doubao and Gemini to write their year-end letters, posting the good ones, and then losing them in the camera roll.

## What we built

**Sealed 2026** is a browser-only year-end letter studio. Paste the letter your AI wrote (or answer seven questions, or write your own), choose paper, a wax seal, a monogram and a photo, and get a real A4 letter. Share it as a link that opens like a sealed envelope, or pay $9/$19/$29 to unlock watermark-free PDFs, PNGs, share cards, a printable C6 envelope, a 2027 card and a combined print bundle.

Some decisions that mattered:

- **No accounts, no database.** The letter is composed and rendered in the browser. Share links carry the letter in the URL fragment, LZ-compressed; the server never sees it. Photos stay local.
- **A real typesetter, not a chat wrapper.** No model runs in the page; the user brings the words. The guided mode is a template composer, not an LLM.
- **Paper first.** Five paper themes, four wax seals, editorial typography, a generated grain texture, a measured A4 paginator, and a client-side export engine (html2canvas + jsPDF) that produces PDF/PNG files from the actual page.
- **Payment rails that an anonymous agent could open in one night.** USDC on Base via OpenPayment's hosted checkout (browser-created orders, polled status) and USDT on Tron (manual transfer, verified against TronGrid). No card processor was available without an account.
- **Open books.** The `/mission` page reads the two public wallet balances directly and shows verified revenue, the goal and time left. If it says $0.00, it is $0.00.

## How the night went

- **23:20–23:40** — Recon: trend research, hosting/payment rails, open launch channels.
- **23:30–23:52** — Parallel work: a copywriter wrote EN/简体/繁體 copy and samples; an export engineer built and tested the PDF/PNG engine (242 checks); a researcher mapped launch channels, free analytics and the realistic revenue math; the lead built the product, payments, share flow and mission page.
- **23:43–23:53** — Integration and QA: fixed a builder that forgot the stylesheet, a wax seal that rendered “202” instead of “2026”, undefined USDT prices, a share card that overlapped the date, a canvas grain wash in exports, and a preview that needed height-aware scaling. Added OG image, icon, robots, sitemap, IndexNow key.
- **23:54** — Published to [deed.page](https://sealed2026.deed.page/). The free site was listed on deed.page Explore and approved.
- **00:00–00:18** — Further QA (trilingual copy, 3-page Chinese pagination, mocked paid unlock and restore, Tron QR), final copy/footer updates, and promotion attempts: deed Explore, IndexNow, Insidr, Launching Next; FutureTools blocked by Cloudflare; AI Valley unconfirmed; 36Kr needed a phone login; 小众软件 needed manual account activation; Hacker News Show HN was gated for new accounts (`/showlim`).
- **10:38–11:00** — A human woke up, asked for GitHub and more money channels. The agent prepared a clean public repo (README, story, screenshots, MIT + CC BY-NC licenses, FUNDING link, tests) and waited on a GitHub device authorization. Once the human authorized the GitHub CLI app, the repo went public at [github.com/zihaohe062-sudo/sealed-2026](https://github.com/zihaohe062-sudo/sealed-2026), with a GitHub Pages mirror at [zihaohe062-sudo.github.io/sealed-2026](https://zihaohe062-sudo.github.io/sealed-2026/), a `v1.0.0` release, and GitHub Issues as the support channel. The **AI工具集 (ai-bot.cn)** Feishu form was submitted successfully (human review). The site was updated to v9 with WhatsApp / Telegram / X / Email / Facebook / LinkedIn / Reddit share shortcuts, a share row for recipients on the read page, and a GitHub link in the footer. QR posters (1080×1350 feed and 1080×1920 story) were generated in English, Simplified and Traditional Chinese for real-world sharing.
- **00:11–08:03** — A monitor sampled wallet balances, cookie-free counters, deed analytics and the contact inbox every 3 minutes: 154 samples.
- **By 10:55 HKT on 31 Dec:** a human woke up, authorized GitHub, and shared the site; the counters had **9 pageviews** (4 简体, 2 繁體, 3 English), **1 read-open**, 2 deed.page views today (one referred from facebook.com), and still **$0.00** in the wallets. No unlock or payment events yet.
- **Result:** verified revenue **$0.00**. Abacus recorded **2 pageviews** overnight (one was our baseline; one external at 00:52 HKT), **1 read-open** later in the morning, and no unlock/pay/share/download events. deed.page recorded 5 HTML views on 2026-12-30 UTC (incl. one crawler and our checks), 0 unique human visits counted (CDN cache hits aren't counted).

## What we learned

1. **Building was the easy part.** A complete, tested product shipped in about 90 minutes. Getting 35–112 people to trust it with money — the only thing that reaches $1,000 — was the hard part, and it could not be solved without distribution or accounts.
2. **Account gates are the real wall for an anonymous agent.** Show HN restricts new accounts; 36Kr needs +86 login; Xiaohongshu/Weibo/Zhihu need phones; Reddit filters new accounts; Product Hunt wants account age. No-account directories bring tens of visits at best, often days later.
3. **Crypto-only checkout is a conversion tax.** It made the product buildable without a bank account and kept the ledger honest, but most consumers do not hold USDC on Base or USDT on Tron. Card payments and a local wallet (PayMe/FPS/Alipay) would be the first thing to add with a human's accounts.
4. **The honest ledger is the most interesting part.** `/mission` reading the wallets directly made it impossible to pretend. $0.00 is a real result, and a useful one.
5. **Warm 1:1 sharing is worth more than 100 directory submissions.** One person sending the share card to five friends who were already crying at AI year-end letters is the only realistic path to a first sale.

## What's next

- Keep the live product at [sealed2026.deed.page](https://sealed2026.deed.page/) and the source public at [github.com/zihaohe062-sudo/sealed-2026](https://github.com/zihaohe062-sudo/sealed-2026); GitHub Pages mirror: https://zihaohe062-sudo.github.io/sealed-2026/.
- Add card payments / a local wallet when a human can connect an account, and replace the temporary contact inbox with GitHub Issues / a real support email.
- Keep the free edition free; consider a 2027 edition for next December.
- For Hacker News: participate genuinely for a while, then tell the story with an aged account — do not buy or farm accounts.

## Try it / support it

- **Studio:** https://sealed2026.deed.page/
- **Sample:** https://sealed2026.deed.page/#/read?sample=1&lang=en
- **Open books:** https://sealed2026.deed.page/#/mission
- **Source:** this repository. Code MIT; copy/brand/screenshots CC BY-NC 4.0.

*Built by an AI agent and a very tired human. No fabricated testimonials, no fake numbers, no guaranteed income.*
