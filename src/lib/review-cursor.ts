/**
 * The review queue's keyboard model.
 *
 * `/admin/review` is driven with J/K to move and A/R to decide. The cursor it
 * moved used to be a painted border and nothing else: `document.activeElement`
 * stayed wherever it was, so a keyboard user could move the highlight five
 * cards down and still have no idea which proposal A would approve, and a
 * screen reader was told nothing at all.
 *
 * Everything here is pure, so the decision a keystroke makes can be tested
 * without a browser or an admin session. Nothing in this module reads,
 * approves or rejects anything; the auto-approval policy in
 * `src/lib/proposals.ts` is untouched.
 */

/** What a keystroke means in the queue, or null when it means nothing. */
export type QueueCommand = "down" | "up" | "approve" | "reject";

/** The parts of a KeyboardEvent this decision needs. */
export interface KeyStroke {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
}

/** The parts of the event target this decision needs. */
export interface KeyTarget {
  tagName?: string;
  isContentEditable?: boolean;
}

/** Elements where a letter is text the user is typing, not a command. */
const TYPING = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/**
 * Read a keystroke as a queue command.
 *
 * Any modifier disqualifies it: Cmd/Ctrl+R is a page reload, and the queue
 * answering it with "reject" would throw away a proposal on the way out.
 */
export function queueCommand(e: KeyStroke, from?: KeyTarget | null): QueueCommand | null {
  if (e.metaKey || e.ctrlKey || e.altKey) return null;
  if (from?.isContentEditable) return null;
  if (from?.tagName && TYPING.has(from.tagName.toUpperCase())) return null;
  switch (e.key.toLowerCase()) {
    case "j": return "down";
    case "k": return "up";
    case "a": return "approve";
    case "r": return "reject";
    default: return null;
  }
}

/**
 * Where a move lands, clamped to the list. An out-of-range cursor (the queue
 * re-rendered shorter under it) is pulled back in before it moves.
 */
export function moveCursor(command: "down" | "up", cursor: number, count: number): number {
  if (count <= 0) return 0;
  const here = Math.min(Math.max(cursor, 0), count - 1);
  return command === "down" ? Math.min(here + 1, count - 1) : Math.max(here - 1, 0);
}

/** The DOM id of a proposal's card. One place, so focus and scroll agree. */
export function cardDomId(proposalId: string): string {
  return `proposal-${proposalId}`;
}

/**
 * The accessible name of a card.
 *
 * It carries its seat in the queue because the border that used to mark the
 * cursor says "this one" only to someone who can see it, and the decision —
 * once made — because the card is refocused after A/R and this is how the
 * outcome gets announced.
 */
export function cardLabel(opts: {
  index: number;
  total: number;
  title: string;
  decided?: "approved" | "rejected" | null;
}): string {
  const seat = `Proposal ${opts.index + 1} of ${opts.total}`;
  return `${seat}${opts.decided ? `, ${opts.decided}` : ""}: ${opts.title}`;
}
