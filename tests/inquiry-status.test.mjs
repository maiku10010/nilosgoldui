import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inquiryAgeDays, inquiryBucket, inquiryMatchesTab } from '../src/inquiryStatus.ts';

test('quoted pending inquiry has the same badge status and tab classification', () => {
  assert.equal(inquiryBucket('Pending', 100000), 'Quoted');
  assert.equal(inquiryMatchesTab('Pending', 100000, 'Quoted'), true);
  assert.equal(inquiryMatchesTab('Pending', 100000, 'Pending'), false);
  assert.equal(inquiryMatchesTab('Pending', 0, 'Pending'), true);
});

test('converted and closed inquiries share their tab and badge categories', () => {
  assert.equal(inquiryBucket('Finished', 100000), 'Converted to job');
  assert.equal(inquiryMatchesTab('Approved', 0, 'Converted to job'), true);
  assert.equal(inquiryMatchesTab('Rejected', 0, 'Closed'), true);
});

test('quote age measures calendar days and handles missing or future dates', () => {
  assert.equal(inquiryAgeDays('2026-10-19', '2026-12-03'), 45);
  assert.equal(inquiryAgeDays('2026-12-04', '2026-12-03'), 0);
  assert.equal(inquiryAgeDays('', '2026-12-03'), null);
});
