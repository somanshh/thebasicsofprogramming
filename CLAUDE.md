# Rules for any Claude session in this repo

This is the live site thebasicsofprogramming.com (Astro on Cloudflare Workers + D1). The owner is not a specialist: explain plainly, and keep changes small and safe. Owner guide: `OWNER_GUIDE.md`.

## Never
- Commit or print secrets. `.env*`, `.dev.vars*` and `*.local.*` stay untracked. Run `scripts/secret-scan.sh` before every push and stop if it reports anything.
- Put personal details anywhere: phone numbers, addresses, date of birth, personal Gmail, family, health, recommenders or application IDs. The only public email is `learn@thebasicsofprogramming.com`.
- Invent testimonials, students, numbers, awards or claims. Empty states are fine; fake content is not.
- Add AI or tool attribution: no `Co-Authored-By`, no "Generated with", no model names in commits, PRs, code or docs. The `commit-msg` hook rejects them. Use conventional commits (`feat:`, `fix:`, `chore:` …).
- Touch DNS, MX, TXT, SPF, DKIM or DMARC records.
- Put bank details anywhere except Worker secrets (`BANK_*`, set with `wrangler secret put`). Test fixtures use obviously fake values.
- Link or mention the owner's GitHub profile on the site (hidden by owner).
- Deploy by hand. Production deploys only through CI: push to `main` → CI → Deploy (staging → e2e → production).

## Always
- Dependabot PRs: never press GitHub's Merge button (it makes dependabot[bot] the author and adds a `Co-authored-by` trailer). When the PR's CI is green: `gh pr checkout <n> && git reset --soft origin/main && git commit -m "chore(deps): <what>" && git push origin HEAD:main`, then close the PR with a comment.
- Run the checks before pushing:
  `npm run check && npm test -- --reporter=dot && npm run build && npx playwright test --reporter=line`
- Keep the design system: colour, spacing and type tokens in `src/styles/global.css`. Use the spacing tokens (`py-section`, `mt-group`, `gap-cards`, `mt-head`), not one-off values.
- Keep both themes (Auto/Light/Dark) passing WCAG AA. `scripts/contrast.mjs` and the axe tests check this.
- Keep diagram text ≥ 13 px rendered from 768 px up (phones fit the diagram to the screen instead), and keep explainer steps fixed-size (tests enforce both).
- Glossary tooltips: `<Term t="id">` in MDX/Astro, or `[[id]]` / `[[id|label]]` tokens in plain-string content (diagram steps, resources, roadmap notes), with `src/content/glossary/<id>.yaml` (≤ 25 words). First use per region, ≤ 3 per paragraph, never in headings/links/buttons.
- Respect reduced motion. At most one mascot (`Mascot.astro`) per screen.
- Database changes need a migration in `migrations/`, with a backup exported first.
- Major dependency upgrades: one at a time, on a branch, with the full test suite green.

## Where things live
- Explainers `src/content/explainers/` · diagrams `src/components/diagrams/`
- Resources `src/content/resources/` (README: "Add or remove a free resource")
- Prices `src/config/services.ts` · roadmap `src/config/roadmap.ts` · links and features `src/config/site.ts`
- Legal pages `src/pages/{privacy,terms,refund-policy}.mdx`
