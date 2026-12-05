#!/usr/bin/env node
// Refresh step for the hosted job finder, run by Claude (by hand or from the scheduled task).
//
// Claude collects pages with Firecrawl (this container cannot reach job sites), saves them,
// then runs this script. It applies the app's own collectors, filters and ranking, compares
// with what the app already holds, and writes:
//   <out>/docs/<id>.json   one file per new listing (for ArtifactData batch "set")
//   <out>/writes.json      ready-made ArtifactData batch: new listings + removals of closed/stale ones
//   <out>/summary.json     new listings ranked, with core skills and flags, for the email
//
// Inputs (all optional except --existing):
//   --existing DIR   the app's current jobs, saved with ArtifactData list (out_dir) -> DIR/*.json
//   --tsv FILE       HigherEdJobs items from the small feeds:
//                    JobCode<TAB>title<TAB>employer<TAB>location<TAB>YYYY-MM-DD<TAB>feed name
//   --feed FILE      a saved Firecrawl rawHtml JSON of an all-subject HigherEdJobs feed (repeatable)
//   --jac FILE       a saved Firecrawl rawHtml JSON of a jobs.ac.uk search page (repeatable)
//   --today YYYY-MM-DD
//   --max-age-days N listings with no closing date are removed this long after posting (default 90)
//   --out DIR
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { DEFAULT_PROFILE as P } from '../core/config.js';
import { rssCollect, parseJobsAcUk, normaliseJob } from '../core/collectors.js';
import { finalise, scoreJob } from '../core/collect.js';
import { relevance, relevanceLevel, screenJob, visaStatus, isTopPriority, isBiotechGenetics } from '../core/screen.js';

const args = { feed: [], jac: [] };
for (let i = 2; i < process.argv.length; i += 2) {
  const k = process.argv[i].replace(/^--/, ''), v = process.argv[i + 1];
  if (Array.isArray(args[k])) args[k].push(v); else args[k] = v;
}
if (!args.existing || !args.out) {
  console.error('usage: refresh.mjs --existing DIR --out DIR [--tsv FILE] [--feed FILE]... [--jac FILE]... [--today YYYY-MM-DD]');
  process.exit(2);
}
const today = new Date(`${args.today || new Date().toISOString().slice(0, 10)}T00:00:00Z`);
const todayIso = today.toISOString().slice(0, 10);
const maxAge = Number(args['max-age-days'] || 90);
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const rawHtml = (f) => { const d = read(f); return d.rawHtml || d.data?.rawHtml || ''; };

// ---- collect ----
const raw = [];
const report = [];
if (args.tsv && existsSync(args.tsv)) {
  const lines = readFileSync(args.tsv, 'utf8').split('\n').filter((l) => /^\d+\t/.test(l));
  for (const line of lines) {
    const [code, title, company, location, postedAt, feed = ''] = line.split('\t');
    raw.push(normaliseJob('rss', { title, company, location, postedAt, feed, url: `https://www.higheredjobs.com/details.cfm?JobCode=${code}`, market: 'US', university: true }));
  }
  report.push(`HigherEdJobs small feeds: ${lines.length} items`);
}
for (const f of args.feed) {
  const items = await rssCollect(async () => ({ ok: true, text: async () => rawHtml(f) }), { name: 'HigherEdJobs', url: 'https://www.higheredjobs.com/rss/', market: 'US', university: true });
  raw.push(...items.map((j) => normaliseJob('rss', { ...j, university: true, feed: 'all subjects', broadFeed: true })));
  report.push(`HigherEdJobs all-subject feed: ${items.length} items`);
}
for (const f of args.jac) {
  const items = parseJobsAcUk(rawHtml(f), today);
  raw.push(...items.map((j) => normaliseJob('jobs.ac.uk', { ...j, market: 'EMEA', university: true })));
  report.push(`jobs.ac.uk page: ${items.length} items`);
}
// The market comes from the location where it says so (a HigherEdJobs post abroad is not US).
const { marketOf } = await import('../core/config.js');
for (const j of raw) { const m = marketOf(j.location || ''); if (m && m !== j.market) j.market = m; }

// ---- compare with the app ----
const existing = new Map(readdirSync(args.existing).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), read(join(args.existing, f))]));
const knownUrls = new Set([...existing.values()].map((j) => j.url));
const docId = (j) => {
  const h = j.url.match(/JobCode=(\d+)/), a = j.url.match(/jobs\.ac\.uk\/job\/([A-Z0-9]+)/), w = j.url.match(/_(R\d{6,})/);
  return h ? `hej${h[1]}` : a ? `jac${a[1]}` : w ? `ntu${w[1]}` : j.id.replace(/\W+/g, '').slice(-60);
};
const kept = finalise(raw, P);
const fresh = kept.filter((j) => !existing.has(docId(j)) && !knownUrls.has(j.url));

// Closed: closing date passed. Stale: no closing date and posted more than maxAge days ago.
const removals = [];
for (const [id, j] of existing) {
  if (j.closes && j.closes < todayIso) removals.push({ id, why: `closed ${j.closes}`, title: j.title, company: j.company });
  else if (!j.closes && j.postedAt && (today - new Date(j.postedAt)) / 864e5 > maxAge) removals.push({ id, why: `posted ${j.postedAt}, over ${maxAge} days ago`, title: j.title, company: j.company });
}

// ---- write ----
mkdirSync(join(args.out, 'docs'), { recursive: true });
const writes = [];
const summary = [];
for (const j of fresh) {
  const id = docId(j);
  const { score, id: _ignored, broadFeed, ...doc } = j;
  const path = resolve(args.out, 'docs', `${id}.json`);
  writeFileSync(path, JSON.stringify({ ...doc, category: 'university', role: 'postdoc', firstSeen: today.toISOString() }, null, 2));
  writes.push({ op: 'set', collection: 'jobs', doc_id: id, file_path: path });
  const r = relevance(j, P, scoreJob(j, P));
  const s = screenJob(j, P);
  summary.push({
    id, relevance: r, level: relevanceLevel(r), title: j.title, company: j.company, location: j.location, market: j.market,
    url: j.url, postedAt: j.postedAt, closes: j.closes || null, coreSkills: s.core.map((c) => c.name),
    topPriority: isTopPriority(j), biotechGenetics: isBiotechGenetics(j), gaps: s.blockers, visa: visaStatus(j),
  });
}
for (const r of removals) writes.push({ op: 'delete', collection: 'jobs', doc_id: r.id, if_version: 1 });
summary.sort((a, b) => b.relevance - a.relevance);
writeFileSync(join(args.out, 'writes.json'), JSON.stringify(writes, null, 1));
writeFileSync(join(args.out, 'summary.json'), JSON.stringify({ today: todayIso, report, newCount: fresh.length, removed: removals, listings: summary }, null, 2));

console.log(report.join('\n'));
console.log(`kept after filters: ${kept.length}; new: ${fresh.length}; to remove: ${removals.length}; writes: ${writes.length} (ArtifactData batch takes up to 50 per call)`);
for (const s of summary) console.log(`${String(s.relevance).padStart(3)} ${s.level.padEnd(6)} ${s.market.padEnd(4)} ${(s.coreSkills.join(', ') || '-').slice(0, 30).padEnd(30)} ${s.title.slice(0, 60)} @ ${s.company}`);
for (const r of removals) console.log(`remove ${r.id}: ${r.title.slice(0, 50)} @ ${r.company} (${r.why})`);
