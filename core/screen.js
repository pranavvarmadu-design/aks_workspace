// Rule-based first pass over a listing's text: the "30-second screen".
// It flags; it never hides a listing. The analyst agent does the careful read.

// Techniques that, when REQUIRED, have repeatedly ruled her out.
export const DEFAULT_BLOCKERS = [
  'molecular cloning', 'cloning', 'vector design', 'protein expression', 'protein purification',
  'transcriptomic', 'rna-seq', 'qpcr', 'rt-qpcr', 'gene expression analysis', 'crispr',
  'qtl', 'gwas', 'quantitative genetics', 'genomic', 'ngs', 'bioinformatic', 'python', 'scripting',
  'geospatial', 'remote sensing', 'species distribution model', 'stable isotope', 'high-throughput screening',
  'lc-ms', 'mammalian cell culture', 'animal model', 'machine learning',
];

// Her core skills. A listing that asks for any of these goes to the top of the list.
export const CORE_SKILLS = [
  ['Ultrastructure', /ultrastructur/i],
  ['Cell biology', /cell biolog/i],
  ['Developmental biology', /developmental biolog|plant development|\b(floral|flower|leaf|root|seed|reproductive|organ) development/i],
  ['Microscopy', /microscop/i],
  ['Pollination', /pollinat/i],
  ['Ecology', /ecolog/i],
  // Her closest fields: counted on top of Pollination and Ecology, so they rank higher still.
  ['Plant pollination', /plant[- ]pollinat|plant[-–\s]+pollinator|pollination (biology|of (crops|plants|flowers))|crop pollinat/i],
  ['Floral ecology', /floral (ecolog|biolog|trait|reward|resource|visitor|display)|flower ecolog|\bnectar/i],
  ['Plant ecology', /plant (community |population |reproductive )?ecolog|vegetation ecolog/i],
  ['Bee pollination', /\b(bees?|bumble ?bees?|honey ?bees?|apis|apidae)\b/i],
  ['Biodiversity conservation', /biodiversity|conservation (biolog|science|ecolog|genetics)|plant conservation|species conservation/i],
  ['HPLC', /\bu?hplc\b|\buplc\b|liquid chromatograph/i],
  ['Plant biochemistry', /plant biochem|phytochem/i],
  ['ICP-MS', /\bicp-?(ms|oes|aes)\b|inductively coupled plasma/i],
  ['GC-MS', /\bgc-?ms\b|\bgc\/ms\b|gas chromatograph/i],
  ['Metabolite profiling', /metabolit|metabolom|plant extract|biochemical profil/i],
];
export function coreSkillMatches(job) {
  const title = job.title || '';
  const text = `${title}\n${job.description || ''}`;
  return CORE_SKILLS.filter(([, re]) => re.test(text)).map(([name, re]) => ({ name, inTitle: re.test(title) }));
}

// Work where she is genuinely competitive.
export const DEFAULT_STRENGTHS = [
  'anatomy', 'histolog', 'ultrastructure', 'microscopy', 'imaging', 'morpholog', 'developmental biology',
  'floral', 'flower', 'pollinat', 'nectar', 'reproductive biology', 'herbarium', 'collections', 'phenology',
  'field work', 'fieldwork', 'field experiment', 'field trial', 'agronomy', 'plant physiology', 'sample preparation', 'extraction', 'teaching', 'plant structure',
];

const NO_SPONSOR = [
  /(not|unable to|cannot|can't|will not|won't|does not|do not)\s+(be\s+able\s+to\s+)?(provide|offer|support)?\s*(visa\s+)?sponsor/i,
  /no\s+(visa\s+)?sponsorship/i,
  /sponsorship\s+(is\s+)?not\s+(available|provided|offered)/i,
  /must\s+(be|have)\s+(legally\s+)?authori[sz]ed\s+to\s+work/i,
  /without\s+(the\s+need\s+for\s+)?(current\s+or\s+future\s+)?(visa\s+)?sponsorship/i,
  /u\.?s\.?\s+citizens?\s+(or|and)\s+(permanent\s+residents?|green\s+card)/i,
];
const YES_SPONSOR = [/(will|can|may)\s+(provide|offer|support)\s+(visa\s+)?sponsorship/i, /sponsorship\s+(is\s+)?available/i, /\bj-?1\b/i, /\bh-?1b\b/i, /international\s+applicants\s+(are\s+)?(welcome|encouraged)/i];

