# Family Trip Tracker — Design (short)

## Intent / why
Three people (the user in Germany, their father from Mexico, their sister from Canada) travel on different itineraries to meet in Germany in about a month. They want one page to follow each other's journeys: where everyone is, when each person lands, each person's ticket, and a way to follow flights live.

## Goals
- One page, three timelines side by side (one per traveller).
- Journey modelled as ordered legs: flight, layover, train, car, other. Works for any itinerary (user does not yet know the details).
- "Where is everyone" strip: current leg per person, with times in viewer's time zone and local destination time.
- Arrival time in Germany prominent; a "meeting up" section.
- Ticket (PDF/image) openable from each leg.
- Per-flight button linking to Flightradar24/FlightAware by flight number.

## Non-goals
- Live in-page flight status, maps, or live GPS (would need a backend/API; possible later).
- Self-service editing by the travellers.

## Anti-goals
- Tickets/booking references readable by anyone who finds the URL.

## Constraints
- Only the three family members may access; shared password.
- Hosted on GitHub Pages (static, public repo) — so protection must be real: itinerary and tickets are encrypted at build time with the shared password (WebCrypto, AES-GCM, PBKDF2) and decrypted in the browser.
- Plain-text itinerary source (and raw tickets) must NOT be committed in the clear; only the encrypted bundle is published.

## Approaches considered
- A. Static page + shared password, data file edited by owner (chosen).
- B. Small web app, real login, self-service entry, live flight API (more setup; deferred).
- C. B with live tracking as links only.
User chose A. Encryption added by me to make A's protection real.

## Decisions by user
- Static (A), shared password, three people only, GitHub Pages, updates via the user sending changes.

## My calls (adjustable)
- Source data in a git-ignored file; a build script encrypts it into the published bundle.
- Vanilla HTML/JS, no framework.

## Left to the builder
Visual styling, exact data schema, build-script ergonomics, mobile layout.
