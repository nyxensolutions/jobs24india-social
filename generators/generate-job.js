#!/usr/bin/env node
// One real vacancy, as one 1080×1350 card.
//
//   node generators/generate-job.js
//
// This is the only content the account posts that a seeker can act on the
// same day, and the only slot whose supply comes from employers rather than
// from the blog. It exists as a single card rather than a carousel because
// the carousel minimum of four is why the job feed never posted: four
// listings are card-ready at the time of writing, so a carousel could have
// run once and then never again.
//
// The honesty gate lives in the app, not here: /api/social/feed only returns
// jobs from a VERIFIED employer with a salary set. A scraped listing can
// never reach this card.

const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const CARD = path.join(__dirname, "card.html");
const WIDTH = 1080;
const HEIGHT = 1350;

function need(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

/** Job ids already posted, so the same vacancy is not posted twice. */
function postedJobIds() {
  const p = path.join(ROOT, "state", "posted.json");
  if (!fs.existsSync(p)) return [];
  try {
    return [...new Set(
      JSON.parse(fs.readFileSync(p, "utf8"))
        .filter(r => r.format === "job" && r.slug)
        .map(r => r.slug),
    )];
  } catch {
    return [];
  }
}

async function fetchJob() {
  const base = process.env.SITE_URL || "https://www.jobs24india.com";
  const url = new URL("/api/social/feed", base);
  url.searchParams.set("slot", "single");
  const exclude = postedJobIds();
  if (exclude.length) url.searchParams.set("exclude", exclude.join(","));

  const res = await fetch(url, { headers: { "x-social-secret": need("SOCIAL_FEED_TOKEN") } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`/api/social/feed ${res.status}: ${body.error || JSON.stringify(body)}`);
  return body;
}

/** "₹15,000 – ₹20,000" / "₹15,000+" — grouped Indian-style by toLocaleString. */
function formatPay(min, max, unit) {
  const n = v => "₹" + Number(v).toLocaleString("en-IN");
  if (min && max && max !== min) return `${n(min)} – ${n(max)}`;
  return n(min) + "+";
}

const JOB_TYPE_HI = {
  FULL_TIME: "पूर्णकालिक", PART_TIME: "अंशकालिक", CONTRACT: "कॉन्ट्रैक्ट",
  TEMPORARY: "अस्थायी", INTERNSHIP: "इंटर्नशिप",
};
const SHIFT_HI = { DAY: "दिन की शिफ्ट", NIGHT: "नाइट शिफ्ट", ROTATIONAL: "रोटेशनल शिफ्ट" };

async function main() {
  const payload = await fetchJob();

  if (!payload.ready || !payload.jobs.length) {
    // No new vacancy since the last post. Normal, and not worth an issue:
    // unlike the blog rotations this one refills whenever an employer posts,
    // so "nothing today" never means "nothing ever again".
    console.log(`[job] nothing to post — ${payload.skipReason ?? "no new card-ready job"}`);
    process.exit(78);
  }

  const job = payload.jobs[0];
  const outDir = path.join(ROOT, "content", `job-${job.id}`);
  fs.mkdirSync(outDir, { recursive: true });

  // Hindi, like every other seeker-facing card. The area name comes from the
  // app's controlled vocabulary when the job has one, so a caption cannot end
  // up with four spellings of the same place.
  const where = [job.areaHi, job.cityHi || job.cityEn].filter(Boolean).join(", ");
  const chips = [
    where,
    JOB_TYPE_HI[job.jobType] || null,
    SHIFT_HI[job.shiftType] || null,
    job.vacancies > 1 ? `${job.vacancies} पद` : null,
  ].filter(Boolean);

  const slide = {
    kind: "job",
    role: job.title,
    company: job.company,
    payLabel: job.salaryUnit === "daily" ? "रोज़ का" : "महीने का",
    pay: formatPay(job.salaryMin, job.salaryMax, job.salaryUnit),
    chips,
    cta: "👉 अभी अप्लाई करें — लिंक बायो में",
  };

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    await page.addInitScript(
      ({ slide, tag }) => { window.__SLIDE__ = { slide, meta: { index: 1, total: 1, tag } }; },
      { slide, tag: job.categoryHi || job.categoryEn },
    );
    await page.goto("file://" + CARD.replace(/\\/g, "/"), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);

    const ok = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.cssText = "position:absolute;visibility:hidden;font-size:100px";
      probe.textContent = "नौकरी";
      document.body.append(probe);
      probe.style.fontFamily = "__nope__";
      const a = probe.getBoundingClientRect().width;
      probe.style.fontFamily = '"Noto Sans Devanagari", sans-serif';
      const b = probe.getBoundingClientRect().width;
      probe.remove();
      return Math.abs(a - b) > 1;
    });
    if (!ok) throw new Error("Noto Sans Devanagari did not load — Hindi would render as tofu boxes.");

    const box = await page.evaluate(() => {
      const b = document.querySelector(".split-body");
      return { scroll: b.scrollHeight, client: b.clientHeight };
    });
    if (box.scroll > box.client + 2) {
      throw new Error(`card text overflows (${box.scroll}px in ${box.client}px) — the job title is too long`);
    }

    const file = path.join(outDir, "01.png");
    await page.locator(".card").screenshot({ path: file });
    await page.close();

    const manifest = {
      // The job id, not a blog slug: this is what keeps the same vacancy from
      // being posted twice.
      slug: job.id,
      format: "job",
      lang: "hi",
      title: `${job.title} — ${job.company}`,
      tag: job.categoryEn,
      company: job.company,
      city: job.cityEn,
      pay: slide.pay,
      url: job.url,
      // Permanent; `url` dies when the listing expires.
      searchUrl: job.searchUrl,
      files: [path.relative(ROOT, file).replace(/\\/g, "/")],
      generatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
    console.log(`[job] ${job.title} at ${job.company} (${job.cityEn}) — ${slide.pay}`);
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error("[job] ERROR:", err.message);
  process.exit(1);
});
