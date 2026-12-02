import { expect, test } from "@playwright/test";
import { cardDomId, cardLabel, moveCursor, queueCommand } from "../src/lib/review-cursor";

/**
 * The review queue's keyboard model.
 *
 * Two halves. The decision a keystroke makes is pure, so it is tested
 * directly. Where focus ends up is not — "J moves the cursor" was true of the
 * old queue too, and it still left `document.activeElement` on the body — so
 * those run in a browser against `/e2e/review-queue`, the fixture harness that
 * mounts the same component without an admin session.
 */

test.describe("what a keystroke means", () => {
  test("J and K move, A and R decide, anything else is ignored", () => {
    expect(queueCommand({ key: "j" })).toBe("down");
    expect(queueCommand({ key: "J" })).toBe("down");
    expect(queueCommand({ key: "k" })).toBe("up");
    expect(queueCommand({ key: "a" })).toBe("approve");
    expect(queueCommand({ key: "R" })).toBe("reject");
    expect(queueCommand({ key: "b" })).toBeNull();
    expect(queueCommand({ key: "Enter" })).toBeNull();
  });

  test("a modifier disqualifies the keystroke", () => {
    // Cmd+R is a reload. A queue that answered it with "reject" would throw a
    // proposal away on the way out of the page.
    expect(queueCommand({ key: "r", metaKey: true })).toBeNull();
    expect(queueCommand({ key: "r", ctrlKey: true })).toBeNull();
    expect(queueCommand({ key: "j", altKey: true })).toBeNull();
  });

  test("a letter typed into a field is text, not a command", () => {
    expect(queueCommand({ key: "a" }, { tagName: "INPUT" })).toBeNull();
    expect(queueCommand({ key: "a" }, { tagName: "textarea" })).toBeNull();
    expect(queueCommand({ key: "j" }, { tagName: "SELECT" })).toBeNull();
    expect(queueCommand({ key: "r" }, { isContentEditable: true })).toBeNull();
    // A button is not a typing surface, so the keys still work from one.
    expect(queueCommand({ key: "a" }, { tagName: "BUTTON" })).toBe("approve");
  });

  test("moves clamp at both ends and pull an out-of-range cursor back in", () => {
    expect(moveCursor("down", 0, 4)).toBe(1);
    expect(moveCursor("down", 3, 4)).toBe(3);
    expect(moveCursor("up", 0, 4)).toBe(0);
    expect(moveCursor("up", 2, 4)).toBe(1);
    // The queue re-rendered shorter under the cursor.
    expect(moveCursor("up", 9, 4)).toBe(2);
    expect(moveCursor("down", 9, 4)).toBe(3);
    expect(moveCursor("down", 0, 0)).toBe(0);
  });

  test("a card's name carries its seat in the queue and its outcome", () => {
    expect(cardLabel({ index: 0, total: 4, title: "so-101: Kit $459 → $479" })).toBe(
      "Proposal 1 of 4: so-101: Kit $459 → $479",
    );
    expect(cardLabel({ index: 2, total: 4, title: "News: something", decided: "rejected" })).toBe(
      "Proposal 3 of 4, rejected: News: something",
    );
  });
});

