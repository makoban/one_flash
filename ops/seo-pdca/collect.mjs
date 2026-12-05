import { readFile } from "node:fs/promises";
import { env } from "node:process";
import { Pool } from "pg";

const origin = "https://oneflash.bantex.jp";
const guides = ["/examples/cafe", "/examples/flower", "/examples/build"];
const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" });
const now = new Date();
const reportDate = calendar.format(now);
const today = new Date(reportDate + "T00:00:00+09:00");
const day = (offset) => new Date(today.getTime() + offset * 86_400_000);
const date = (offset) => calendar.format(day(offset));

async function traffic() {
  const connectionString = env.ONEFLASH_TRAFFIC_CREDENTIAL_FILE
    ? (await readFile(env.ONEFLASH_TRAFFIC_CREDENTIAL_FILE, "utf8")).trim()
    : env.DATABASE_URL;
  if (!connectionString?.startsWith("postgres")) throw new Error("Database credential unavailable");
  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10_000,
    statement_timeout: 12_000,
    max: 1,
  });
  try {
    const { rows } = await pool.query(`WITH periods(name, first, end_at) AS (
        VALUES ('yesterday', $1::timestamptz, $2::timestamptz),
          ('last7', $3::timestamptz, $2::timestamptz),
          ('previous7', $4::timestamptz, $3::timestamptz)
      ), events AS (
        SELECT *, COALESCE(NULLIF(session_id, ''), user_id::text, id::text) AS visit,
          lower(split_part(split_part(COALESCE(referrer, ''), '://', 2), '/', 1)) AS ref_host
        FROM opf_ad_events
        WHERE created_at >= $4::timestamptz AND created_at < $2::timestamptz
      ), classified AS (
        SELECT *, CASE
          WHEN lower(utm_medium) IN ('cpc', 'ppc', 'paid_social')
            OR utm_content ~ '(^|[|])(gclid|twclid):' THEN '広告'
          WHEN lower(utm_source) IN ('chatgpt.com', 'chatgpt', 'perplexity', 'perplexity.ai', 'copilot', 'gemini')
            OR ref_host IN ('chatgpt.com', 'chat.openai.com', 'www.perplexity.ai', 'perplexity.ai', 'copilot.microsoft.com', 'gemini.google.com') THEN 'AI参照'
          WHEN lower(utm_medium) = 'organic' OR ref_host ~ '(^|[.])google[.](com|co[.]jp|jp)$'
            OR ref_host IN ('www.bing.com', 'bing.com', 'search.yahoo.co.jp') THEN '検索'
          WHEN lower(utm_source) IN ('x', 'twitter', 'instagram', 'facebook', 'line')
            OR ref_host IN ('x.com', 't.co', 'l.instagram.com', 'www.facebook.com') THEN 'SNS'
          WHEN NULLIF(utm_source, '') IS NOT NULL OR (ref_host <> '' AND ref_host <> 'oneflash.bantex.jp') THEN 'その他'
          ELSE '直接・不明' END AS source
        FROM events
      )
      SELECT p.name AS period, e.source, GROUPING(e.source) = 1 AS total,
        count(*) FILTER (WHERE e.event_type = 'page_view')::int AS pv,
        count(DISTINCT e.visit) FILTER (WHERE e.event_type = 'page_view')::int AS visits,
        count(DISTINCT e.visit) FILTER (WHERE e.event_type = 'cta_click')::int AS cta,
        count(DISTINCT e.visit) FILTER (WHERE e.event_type = 'form_start')::int AS form,
        count(DISTINCT e.visit) FILTER (WHERE e.event_type = 'generate_start')::int AS generate,
        count(DISTINCT e.visit) FILTER (WHERE e.event_type = 'generate_complete')::int AS previews,
        count(DISTINCT e.visit) FILTER (WHERE e.event_type = 'checkout_start')::int AS checkout,
        count(DISTINCT e.visit) FILTER (WHERE e.event_type = 'subscribed')::int AS purchases
      FROM periods p LEFT JOIN classified e ON e.created_at >= p.first AND e.created_at < p.end_at
      GROUP BY p.name, GROUPING SETS ((), (e.source))
      ORDER BY p.name, total DESC, visits DESC, source`, [day(-1), today, day(-7), day(-14)]);
    const totals = rows.filter((row) => row.total);
    const sources = rows.filter((row) => row.period === "last7" && !row.total && row.source && row.visits);
    return {
      periods: Object.fromEntries(totals.map(({ period, total, source, ...values }) => [period, values])),
      sourcesLast7: sources.map(({ source, visits }) => ({ source, visits })),
    };
  } finally {
    await pool.end();
  }
}

