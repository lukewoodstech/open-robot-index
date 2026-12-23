import type { Metadata } from "next";
import Link from "next/link";
import { ConfidenceMark, SdkBadge } from "@/components/badges";
import { RobotThumb } from "@/components/robot-thumb";
import {
  canonicalCompareQuery,
  compareCardPath,
  compareTitle,
  echoSlug,
  resolvePicks,
} from "@/lib/compare";
import { getRobots } from "@/lib/data";
import { freshness, isoDate, num, todayIso, usd } from "@/lib/format";
import { OG_SIZE } from "@/lib/og";
import { CONFIDENCE_LABELS, FORM_LABELS, LEROBOT_LABELS, entryTier, sdkTier, type RobotFull } from "@/lib/types";

export const revalidate = 3600;

/** The robots named by ?a=&b=&c=, and the slugs that named nothing. */
async function picks(sp: CompareParams) {
  const { a, b, c } = await sp;
  return resolvePicks([a, b, c], await getRobots());
}

export async function generateMetadata({ searchParams }: { searchParams: CompareParams }): Promise<Metadata> {
  const { picked: robots } = await picks(searchParams);
  // Nothing resolved to a comparison, so there is nothing to name: the picker
  // keeps the site-wide title and unfurls as the site's own card.
  if (robots.length < 2) {
    return {
      title: "Compare",
      description: "Two or three robots side by side: SDK access, price by tier, open hardware, LeRobot support.",
      alternates: { canonical: "/compare" },
    };
  }
  // The same robots in a different order are the same comparison, so the slugs
  // are sorted before they go into the canonical — and into the card's URL, so
  // a swapped link is one image rather than two.
  const slugs = robots.map((r) => r.slug);
  const query = canonicalCompareQuery(slugs);
  const title = compareTitle(robots.map((r) => r.name));
  const description = `${title} compared on SDK access, what the SDK tier costs, open hardware, LeRobot support and availability. Every fact sourced and dated.`;
  const images = [
    {
      url: compareCardPath(slugs),
      width: OG_SIZE.width,
      height: OG_SIZE.height,
      alt: `${title}: each robot's SDK access state and entry price, side by side.`,
    },
  ];
  return {
    title,
    description,
    alternates: { canonical: `/compare?${query}` },
    // `searchParams` never reaches a file-based opengraph-image, so the card is
    // a route handler of its own and is named here. Without this the comparison
    // unfurls as the generic site card and the link says nothing about what is
    // being compared.
    openGraph: { type: "website", title, description, url: `/compare?${query}`, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

type SlotValue = string | string[] | undefined;
type CompareParams = Promise<{ a?: SlotValue; b?: SlotValue; c?: SlotValue }>;

export default async function ComparePage({ searchParams }: { searchParams: CompareParams }) {
  const all = await getRobots();
  const { picked, unknown } = await picks(searchParams);
  // The picker's current value per slot, so a slot whose slug did not resolve
  // falls back to "—" rather than showing a selection the table does not have.
  const current = picked.map((r) => r.slug);

  return (
    <div>
      <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Compare</h1>
      <p className="mt-1 text-sm text-muted">Two or three robots side by side, same fields.</p>

      <form className="mt-4 flex flex-wrap items-end gap-3 text-sm" method="get">
        {(["a", "b", "c"] as const).map((k, i) => (
          <label key={k} className="block w-full sm:w-auto">
            <span className="text-muted">Robot {i + 1}{i === 2 ? " (optional)" : ""}</span>
            <select name={k} defaultValue={current[i] ?? ""} className="tap mt-1 block w-full rounded-md border border-line-control bg-panel px-2 py-1.5 sm:w-auto sm:min-w-[200px]">
              <option value="">—</option>
              {all.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}
            </select>
          </label>
        ))}
        <button className="tap rounded-md bg-accent px-3 py-1.5 font-medium text-bg">Compare</button>
      </form>

      {unknown.length > 0 && <UnknownSlugs unknown={unknown} picked={picked} />}

      {picked.length < 2 ? (
        unknown.length === 0 && <p className="mt-10 text-sm text-muted">Pick at least two robots.</p>
      ) : (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-[640px]">
            <thead>
              <tr>
                {/* The stub corner of a comparison table. It names the column
                    of row headers rather than being an unlabelled cell. */}
                <th scope="col" className="w-40">
                  <span className="sr-only">Field</span>
                </th>
                {picked.map((r) => (
                  <th key={r.id} scope="col" className="text-left font-normal pb-3 pr-4 align-bottom">
                    <RobotThumb r={r} size={0} className="!w-full aspect-[4/3] mb-2" sizes="33vw" />
                    <Link href={`/robots/${r.slug}`} className="tap font-medium text-base hover:underline">{r.name}</Link>
                    <div className="text-xs text-muted">{r.company.name}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <Row label="SDK access" cells={picked.map((r) => <SdkBadge key={r.id} value={r.sdk_access} />)} />
              <Row label="SDK note" cells={picked.map((r) => r.sdk_note)} muted />
              <Row label="From" cells={picked.map((r) => usd(entryTier(r)?.price_usd))} />
              <Row label="SDK tier" cells={picked.map((r) => { const t = sdkTier(r); return t ? `${t.tier_name} · ${usd(t.price_usd)}` : "No tier includes an SDK"; })} />
              <Row label="Form" cells={picked.map((r) => FORM_LABELS[r.form])} />
              <Row label="Languages" cells={picked.map((r) => r.languages.join(", "))} />
              <Row label="Open hardware" cells={picked.map((r) => r.open_hardware)} />
              <Row label="LeRobot" cells={picked.map((r) => LEROBOT_LABELS[r.lerobot_support])} />
              <Row label="Simulation" cells={picked.map((r) => r.sim_support ?? "—")} muted />
              <Row label="Availability" cells={picked.map((r) => r.availability ?? "—")} muted />
              <Row label="DoF" cells={picked.map((r) => num(r.dof))} />
              <Row label="Payload" cells={picked.map((r) => num(r.payload_kg, " kg"))} />
              <Row label="Height" cells={picked.map((r) => num(r.height_cm, " cm"))} />
              <Row label="Weight" cells={picked.map((r) => num(r.weight_kg, " kg"))} />
              <Row label="Confidence" cells={picked.map((r) => <ConfidenceMark key={r.id} value={r.confidence} note={r.confidence_note} />)} />
              <Row label="Confidence note" cells={picked.map((r) => r.confidence_note ?? CONFIDENCE_LABELS[r.confidence])} muted />
              <Row
                label="Last checked"
                cells={picked.map((r) => `${isoDate(r.last_checked)} · ${freshness(r.last_checked, todayIso()).age}`)}
                muted
              />
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * What to say when a slug in the link named nothing.
 *
 * Dropping it silently and falling through to "Pick at least two robots" reads
 * as the reader's mistake when it is the link's, so the slug is named, the two
 * reasons a compare link goes stale are given, and the one next step depends on
 * how much of the link survived. Bordered and full-contrast, like a stale fact
 * on the index: colour on this site only ever means SDK state.
 */
function UnknownSlugs({ unknown, picked }: { unknown: string[]; picked: RobotFull[] }) {
  return (
    <p
      className="mt-6 max-w-[70ch] rounded-md border border-muted bg-panel px-4 py-3 text-sm"
      data-unknown-count={unknown.length}
    >
      Nothing in the index has the {unknown.length === 1 ? "slug" : "slugs"}{" "}
      {unknown.map((slug, i) => (
        <span key={slug}>
          {i > 0 && (i === unknown.length - 1 ? " or " : ", ")}
          <span className="break-all" data-unknown-slug={slug}>
            &ldquo;{echoSlug(slug)}&rdquo;
          </span>
        </span>
      ))}
      . The link may be out of date, or the robot may have been dropped for being over $25K.{" "}
      {picked.length >= 2 ? (
        <>The other two are compared below; pick a replacement above to add a third.</>
      ) : picked.length === 1 ? (
        <>{picked[0].name} is kept in the picker above — pick one more to compare it.</>
      ) : (
        <>
          Pick two robots above, or{" "}
          <Link href="/" className="text-accent hover:underline">
            browse the index
          </Link>
          .
        </>
      )}
    </p>
  );
}

function Row({ label, cells, muted }: { label: string; cells: React.ReactNode[]; muted?: boolean }) {
  return (
    <tr className="border-t border-line align-top">
      <th className="text-left font-normal text-muted py-2 pr-4">{label}</th>
      {cells.map((c, i) => <td key={i} className={`py-2 pr-4 ${muted ? "text-muted" : ""}`}>{c}</td>)}
    </tr>
  );
}
