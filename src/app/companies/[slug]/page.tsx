import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FreshnessMark, SdkBadge } from "@/components/badges";
import { RobotThumb } from "@/components/robot-thumb";
import { companySummary, dueCount, robotCountLabel, sdkMixLabel } from "@/lib/company";
import { getNews, getRobots } from "@/lib/data";
import { STALE_AFTER_DAYS, freshness, isoDate, todayIso, usd } from "@/lib/format";
import { FORM_LABELS, entryTier } from "@/lib/types";

export const revalidate = 3600;

export async function generateStaticParams() {
  const robots = await getRobots();
  return Array.from(new Set(robots.map((r) => r.company.slug))).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const summary = companySummary(await getRobots(), slug);
  if (!summary) return { title: "Not found" };
  const { company, robots, mix, cheapest } = summary;

  // Without its own openGraph block the page would inherit the site-wide one,
  // so every maker would unfurl under the site title beside its own card.
  const count = robotCountLabel(robots.length);
  const title = `${company.name} · ${count}`;
  const description = `${count} by ${company.name}${
    cheapest != null ? `, from ${usd(cheapest)}` : ""
  }. SDK access: ${sdkMixLabel(mix)}. ${company.description ?? "Every fact sourced and dated."}`;

  return {
    title: company.name,
    description,
    alternates: { canonical: `/companies/${slug}` },
    openGraph: { type: "profile", title, description, url: `/companies/${slug}` },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function CompanyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [all, news] = await Promise.all([getRobots(), getNews()]);
  const summary = companySummary(all, slug);
  if (!summary) notFound();
  const { company, robots, oldest, newest } = summary;
  // Computed once on the server, so every age on the page — the rows and the
  // count above them — is measured from the same day.
  const today = todayIso();
  const due = dueCount(robots, today);
  const related = news.filter((n) => n.company_ids.includes(company.id) || n.robot_ids.some((id) => robots.some((r) => r.id === id)));

  return (
    <article>
      <nav className="text-xs text-muted mb-4">
        <Link href="/" className="tap px-1 -ml-1 hover:text-text">Robots</Link>
        <span className="mx-1.5">/</span>
        <span>{company.name}</span>
      </nav>
      <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-none">{company.name}</h1>
      <p className="mt-2 text-muted">
        {company.country ?? ""}
        {company.country && company.website ? " · " : ""}
        {company.website && <a href={company.website} target="_blank" rel="noopener" className="underline hover:text-text">{company.website.replace(/^https?:\/\/(www\.)?/, "")}</a>}
      </p>
      {company.description && <p className="mt-4 max-w-[70ch]">{company.description}</p>}

      <h2 className="mt-10 text-lg font-semibold tracking-tight">Robots in the index</h2>
      {/* A maker whose whole range is four months stale used to read exactly
          like one checked last week. This says how old the range is, and how
          much of it is overdue, before the reader scans a single card. */}
      <p className="mt-2 text-xs text-muted">
        {robotCountLabel(robots.length)}.{" "}
        {oldest === newest ? (
          <>Every one checked {freshness(newest, today).age}, on {isoDate(newest)}.</>
        ) : (
          <>
            Newest check {freshness(newest, today).age} ({isoDate(newest)}), oldest{" "}
            {freshness(oldest, today).age} ({isoDate(oldest)}).
          </>
        )}
      </p>
      {due > 0 && (
        <p className="mt-1 text-xs">
          Due a re-check: {due} of {robots.length}{" "}
          {due === 1 ? "robot has" : "robots have"} gone more than {STALE_AFTER_DAYS} days without one.
        </p>
      )}
      <ul className="mt-3 grid grid-cols-2 lg:grid-cols-4 gap-3">
        {robots.map((r) => (
          <li key={r.id} data-robot-card data-checked={r.last_checked} data-stale={freshness(r.last_checked, today).stale}>
            <Link href={`/robots/${r.slug}`} className="block rounded-lg border border-line bg-panel hover:border-muted overflow-hidden">
              <RobotThumb r={r} size={0} className="!w-full aspect-[4/3] rounded-none border-0" sizes="(min-width: 1024px) 25vw, 50vw" />
              <div className="p-3">
                <div className="font-medium truncate">{r.name}</div>
                <div className="text-xs text-muted">{FORM_LABELS[r.form]}</div>
                <div className="mt-1 flex items-center justify-between gap-2 text-sm">
                  <SdkBadge value={r.sdk_access} />
                  <span className="tabular-nums">{usd(entryTier(r)?.price_usd)}</span>
                </div>
                <div className="mt-1.5">
                  <FreshnessMark checked={r.last_checked} today={today} prefix="checked " />
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <h2 className="mt-10 text-lg font-semibold tracking-tight">News</h2>
      {related.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No buyer-relevant news recorded for {company.name} yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line/60 max-w-[80ch]">
          {related.map((n) => (
            <li key={n.id} className="py-3 text-sm">
              <a href={n.url} target="_blank" rel="noopener" className="font-medium hover:underline">{n.title}</a>
              <p className="mt-1 text-muted">{n.summary}</p>
              <p className="mt-1 text-xs text-muted">{n.category.replace("_", " ")} · {n.publisher ?? ""} · {n.published_at ? isoDate(n.published_at) : ""}</p>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
