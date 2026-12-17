# Family trip tracker

A password-protected page where three travellers follow each other's journeys until they meet in Germany: where everyone is, when each person lands, each ticket, and a live-tracking link per flight.

The itinerary and tickets are **encrypted** with a shared password before they are published. Only `bundle.enc.json` is committed, so the public repo reveals nothing without the password.

## Update the itinerary

1. Copy `data/trips.example.json` to `data/trips.json` and edit it. Times are ISO 8601 with a UTC offset (`2027-01-14T22:00:00-06:00`), places have an IANA time zone (`America/Mexico_City`). Leg kinds: `flight`, `layover`, `train`, `car`, `other`. Flights need a `flightNumber`.
2. Put ticket PDFs or images in `tickets/` and name them in each leg's `"ticket"` field.
3. Build the encrypted bundle (password of **at least 12 characters**):

```bash
TRIP_PASSWORD='your-shared-password' npm run build
```

4. Commit and push `bundle.enc.json`.

`data/trips.json` and `tickets/` are git-ignored. Never commit them.

## Publish on GitHub Pages

Repo Settings → Pages → deploy from a branch → root of your chosen branch. Share the page address and the password only with the family.

## Develop

```bash
npm test               # unit tests
node tests/smoke.mjs   # browser smoke test (needs Playwright)
```

Live in-page flight status is not included; each flight has a "Track live" link to Flightradar24.
