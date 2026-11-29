import { test } from 'node:test';
import assert from 'node:assert/strict';
import { labelMoney, unverifiedAmounts } from '../lib/ai/money.ts';

test('rupee fields are pre-labelled; counts, ids and dates are left alone', () => {
  assert.deepEqual(labelMoney({ reported_value_inr: 2240000, number_of_cash_partnerships: 20, due_date: '2027-01-20', effect_on_totals_rupees: { projection: -500000 } }),
    { reported_value_inr: '₹22.4L (2240000 rupees)', number_of_cash_partnerships: 20, due_date: '2027-01-20', effect_on_totals_rupees: { projection: '−₹5L (-500000 rupees)' } });
});

test('a unit slip is flagged; correct and rounded figures are not', () => {
  const data = [{ value: 2240000, projection: 10600000, change: -500000, signed: 12600000, received: 5575000 }];
  assert.deepEqual(unverifiedAmounts('Combined ₹2.24Cr.', data), ['₹2.24Cr']);
  assert.deepEqual(unverifiedAmounts('₹22.40L, ₹1.06Cr, down ₹5L; signed ₹1.26Cr, received ₹55.75L (₹55,75,000). Received ₹0.', data), []);
});

test('invented record links become plain text', async () => {
  const { keepKnownLinks } = await import('../lib/ai/gemini.ts');
  const data = [{ record: '[A](#org:O001)' }];
  assert.equal(keepKnownLinks('[A](#org:O001), [Campaign](#org:SC02), [Task](#)', data), '[A](#org:O001), Campaign, Task');
});
