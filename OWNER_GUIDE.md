# Owner guide: changing your two sites

Two websites, two GitHub repositories:

| Site | Address | Repository | Folder on your Mac |
|---|---|---|---|
| The Basics of Programming | thebasicsofprogramming.com | `thebasicsofprogramming` | `~/Projects/tbop/platform` |
| Portfolio | somansh.pages.dev | `portfolio` | `~/Projects/tbop/portfolio` |

A copy of this guide sits in both repositories as `OWNER_GUIDE.md`. The master copy is `~/Projects/tbop/OWNER_GUIDE.md`.

## 1. Three ways to make a change

**(a) Ask Claude (best for anything bigger than a typo).**
1. Open Terminal (or the terminal inside VS Code).
2. Run `cd ~/Projects/tbop/platform && claude` (or `cd ~/Projects/tbop/portfolio && claude`).
3. Describe the change in plain words, for example "Change the Python 1-on-1 price to ₹900".
4. Then say: "Run the tests, commit and push."

Claude reads `CLAUDE.md` in the repository first, so it follows the site's rules.

**(b) Small text edits on github.com.**
1. Open the repository on github.com and find the file (see section 4).
2. Click the **pencil icon**, make the edit, then click **Commit changes**.

**(c) Edit in VS Code yourself.**
Open the folder, edit, then in the Source Control panel write a short message, **Commit**, then **Sync/Push**.

## 2. What happens after a push

1. **CI** runs: type checks, unit tests, browser tests, Lighthouse and a link check. The platform takes about 10 minutes and the portfolio about 3.
2. If CI passes, **Deploy** runs. On the platform it deploys to **staging** first, runs the browser tests against staging, and only then deploys to **production** (about 7 minutes). The portfolio deploys straight to production (about 2 minutes).
3. If any step fails, nothing reaches the live site.

You can watch it all in the repository's **Actions** tab. Green ticks mean the change is live.

## 3. Undo a bad change

- **On GitHub:** open the commit (Code → the commit list), click **⋯ → Revert** (or ask Claude "revert the last commit and push"). The revert goes through the same checks and deploys.
- **Instantly, on Cloudflare (platform):** dash.cloudflare.com → **Workers & Pages** → `tbop-platform` → **Deployments** → choose the previous version → **Rollback**.
- **Portfolio:** dash.cloudflare.com → **Workers & Pages** → `somansh` → **Deployments** → previous deployment → **⋯ → Rollback to this deployment**.

## 4. Where each kind of content lives

Platform (`platform/`):
- **Explainers:** `src/content/explainers/` (one `.mdx` file each). The diagrams are in `src/components/diagrams/`.
- **Free resources:** `src/content/resources/` (one `.yaml` per item; see the README section "Add or remove a free resource").
- **Prices and services:** `src/config/services.ts`.
- **Roadmap topics** (including "coming soon" ones): `src/config/roadmap.ts`.
- **Social links, contact email, navigation, feature switches:** `src/config/site.ts`.
- **Legal pages:** `src/pages/privacy.mdx`, `terms.mdx`, `refund-policy.mdx`.
- **The mascot "Bit":** `src/components/Mascot.astro`.
- **Glossary words** (the dotted-underline tooltips): `src/content/glossary/` (one `.yaml` per word). See "How to add a glossary word" below.

### How to add a glossary word
1. Copy any file in `src/content/glossary/` (for example `dns.yaml`) and rename it, e.g. `cookie.yaml`. The file name is the word's id.
2. Edit the four lines:
   ```yaml
   term: cookie
   aliases: ["cookies"]
   short: "A small note a website asks your browser to keep, so it remembers you next time. Like a coat-check ticket."
   learnMore: /learn/explainers/what-happens-when-you-click-a-button
   ```
   `short` must be 25 words or fewer, written so a 12-year-old gets it. `learnMore` is optional; leave the line out if no explainer covers the word.
3. In an explainer (`src/content/explainers/*.mdx`), wrap the **first** use of the word: `<Term t="cookie">cookies</Term>`.
   - In plain text that isn't MDX (diagram step text, resource "why" lines, roadmap notes), write `[[cookie]]` or `[[cookie|cookies]]` instead (the part after `|` is the word shown).
   - Only the first use in each part of the page: the story part, the step-by-step diagram, and each Simple / Deeper / Engineer level count separately.
   - Never inside a heading, a button or a link. At most about 3 in one paragraph; explain the rest in plain words instead.
4. Commit and push. The build fails with a clear message if the file is missing or the definition is too long.

Portfolio (`portfolio/`):
- **All text** (experience and projects in `WORK`, the Expertise and Education tiles, the intro line): `src/config/facts.ts`. Experience entries show in the timeline (`src/components/Experience.astro`); projects show in the Projects deck (`src/components/Work.astro`).
- **Email, links and profiles:** `src/config/site.ts`.
- **Résumé:** the page is `src/pages/resume.astro`. The PDF is rebuilt with `npm run build:full`.

## 5. Never do these

- Never commit `.env` or any file with passwords or keys, and never paste secrets into chats, issues or pull requests.
- Never change DNS records in Cloudflare (especially MX/TXT: they make your email work), unless a guide from Cloudflare or Google tells you exactly what to add.
- Bank details live only in Cloudflare Worker secrets. Never put them in a file.
- Don't click **Merge** on Dependabot pull requests: that would list the Dependabot bot as a contributor. When one has green checks, ask Claude: "apply Dependabot PR #N as my own commit and close it". Major upgrades are switched off on purpose; they're planned one at a time.
