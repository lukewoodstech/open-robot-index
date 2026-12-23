import { expect, test, type APIRequestContext, type APIResponse } from "@playwright/test";

/**
 * The Open Graph card for a comparison.
 *
 * `/compare?a=&b=` is the link on this site most likely to be pasted into a
 * chat, and it used to unfurl as the generic site card, so the link never said
 * which robots were being compared. It now draws its own card from a route
 * handler — a file-based `opengraph-image` is handed `params` only, never
 * `searchParams`, so it could not know what it was drawing.
 *
 * Nothing here hard-codes a robot. The slugs come off the sitemap and the names
 * off the compare picker, so adding or dropping a robot changes which ones each
 * case picks, not whether the suite runs.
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
  return body;
}

/** Every robot the site publishes, straight off the sitemap. */
async function robotSlugs(request: APIRequestContext): Promise<string[]> {
  const res = await request.get("/sitemap.xml");
  expect(res.status(), "the sitemap did not render").toBe(200);
  const slugs = [...(await res.text()).matchAll(/\/robots\/([a-z0-9-]+)</g)].map((m) => m[1]);
  expect(slugs.length, "the sitemap listed no robots").toBeGreaterThan(2);
  return [...new Set(slugs)];
}

/** slug → name, read from the compare picker's own options. */
async function robotNames(request: APIRequestContext): Promise<Map<string, string>> {
  const res = await request.get("/compare");
  expect(res.status(), "/compare did not render").toBe(200);
  const html = await res.text();
  const names = new Map<string, string>();
  for (const m of html.matchAll(/<option value="([a-z0-9-]+)">([^<]+)<\/option>/g)) {
    names.set(m[1], m[2]);
  }
  expect(names.size, "the compare picker listed no robots").toBeGreaterThan(2);
  return names;
}

function query(slugs: string[]): string {
  return slugs.map((slug, i) => `${"abc"[i]}=${encodeURIComponent(slug)}`).join("&");
}

/**
 * The path of a metadata URL. `metadataBase` makes og:image absolute against
 * the production origin, which is right for a crawler and wrong for a request
 * against the build under test.
 */
function toPath(url: string): string {
  const u = new URL(url, "http://127.0.0.1");
  return `${u.pathname}${u.search}`;
}

test("two robots and three robots each render their own card", async ({ request }) => {
  const slugs = await robotSlugs(request);
  const two = await assertOgCard(
    await request.get(`/compare/og?${query(slugs.slice(0, 2))}`),
    "the two-robot card",
  );
  const three = await assertOgCard(
    await request.get(`/compare/og?${query(slugs.slice(0, 3))}`),
    "the three-robot card",
  );

  // Adding a third robot has to change the drawing, not just the URL.
  expect(two.equals(three), "the two- and three-robot cards were the same image").toBe(false);

  // And a card drawn for robots is not the site card wearing a new URL.
  const site = await assertOgCard(await request.get("/opengraph-image"), "the site default card");
  expect(two.equals(site), "the two-robot card was the site card").toBe(false);
});

test("a different pair is a different card", async ({ request }) => {
  const slugs = await robotSlugs(request);
  const first = await assertOgCard(
    await request.get(`/compare/og?${query(slugs.slice(0, 2))}`),
    "the first pair's card",
  );
  const second = await assertOgCard(
    await request.get(`/compare/og?${query(slugs.slice(2, 4))}`),
    "the second pair's card",
  );
  expect(first.equals(second), "two different pairs drew the same card").toBe(false);
});

test("the page points at the card and the unfurl names both robots", async ({ page, request }) => {
  const names = await robotNames(request);
  const [a, b] = (await robotSlugs(request)).slice(0, 2);
  await page.goto(`/compare?${query([a, b])}`);

  const image = page.locator('meta[property="og:image"]');
  await expect(image).toHaveCount(1);
  const url = (await image.getAttribute("content")) ?? "";
  expect(url, "the comparison did not point at the compare card").toContain("/compare/og?");
  expect(url).toContain(`a=${a}`);
  expect(url).toContain(`b=${b}`);

  // Dimensions, so a client that does not fetch the image still lays out a
  // large card rather than a thumbnail.
  expect(await page.locator('meta[property="og:image:width"]').getAttribute("content")).toBe("1200");
  expect(await page.locator('meta[property="og:image:height"]').getAttribute("content")).toBe("630");

  // Both robots are named in the text of the unfurl, not just in the picture.
  for (const slug of [a, b]) {
    const name = names.get(slug)!;
    expect(await page.locator('meta[property="og:title"]').getAttribute("content")).toContain(name);
    expect(await page.locator('meta[property="og:image:alt"]').getAttribute("content")).toContain(name);
  }

  await assertOgCard(await request.get(toPath(url)), "the card the page pointed at");
});

test("swapping the arguments is the same comparison, the same card", async ({ page, request }) => {
  const [a, b] = (await robotSlugs(request)).slice(0, 2);

  const read = async (slugs: string[]) => {
    await page.goto(`/compare?${query(slugs)}`);
    return {
      image: await page.locator('meta[property="og:image"]').getAttribute("content"),
      canonical: await page.locator('link[rel="canonical"]').getAttribute("href"),
    };
  };

  const forwards = await read([a, b]);
  const backwards = await read([b, a]);
  expect(backwards.image, "a swapped comparison drew a second card").toBe(forwards.image);
  expect(backwards.canonical, "a swapped comparison had a second canonical").toBe(
    forwards.canonical,
  );

  // Same card from the same bytes up, not just the same string.
  const image = toPath(forwards.image!);
  const once = await assertOgCard(await request.get(image), "the card for the pair");
  const again = await assertOgCard(await request.get(image), "the card for the swapped pair");
  expect(once.equals(again)).toBe(true);
});

test("nothing to compare falls back to the site card", async ({ page, request }) => {
  const site = await assertOgCard(await request.get("/opengraph-image"), "the site default card");

  for (const [what, search] of [
    ["no slugs at all", ""],
    ["only bad slugs", "?a=not-a-robot&b=also-not-a-robot"],
    // One good slug is still not a comparison.
    ["one good slug", `?a=${(await robotSlugs(request))[0]}`],
  ] as const) {
    await page.goto(`/compare${search}`);
    const url = (await page.locator('meta[property="og:image"]').getAttribute("content")) ?? "";
    expect(url, `${what} should unfurl as the site card`).toContain("/opengraph-image");
    expect(url, `${what} should not point at a compare card`).not.toContain("/compare/og");

    // The card route itself, pasted on its own, says the same thing.
    const direct = await request.get(`/compare/og${search}`, { maxRedirects: 0 });
    expect(direct.status(), `/compare/og with ${what} should redirect`).toBe(302);
    expect(direct.headers()["location"], `/compare/og with ${what} went somewhere else`).toBe(
      "/opengraph-image",
    );

    const followed = await assertOgCard(
      await request.get(`/compare/og${search}`),
      `the fallback for ${what}`,
    );
    expect(followed.equals(site), `${what} did not land on the site card`).toBe(true);
  }
});