test.describe("where focus goes", () => {
  const cards = "article[id^='proposal-']";

  test.beforeEach(async ({ page }) => {
    const res = await page.goto("/e2e/review-queue");
    expect(
      res?.status(),
      "the fixture harness needs E2E_FIXTURES=1 on the server under test",
    ).toBe(200);
    await expect(page.locator(cards).first()).toBeVisible();
  });

  test("J and K move document.activeElement onto the selected card", async ({ page }) => {
    const ids = await page.locator(cards).evaluateAll((els) => els.map((e) => e.id));
    expect(ids.length).toBeGreaterThan(2);

    // Before any keystroke nothing has been taken from the page: the queue must
    // not drag focus into itself on mount.
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("BODY");

    await page.keyboard.press("j");
    await expect(page.locator(`#${ids[1]}`)).toBeFocused();
    await page.keyboard.press("j");
    await expect(page.locator(`#${ids[2]}`)).toBeFocused();
    await page.keyboard.press("k");
    await expect(page.locator(`#${ids[1]}`)).toBeFocused();

    // The accent border still marks the same card, and only that card.
    const selected = await page.locator(cards).evaluateAll((els) =>
      els.filter((e) => e.className.includes("border-accent")).map((e) => e.id),
    );
    expect(selected).toEqual([ids[1]]);
  });

  test("the focused card is named, so the move is announced", async ({ page }) => {
    const ids = await page.locator(cards).evaluateAll((els) => els.map((e) => e.id));
    await page.keyboard.press("j");
    const card = page.locator(`#${ids[1]}`);
    const label = await card.getAttribute("aria-label");
    expect(label).toContain(`Proposal 2 of ${ids.length}`);
    // The name repeats the card's own heading, not a generic one.
    const heading = (await card.locator("h2").first().textContent())?.trim();
    expect(heading).toBeTruthy();
    expect(label).toContain(heading!);
  });

  test("Tab from a card reaches its own Approve and Reject before the next card's", async ({ page }) => {
    const ids = await page.locator(cards).evaluateAll((els) => els.map((e) => e.id));
    await page.keyboard.press("j");
    await expect(page.locator(`#${ids[1]}`)).toBeFocused();

    const own = page.locator(`#${ids[1]}`);
    await page.keyboard.press("Tab");
    await expect(own.getByRole("button", { name: "Approve" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(own.getByRole("button", { name: "Reject" })).toBeFocused();

    // Keep tabbing. Every stop belongs to this card — its own buttons, then its
    // own evidence links — until focus leaves it, and the first stop outside is
    // in the next card, never in one further down or back at the top.
    let steps = 0;
    for (;;) {
      await page.keyboard.press("Tab");
      const where = await page.evaluate(
        (all) => all.findIndex((id) => Boolean(document.getElementById(id)?.contains(document.activeElement))),
        ids,
      );
      if (where !== 1) {
        expect(where, "focus left the card into the next one").toBe(2);
        break;
      }
      expect(++steps, "tabbing never left the card").toBeLessThan(20);
    }
  });

  test("only the selected card is in the tab order", async ({ page }) => {
    const ids = await page.locator(cards).evaluateAll((els) => els.map((e) => e.id));
    await page.keyboard.press("j");
    const tabindexes = await page.locator(cards).evaluateAll((els) =>
      els.map((e) => ({ id: e.id, t: e.getAttribute("tabindex") })),
    );
    expect(tabindexes.filter((x) => x.t === "0").map((x) => x.id)).toEqual([ids[1]]);
    expect(tabindexes.filter((x) => x.t === "-1")).toHaveLength(ids.length - 1);
  });

  test("A acts on the card the cursor is on, and focus stays there", async ({ page }) => {
    const ids = await page.locator(cards).evaluateAll((els) => els.map((e) => e.id));
    await page.keyboard.press("j");
    await page.keyboard.press("j");
    const target = page.locator(`#${ids[2]}`);
    await expect(target).toBeFocused();

    // There is no admin session here, so the server action refuses. Where the
    // refusal is rendered is the point: on the card the cursor was on.
    await page.keyboard.press("a");
    await expect(target.locator(".text-sdk-none")).toBeVisible();
    await expect(page.locator(`#${ids[1]}`).locator(".text-sdk-none")).toHaveCount(0);
    await expect(page.locator(`#${ids[0]}`).locator(".text-sdk-none")).toHaveCount(0);
    // The buttons it replaced were where focus might have been; it is on the
    // card, which is what carries the outcome in its name.
    await expect(target).toBeFocused();
  });

  test("clicking a card makes it the one A and R act on", async ({ page }) => {
    const ids = await page.locator(cards).evaluateAll((els) => els.map((e) => e.id));
    const third = page.locator(`#${ids[3]}`);
    await third.locator("h2").click();
    await expect(third).toHaveClass(/border-accent/);
    await page.keyboard.press("r");
    await expect(third.locator(".text-sdk-none")).toBeVisible();
  });

  test("the card ids are the ones the module builds", async ({ page }) => {
    const ids = await page.locator(cards).evaluateAll((els) => els.map((e) => e.id));
    expect(ids).toContain(cardDomId("fixture-news"));
  });
});
