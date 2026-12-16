import { expect, test, type APIRequestContext, type APIResponse } from "@playwright/test";

/**
 * Open Graph cards for the maker pages.
 *
 * A link to `/companies/<slug>` used to unfurl as the generic site card, so
 * pasting a maker into a chat said nothing about what they sell. Each one now
 * draws its own: the name, how many of its robots are in the index, its SDK mix
 * in the three state colours, and the cheapest entry price.
 *
 * Nothing here hard-codes a maker. The slugs come off the sitemap and the robot
 * counts are read from the pages themselves, so a new robot — or a new company —
 * changes which maker each case picks, not whether the suite runs.
 */

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** A 1200x630 PNG, read from the IHDR chunk that follows the signature. */
async function assertOgCard(res: APIResponse, what: string) {
  expect(res.status(), `${what} did not render`).toBe(200);
  expect(res.headers()["content-type"], `${what} was not a PNG`).toContain("image/png");
  const body = await res.body();
  expect(body.subarray(0, 8).equals(PNG), `${what} was not PNG bytes`).toBe(true);
  expect(body.readUInt32BE(16), `${what} was the wrong width`).toBe(1200);
  expect(body.readUInt32BE(20), `${what} was the wrong height`).toBe(630);
}

/** Every maker the site publishes, straight off the sitemap. */
async function companySlugs(request: APIRequestContext): Promise<string[]> {
  const res = await request.get("/sitemap.xml");
  expect(res.status(), "the sitemap did not render").toBe(200);
  const slugs = [...(await res.text()).matchAll(/\/companies\/([a-z0-9-]+)</g)].map((m) => m[1]);
  expect(slugs.length, "the sitemap listed no makers").toBeGreaterThan(0);
  return [...new Set(slugs)];
}

/** How many robots a maker's page lists, counted from its own links. */
async function robotCount(request: APIRequestContext, slug: string): Promise<number> {
  const res = await request.get(`/companies/${slug}`);
  expect(res.status(), `/companies/${slug} did not render`).toBe(200);
  const hrefs = [...(await res.text()).matchAll(/href="\/robots\/([a-z0-9-]+)"/g)].map((m) => m[1]);
  return new Set(hrefs).size;
}

test("every maker in the index renders its own card", async ({ request }) => {
  const slugs = await companySlugs(request);
  for (const slug of slugs) {
    await assertOgCard(
      await request.get(`/companies/${slug}/opengraph-image`),
      `the card for ${slug}`,
    );
  }
});

test("a one-robot maker and a many-robot maker both render", async ({ request }) => {
  const slugs = await companySlugs(request);
  const counts = await Promise.all(
    slugs.map(async (slug) => ({ slug, robots: await robotCount(request, slug) })),
  );
  const sorted = counts.sort((a, b) => a.robots - b.robots);
  const fewest = sorted[0];
  const most = sorted[sorted.length - 1];

  expect(fewest.robots, `${fewest.slug} lists no robots`).toBeGreaterThan(0);
  await assertOgCard(
    await request.get(`/companies/${fewest.slug}/opengraph-image`),
    `the card for ${fewest.slug} (${fewest.robots} robot)`,
  );

  // Every maker in the seed but one ships a single robot; if that ever stops
  // being true in both directions there is no many-robot case left to check.
  test.skip(most.robots < 2, "no maker in the index has more than one robot");
  await assertOgCard(
    await request.get(`/companies/${most.slug}/opengraph-image`),
    `the card for ${most.slug} (${most.robots} robots)`,
  );
});

test("a maker's page points at its own card and names itself in the unfurl", async ({
  page,
  request,
}) => {
  const [slug] = await companySlugs(request);
  await page.goto(`/companies/${slug}`);

  const og = page.locator('meta[property="og:image"]');
  await expect(og).toHaveCount(1);
  expect(await og.getAttribute("content")).toContain(`/companies/${slug}/opengraph-image`);

  // The title is the maker's, not the site's, so the card is not pasted under
  // the site-wide unfurl text.
  const name = (await page.getByRole("heading", { level: 1 }).textContent())?.trim() ?? "";
  expect(name.length, `/companies/${slug} has no name heading`).toBeGreaterThan(0);
  const title = page.locator('meta[property="og:title"]');
  await expect(title).toHaveCount(1);
  expect(await title.getAttribute("content")).toContain(name);
  const description = page.locator('meta[property="og:description"]');
  expect(await description.getAttribute("content")).toContain("SDK access:");
});

test("an unknown maker falls back without taking the site card with it", async ({ request }) => {
  // A crawler can ask for the image before the page; the page 404s, the card
  // renders a named fallback rather than throwing.
  const page404 = await request.get("/companies/not-a-maker-at-all");
  expect(page404.status(), "an unknown maker page should 404").toBe(404);
  await assertOgCard(
    await request.get("/companies/not-a-maker-at-all/opengraph-image"),
    "the unknown-maker fallback card",
  );

  // The site default is still its own card, not a maker's.
  await assertOgCard(await request.get("/opengraph-image"), "the site default card");
});