export function sponsorship(text = '') {
  if (NO_SPONSOR.some((r) => r.test(text))) return 'no';
  if (YES_SPONSOR.some((r) => r.test(text))) return 'yes';
  return null;
}

const INDIA_RE = /\b(india|delhi|ncr|gurgaon|gurugram|noida|faridabad|ghaziabad|mumbai|navi mumbai|thane|pune|bengaluru|bangalore|hyderabad|chennai|kolkata|ahmedabad|vadodara|baroda|chandigarh|lucknow|jaipur|indore|goa|sikkim|baddi|solan|visakhapatnam|vizag)\b/i;
const NCR_RE = /\b(delhi|ncr|gurgaon|gurugram|noida|faridabad|ghaziabad)\b/i;
const SALES_RE = /\b(sales|business development|marketing|territory|medical representative|area manager|key account|pre-?sales)\b/i;
const DEGREE_RE = /\b(b\.?\s?pharm|m\.?\s?pharm|pharm\.?\s?d|mba|pgdm|b\.?\s?tech|m\.?\s?tech|b\.?\s?e\.|chartered accountant)\b/gi;

export const isIndia = (job) => job.market === 'IN' || job.category === 'industry' || INDIA_RE.test(job.location || '');

// Smallest "N years" figure stated next to "experience", e.g. "3-5 years of experience" -> 3.
export function yearsRequired(text = '') {
  const found = [];
  const re = /(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|to|–)\s*\d{1,2})?\s*(?:years?|yrs?)(?:'s)?\s*(?:of\s+)?(?:\w+\s+){0,4}?experience|experience[^.\d]{0,40}?(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|to|–)\s*\d{1,2})?\s*\)?\s*(?:years?|yrs?)/gi;
  for (const m of text.matchAll(re)) found.push(Number(m[1] || m[2]));
  return found.length ? Math.min(...found) : null;
}

export function indiaChecks(job) {
  const text = `${job.title || ''}\n${job.description || ''}`;
  return {
    years: yearsRequired(text),
    industryExperience: /\b(industry|industrial|corporate|gmp|glp|manufacturing)\s+(?:\w+\s+){0,2}experience\b|experience\s+in\s+(?:a\s+|the\s+)?(?:pharmaceutical|agro|seed|biotech|fmcg)\s+(?:industry|company)/i.test(text),
    degrees: [...new Set([...text.matchAll(DEGREE_RE)].map((m) => m[0].replace(/\s+/g, '').toUpperCase().replace(/\.$/, '')))],
    sales: SALES_RE.test(job.title || ''),
    phd: /\bph\.?\s?d\b|doctorate/i.test(text),
    ncr: NCR_RE.test(job.location || ''),
  };
}

const has = (text, term) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(text);

export function screenJob(job, profile = {}) {
  const text = `${job.title || ''}\n${job.description || ''}`;
  const blockers = (profile.blockerTerms?.length ? profile.blockerTerms : DEFAULT_BLOCKERS).filter((t) => has(text, t));
  const core = coreSkillMatches(job);
  // Strengths already counted as core skills are not counted twice.
  const strengths = (profile.strengthTerms?.length ? profile.strengthTerms : DEFAULT_STRENGTHS)
    .filter((t) => has(text, t) && !CORE_SKILLS.some(([, re]) => re.test(t)));
  return {
    hasText: (job.description || '').length > 200,
    sponsorship: !isIndia(job) && (job.market === 'US' || job.category === 'captured') ? sponsorship(text) : null,
    india: isIndia(job) ? indiaChecks(job) : null,
    blockers: [...new Set(blockers)].slice(0, 6),
    strengths: [...new Set(strengths)].slice(0, 6),
    core,
  };
}

// Visa label for a non-India post: 'yes' | 'no' | 'not_mentioned' (posting read, nothing said)
// | 'unchecked' (only a title is known, so it cannot be judged yet). null for India posts.
export function visaStatus(job) {
  if (isIndia(job)) return null;
  const s = sponsorship(`${job.title || ''}\n${job.description || ''}`);
  if (s) return s;
  return (job.description || '').length > 200 ? 'not_mentioned' : 'unchecked';
}

