import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExpense } from '../src/utils/money.ts';

test('FAC-27 negative pasted values and intermediate typed prefixes never become positive', () => {
  for (const raw of ['-', '-2', '-25', '-25,', '-25,50', ' -25.50 ', '−25', '0']) {
    assert.equal(parseExpense(raw), null);
  }
  assert.equal(parseExpense('25,50'), 25.5);
});

import { getBudgetProgress } from '../src/utils/projectInsights.ts';

test('FAC-28 cap the bar only; zero budget has no ratio', () => {
  const progress = (budget, actual_cost) => getBudgetProgress({budget, financials: {actual_cost}});
  assert.deepEqual(progress(9000, 9500), {percent:105.6, width:100, overrun:500});
  assert.deepEqual(progress(0, 20), {percent:null, width:0, overrun:20});
  assert.deepEqual(progress(null, 20), {percent:null, width:0, overrun:null});
  assert.equal(progress(9000, undefined).percent, null);
  assert.equal(progress(9000, 0).percent, 0);
});

import { getJobHealth, warningText } from '../src/utils/projectInsights.ts';

test('FAC-29 warn at 15%, keep concurrent losses and overruns visible', () => {
  const job = (actual_cost, budget = 90, status = 'completed') => ({
    status, budget, contract_value: 100, financials: {actual_cost, expense_count: actual_cost ? 1 : 0}
  });
  assert.equal(getJobHealth(job(85)).label, 'Low margin');
  assert.equal(getJobHealth(job(82)).label, 'Healthy');
  assert.equal(getJobHealth(job(0, 85, 'approved')).label, 'Low margin');
  assert.match(warningText(job(110), x => x), /unprofitable.*Over budget/);
  assert.equal(getJobHealth(job(110, null, 'in_progress')).label, 'Loss');
  assert.notEqual(getJobHealth(job(0)).label, 'Healthy');
});

import { parseMoney } from '../src/utils/money.ts';

test('FAC-30 validate the entire monetary field and preserve cents', () => {
  for (const raw of ['12,34', '12.34']) {
    assert.equal(parseMoney(raw), 12.34);
    assert.equal(parseExpense(raw), 12.34);
  }
  assert.equal(parseMoney('0'), 0);
  for (const raw of ['12.', '1,2.3', '1e3', '-1', '12.345', '12 34', '1,,2', '12x', '10000000000']) {
    assert.equal(parseMoney(raw), null);
    assert.equal(parseExpense(raw), null);
  }
});
