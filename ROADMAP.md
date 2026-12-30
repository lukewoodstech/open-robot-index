# Roadmap

The builder routine works this list top to bottom. One item per run. Each item has
acceptance criteria; the routine ships it as a pull request that must pass CI.
When it finishes an item it moves the line to **Done** with the PR number.
When the list runs low it audits the site against CLAUDE.md and appends new items.

Rules for every item: keep the design direction in CLAUDE.md, never add color that
does not mean something, never add a robot over $25K, never let an agent write to a
public table, keep every fact sourced and dated.

## Next

1. **Upgrade Verify rows.** For each robot with `confidence = verify`, re-check the
   official page and file a `field_update` proposal (via `POST /api/proposals`) with a
   fresh source that upgrades confidence, or a `confidence_note` update saying exactly
   what is still contested. Acceptance: proposals filed for every Verify row, with URLs.
   > **Blocked for the builder routine (2026-09-30).** The three Verify rows are HopeJR,
   > TurtleBot 4 and Waveshare RoArm-M3. The cloud sandbox's egress proxy refuses
   > `clearpathrobotics.com`, `turtlebot.com`, `waveshare.com` and `huggingface.co`, so no
   > official page can be fetched first-hand. Web search only re-surfaces the same May 2025
   > HopeJR announcement already cited. Filing proposals anyway would cite pages nobody
   > read, and `autoApprovable` in `src/lib/proposals.ts` holds unfetched sources for a
   > human by design. Needs a human: either allowlist those domains for the routine, or
   > do this check by hand.
2. **Gallery images.** For robots with only a hero, add one or two gallery images from
   the same manufacturer page or repo, stored under `public/robots/<slug>/` with source
   URL and attribution in `src/data/seed.ts`. Prefer JPEG or PNG: the OG cards are
   drawn by resvg, which cannot decode WebP, so a `.webp` hero needs a `hero.og.jpg`
   sibling. Acceptance: at least ten robots have a gallery; every image has
   attribution shown.
   > **Blocked for the builder routine (2026-10-14).** Every manufacturer domain cited in
   > the seed is refused by the sandbox's egress proxy — checked this run: seeedstudio.com,
   > robotis.us, shop.elephantrobotics.com, ufactory.cc, global.agilex.ai,
   > store.trossenrobotics.com, shop.deeprobotics.us, waveshare.com, anninrobotics.com,
   > dobot-robots.com, lite.berkeley-humanoid.org, openarm.dev, norirobotics.com,
   > mangdang.store, hello-stretch3.com, pollen-robotics.com, clearpathrobotics.com,
   > xlerobot.readthedocs.io, huggingface.co. No press kit or product page can be opened, and
   > github.com, the GitHub API and user-attachments are refused too. Only
   > raw.githubusercontent.com answers, which covers four robots with usable repo photos
   > (SO-101, Koch v1.1, LeKiwi, OpenArm) and a banner for Stretch 3 — short of the ten the
   > acceptance asks for, and no reseller photo may stand in. Needs a human: allowlist those
   > domains for the routine, or lower the bar to the repo-backed four and say so here.
3. **Company logos.** From official press kits or the repo's own assets only, with
   `logo_source` set. Show on company pages and in the index row's company line.
   > **Blocked for the builder routine (2026-11-04).** Same egress wall as item 2,
   > re-checked this run: seeedstudio.com, robotis.us, ufactory.cc, trossenrobotics.com,
   > pollen-robotics.com and huggingface.co all refused by the sandbox proxy, and
   > github.com answers only 400. Only raw.githubusercontent.com resolves, which reaches
   > the handful of open-source projects' repos and none of the 22 companies' press kits.
   > A logo lifted from anywhere else would breach the images non-negotiable. Needs a
   > human: allowlist those domains for the routine, or drop in the logo files by hand
   > with their `logo_source`.
4. **The approve moment.** CLAUDE.md allows the site exactly two animations: the index
   row expand, and the review-queue approve. Only the first exists. The markup already
   carries an `approve-btn` class with no rule behind it, and the decided card is given
   `opacity-60` under `transition-colors`, which does not animate opacity — so approving
   a proposal is an instant jump. Make the approve land as one movement: the button's
   acknowledgement and the card settling to its decided state. Acceptance: approving
   animates once and nothing else on the page moves; `prefers-reduced-motion: reduce`
   turns it off entirely; no new colour; a Playwright spec drives it on
   `/e2e/review-queue` and asserts both the transition and the reduced-motion case.

