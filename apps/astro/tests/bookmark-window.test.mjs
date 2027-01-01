import assert from 'node:assert/strict';
import {test} from 'node:test';
import {bookmarkFilters,orderBookmarks,bookmarkBound} from '../src/lib/bookmark-filters.mjs';
test('bookmark bounds accept Taipei local times, strict calendars, and recommended-only flag',()=>{
 assert.deepEqual(bookmarkFilters(new URLSearchParams({from:'2026/12/19 8:00',to:'2026-12-20T08:00',recommended:'1'})),{from:'2026-12-19T08:00',to:'2026-12-20T08:00',sort:'new',recommended:'1'});
 assert.equal(bookmarkBound('2026/02/29'),null);
 assert.equal(bookmarkBound('2026-12-20T24:00'),null);
 assert.equal(bookmarkBound('2026-12-20T03:60'),null);
 assert.equal(bookmarkBound('2026-12-20T08:00:00Z'),null);
 const a=[{id:'start',published_at:'2026-12-19T00:00:00.000Z',recommended:true},{id:'end',published_at:'2026-12-20T00:00:00.000Z',recommended:true},{id:'fixture-day-only',date:'2026-12-20',recommended:true},{id:'ordinary',published_at:'2026-12-19T10:00:00.000Z'}];
 assert.deepEqual(orderBookmarks(a,{from:'2026-12-19T08:00',to:'2026-12-20T08:00',recommended:'1'}).map(x=>x.id),['start']);
});
