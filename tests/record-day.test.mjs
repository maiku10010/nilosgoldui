import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatInvoiceNumber } from '../src/invoiceNumber.ts';
import { recordDay, recordDayLabel } from '../src/recordDay.ts';

test('groups business dates and timestamps by Manila calendar day', () => {
  assert.equal(recordDay('2026-11-13'), '2026-11-13');
  assert.equal(recordDay('2026-11-12T17:00:00Z'), '2026-11-13');
  assert.equal(recordDay('invalid'), '');
  assert.equal(recordDay(), '');
  assert.equal(recordDayLabel(''), 'Date unavailable');
});

test('pads date segments of legacy invoice numbers without changing their suffixes', () => {
  assert.equal(formatInvoiceNumber('2026-12-2'), '2026-12-02');
  assert.equal(formatInvoiceNumber('2026-1-2-T123'), '2026-01-02-T123');
  assert.equal(formatInvoiceNumber('2026-01-02-T123'), '2026-01-02-T123');
  assert.equal(formatInvoiceNumber('LV-2026-1-2'), 'LV-2026-1-2');
  assert.equal(recordDay('2026-1-2'), '2026-01-02');
});
