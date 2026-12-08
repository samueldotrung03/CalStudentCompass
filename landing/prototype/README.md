# App prototype for the landing site

`npm run build` in `landing/site` builds the landing page and then runs
`build.mjs` here, which copies the real Compass app (`companion/public`) into
`landing/site/dist/app/` as a click-through prototype. There is no server: the
app reads `snapshot/snapshot.json`, edits stay in the browser tab and reset on reload.

Prototype-only changes (the local app is unchanged):
- Opens on the **CPT Summer 2027** sample profile.
- Qoder CLI, Gmail, Google Calendar and Apple Calendar show as connected, with
  fictional sample data (`sampleConnectors` in `src/static-api.js`).
- The simulated "Update Information" checks always succeed and the panel closes itself.
- Some explanatory notes are left out (`src/prototype-trims.mjs`). The build stops
  if one of those texts changes in `app.js`.

## Refresh the saved data

```bash
npm --prefix landing/prototype run snapshot                 # your local profile + sample profiles
npm --prefix landing/prototype run snapshot -- --no-samples # only your local profile
```

This works on a copy of your local database and leaves out settings, API keys,
connector tokens, calendar events and email messages. Everything else in
`snapshot/snapshot.json` is published with the site, so review it first.
