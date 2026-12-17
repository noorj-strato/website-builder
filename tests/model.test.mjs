import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateItinerary, legStatus, summarize, trackingUrl } from '../src/model.js';

const example = () => JSON.parse(readFileSync(new URL('../data/trips.example.json', import.meta.url)));
const flight = (extra = {}) => ({
  kind: 'flight', from: { place: 'A', tz: 'UTC' }, to: { place: 'B', tz: 'UTC' },
  departAt: '2027-01-14T22:00:00-06:00', arriveAt: '2027-01-15T16:00:00+01:00', flightNumber: 'AC 123', ...extra,
});
const trav = (legs) => ({ id: 't', name: 'T', legs });

test('example itinerary is valid', () => {
  assert.deepEqual(validateItinerary(example()), []);
});

test('validation rules each produce an error', () => {
  const bad = (mutate) => { const x = example(); mutate(x); return validateItinerary(x); };
  assert.ok(bad(x => { delete x.travellers; }).length);
  assert.ok(bad(x => { x.travellers[0].legs[0].kind = 'boat'; }).length);
  assert.ok(bad(x => { x.travellers[0].legs[0].departAt = 'tomorrow'; }).length);
  assert.ok(bad(x => { x.travellers[0].legs[0].arriveAt = '2027-01-14T00:00:00Z'; }).length);
  assert.ok(bad(x => { delete x.travellers[0].legs[0].flightNumber; }).length);
  assert.ok(bad(x => { x.travellers[1].legs.reverse(); }).length);
  assert.ok(bad(x => { delete x.travellers[0].legs[0].from; }).length);
});

test('legStatus boundaries', () => {
  const leg = flight();
  const d = Date.parse(leg.departAt), a = Date.parse(leg.arriveAt);
  assert.equal(legStatus(leg, new Date(d - 1)), 'upcoming');
  assert.equal(legStatus(leg, new Date(d)), 'in-progress');
  assert.equal(legStatus(leg, new Date(a - 1)), 'in-progress');
  assert.equal(legStatus(leg, new Date(a)), 'done');
});

test('summarize: before, during layover, after', () => {
  const t = example().travellers[1];
  const before = summarize(t, new Date('2027-01-01T00:00:00Z'));
  assert.equal(before.state, 'not-departed');
  assert.equal(before.currentLeg, null);
  assert.equal(before.nextLeg, t.legs[0]);
  const during = summarize(t, new Date('2027-01-15T07:45:00+01:00'));
  assert.equal(during.state, 'travelling');
  assert.equal(during.currentLeg, t.legs[1]);
  assert.equal(during.nextLeg, t.legs[2]);
  assert.equal(during.arrivesAt, t.legs[2].arriveAt);
  const after = summarize(t, new Date('2027-01-16T00:00:00Z'));
  assert.equal(after.state, 'arrived');
  assert.equal(after.currentLeg, null);
});

test('midnight-crossing leg is in-progress mid-flight', () => {
  assert.equal(legStatus(flight(), new Date('2027-01-15T05:00:00Z')), 'in-progress');
});

test('trackingUrl', () => {
  assert.equal(trackingUrl({ kind: 'train' }), null);
  assert.equal(trackingUrl({ kind: 'flight' }), null);
  assert.equal(trackingUrl(flight({ flightNumber: 'AC 123' })), 'https://www.flightradar24.com/data/flights/ac123');
});

test('traveller with no legs does not crash summarize', () => {
  assert.equal(summarize(trav([]), new Date()).state, 'not-departed');
});
