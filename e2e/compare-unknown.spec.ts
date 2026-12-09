import { expect, test, type Page } from "@playwright/test";
import { SLUG_ECHO_LIMIT, echoSlug, firstValue, resolvePicks } from "../src/lib/compare";
import type { RobotFull } from "../src/lib/types";

/**
 * `/compare?a=nope&b=so-101` used to drop the bad slug and fall through to
 * "Pick at least two robots", which blames the reader for a link that went
 * stale. These cover both halves: the pure resolution that separates robots
 * from slugs that named nothing, and the page saying which slug failed.
 *
 * The browser half reads its slugs off the index, so a renamed robot changes
 * which slugs are used, not whether the suite runs.
 */

// ---------------------------------------------------------------- pure

/** Only the slug matters to `resolvePicks`; the rest of a robot is not read. */
function robot(slug: string, name = slug): RobotFull {
  return { slug, name } as unknown as RobotFull;
}

const ALL = [robot("so-101", "SO-101"), robot("koch-v1-1", "Koch v1.1"), robot("lekiwi", "LeKiwi")];

test("a slug no robot answers to is reported, not dropped", () => {
  const { picked, unknown } = resolvePicks(["nope", "so-101"], ALL);
  expect(picked.map((r) => r.slug)).toEqual(["so-101"]);
  expect(unknown).toEqual(["nope"]);
});

test("every slot resolving leaves nothing unknown, in the order given", () => {
  const { picked, unknown } = resolvePicks(["lekiwi", "so-101", undefined], ALL);
  expect(picked.map((r) => r.slug)).toEqual(["lekiwi", "so-101"]);
  expect(unknown).toEqual([]);
});

test("repeats collapse on both sides and blank slots are ignored", () => {
  const { picked, unknown } = resolvePicks(["so-101", "so-101", "nope"], ALL);
  expect(picked.map((r) => r.slug)).toEqual(["so-101"]);
  expect(unknown).toEqual(["nope"]);

  const twice = resolvePicks(["nope", "nope", "nope"], ALL);
  expect(twice.unknown).toEqual(["nope"]);

  const blank = resolvePicks(["", "  ", undefined, "so-101"], ALL);
  expect(blank.picked.map((r) => r.slug)).toEqual(["so-101"]);
  expect(blank.unknown).toEqual([]);
});

test("surrounding whitespace still resolves", () => {
  const { picked, unknown } = resolvePicks([" so-101 ", "lekiwi"], ALL);
  expect(picked.map((r) => r.slug)).toEqual(["so-101", "lekiwi"]);
  expect(unknown).toEqual([]);
});

test("a repeated query parameter takes its first value rather than growing the table", () => {
  expect(firstValue(["so-101", "lekiwi"])).toBe("so-101");
  expect(firstValue("so-101")).toBe("so-101");
  expect(firstValue(undefined)).toBeUndefined();

  // ?a=so-101&a=lekiwi&b=koch-v1-1 is still a two-robot comparison.
  const { picked } = resolvePicks([["so-101", "lekiwi"], "koch-v1-1"], ALL);
  expect(picked.map((r) => r.slug)).toEqual(["so-101", "koch-v1-1"]);
});

test("an absurdly long slug is shortened before it is echoed", () => {
  const long = "x".repeat(500);
  expect(echoSlug(long)).toHaveLength(SLUG_ECHO_LIMIT + 1); // + the ellipsis
  expect(echoSlug("nope")).toBe("nope");
});

// ------------------------------------------------------------- in a browser

/** Two real slugs, read off the index rather than hard-coded. */
async function slugsFromIndex(page: Page, howMany: number): Promise<string[]> {
  await page.goto("/");
  const links = page.locator('table a[href^="/robots/"]');
  const slugs = await Promise.all(
    Array.from({ length: howMany }, (_, i) =>
      links.nth(i).getAttribute("href").then((href) => href!.split("/").pop()!),
    ),
  );
  expect(new Set(slugs).size).toBe(howMany);
  return slugs;
}

function notice(page: Page) {
  return page.locator("[data-unknown-count]");
}

test("an unknown slug beside a good one is named, and the good one is kept", async ({ page }) => {
  const [good] = await slugsFromIndex(page, 1);

  await page.goto(`/compare?a=no-such-robot&b=${good}`);
  await expect(notice(page)).toHaveAttribute("data-unknown-count", "1");
  await expect(page.locator('[data-unknown-slug="no-such-robot"]')).toHaveText("“no-such-robot”");
  // The reader is not told they picked nothing, and the table does not render.
  await expect(page.getByText("Pick at least two robots.")).toHaveCount(0);
  await expect(page.locator("table")).toHaveCount(0);

  // The picker is offered with the robot that did resolve still selected, so
  // only the empty slot is left to fill.
  await expect(page.locator('select[name="a"]')).toHaveValue(good);
  await expect(page.locator('select[name="b"]')).toHaveValue("");
});

test("two unknown slugs are both named and the way out is the index", async ({ page }) => {
  await page.goto("/compare?a=gone-away&b=also-gone");
  await expect(notice(page)).toHaveAttribute("data-unknown-count", "2");
  for (const slug of ["gone-away", "also-gone"]) {
    await expect(page.locator(`[data-unknown-slug="${slug}"]`)).toBeVisible();
  }
  await expect(notice(page)).toContainText("or");
  await expect(notice(page).getByRole("link", { name: "browse the index" })).toBeVisible();
});

test("a valid pair is unaffected, and a bad third slug does not stop it", async ({ page }) => {
  const [a, b] = await slugsFromIndex(page, 2);

  await page.goto(`/compare?a=${a}&b=${b}`);
  await expect(notice(page)).toHaveCount(0);
  await expect(page.locator("table thead th")).toHaveCount(3);

  // The same pair plus a slug that resolved to nothing: still compared, with
  // the failure named above the table.
  await page.goto(`/compare?a=${a}&b=${b}&c=no-such-robot`);
  await expect(notice(page)).toHaveAttribute("data-unknown-count", "1");
  await expect(page.locator("table thead th")).toHaveCount(3);
  for (const slug of [a, b]) {
    await expect(page.locator(`table thead a[href="/robots/${slug}"]`)).toBeVisible();
  }
});

test("no slugs at all still asks for two robots, with no failure to report", async ({ page }) => {
  await page.goto("/compare");
  await expect(notice(page)).toHaveCount(0);
  await expect(page.getByText("Pick at least two robots.")).toBeVisible();
});

test("the canonical still collapses argument order, and never cites a bad slug", async ({ page }) => {
  const [a, b] = await slugsFromIndex(page, 2);
  const canonical = page.locator('link[rel="canonical"]');

  await page.goto(`/compare?a=${a}&b=${b}`);
  const forward = await canonical.getAttribute("href");
  await page.goto(`/compare?a=${b}&b=${a}`);
  expect(await canonical.getAttribute("href")).toBe(forward);

  // A third slug that named nothing must not reach the canonical.
  await page.goto(`/compare?a=${a}&b=${b}&c=no-such-robot`);
  const withBad = await canonical.getAttribute("href");
  expect(withBad).toBe(forward);
  expect(withBad).not.toContain("no-such-robot");

  // Nothing resolved: the canonical is the bare page.
  await page.goto("/compare?a=no-such-robot&b=also-gone");
  expect(await canonical.getAttribute("href")).toMatch(/\/compare$/);
});