5. **Error states that name what failed.** `src/app/error.tsx` is the boundary for every
   route but is written for one: `/about`, `/compare` and `/news` all fail with "Could
   not load robots." and a raw `error.message`, which is a digest in production and so
   tells the reader nothing. An error state is supposed to say what to do next.
   Acceptance: the heading names the subject of the route it caught, the body gives one
   concrete next step, the raw message is shown only when it is not a production digest,
   and a `not-found` for a company or a digest week reads as its own thing rather than
   "No robot here."

6. **Three-robot compare at 380px.** The mobile pass stacked the robot page's tier table
   but `/compare` was only ever checked with two columns; with three it is a grid of
   three data columns plus a label column on a 380px screen. Acceptance: no horizontal
   page scroll at 380px with three robots, every value stays tied to its field name
   when the columns stack, the SDK badges keep their meaning, and a Playwright spec
   asserts it at 380px for both the two- and three-robot cases.


7. **The X card disagrees with the Open Graph one.** `/digest/[week]` overrides
   `openGraph.title` and `description` but leaves `twitter` alone, so the root layout's
   site-wide "Open Robot Index" is what X shows while every other client shows the week.
   The robot, maker and compare pages each set both; the digest is the one that drifted,
   which is exactly the kind of drift a test catches and a reader never reports.
   Acceptance: no page states an `openGraph.title` without a matching `twitter.title` and
   description; a Playwright spec walks every URL in the sitemap and asserts `og:title`
   and `twitter:title` agree, so the next page to set one and not the other fails CI.

8. **The compare table cites nothing.** Every fact on this site has a source URL and a
   date shown beside it — except on `/compare`, which is where two prices are put next to
   each other and a reader is most likely to act on one. The table carries "Last checked"
   but no source links at all, and it drops the `price_note` and `currency_note` the
   robot page shows under each tier, so "$1,629.09" loses "ex-VAT, ROBOTIS US store".
   Acceptance: each column lists its robot's sources with retrieval dates, the entry
   price carries its own note where the tier has one, and a Playwright spec asserts a
   source link per column and that a tier with a `currency_note` renders it.

9. **A robot page offers a comparison worth making.** The Compare link on a robot page
    fills one slot and leaves the reader to know the name of the second robot, so the
    page most able to suggest a rival suggests none. Acceptance: every robot page offers
    at least two ready-made comparisons — the nearest entry price in the same form, then
    the nearest price overall — each a working two-robot `/compare` link in the canonical
    slug order; no robot is offered against itself; a form holding one robot still gets
    two suggestions; a Playwright spec derives the expected pairs from the index's own
    prices rather than naming a robot.
