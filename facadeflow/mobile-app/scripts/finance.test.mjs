import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExpense } from '../src/utils/money.ts';

test('FAC-27 negative pasted values and intermediate typed prefixes never become positive', () => {
  for (const raw of ['-', '-2', '-25', '-25,', '-25,50', ' -25.50 ', '−25', '0']) {
    assert.equal(parseExpense(raw), null);
  }
  assert.equal(parseExpense('25,50'), 25.5);
});
