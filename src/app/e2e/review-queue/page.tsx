import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReviewQueue } from "@/components/review-queue";
import type { Proposal } from "@/lib/proposals";

/**
 * The review queue on fixtures, for the smoke tests only.
 *
 * `/admin/review` sits behind the admin session and a service-role key, so
 * until now nothing about the queue could be driven in CI — the health summary
 * had to be tested as a pure function and its rendering taken on trust. The
 * keyboard model cannot be: "J moves `document.activeElement`" is a claim
 * about the DOM, and only a browser can settle it.
 *
 * So this mounts the same `ReviewQueue` component on four fixed proposals. It
 * exists only when `E2E_FIXTURES=1`, which `playwright.config.ts` sets for the
 * server it starts; anywhere else — production included — it is a 404. It
 * reads no database and the fixtures are literals in this file, so there is
 * nothing here to leak. Approve and Reject still call the real server actions,
 * which refuse without an admin session: the test asserts the refusal lands on
 * the card the cursor was on, which is the thing worth knowing.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Review queue harness", robots: { index: false, follow: false } };

const FIXTURES: Proposal[] = [
  {
    id: "fixture-tier",
    kind: "tier_update",
    target_table: "robot_tiers",
    target_id: null,
    payload: {
      robot_slug: "fixture-arm",
      tier_name: "Kit",
      before: { price_usd: 459 },
      after: { price_usd: 479 },
      sources: [{ url: "https://example.invalid/kit", title: "Kit page", quote: "Kit price is now 479 dollars", page_fetched: true }],
    },
    evidence: [],
    agent_notes: "Store page lists a higher kit price than the recorded tier.",
    summary: "fixture-arm: Kit $459 → $479",
    agent: "price-watcher",
    status: "pending",
    reviewed_by: null,
    review_note: null,
    created_at: "2026-11-30T09:00:00.000Z",
    reviewed_at: null,
  },
  {
    id: "fixture-field",
    kind: "field_update",
    target_table: "robots",
    target_id: null,
    payload: {
      robot_slug: "fixture-arm",
      field: "lerobot_support",
      before: "community",
      after: "supported",
      note: "Upstream added a config for this arm.",
      sources: [{ url: "https://example.invalid/lerobot", title: "Support matrix", page_fetched: true }],
    },
    evidence: [],
    agent_notes: "Named in the upstream support list.",
    summary: "fixture-arm: lerobot_support",
    agent: "news-scout",
    status: "pending",
    reviewed_by: null,
    review_note: null,
    created_at: "2026-11-29T09:00:00.000Z",
    reviewed_at: null,
  },
  {
    id: "fixture-news",
    kind: "news_item",
    target_table: "news_items",
    target_id: null,
    payload: {
      title: "Fixture arm kit price rises",
      summary: "The maker raised the kit price. The assembled tier is unchanged. No SDK terms moved with it.",
      url: "https://example.invalid/news",
      publisher: "example.invalid",
      published_at: "2026-11-28",
      category: "price_change",
      robot_slugs: ["fixture-arm"],
    },
    evidence: [],
    agent_notes: "Price change on a robot already in the index.",
    summary: "News: Fixture arm kit price rises",
    agent: "news-scout",
    status: "pending",
    reviewed_by: null,
    review_note: null,
    created_at: "2026-11-28T09:00:00.000Z",
    reviewed_at: null,
  },
  {
    id: "fixture-robot",
    kind: "new_robot",
    target_table: "robots",
    target_id: null,
    payload: {
      company: { slug: "fixture-co", name: "Fixture Co" },
      robot: {
        slug: "fixture-desktop",
        name: "Fixture Desktop",
        form: "desktop",
        summary: "A fixture, not a robot anyone can buy.",
        sdk_access: "full",
        sdk_note: "Python SDK in the box.",
        languages: ["Python"],
        open_hardware: "no",
        lerobot_support: "none",
        confidence: "verify",
      },
      tiers: [{ tier_name: "Base", price_usd: 1200, includes_sdk: true }],
      sources: [{ url: "https://example.invalid/desktop", title: "Product page" }],
    },
    evidence: [],
    agent_notes: "Announced under the price ceiling with developer access.",
    summary: "New robot: Fixture Desktop",
    agent: "new-robot-scout",
    status: "pending",
    reviewed_by: null,
    review_note: null,
    created_at: "2026-11-27T09:00:00.000Z",
    reviewed_at: null,
  },
];

export default function ReviewQueueHarness() {
  if (process.env.E2E_FIXTURES !== "1") notFound();
  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Review queue harness</h1>
      <ReviewQueue proposals={FIXTURES} readOnly={false} />
    </div>
  );
}
