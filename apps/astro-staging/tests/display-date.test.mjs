import assert from 'node:assert/strict';
import test from 'node:test';
import { canonicalDate, displayDate, formatContentDates } from '../src/lib/display-date.mjs';

test('date-only data preserves the calendar date and has no precise time',()=>{
  assert.deepEqual(displayDate('2026-01-09'),{date:'2026/1/9',datetime:'2026-01-09'});
  assert.equal(canonicalDate('2024/2/29'),'2024-02-29');
  assert.equal(canonicalDate('2026/2/29'),'');
});

test('a real public timestamp uses the same Taipei day in the date and its tooltip',()=>{
  assert.deepEqual(displayDate('2026-12-06T17:00:01Z'),{
    date:'2026/12/7',
    datetime:'2026-12-06T17:00:01Z',
    tooltip:'2026/12/7 01:00:01（台灣時間）',
  });
  const markup='<time class="published" datetime="2026-12-06">2026-12-06</time>'+
    '<time datetime="2026-12-07">2026-12-07</time>';
  const formatted=formatContentDates(markup,'2026-12-06T17:00:01Z');
  assert.equal(formatted.match(/data-date-tooltip=/g)?.length,1);
  assert.match(formatted,/<time datetime="2026-12-07">2026\/12\/7<\/time>$/);
  assert.equal(formatContentDates(formatted),formatted);
});
