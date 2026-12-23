/**
 * The Open Graph card for `/compare?a=&b=&c=`.
 *
 * A comparison is the link on this site most likely to be pasted into a chat,
 * and it has to say which robots are being compared. That cannot be a
 * file-based `opengraph-image`: Next hands those `params` only, never
 * `searchParams`, so a card for `?a=so-101&b=koch-v1-1` has no way to know what
 * it is drawing. Hence a route handler, pointed at by `openGraph.images` from
 * the page's `generateMetadata`, taking the slugs in its own query.
 *
 * The slugs arrive in the same sorted order as the canonical, so swapping the
 * arguments of a comparison is one image, not two.
 */
import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { COMPARE_SLOTS, compareTitle, resolvePicks } from "@/lib/compare";
import { getRobots } from "@/lib/data";
import { isoDate, usd } from "@/lib/format";
import {
  OG,
  OG_SDK,
  OG_SIZE,
  columnNameSize,
  compareHeadlineSize,
  ogFonts,
} from "@/lib/og";
import { SITE_NAME } from "@/lib/site";
import { SDK_LABELS, entryTier, sdkTier, type RobotFull } from "@/lib/types";

/** Crawlers hit this once per paste; a day of shared cache spares the renderer. */
const CACHE_CONTROL = "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const all = await getRobots();
  // `get` takes the first value of a repeated slot, the same rule the page uses:
  // a slot holds one robot, so `?a=x&a=y` must not grow the card a column.
  const { picked } = resolvePicks(
    COMPARE_SLOTS.map((k) => searchParams.get(k) ?? undefined),
    all,
  );

  // Nothing to compare: no slugs, or none of them named a robot. There is no
  // comparison to draw, so the link unfurls as the site itself. The page never
  // points here in that case — this is for the URL pasted on its own.
  if (picked.length < 2) {
    // A relative Location, so the fallback stays on whichever host was asked —
    // `nextUrl.origin` is localhost behind Vercel's proxy, and a card must not
    // redirect a crawler to another origin.
    return new Response(null, {
      status: 302,
      headers: { Location: "/opengraph-image", "Cache-Control": CACHE_CONTROL },
    });
  }

  const fonts = await ogFonts();
  const headline = compareTitle(picked.map((r) => r.name));
  const checked = picked.map((r) => r.last_checked).sort();
  const oldest = checked[0];
  const newest = checked[checked.length - 1];
  const longest = Math.max(...picked.map((r) => r.name.length));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: OG.bg,
          color: OG.text,
          fontFamily: "Geist",
          padding: "46px 60px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 24, color: OG.muted }}>{`${SITE_NAME} · Compare`}</div>
          <div
            style={{
              fontSize: compareHeadlineSize(headline),
              fontWeight: 600,
              letterSpacing: "-0.03em",
              lineHeight: 1.05,
              marginTop: 12,
            }}
          >
            {headline}
          </div>
        </div>

        {/* One column per robot, in the order of the canonical. The only colour
            is the SDK state, which is also the first thing each column says. */}
        <div style={{ display: "flex", gap: 16 }}>
          {picked.map((r) => (
            <Column key={r.id} r={r} longest={longest} columns={picked.length} />
          ))}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 20,
            color: OG.muted,
            borderTop: `1px solid ${OG.line}`,
            paddingTop: 16,
          }}
        >
          <div>Same fields, every one sourced and dated.</div>
          {/* A range, not the newest: a pair where one side is four months old
              should not unfurl as if both were checked last week. */}
          <div>{oldest === newest ? `Checked ${isoDate(newest)}` : `Checked ${isoDate(oldest)} – ${isoDate(newest)}`}</div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts, headers: { "Cache-Control": CACHE_CONTROL } },
  );
}

/**
 * A tier name, kept to one line.
 *
 * "OpenMANIPULATOR-X (RM-X52-TNM)" wraps a three-column card's price label onto
 * a second line, and three columns of that overflow 630px. The tier name is a
 * muted aside here; the robot page carries it in full.
 */
function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** One robot's column: who it is, what its SDK state is, and what getting in costs. */
function Column({ r, longest, columns }: { r: RobotFull; longest: number; columns: number }) {
  const tone = OG_SDK[r.sdk_access];
  const entry = entryTier(r);
  const sdkT = sdkTier(r);
  // What the entry price actually buys you. On a gated robot the gap between
  // the cheapest unit and the tier that unlocks the SDK is the whole reason to
  // compare, so a quote-only SDK tier says so rather than reading as included:
  // the Go2 Air is $1,600 and cannot be programmed at all.
  const sdkLine = !sdkT
    ? "No tier includes an SDK"
    : sdkT.id === entry?.id
      ? "SDK included at this price"
      : sdkT.price_usd != null
        ? `SDK from ${usd(sdkT.price_usd)} · ${clip(sdkT.tier_name, columns < 3 ? 18 : 12)}`
        : `SDK on ${clip(sdkT.tier_name, columns < 3 ? 18 : 12)} · quote only`;

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        // The columns stretch to the tallest and the prices sit at the bottom of
        // each, so a name that wraps onto a second line does not knock its own
        // price out of line with the ones beside it. Scanning across is the
        // only reason this card exists.
        justifyContent: "space-between",
        backgroundColor: OG.panel,
        border: `2px solid ${tone.edge}`,
        borderRadius: 14,
        padding: columns < 3 ? "22px 26px" : "20px 22px",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 22, color: tone.fg }}>
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: tone.fg,
              marginRight: 9,
            }}
          />
          {`SDK ${SDK_LABELS[r.sdk_access]}`}
        </div>
        <div
          style={{
            fontSize: columnNameSize(longest, columns),
            fontWeight: 600,
            letterSpacing: "-0.02em",
            lineHeight: 1.1,
            marginTop: 12,
          }}
        >
          {r.name}
        </div>
        <div style={{ fontSize: 19, color: OG.muted, marginTop: 4 }}>{r.company.name}</div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 20 }}>
        <div style={{ fontSize: 18, color: OG.muted }}>
          {entry ? `From · ${clip(entry.tier_name, columns < 3 ? 26 : 18)}` : "From"}
        </div>
        <div style={{ fontSize: 40, fontWeight: 600, letterSpacing: "-0.02em", marginTop: 2 }}>
          {usd(entry?.price_usd)}
        </div>
        <div style={{ fontSize: 18, color: OG.muted, marginTop: 4 }}>{sdkLine}</div>
      </div>
    </div>
  );
}
