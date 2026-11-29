import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJobsAcUk, dayMonthToIso, closingToIso } from '../core/collectors.js';
import { finalise } from '../core/collect.js';
import { DEFAULT_PROFILE } from '../core/config.js';

const result = (code, title, employer, location, dept = '', placed = '05 Nov', closes = '01 Dec') => `
<div class="j-search-result__result ie-border-left" data-advert-id="1">
  <div class="j-search-result__text">
    <a href="https://www.jobs.ac.uk/job/${code}/slug">
      ${title}
    </a>
    <div class="j-search-result__department">${dept}</div>
    <div class="j-search-result__employer"><b>${employer}</b></div>
    <div>Location:
      ${location}
    </div>
    <div class="j-search-result__info"><strong>Salary: </strong> £39,000 to £46,500 </div>
    <div><strong>Date Placed: </strong>${placed}</div>
  </div>
  <div class="j-search-result__date-logos"><div class="j-search-result__date">
    <span class="j-search-result__date-span j-search-result__date">Closes</span>
    <span class="j-search-result__date-span j-search-result__date--blue ">${closes}</span>
  </div></div>
</div>`;

const html = '<html>' + [
  result('DTN868', 'Postdoctoral Researcher', 'John Innes Centre, Norwich', 'Norwich'),
  result('DTL551', 'Postdoctoral Research Associate', 'University of Oxford', 'Oxford', '', '29 Oct', '24 Nov'),
  result('DTJ486', 'PhD Studentship: Manipulating Meiotic Crossover Control in Wheat', 'University of East Anglia', 'Norwich', 'John Innes Centre'),
].join('') + '</html>';

test('jobs.ac.uk search results parse', () => {
  const today = new Date('2026-11-14T00:00:00Z');
  const jobs = parseJobsAcUk(html, today);
  assert.equal(jobs.length, 3);
  assert.deepEqual(
    { id: jobs[0].id, title: jobs[0].title, company: jobs[0].company, location: jobs[0].location, url: jobs[0].url, postedAt: jobs[0].postedAt, closes: jobs[0].closes },
    { id: 'jacDTN868', title: 'Postdoctoral Researcher', company: 'John Innes Centre, Norwich', location: 'Norwich', url: 'https://www.jobs.ac.uk/job/DTN868', postedAt: '2026-11-05', closes: '2026-12-01' },
  );
  assert.equal(dayMonthToIso('20 Dec', today), '2025-12-20', 'a posting date in the future is last year');
  assert.equal(closingToIso('15 Mar', today), '2027-03-15', 'a closing date already past is next year');
  assert.equal(closingToIso('24 Nov', today), '2026-11-24');
});

test('jobs.ac.uk listings keep postdocs at institutes and drop studentships', () => {
  const raw = parseJobsAcUk(html, new Date('2026-11-14T00:00:00Z')).map((j) => ({ ...j, market: 'EMEA', university: true }));
  const titles = finalise(raw, DEFAULT_PROFILE).map((j) => `${j.title} @ ${j.company}`);
  assert.ok(titles.includes('Postdoctoral Researcher @ John Innes Centre, Norwich'));
  assert.ok(titles.includes('Postdoctoral Research Associate @ University of Oxford'));
  assert.ok(!titles.some((t) => /Studentship/.test(t)));
});

test('UK plant institutes count as academic employers', async () => {
  const { classify } = await import('../core/collect.js');
  for (const company of ['John Innes Centre', 'Rothamsted Research', 'Royal Botanic Gardens, Kew', 'Earlham Institute'])
    assert.equal(classify({ company, market: 'EMEA', title: 'Postdoctoral Scientist' })?.category, 'university', company);
});

test('jobs.ac.uk card layout (November 2026) parses', () => {
  const card = '<div id="jobs"><a class="group m-3.5 flex" href="https://www.jobs.ac.uk/job/DTS614/postdoctoral-research-associate"><div class="mb-2.5"><span class="truncate">Academic &amp; Research</span><span class="shrink-0">Closes 4 Dec</span></div><h3 class="m-0">Postdoctoral Research Associate</h3><div class="text-muted">The University of Edinburgh · Scotland · Placed 20 Nov</div><div class="mt-3"><span class="min-w-0 font-bold text-navy">£41,885 to £49,798 per annum</span><span>Read description</span></div></a></div>';
  const [j] = parseJobsAcUk(card, new Date('2026-11-29T00:00:00Z'));
  assert.deepEqual({ id: j.id, title: j.title, company: j.company, location: j.location, postedAt: j.postedAt, closes: j.closes, url: j.url },
    { id: 'jacDTS614', title: 'Postdoctoral Research Associate', company: 'The University of Edinburgh', location: 'Scotland', postedAt: '2026-11-20', closes: '2026-12-04', url: 'https://www.jobs.ac.uk/job/DTS614' });
});
