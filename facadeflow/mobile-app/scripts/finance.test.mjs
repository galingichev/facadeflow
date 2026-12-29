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

import { getForecast, getStageAwareFinancialDisplay as display } from '../src/utils/projectInsights.ts';
const job = {status:'in_progress',contract_value:10000,budget:9000,financials:{actual_cost:8500},estimated_remaining_cost:1000};
test('FAC-31 active forecasts require estimates, including explicit zero', () => {
  assert.deepEqual(getForecast(job),{cost:9500,profit:500,margin:0.05,remaining:1000});
  assert.equal(display({...job,estimated_remaining_cost:null}).profit,null);
  assert.equal(display({...job,estimated_remaining_cost:0}).profit,1500);
  assert.equal(display({...job,status:'approved',estimated_remaining_cost:2000.12}).profit,-500.12);
  assert.equal(display({...job,contract_value:0}).margin,null);
  assert.equal(display({...job,status:'completed'}).profit,1500);
  for (const status of ['completed','cancelled','draft','quoted','inquired','on_hold']) {
    assert.equal(getForecast({...job,status}),null);
  }
});

import { getReview } from '../src/utils/projectInsights.ts';
test('FAC-32 restore planned euros, never margin or negative adjustments', () => {
  assert.equal(getReview(job).amount,500);
  assert.equal(getReview({...job,estimated_remaining_cost:1500.13}).amount,1000.13);
  assert.equal(getReview({...job,estimated_remaining_cost:0}).amount,0);
  assert.equal(getReview({...job,budget:null}).amount,null);
  for (const status of ['completed','quoted','cancelled','on_hold','draft']) assert.equal(getReview({...job,status}),null);
});
test('FAC-32 missing estimate exposes only known overspend', () => {
  const missing = {...job,estimated_remaining_cost:null};
  assert.equal(getReview(missing).amount,null);
  const review = getReview({...missing,budget:8000});
  assert.equal(review.amount,500);
  assert.match(review.label,/at least/);
});

import { a4Pdf, wrapName } from '../src/utils/ownerPdf.ts';
test('FAC-33 long unbroken Cyrillic names wrap without truncation', () => {
  const name = 'ДългоИме'.repeat(35);
  const lines = wrapName(name, s => s.length <= 31);
  assert(lines.every(s => s.length <= 31));
  assert.equal(lines.join(''),name);
});
test('FAC-33 one A4 page, binary-safe xref and inert text', async () => {
  const blob = a4Pdf(Uint8Array.of(255,216,255,217), ['Отчет ) /JavaScript (']);
  const pdf = Buffer.from(await blob.arrayBuffer()).toString('latin1');
  assert.equal(blob.type,'application/pdf');
  assert.match(pdf,/Count 1 .*MediaBox \[0 0 595.28 841.89\]/s);
  assert.match(pdf,/FEFF041e0442/);
  assert.doesNotMatch(pdf,/JavaScript/);
  assert.equal(pdf.indexOf('xref'),Number(pdf.match(/startxref\n(\d+)/)[1]));
});

import { reviewText } from '../src/utils/projectInsights.ts';
test('FAC-33 wrap whole words unless a token exceeds the full line', () => {
  const fits = s => s.length <= 14;
  assert.deepEqual(wrapName('500,00 EUR. Само препоръка.', fits), ['500,00 EUR.', 'Само', 'препоръка.']);
  assert.deepEqual(wrapName('one abcdefghi end', s => s.length <= 6), ['one', 'abcdef', 'ghi', 'end']);
});

test('FAC-33 separate the amount and disclaimer in both languages', () => {
  const bg = key => key === 'Advice only. No changes made.' ? 'Само препоръка. Няма промени.' : key;
  for (const project of [job, {...job, budget:8000, estimated_remaining_cost:null}]) {
    assert.match(reviewText(project, bg, n => n + ',00 EUR'), /500,00 EUR\. Само препоръка\./);
    assert.match(reviewText(project, key => key, n => n + '.00 EUR'), /500\.00 EUR\. Advice only\./);
  }
  assert.doesNotMatch(reviewText({...job, estimated_remaining_cost:0}, key => key, String), /\.\./);
});
