import { ImageResponse } from "next/og";
import { companySummary, robotCountLabel } from "@/lib/company";
import { getRobots } from "@/lib/data";
import { isoDate, usd } from "@/lib/format";
import { OG, OG_CONTENT_TYPE, OG_SDK, OG_SIZE, nameSize, ogFonts } from "@/lib/og";
import { SITE_NAME } from "@/lib/site";
import { SDK_LABELS, type SdkAccess } from "@/lib/types";

export const alt =
  "Maker card: the company, how many of its robots are in the index, their SDK mix and the cheapest entry price.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

/** The same makers the page prerenders: everyone with a robot in the index. */
export async function generateStaticParams() {
  const robots = await getRobots();
  return Array.from(new Set(robots.map((r) => r.company.slug))).map((slug) => ({ slug }));
}

/** What an SDK state means for a buyer, in the fewest words that fit a tile. */
const BLURB: Record<SdkAccess, string> = {
  full: "SDK on every unit",
  gated: "SDK on one tier only",
  none: "No developer SDK",
};

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [all, fonts] = await Promise.all([getRobots(), ogFonts()]);
  const summary = companySummary(all, slug);

  // The page 404s for a slug no maker answers to; the card says so rather than
  // throwing, because a crawler can ask for the image before the page.
  if (!summary) {
    return new ImageResponse(<Fallback slug={slug} />, { ...OG_SIZE, fonts });
  }

  const { company, robots, mix, cheapest, oldest, newest } = summary;
  const count = robotCountLabel(robots.length);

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
          padding: "52px 64px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 24, color: OG.muted }}>{`${SITE_NAME} · Maker`}</div>
          <div
            style={{
              fontSize: nameSize(company.name),
              fontWeight: 600,
              letterSpacing: "-0.03em",
              lineHeight: 1.05,
              marginTop: 14,
            }}
          >
            {company.name}
          </div>
          <div style={{ fontSize: 26, color: OG.muted, marginTop: 14 }}>
            {company.country ? `${count} · ${company.country}` : count}
          </div>
        </div>

        {/* The only colour on the card, as everywhere else: SDK state. */}
        <div style={{ display: "flex", gap: 16 }}>
          {mix.map((m) => (
            <div
              key={m.state}
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                backgroundColor: OG.panel,
                border: `2px solid ${OG_SDK[m.state].edge}`,
                borderRadius: 14,
                padding: "18px 24px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  fontSize: 25,
                  color: OG_SDK[m.state].fg,
                }}
              >
                <div
                  style={{
                    width: 11,
                    height: 11,
                    borderRadius: 6,
                    backgroundColor: OG_SDK[m.state].fg,
                    marginRight: 10,
                  }}
                />
                {`SDK ${SDK_LABELS[m.state]}`}
              </div>
              <div
                style={{ fontSize: 42, fontWeight: 600, letterSpacing: "-0.02em", marginTop: 10 }}
              >
                {String(m.count)}
              </div>
              <div style={{ fontSize: 20, color: OG.muted, marginTop: 2 }}>{BLURB[m.state]}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 21, color: OG.muted }}>
                {robots.length === 1 ? "Entry price" : "Cheapest entry price"}
              </div>
              <div
                style={{ fontSize: 56, fontWeight: 600, letterSpacing: "-0.02em", marginTop: 4 }}
              >
                {cheapest != null ? usd(cheapest) : "Quote only"}
              </div>
            </div>
            {/* A range, not just the latest date: a maker whose oldest fact is
                four months old should not unfurl as checked last week. */}
            <div style={{ fontSize: 21, color: OG.muted }}>
              {oldest === newest
                ? `Checked ${isoDate(newest)}`
                : `Checked ${isoDate(oldest)} – ${isoDate(newest)}`}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 20,
              color: OG.muted,
              borderTop: `1px solid ${OG.line}`,
              marginTop: 22,
              paddingTop: 18,
            }}
          >
            Every fact has a source URL and a last-checked date.
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts },
  );
}

function Fallback({ slug }: { slug: string }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: OG.bg,
        color: OG.text,
        fontFamily: "Geist",
      }}
    >
      <div style={{ fontSize: 44, fontWeight: 600, letterSpacing: "-0.02em" }}>
        No maker by that name
      </div>
      <div style={{ fontSize: 24, color: OG.muted, marginTop: 12 }}>
        {`${SITE_NAME} · ${slug.slice(0, 24)}`}
      </div>
    </div>
  );
}
