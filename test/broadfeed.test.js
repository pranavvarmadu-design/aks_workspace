import test from 'node:test';
import assert from 'node:assert/strict';
import { finalise } from '../core/collect.js';
import { DEFAULT_PROFILE } from '../core/config.js';

test('all-subject feeds keep only listings in her field or naming a core skill', () => {
  const j = (title, broadFeed) => ({ title, company: 'Harvard University', url: `https://x/${title}`, market: 'US', university: true, broadFeed });
  const kept = finalise([
    j('Staff Research Associate, Linguistics', true),
    j('Predoctoral Research Associate in Finance', true),
    j('Postdoctoral Fellow in Plant Biology', true),
    j('HMS - Postdoctoral Fellow in Cell Biology', true),
    j('Postdoctoral Associate', false),
  ], DEFAULT_PROFILE).map((x) => x.title);
  assert.deepEqual(kept.sort(), ['HMS - Postdoctoral Fellow in Cell Biology', 'Postdoctoral Associate', 'Postdoctoral Fellow in Plant Biology']);
});

test('separate postings with the same generic title are kept; overseas campuses are not tier 1', async () => {
  const { isTier1Employer } = await import('../core/screen.js');
  const j = (n) => ({ title: 'Post Dr Assoc', company: 'Cornell University', location: 'Ithaca, NY', url: `https://x/${n}`, market: 'US', university: true });
  assert.equal(finalise([j(1), j(2), j(1)], DEFAULT_PROFILE).length, 2);
  assert.ok(!isTier1Employer({ company: 'New York University Abu Dhabi', location: 'Abu Dhabi, United Arab Emirates' }));
  assert.ok(isTier1Employer({ company: 'New York University', location: 'New York, NY' }));
});
