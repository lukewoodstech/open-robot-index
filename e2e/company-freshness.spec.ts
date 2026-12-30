import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

/**
 * Ages on the maker pages.
 *
 * The freshness pass reached the index and the robot pages, but
 * `/companies/[slug]` listed its robots with no age at all, so a maker whose
 * whole range was four months stale read exactly like one checked last week.
 * Each card now carries the same age in words and the same stale mark the index
 * uses, and the line above them says how much of that maker's range is overdue.
 *
 * Nothing here names a maker or a date. The slugs come off the sitemap and the
 * expected marks are derived from each card's own `data-checked`, so a re-check
 * that moves the dates, or a new company, changes what the suite reads rather
 * than whether it passes.
 */

/** The window the site treats as stale, mirroring STALE_AFTER_DAYS. */
const STALE_AFTER_DAYS = 60;

/** Midnight UTC today — the same instant `todayIso()` reduces to on the server. */
const TODAY_UTC = (() => {
  const n = new Date();
  return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
})();

function daysSince(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round((TODAY_UTC - Date.UTC(y, m - 1, d)) / 86_400_000);
}

/**
 * The pages are prerendered, so their "today" can be a build earlier than the
 * test's. That only matters for a card sitting on the boundary, which is
 * skipped rather than asserted either way.
 */
function onBoundary(days: number): boolean {
  return Math.abs(days - STALE_AFTER_DAYS) <= 1;
}

interface Card {
  checked: string;
  stale: boolean;
  /** The text of the freshness mark itself, not the whole card. */
  age: string;
}

/** Every maker the site publishes, straight off the sitemap. */
async function companySlugs(request: APIRequestContext): Promise<string[]> {
  const res = await request.get("/sitemap.xml");
  expect(res.status(), "the sitemap did not render").toBe(200);
  const slugs = [...(await res.text()).matchAll(/\/companies\/([a-z0-9-]+)</g)].map((m) => m[1]);
  expect(slugs.length, "the sitemap listed no makers").toBeGreaterThan(0);
  return [...new Set(slugs)];
}

async function cardFreshness(page: Page): Promise<Card[]> {
  return page.locator("li[data-robot-card]").evaluateAll((cards) =>
    cards.map((card) => ({
      checked: card.getAttribute("data-checked") ?? "",
      stale: card.getAttribute("data-stale") === "true",
      // Both marks title themselves "Checked <date>...", fresh or overdue.
      age: (card.querySelector('[title^="Checked"]')?.textContent ?? "").trim(),
    })),
  );
}

test("every maker's cards carry their own checked date and an age in words", async ({ page, request }) => {
  const slugs = await companySlugs(request);

  for (const slug of slugs) {
    await page.goto(`/companies/${slug}`);
    const cards = await cardFreshness(page);
    expect(cards.length, `/companies/${slug} listed no robots`).toBeGreaterThan(0);

    for (const card of cards) {
      expect(card.checked, `a card on ${slug} rendered without a checked date`).toMatch(
        /^\d{4}-\d{2}-\d{2}$/,
      );
      expect(card.age, `${slug}: ${card.checked} rendered no age`).toMatch(
        /checked (today|yesterday|\d+ (days|weeks|months?) ago)/,
      );

      const days = daysSince(card.checked);
      if (onBoundary(days)) continue;
      expect(
        card.stale,
        `${slug}: ${card.checked} is ${days} days old but data-stale=${card.stale}`,
      ).toBe(days >= STALE_AFTER_DAYS);
    }

    // The overdue cards are marked, and the mark explains the window on hover
    // rather than only looking different.
    const due = cards.filter((c) => c.stale && !onBoundary(daysSince(c.checked))).length;
    const marks = page.locator(
      'li[data-robot-card][data-stale="true"] [title*="re-check window"]',
    );
    expect(await marks.count(), `${slug} marked the wrong number of cards`).toBeGreaterThanOrEqual(
      due,
    );
  }
});

test("a maker's summary says how many of its robots are due", async ({ page, request }) => {
  const slugs = await companySlugs(request);

  // The biggest and smallest maker, so a one-robot company — which reads its
  // range as a single date rather than a spread — is covered too.
  const counts: { slug: string; cards: Card[] }[] = [];
  for (const slug of slugs) {
    await page.goto(`/companies/${slug}`);
    counts.push({ slug, cards: await cardFreshness(page) });
  }
  counts.sort((a, b) => a.cards.length - b.cards.length);
  const picked = [counts[0], counts[counts.length - 1]];
  expect(picked[0].cards.length, "no maker listed a robot").toBeGreaterThan(0);

  for (const { slug, cards } of picked) {
    await page.goto(`/companies/${slug}`);
    const dates = cards.map((c) => c.checked).sort();
    const oldest = dates[0];
    const newest = dates[dates.length - 1];

    // How old the maker's range is, in the same words the cards use.
    const range = page.getByText(
      oldest === newest ? /Every one checked/ : /Newest check .* oldest/,
    );
    await expect(range, `${slug} did not date its range`).toBeVisible();
    await expect(range).toContainText(/today|yesterday|\d+ (days|weeks|months?) ago/);

    const due = cards.filter((c) => c.stale).length;
    const summary = page.getByText(/robots? (have|has) gone more than \d+ days/);
    if (due === 0) {
      // Nothing overdue, so there is nothing to announce.
      await expect(summary).toHaveCount(0);
      continue;
    }
    // The count on the page is the count in the cards: nothing ages quietly.
    await expect(summary, `${slug} did not say how many robots are due`).toContainText(
      `${due} of ${cards.length}`,
    );
    await expect(summary).toContainText(String(STALE_AFTER_DAYS));
  }
});
