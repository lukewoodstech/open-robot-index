/**
 * What the site knows about a maker, derived from its robots.
 *
 * `companies` has no rows of its own that a buyer cares about — the facts live
 * on the robots — so the company page, its metadata and its Open Graph card all
 * read the same derivation from here rather than each recomputing it and
 * drifting apart.
 */
import { freshness } from "@/lib/format";
import { SDK_LABELS, entryTier, type Company, type RobotFull, type SdkAccess } from "@/lib/types";

/** full / gated / none, in that order, everywhere the mix is shown. */
export const SDK_STATES = ["full", "gated", "none"] as const satisfies readonly SdkAccess[];

export interface SdkMixEntry {
  state: SdkAccess;
  count: number;
}

export interface CompanySummary {
  company: Company;
  /** The maker's robots, in the order the index serves them. */
  robots: RobotFull[];
  /**
   * Only the states this maker actually ships. A one-robot company should not
   * read as two zeroes beside its one real number.
   */
  mix: SdkMixEntry[];
  /** Lowest entry price across its robots, or null when every one is quote-only. */
  cheapest: number | null;
  /** Oldest and newest `last_checked` across its robots. */
  oldest: string;
  newest: string;
}

/** The maker that answers to `slug`, or null when none does. */
export function companySummary(all: RobotFull[], slug: string): CompanySummary | null {
  const robots = all.filter((r) => r.company.slug === slug);
  if (!robots.length) return null;

  const prices = robots.map((r) => entryTier(r)?.price_usd).filter((p): p is number => p != null);
  const checked = robots.map((r) => r.last_checked).sort();

  return {
    company: robots[0].company,
    robots,
    mix: SDK_STATES.map((state) => ({
      state,
      count: robots.filter((r) => r.sdk_access === state).length,
    })).filter((m) => m.count > 0),
    cheapest: prices.length ? Math.min(...prices) : null,
    oldest: checked[0],
    newest: checked[checked.length - 1],
  };
}

/**
 * How many of a maker's robots are past the re-check window.
 *
 * Takes `today` rather than reading a clock, for the same reason the index
 * does: the page is prerendered, and a count derived from the browser's clock
 * would not match the ages rendered beside it.
 */
export function dueCount(robots: RobotFull[], today: string): number {
  return robots.filter((r) => freshness(r.last_checked, today).stale).length;
}

/** "1 robot in the index" / "12 robots in the index". */
export function robotCountLabel(n: number): string {
  return `${n} robot${n === 1 ? "" : "s"} in the index`;
}

/** "9 full, 2 gated" — the mix as a sentence, for metadata and alt text. */
export function sdkMixLabel(mix: SdkMixEntry[]): string {
  return mix.map((m) => `${m.count} ${SDK_LABELS[m.state].toLowerCase()}`).join(", ");
}