async function fetchJson(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.json();
}

async function search() {
  const { GOOGLE_GSC_CLIENT_ID, GOOGLE_GSC_CLIENT_SECRET, GOOGLE_GSC_REFRESH_TOKEN } = env;
  if (!GOOGLE_GSC_CLIENT_ID || !GOOGLE_GSC_CLIENT_SECRET || !GOOGLE_GSC_REFRESH_TOKEN) throw new Error("Search Console credentials unavailable");
  const token = await fetchJson("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: GOOGLE_GSC_CLIENT_ID,
      client_secret: GOOGLE_GSC_CLIENT_SECRET,
      refresh_token: GOOGLE_GSC_REFRESH_TOKEN,
    }),
  });
  const site = encodeURIComponent(origin + "/");
  const headers = { Authorization: "Bearer " + token.access_token, "Content-Type": "application/json" };
  const currentPeriod = { startDate: date(-9), endDate: date(-3) };
  const previousPeriod = { startDate: date(-16), endDate: date(-10) };
  async function query(period, dimensions) {
    const url = "https://www.googleapis.com/webmasters/v3/sites/" + site + "/searchAnalytics/query";
    const result = await fetchJson(url, {
      method: "POST", headers,
      body: JSON.stringify({ ...period, type: "web", dataState: "final", dimensions, rowLimit: 20 }),
    });
    return result.rows ?? [];
  }
  const [current, previous, pages, searches] = await Promise.all([
    query(currentPeriod, []), query(previousPeriod, []),
    query(currentPeriod, ["page"]), query(currentPeriod, ["query"]),
  ]);
  const counts = (rows) => ({ impressions: rows[0]?.impressions ?? 0, clicks: rows[0]?.clicks ?? 0 });
  return { ...currentPeriod, current: counts(current), previous: counts(previous), pages, searches };
}

async function health() {
  const paths = ["/", ...guides, "/create", "/robots.txt", "/sitemap.xml", "/llms.txt"];
  return Promise.all(paths.map(async (path) => {
    try {
      const response = await fetch(origin + path, { signal: AbortSignal.timeout(10_000) });
      const body = await response.text();
      const checks = {};
      if (path === "/" || guides.includes(path)) {
        checks.canonical = body.includes('rel="canonical" href="' + origin + path + '"')
          || (path === "/" && body.includes('rel="canonical" href="' + origin + '"'));
        checks.preview = body.includes('href="/create"');
        checks.structured = body.includes('type="application/ld+json"');
      }
      if (path === "/sitemap.xml") checks.guides = guides.every((guide) => body.includes(origin + guide));
      if (path === "/robots.txt") checks.aiCrawler = body.includes("User-Agent: OAI-SearchBot");
      if (path === "/llms.txt") checks.currentOffer = guides.every((guide) => body.includes(origin + guide));
      return { path, status: response.status, checks };
    } catch {
      return { path, status: null, checks: {} };
    }
  }));
}

const results = await Promise.allSettled([traffic(), search(), health()]);
for (const [index, result] of results.entries()) {
  if (result.status === "rejected") {
    const code = result.reason?.code;
    const suffix = typeof code === "string" && /^[A-Z0-9_]+$/.test(code) ? " (" + code + ")" : "";
    console.error(["Traffic", "Search Console", "Public checks"][index] + " unavailable" + suffix);
  }
}
const [trafficData, searchData, healthData] = results.map((result) => result.status === "fulfilled" ? result.value : null);
console.log(JSON.stringify({
  checkedAt: now.toISOString(), reportDate, trafficDate: date(-1),
  traffic: trafficData, search: searchData, health: healthData,
}, null, 2));
