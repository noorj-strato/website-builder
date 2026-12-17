export const KINDS = ['flight', 'layover', 'train', 'car', 'other'];

const HAS_OFFSET = /(Z|[+-]\d{2}:\d{2})$/;
const ts = (s) => (typeof s === 'string' && HAS_OFFSET.test(s) ? Date.parse(s) : NaN);
const validTz = (tz) => {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
};

export function validateItinerary(x) {
  const errs = [];
  if (!x || !Array.isArray(x.travellers) || x.travellers.length === 0) {
    return ['itinerary needs a non-empty "travellers" array'];
  }
  if (x.meetup && (!x.meetup.place || Number.isNaN(ts(x.meetup.at)))) {
    errs.push('meetup needs "place" and an "at" time with a UTC offset (e.g. 2027-01-15T15:00:00+01:00)');
  }
  if (x.meetup && x.meetup.tz && !validTz(x.meetup.tz)) errs.push(`meetup: unknown time zone "${x.meetup.tz}"`);
  for (const t of x.travellers) {
    const who = t && t.name ? t.name : '(unnamed traveller)';
    if (!t || !t.id || !t.name || !Array.isArray(t.legs)) {
      errs.push(`${who}: needs id, name and legs array`);
      continue;
    }
    let prevDepart = -Infinity;
    t.legs.forEach((leg, i) => {
      const at = `${who} leg ${i + 1}`;
      if (!KINDS.includes(leg.kind)) errs.push(`${at}: unknown kind "${leg.kind}"`);
      for (const side of ['from', 'to']) {
        if (!leg[side] || !leg[side].place || !leg[side].tz) errs.push(`${at}: "${side}" needs place and tz`);
        else if (!validTz(leg[side].tz)) errs.push(`${at}: "${side}" has unknown time zone "${leg[side].tz}"`);
      }
      const d = ts(leg.departAt), a = ts(leg.arriveAt);
      if (Number.isNaN(d)) errs.push(`${at}: departAt must be a time with a UTC offset (e.g. 2027-01-14T22:00:00-06:00)`);
      if (Number.isNaN(a)) errs.push(`${at}: arriveAt must be a time with a UTC offset (e.g. 2027-01-15T14:20:00+01:00)`);
      if (!Number.isNaN(d) && !Number.isNaN(a)) {
        if (a < d) errs.push(`${at}: arriveAt is before departAt`);
        if (d < prevDepart) errs.push(`${at}: legs are not in time order`);
        prevDepart = d;
      }
      if (leg.kind === 'flight' && !leg.flightNumber) errs.push(`${at}: flight needs flightNumber`);
    });
  }
  return errs;
}

export function legStatus(leg, now) {
  const n = now.getTime();
  if (n < ts(leg.departAt)) return 'upcoming';
  if (n < ts(leg.arriveAt)) return 'in-progress';
  return 'done';
}

export function summarize(traveller, now) {
  const legs = traveller.legs;
  const last = legs[legs.length - 1];
  const arrivesAt = last ? last.arriveAt : null;
  const currentLeg = legs.find((l) => legStatus(l, now) === 'in-progress') || null;
  const nextLeg = legs.find((l) => legStatus(l, now) === 'upcoming') || null;
  let state = 'travelling';
  if (!legs.length || legs.every((l) => legStatus(l, now) === 'upcoming')) state = 'not-departed';
  else if (legs.every((l) => legStatus(l, now) === 'done')) state = 'arrived';
  return { state, currentLeg, nextLeg, arrivesAt };
}

export function trackingUrl(leg) {
  if (leg.kind !== 'flight' || !leg.flightNumber) return null;
  return `https://www.flightradar24.com/data/flights/${leg.flightNumber.replace(/\s+/g, '').toLowerCase()}`;
}
