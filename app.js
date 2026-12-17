import { decryptJson } from './src/crypto.js';
import { summarize, legStatus, trackingUrl } from './src/model.js';

const VERB = { flight: 'In the air', layover: 'Layover', train: 'On the train', car: 'On the road', other: 'Travelling' };
const KIND = { flight: 'Flight', layover: 'Layover', train: 'Train', car: 'Drive', other: 'Transfer' };
const viewerTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
let data = null;

const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const $ = (sel) => document.querySelector(sel);

const clock = (iso, timeZone) =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(new Date(iso));
const day = (iso, timeZone) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone }).format(new Date(iso));
const wd = (iso, timeZone) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone }).format(new Date(iso));
const dayClock = (iso, tz) => `${day(iso, tz)} ${clock(iso, tz)}`;
const hours = (a, b) => {
  const m = Math.round((new Date(b) - new Date(a)) / 60000);
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}` : `${m} min`;
};
// Viewer's own clock, shown only when it differs from the local one.
const yours = (iso, tz) => (clock(iso, tz) === clock(iso) ? '' : ` (${clock(iso)} yours)`);

function status(t, now) {
  const s = summarize(t, now);
  const last = t.legs[t.legs.length - 1];
  if (!last) return 'No trip entered yet';
  if (s.state === 'arrived') return `Arrived in ${last.to.place}`;
  if (s.state === 'not-departed') return `Leaves ${dayClock(s.nextLeg.departAt, s.nextLeg.from.tz)}`;
  if (s.currentLeg) {
    const l = s.currentLeg;
    return `${VERB[l.kind]} to ${l.to.place}, lands ${clock(l.arriveAt, l.to.tz)}`;
  }
  const n = s.nextLeg;
  return `Next: ${n.to.place} at ${clock(n.departAt, n.from.tz)}`;
}

function openTicket(name) {
  const t = data.tickets[name];
  const bytes = Uint8Array.from(atob(t.base64), (c) => c.charCodeAt(0));
  window.open(URL.createObjectURL(new Blob([bytes], { type: t.mime })), '_blank');
}

function legItem(leg, now) {
  const li = el('li', { className: 'leg' });
  li.dataset.status = legStatus(leg, now);
  const kind = leg.flightNumber ? `${KIND[leg.kind]} ${leg.flightNumber}` : KIND[leg.kind];
  const meta = `${kind} · ${hours(leg.departAt, leg.arriveAt)} · lands ${day(leg.arriveAt, leg.to.tz) === day(leg.departAt, leg.from.tz) ? '' : wd(leg.arriveAt, leg.to.tz) + ' '}${clock(leg.arriveAt, leg.to.tz)}${yours(leg.arriveAt, leg.to.tz)}`;
  const what = el('div', { className: 'what' },
    el('div', { className: 'route' }, leg.from.place, el('em', { textContent: '→' }), leg.to.place),
    el('div', { className: 'meta', textContent: meta }),
  );
  if (leg.note) what.append(el('div', { className: 'meta', textContent: leg.note }));
  const actions = el('div', { className: 'actions' });
  const track = trackingUrl(leg);
  if (track) actions.append(el('a', { href: track, target: '_blank', rel: 'noopener', textContent: 'Track' }));
  if (leg.ticket && data.tickets[leg.ticket]) {
    actions.append(el('button', { type: 'button', textContent: 'Ticket', onclick: () => openTicket(leg.ticket) }));
  }
  if (actions.children.length) what.append(actions);
  li.append(
    el('div', { className: 'when' }, clock(leg.departAt, leg.from.tz), el('small', { textContent: day(leg.departAt, leg.from.tz).replace(/^\w+,? /, '') })),
    what,
  );
  return li;
}

function whoCard(t, now) {
  const bar = el('div', { className: 'bar', ariaHidden: 'true' }, ...t.legs.map((l) => {
    const i = el('i');
    i.dataset.s = legStatus(l, now);
    return i;
  }));
  return el('div', { className: 'who' }, el('b', { textContent: t.name }), el('p', { textContent: status(t, now) }), bar);
}

function column(t, now) {
  const done = t.legs.filter((l) => legStatus(l, now) === 'done');
  const rest = t.legs.filter((l) => legStatus(l, now) !== 'done');
  const kids = [el('h2', { textContent: t.name })];
  if (done.length) {
    kids.push(el('details', { className: 'done' },
      el('summary', { textContent: `${done.length} completed` }),
      el('ol', { className: 'timeline' }, ...done.map((l) => legItem(l, now)))));
  }
  kids.push(el('ol', { className: 'timeline' }, ...rest.map((l) => legItem(l, now))));
  return el('div', { className: 'traveller' }, ...kids);
}

function render() {
  const now = new Date();
  const { itinerary } = data;
  // Keep any completed-legs sections the viewer has opened.
  const open = new Set([...document.querySelectorAll('details.done[open]')].map((d) => d.parentElement.querySelector('h2').textContent));
  $('#status-strip').replaceChildren(...itinerary.travellers.map((t) => whoCard(t, now)));
  const meetup = $('#meetup');
  meetup.hidden = !itinerary.meetup;
  if (itinerary.meetup) {
    const m = itinerary.meetup;
    const when = m.tz ? `${dayClock(m.at, m.tz)}${yours(m.at, m.tz)}` : dayClock(m.at);
    meetup.replaceChildren(el('b', { textContent: `Meet at ${m.place}` }), ' ', el('span', { textContent: when }));
  }
  $('#timelines').replaceChildren(...itinerary.travellers.map((t) => column(t, now)));
  document.querySelectorAll('details.done').forEach((d) => { if (open.has(d.parentElement.querySelector('h2').textContent)) d.open = true; });
}

$('#unlock').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#error').textContent = '';
  try {
    const bundle = await (await fetch('./bundle.enc.json', { cache: 'no-cache' })).json();
    data = await decryptJson(bundle, $('#password').value);
  } catch (err) {
    $('#error').textContent = err.message === 'wrong password' ? 'Wrong password, try again.' : 'Could not load the itinerary.';
    return;
  }
  try {
    render();
  } catch (err) {
    $('#error').textContent = `The itinerary could not be displayed: ${err.message}`;
    return;
  }
  $('#unlock').hidden = true;
  $('#app').hidden = false;
  setInterval(render, 60000);
});
