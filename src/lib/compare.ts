import type { RobotFull } from "./types";

/**
 * Which robots a `/compare?a=&b=&c=` link actually names.
 *
 * A compare URL is the one most likely to be pasted into a chat, so it is also
 * the one most likely to arrive stale: a robot renamed, or dropped for being
 * over $25K. Resolving the slugs is kept apart from rendering them so the page
 * can say which slug failed instead of silently dropping it and then blaming
 * the reader for picking nothing.
 */

/**
 * How much of an unresolved slug is echoed back to the reader. Naming the slug
 * is the whole point of the message, but the value comes from the query string,
 * so a 4KB "slug" must not become the page.
 */
export const SLUG_ECHO_LIMIT = 48;

export interface ComparePicks {
  /** The robots the query named, in the order given, without repeats. */
  picked: RobotFull[];
  /** The slugs the query named that no robot answers to, in order, without repeats. */
  unknown: string[];
}

/**
 * One slot's value. `?a=x&a=y` hands Next an array for `a`; a compare slot
 * holds one robot, so the first value wins rather than both being compared and
 * growing the table a fourth column.
 */
export function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function resolvePicks(
  raw: (string | string[] | undefined)[],
  all: RobotFull[],
): ComparePicks {
  const picked: RobotFull[] = [];
  const unknown: string[] = [];
  const seen = new Set<string>();

  for (const value of raw) {
    const slug = firstValue(value)?.trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    const robot = all.find((r) => r.slug === slug);
    if (robot) picked.push(robot);
    else unknown.push(slug);
  }

  return { picked, unknown };
}

/** An unresolved slug, shortened for display. */
export function echoSlug(slug: string): string {
  return slug.length > SLUG_ECHO_LIMIT ? `${slug.slice(0, SLUG_ECHO_LIMIT)}…` : slug;
}
