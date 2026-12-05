# Twice-weekly refresh of the hosted job finder

Run by Claude from a scheduled task (or by hand). Hosted app:
https://claude.ai/artifact/8JGeUu7GSr9DqrjZgUmYG7 (shared database collections `jobs` and `meta`).

This container cannot reach job sites, so pages are collected with the **Firecrawl** connector,
saved, and processed by `scripts/refresh.mjs`, which applies the app's own collectors, filters
and ranking. Budget: about 60–100 Firecrawl credits per run; never more than 150. If Firecrawl
reports fewer than 200 credits left, skip reading postings (step 5) and say so in the report.

Set `W=$SCRATCHPAD/refresh-$(date +%F)` (any scratch directory) and `SINCE` = the date of the
last run, from `meta/status.lastRun` (step 1).

## 1. Read what the app holds

- `ArtifactData` `get` `meta/status` → note `lastRun` and the document `version`.
- `ArtifactData` `list` collection `jobs`, `query.limit` 1000, `out_dir` `$W/existing`.

## 2. Collect (Firecrawl `firecrawl_scrape`, `maxAge: 0`)

**HigherEdJobs subject feeds** (US), `formats: ["query"]`, one call each, for catID 49, 54, 123,
52, 53, with this prompt (put SINCE in):

> This is an RSS feed. List every item whose pubDate is on or after SINCE, one per line, exactly
> in this form: JobCode<TAB>title<TAB>employer<TAB>location<TAB>YYYY-MM-DD. JobCode is the number
> after JobCode= in the link; employer and location come from the description 'Employer
> (Location)'. If none, output NONE. Output nothing else.

URL: `https://www.higheredjobs.com/rss/categoryFeed.cfm?catID=<N>`. Write all answer lines to
`$W/small.tsv`, appending a sixth column with the feed name (49 Plant and Soil Science,
54 Ecology, Environmental Science and Forestry, 123 Horticulture, 52 Entomology, 53 Food Science).

**HigherEdJobs all-subject feeds**, `formats: ["rawHtml"]`, catID 100 and 150. The result is
saved to a file by the tool; pass each file with `--feed`.

**jobs.ac.uk** (UK), `formats: ["rawHtml"]`, URL
`https://www.jobs.ac.uk/search/?keywords=<kw>&sortOrder=1&pageSize=100` for: `botany`,
`pollination`, `plant%20postdoctoral`, `plant%20ecology`, `plant%20cell%20biology`. Pass each saved
file with `--jac`. (Since its November 2026 incident the site returns few results for multi-word
searches; the parser reads both its old and new layouts.)

**NTU Singapore**, `formats: ["query"]`, `waitFor: 4000`,
`https://ntu.wd3.myworkdayjobs.com/Careers?q=plant`, prompt: list requisition id, title, posted,
URL. Only plant-field research fellow / postdoc roles count; add any new one by hand (doc id
`ntu<requisition id>`, market `SG`, company `Nanyang Technological University`). **NUS**: same at
`https://nus.wd3.myworkdayjobs.com/NUS?q=plant`; it has often been down ("Workday is currently
unavailable") — note it and move on.

## 3. Process

```
node scripts/refresh.mjs --existing $W/existing/jobs --tsv $W/small.tsv \
  --feed <catID100 file> --feed <catID150 file> --jac <file> [--jac <file> ...] \
  --today YYYY-MM-DD --out $W
```

It prints the new listings ranked, and the closed or stale ones to remove, and writes
`$W/writes.json` (ArtifactData batch entries) and `$W/summary.json`.

## 4. Check by eye before writing

Remove from `writes.json` any new listing that is plainly outside plant biology, botany,
pollination, plant/floral ecology, plant biochemistry or her core skills (examples dropped
before: marine microbiology, fish ecology, AI/remote-sensing modelling, computer vision,
design schools). Ranking already lowers genetics/biotech-heavy posts; keep those but do not
lead the email with them.

## 5. Read the best postings

For the top 6 new listings by relevance (and any Top priority ones), `firecrawl_scrape` the
posting URL with `formats: ["query"]` and the prompt:

> From this job posting answer in 5 short lines: 1) Research topic and lab/PI in one sentence.
> 2) Department. 3) Key required skills or methods (comma list). 4) Visa sponsorship: quote the
> sentence if any mention, else 'not mentioned'. 5) Closing date or review date, else 'not stated'.

Put a one-paragraph `description` (and `closes`, if stated) into that listing's file in
`$W/docs/`. Drop any that turn out to be outside her field (step 4 rule).

## 6. Write to the app

`ArtifactData` `batch` with the entries in `writes.json` (at most 50 per call), plus an `update`
of `meta/status` (pin `if_version` to the version from step 1) with `lastRun` (now, ISO) and a
one-line `note` naming the sources read and any that were down.

## 7. Email her — only if there is something new worth her time

Send with Gmail `send_message` (both `htmlBody` and plain `body`, `includeSignature: true`) to
the address given in the scheduled task's prompt. Subject: `New postdoc listings – <D Month>`.
Structure: closing within 10 days first; then the best new fits with one line each (topic, lab,
closing date, visa line, link); then weaker fits in a short list saying why they are weaker; a
line on posts removed because they closed; the app link
https://claude.ai/artifact/8JGeUu7GSr9DqrjZgUmYG7. Be honest about weak weeks. Never claim
skills for her or describe a fit more strongly than the posting supports.

If nothing new is worth emailing, do not email. Never send more than one email per run.

## 8. Report

End with a short report: sources read (and any down), listings added and removed, whether an
email was sent, and Firecrawl credits used (`firecrawl_credit_usage`).
