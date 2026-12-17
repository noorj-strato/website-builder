import { decryptJson } from './src/crypto.js';
import { summarize, legStatus, trackingUrl } from './src/model.js';

const VERB = { flight: 'in the air', layover: 'on a layover', train: 'on the train', car: 'on the road', other: 'travelling' };
let data = null;

const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const $ = (sel) => document.querySelector(sel);

function fmt(iso, timeZone) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone,
  }).format(new Date(iso));
}
const both = (iso, tz) => `${fmt(iso)} your time (${fmt(iso, tz)} local)`;

function statusLine(t, now) {
  const s = summarize(t, now);
  const last = t.legs[t.legs.length - 1];
  if (!t.legs.length) return `${t.name}: no trip entered yet`;
  const lands = `. Lands ${both(last.arriveAt, last.to.tz)}`;
  if (s.state === 'not-departed') {
    return `${t.name}: not departed yet. Leaves ${both(s.nextLeg.departAt, s.nextLeg.from.tz)}${lands}`;
  }
  if (s.state === 'arrived') return `${t.name}: arrived in ${last.to.place}`;
  if (s.currentLeg) {
    const l = s.currentLeg;
    return `${t.name}: ${VERB[l.kind]}, ${l.from.place} → ${l.to.place}, arrives ${both(l.arriveAt, l.to.tz)}${l === last ? '' : lands}`;
  }
  const n = s.nextLeg;
  return `${t.name}: between legs, next leaves ${both(n.departAt, n.from.tz)} (${n.from.place} → ${n.to.place})${lands}`;
}

function openTicket(name) {
  const t = data.tickets[name];
  const bytes = Uint8Array.from(atob(t.base64), (c) => c.charCodeAt(0));
  window.open(URL.createObjectURL(new Blob([bytes], { type: t.mime })), '_blank');
}

function legItem(leg, now) {
  const li = el('li', { className: 'leg' });
  li.dataset.status = legStatus(leg, now);
  const actions = el('div', { className: 'actions' });
  const track = trackingUrl(leg);
  if (track) actions.append(el('a', { href: track, target: '_blank', rel: 'noopener', textContent: 'Track live' }));
  if (leg.ticket && data.tickets[leg.ticket]) {
    actions.append(el('button', { type: 'button', className: 'ticket', textContent: 'Ticket', onclick: () => openTicket(leg.ticket) }));
  }
  li.append(
    el('div', { className: 'kind', textContent: leg.flightNumber ? `${leg.kind} ${leg.flightNumber}` : leg.kind }),
    el('div', { className: 'route', textContent: `${leg.from.place} → ${leg.to.place}` }),
    el('div', { className: 'times', textContent: `Departs ${both(leg.departAt, leg.from.tz)}` }),
    el('div', { className: 'times', textContent: `Arrives ${both(leg.arriveAt, leg.to.tz)}` }),
  );
  if (leg.note) li.append(el('div', { className: 'times', textContent: leg.note }));
  if (actions.children.length) li.append(actions);
  return li;
}

function render() {
  const now = new Date();
  const { itinerary } = data;
  $('#status-strip').replaceChildren(...itinerary.travellers.map((t) => el('p', { textContent: statusLine(t, now) })));
  const meetup = $('#meetup');
  meetup.hidden = !itinerary.meetup;
  if (itinerary.meetup) {
    meetup.replaceChildren(el('strong', { textContent: 'Meeting up: ' }), `${itinerary.meetup.place}, ${itinerary.meetup.tz ? both(itinerary.meetup.at, itinerary.meetup.tz) : fmt(itinerary.meetup.at)}`);
  }
  $('#timelines').replaceChildren(...itinerary.travellers.map((t) =>
    el('div', { className: 'traveller' }, el('h2', { textContent: t.name }),
      el('ol', { className: 'timeline' }, ...t.legs.map((l) => legItem(l, now))))));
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