// 0-100 fit for her, used for ranking: field match, strengths, gaps, visa and India flags.
export function relevance(job, profile = {}, baseScore = 0) {
  const s = screenJob(job, profile);
  let r = baseScore;
  // Core skills weigh most: +12 each (up to five), +8 more when named in the title (up to two).
  r += Math.min(5, s.core.length) * 12 + Math.min(2, s.core.filter((c) => c.inTitle).length) * 8;
  r += Math.min(4, s.strengths.length) * 6;
  r -= Math.min(3, s.blockers.length) * 25;
  const visa = visaStatus(job);
  if (visa === 'no') r -= 60;
  if (visa === 'yes') r += 10;
  if (s.india) {
    if (s.india.sales) r -= 60;
    if (s.india.degrees.length) r -= 20;
    if (s.india.years != null && s.india.years >= 3) r -= 10;
    if (s.india.industryExperience) r -= 10;
    if (s.india.phd) r += 10;
    if (s.india.ncr) r += 5;
  }
  // Her priorities: Oxford, Cambridge, Ivy-League-level employers, UC Davis and the states she
  // would like to move to (California, New Jersey, New York, Connecticut) first, then US and UK roles.
  if (!s.india) {
    if (isTopPriority(job)) r += 25;
    if (isUSJob(job) || isUKJob(job)) r += 10;
  }
  if (isBiotechGenetics(job)) r -= 20;
  // Three or more of her known gaps is normally a skip, however good the field match.
  if (s.blockers.length >= 3) r = Math.min(r, 15);
  // No visa sponsorship rules the post out for her, however well it matches.
  if (visa === 'no') r = Math.min(r, 10);
  return Math.max(0, Math.min(100, Math.round(r)));
}

// Tier-1 employers, matched on the employer name: Oxford, Cambridge, Ivy League and Ivy-adjacent,
// every University of California campus, and the universities of NJ, NY and CT.
const TIER_1_RE = /\b(university of oxford|oxford university|university of cambridge|cambridge university|sainsbury laboratory|harvard|yale|princeton|columbia university|university of pennsylvania|upenn|brown university|dartmouth|cornell|stanford|university of chicago|caltech|california institute of technology|duke university|university of california|uc (davis|berkeley|riverside|san diego|los angeles|santa cruz|santa barbara|irvine|merced)|ucla|ucsd|university of southern california|rutgers|new york university|stony brook|university of connecticut|uconn|washington university in st\.? louis)\b/i;
const UK_RE = /\b(united kingdom|england|scotland|wales|northern ireland|london|oxford|cambridge(?!,\s*ma)|edinburgh|\w+shire)\b|\((gb|uk)\)/i;

// Overseas campuses (NYU Abu Dhabi, NYU Shanghai) are not the home university.
const OVERSEAS_CAMPUS_RE = /abu dhabi|shanghai|qatar|doha|singapore/i;
export const isTier1Employer = (job) => !OVERSEAS_CAMPUS_RE.test(`${job.company || ''} ${job.location || ''}`) && TIER_1_RE.test(job.company || '') || /^(ox|cam)\b|university of (oxford|cambridge)/i.test(job.company || '');
export const isUKJob = (job) => UK_RE.test(job.location || '') || /\b(oxford|cambridge|edinburgh|imperial college|nottingham|leeds|sheffield|warwick)\b/i.test(job.company || '') && !/,\s*(MA|Massachusetts)\b/.test(job.location || '');
export const isUSJob = (job) => job.market === 'US';
// The states she would like to move to.
const MOVE_STATES_RE = /,\s*(CA|NJ|NY|CT)\b|\b(california|new jersey|new york|connecticut)\b/i;
export const isMoveState = (job) => isUSJob(job) && MOVE_STATES_RE.test(job.location || '');
export const isTopPriority = (job) => isTier1Employer(job) || isMoveState(job);

// Biotechnology and genetics work is outside her skills notes: label it and rank it lower.
// Applies to university and research posts; India industry keeps its Biotech sector as asked.
const BIOTECH_GENETICS_RE = /\b(biotechnolog\w*|bio-?engineer\w*|genetic\w*|genetically|transgen\w*|gene editing|genome editing|crispr|gene silencing)/i;
export const isBiotechGenetics = (job) => !isIndia(job) && BIOTECH_GENETICS_RE.test(`${job.title || ''}\n${job.description || ''}`);

export const relevanceLevel = (r) => (r >= 50 ? 'High' : r >= 20 ? 'Medium' : 'Low');