## Done
- A maker's range now shows its age. `/companies/[slug]` listed its robots with no age at
  all, so a maker whose whole range was checked four months ago read exactly like one
  checked last week — the one page where a buyer sizes up a whole catalogue was the one
  page that let its facts sit there quietly. Each card now carries the same
  `FreshnessMark` the index uses, in the same words ("checked 4 months ago"), and past the
  60-day window it becomes the same bordered, hollow-dotted mark rather than a new colour,
  because colour on this site still only ever means SDK state. Above the cards the range is
  stated once — newest check and oldest, or a single date when a maker's robots were all
  checked the same day, which is what a one-robot maker always reads as — and when
  anything is overdue a second line says how much: "Due a re-check: 2 of 2 robots have gone
  more than 60 days without one", the same sentence the index uses for the whole table, so
  the site has one vocabulary for staleness and not three. The count comes from `dueCount`
  in `src/lib/company.ts` beside the rest of the maker derivation, and takes the server's
  `today` rather than reading a clock, so the ages in the markup and the count above them
  are measured from the same day. Every card exposes its own `data-checked` and
  `data-stale`; two Playwright specs walk every maker off the sitemap and derive the
  expected marks from those dates, naming no company and no date (#PRNUM).
- A comparison now unfurls as itself. `/compare?a=&b=` is the link on this site most
  likely to be pasted into a chat and it arrived as the generic site card, so the paste
  said nothing about what was being compared. Each comparison now draws its own: the
  names as the headline, then one column per robot carrying its SDK state, who makes it,
  the entry tier and what that tier costs. A file-based `opengraph-image` could never do
  this — Next hands those `params` only, never `searchParams` — so the card is a route
  handler at `/compare/og` named by `openGraph.images`, taking its slugs in the same
  sorted order the canonical already uses, so swapping the arguments of a comparison is
  one image and not two. The columns stretch to the tallest and the prices sit at the
  bottom of each, because a name that wraps onto a second line must not knock its own
  price out of line with the ones beside it; scanning across is the whole point. The only
  colour is the SDK state, on the dot, the label and the column's edge. The line under
  each price says what the entry price actually buys: a quote-only SDK tier reads "SDK on
  Go2 EDU · quote only" rather than letting a $1,600 unit you cannot program look
  included. Dates are a range, oldest to newest, so a stale half of a pair is visible.
  Nothing to compare — no slugs, bad slugs, or one good slug — keeps the site's own card,
  and the route redirects there when the URL is pasted on its own. Five Playwright specs,
  none naming a robot: the slugs come off the sitemap and the names off the compare
  picker, and the cards are checked as 1200x630 PNGs that differ from the site card, from
  each other, and not from themselves when the arguments are swapped (#19).
- Maker pages unfurl as themselves. `/companies/[slug]` was pasted into a chat as the
  generic site card, so a link to a maker said nothing about what they sell; each one now
  draws its own in the same Geist on graphite — the name, how many of its robots are in
  the index, its SDK mix, and the cheapest entry price across them. The only colour is the
  SDK state, and only the states that maker actually ships: a one-robot company shows its
  one real number rather than two zeroes beside it. The date line is a range, oldest to
  newest, because a maker whose oldest fact is four months old should not unfurl as
  checked last week. The page also stopped borrowing the site-wide unfurl text: it now
  carries its own og:title and description naming the maker, its robot count, its cheapest
  price and its SDK mix. The derivation moved to a pure `src/lib/company.ts` that the page,
  its metadata and the card all read, so the three cannot drift. A slug no maker answers to
  renders a named "No maker by that name" card instead of throwing, because a crawler can
  ask for the image before the page 404s. Four Playwright specs, none naming a company:
  the slugs come off the sitemap, the robot counts are read from the pages themselves, and
  all 22 cards are asserted to be 1200x630 PNGs from their IHDR bytes, with the one-robot
  and many-robot cases picked by count and the site default held unchanged (#18).
- A compare link that has gone stale now says so. `/compare?a=nope&b=so-101` used to
  drop the unresolved slug, fall through to "Pick at least two robots" and so blame the
  reader for a link they were handed; it now names the slug that answered to nothing,
  gives the two reasons a compare link goes stale (a rename, or the robot dropped for
  being over $25K) and offers the one next step that fits what survived — the picker
  pre-filled with the robot that did resolve, the index when neither did, or the table
  itself when a good pair came through with a bad third slug. Resolution moved to a pure
  `src/lib/compare.ts`, which also fixes a latent crash: `?a=x&a=y` hands Next an array
  for that slot, which the old code let through to `.find` and the new message would have
  called `.trim()` on, so a slot now takes its first value and a comparison cannot grow a
  fourth column. An echoed slug is capped at 48 characters, because the text comes from
  the query string. The canonical is unchanged and still built from resolved robots only,
  so a bad slug never reaches it and argument order still collapses to one URL. Eleven
  specs: six on the pure resolution, five in a browser over the one-bad, both-bad,
  good-pair, bad-third and no-slug cases, with the canonical asserted in both argument
  orders. Bordered and full-contrast like a stale fact; no new colour, no new dependency (#17).
- Real focus in the review queue: J/K used to repaint a border and nothing else —
  `document.activeElement` stayed on the body — so a keyboard or screen-reader user
  could move the cursor five cards down and still not know which proposal A would
  approve. Each card is now the focus stop itself, on a roving tabindex, so the queue
  costs one Tab rather than twenty-three and Tab out of a card walks its own Approve,
  Reject and evidence links before reaching the next card. The accent border stays and
  now sits under a real focus ring. The card's accessible name carries its seat in the
  queue ("Proposal 2 of 4: …") and, once decided, the decision — and because approving
  replaces the two buttons with a word, focus is put back on the card rather than
  dropped to the top of the document, which is also how the outcome gets announced.
  Focus is taken only on a keystroke, never on mount, so page load still lands on the
  skip link. Fixed on the way: the key handler read Cmd/Ctrl+R as "reject", so the
  browser reload shortcut threw away a proposal on the way out; any modifier now
  disqualifies the stroke, and SELECT and contenteditable join INPUT and TEXTAREA as
  places where a letter is text. The keyboard model moved to a pure `src/lib/review-cursor.ts`.
  Twelve specs: five on the pure decision, seven in a browser against a new
  `/e2e/review-queue` harness — the same component on four literal proposals, served
  only when `E2E_FIXTURES=1`, a 404 everywhere else — which is the first time anything
  about the queue could be driven in CI at all. `src/lib/proposals.ts` and the
  auto-approval policy are untouched (#15).

- Filtering the index is audible now, not only visible: the "N of M" counter is a
  polite live region carrying its own noun ("9 of 23 robots shown"), so a chip or a
  select says what it did instead of repainting the table in silence. The Clear button
  moved out of the region and sits beside it — inside, its arrival and departure were
  announced along with the count. When a filter empties the table the panel that
  replaces it is a live region of its own, because the table going takes every visible
  clue with it; its "Clear all filters" button stays outside, so what is announced is
  the message and the way out rather than a button label. Nothing is announced on first
  paint, and that is held two ways: a scripting-off spec proves the server already
  renders the full count (not an empty box a script fills on mount), and the chip spec
  reads the region immediately before the first click to prove hydration left it saying
  exactly what the server said. Four specs, with the zero-row combination derived by
  walking the chips and ceilings rather than hard-coded, so a cheaper robot in the seed
  changes which pair empties the table, not whether the test runs. No visual change and
  no new colour (#14).

- Review-queue health: `/admin/review` opens with the three facts a count alone cannot
  give — how many proposals are pending, how long the oldest has waited, and what kinds
  they are — so a backlog announces itself instead of hiding in a scroll. The summary is
  derived from the same pending rows the table is built from rather than a separate
  `count` query, so the header and the list can never disagree, and the page says plainly
  when it is showing only the newest 200 of a longer queue. A wait past seven days (one
  full cycle of the slowest agent) is marked the way a stale fact is on the index —
  bordered and full-contrast, no new colour, since colour here means SDK state only.
  Waits under a day are counted in minutes and hours, because a queue emptied an hour ago
  should not read "today"; past a day the wording hands off to the same `ageLabel()` the
  freshness marks use. Strictly read-only: `src/lib/proposals.ts`, the auto-approval
  policy and the Approve/Reject buttons are untouched. Eight specs cover the derivation —
  the breakdown summing to the count, the oldest row winning, the overdue flag flipping
  at the window and not before, and a malformed timestamp never throwing — since the page
  itself sits behind the admin session and cannot be driven in CI without a secret (#13).

- OG cards for digest weeks: `/digest/[week]/opengraph-image` draws a card per week in the
  same Geist on graphite as the robot cards — the week in words, its date range and ISO id,
  and three counts read straight off the digest (buyer changes, robots re-checked, tier
  prices checked). An empty week unfurls too, saying in the card what the page says: nothing
  cleared the review queue, and why that is normal. The only colour is the SDK mix of the
  robots the week touched, which is the one thing colour is allowed to mean here; the counts
  sit in plain graphite panels. A malformed or future week renders a named "no digest for
  that week" card rather than throwing, because a crawler can ask for the image before the
  page. Prerendered for the same weeks the page prerenders. Three Playwright specs read the
  week ids off `/digest` rather than hard-coding them, assert both cards are 1200x630 PNGs
  from their IHDR bytes, and hold the site default card unchanged (#12).

- Freshness signal: every row and every robot page now says how old its facts are, not
  just when they were checked. A new `freshness()` in `src/lib/format.ts` turns a
  `last_checked` date into an age ("9 weeks ago") and a stale flag at 60 days, and the
  index grew a sortable Checked column so one click surfaces the oldest first. Past the
  window a row's mark becomes bordered and full-contrast instead of quiet muted text —
  no new colour, since colour here only ever means SDK state — and the robot page spells
  the overdue case out in words with a link to the manufacturer and to the corrections
  form. Nothing goes stale silently: the index footer states how many of the rows are
  due. The age is computed on the server and passed into the client table, because a
  component reading its own clock would disagree with the hourly-revalidated HTML it
  hydrates. Four Playwright specs lock it in from each row's own `data-checked`, so a
  re-check that moves the dates does not break the suite (#11).

- Accessibility pass: the index table could not be expanded without a mouse — the
  row was a `<tr>` with an `onClick`, which cannot take focus — so the robot name
  is now a real button carrying `aria-expanded`/`aria-controls`, and the row stays
  clickable for the pointer. Collapsed panels are `inert`, which removes the
  invisible "Full details" tab stop each of the 23 rows had been leaving in the tab
  order. A skip link is the first focusable element on every page and moves focus
  to `<main>`, not just the scroll position. Sort buttons say "Sort by <column>"
  rather than repeating the heading, and `scope="col"` is on every header.
  Measured rather than eyeballed: all text already cleared 4.5:1 (muted is 5.58:1
  on a panel), so the palette is unchanged — but form controls were bounded only by
  `--line` at 1.2:1, failing WCAG 1.4.11, so inputs, selects and textareas now use a
  new `--line-control` at 3.2–3.7:1. Seven Playwright specs lock all of it in,
  including contrast computed from the tokens the browser resolves (#10).

- Playwright smoke tests in CI: five specs over the four paths that have to work — the
  index renders a row and an SDK badge per robot and its counter agrees, the SDK chip
  narrows the table and Clear restores it, a robot page lists its sources with retrieval
  dates and a correction link, `/compare?a=&b=` renders two columns with the rows every
  comparison answers, and the corrections form refuses to submit without a robot, a
  value and a real URL. Nothing is hard-coded: slugs and counts are read off the page,
  so adding a robot does not break the suite. They run against the production build on
  the seed fallback, so CI still needs no secrets, and the report uploads on failure.
  The one new dependency is `@playwright/test` (#9).

- Weekly digest: `/digest` lists the weeks and `/digest/[week]` renders one, built from
  the dates already on the rows — approved news published in the week, and every tier,
  robot and source stamped in it — so nothing is generated at read time. `proposals` has
  no public read policy, so an applied change is shown through the public stamps it
  leaves rather than by opening the queue. Empty weeks render, say what to do and are
  noindex; weeks with content are in the sitemap (#8). Fixed along the way: an unlayered
  `a { color: inherit }` in `globals.css` was beating every layered utility, so
  `text-accent` had never rendered on any page and the one interaction accent was
  invisible site-wide.
- Phase 1: schema, seed, index table, robot pages, about page, Vercel + Supabase deploy.
- Phase 2: images with attribution, admin review queue, corrections form, compare,
  company pages, news feed, auto-approval of sourced price updates.
- Agents: price watcher, news scout, new-robot scout, builder (cloud routines).
- Compare picker on the index: a checkbox on every row and mobile card (three at a
  time, the rest disabled at the cap) and a sticky bar that names the picks and links
  to `/compare?a=&b=&c=`. Picks are held above the filters, so a robot the current
  filters hide stays in the comparison; the checkbox click is stopped at its cell so
  picking never expands the row. Keyboard throughout: real checkboxes, Space to
  toggle, chips to remove (#7).
- Sitemap, robots.txt and canonical URLs: `/sitemap.xml` lists all 23 robots, 22
  companies and the five public pages with real `lastmod` dates; every public page
  declares a canonical, and `/compare` collapses argument order to one URL (#4).
- Mobile pass at 380px: the wordmark no longer wraps onto three lines, every
  standalone control (SDK chips, filter selects, the LeRobot checkbox, news category
  filters, compare and correction form fields, review-queue Approve/Reject) is at
  least 40px on phones while desktop keeps its density, and the robot page's
  six-column tier table stacks into cards instead of an in-page scroller. No
  horizontal scroll on any page at 380px (#6). Inline links inside a sentence keep
  their natural size, which WCAG 2.5.8 exempts.
- Per-robot OG images: `opengraph-image` cards for all 23 robots plus a site default,
  drawn with next/og in Geist on the graphite palette (#3).
