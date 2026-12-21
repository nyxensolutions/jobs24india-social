#!/usr/bin/env node
// Reports how many posts each rotation has left before it runs dry.
//
//   SOCIAL_FEED_TOKEN=… node scripts/check-runway.js
//
// The bot already shouts when a rotation is empty: `exhausted` opens a
// content-exhausted issue and the account goes quiet. The trouble with that
// signal is its timing — it arrives on the morning there is nothing left to
// post, and writing a Hindi translation takes longer than a morning. So this
// asks the same endpoint the generators ask, a week ahead of them, and reports
// the number rather than waiting for it to reach zero.
//
// Read-only: it fetches, counts and prints. It renders nothing and posts
// nothing, so it is safe to run by hand at any time.

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SITE = process.env.SITE_URL || "https://www.jobs24india.com";

/** Below this many posts left, a line is worth flagging. */
const LOW_WATER = Number(process.env.LOW_WATER || 3);

function need(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

/**
 * The slugs a rotation has already used.
 *
 * Mirrors `loadPostedSlugs` in the generators, including its treatment of rows
 * written before `format` and `lang` existed: those were all Hindi carousels.
 * Keep the two in step — a mismatch here would report a runway the generators
 * do not actually have.
 */
function postedSlugs(format, lang) {
  const p = path.join(ROOT, "state", "posted.json");
  if (!fs.existsSync(p)) return [];
  try {
    const rows = JSON.parse(fs.readFileSync(p, "utf8")).filter(r => r.slug);
    const seen = rows
      .filter(r => (r.format ?? "carousel") === format && (r.lang ?? "hi") === lang)
      .map(r => r.slug);
    return [...new Set(seen)];
  } catch {
    return [];
  }
}

/**
 * The lines that can run out.
 *
 * Reels draw from the one-pager endpoint but keep their own memory, which is
 * why they are a line of their own rather than a share of the Hindi one-pagers
 * — an article can be a one-pager this month and a reel next.
 *
 * Promos are deliberately absent: that bank cycles rather than exhausts, so it
 * has no runway to run out of. Job cards are absent too; their supply is live
 * vacancies, which no amount of writing here can refill.
 */
const LINES = [
  { label: "Hindi carousel",   format: "carousel", lang: "hi", state: ["carousel", "hi"], perWeek: 3 },
  { label: "Hindi one-pager",  format: "onepager", lang: "hi", state: ["onepager", "hi"], perWeek: 2 },
  { label: "English carousel", format: "carousel", lang: "en", state: ["carousel", "en"], perWeek: 1 },
  { label: "English one-pager", format: "onepager", lang: "en", state: ["onepager", "en"], perWeek: 1 },
  { label: "Hindi reel",       format: "onepager", lang: "hi", state: ["reel", "hi"],     perWeek: 1 },
];

async function remainingFor(line) {
  const url = new URL("/api/social/blog", SITE);
  url.searchParams.set("format", line.format);
  url.searchParams.set("lang", line.lang);
  const exclude = postedSlugs(line.state[0], line.state[1]);
  if (exclude.length) url.searchParams.set("exclude", exclude.join(","));

  const res = await fetch(url, { headers: { "x-social-secret": need("SOCIAL_FEED_TOKEN") } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`/api/social/blog ${res.status}: ${body.error || JSON.stringify(body)}`);

  // `remaining` counts articles the rotation has not used; the ones after the
  // first may still fail to build, so it is an upper bound. An older deploy
  // without the field reports nothing rather than guessing.
  return {
    ...line,
    posted: exclude.length,
    remaining: body.exhausted ? 0 : typeof body.remaining === "number" ? body.remaining : null,
  };
}

(async () => {
  const rows = [];
  for (const line of LINES) rows.push(await remainingFor(line));

  const low = [];
  console.log("line                posted  left   covers");
  for (const r of rows) {
    const left = r.remaining === null ? "?" : String(r.remaining);
    const weeks =
      r.remaining === null ? "unknown"
      : r.remaining === 0 ? "nothing — this line is dry"
      : `about ${(r.remaining / r.perWeek).toFixed(1)} week(s) at ${r.perWeek}/week`;
    console.log(`${r.label.padEnd(20)}${String(r.posted).padEnd(8)}${left.padEnd(7)}${weeks}`);
    if (r.remaining !== null && r.remaining < LOW_WATER) {
      low.push(`${r.label}: ${r.remaining} left (${weeks})`);
    }
  }

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `low=${low.length ? "true" : "false"}\n`);
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      `report<<EOF\n${low.join("\n") || "every line is healthy"}\nEOF\n`,
    );
  }

  // Always exits 0. A short runway is news, not a broken job, and a red cross
  // in the Actions tab for something that is working correctly is how real
  // failures stop being noticed.
})().catch(err => {
  console.error(err.message);
  process.exit(1);
});
