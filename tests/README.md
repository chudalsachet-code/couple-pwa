# Lightweight tests

The project uses Node's built-in test runner for pure JavaScript helpers,
database-client validation, and source-level regression checks (routes, asset
references, service-worker shell, themes, widget art). No runtime dependency
is added.

Run from the repository root with Node.js 22 or newer:

```sh
node --test tests/*.test.js
```

Each `*.test.js` file is named for the area it covers (for example
`pay-utils.test.js` for shift/pay maths, `share-and-manifest.test.js` for the
share target and manifest shortcuts, `weather.test.js` for forecast caching,
and `audit-hygiene.test.js` for dead-code/asset/console guards). Syntax-check
the app scripts with `npm run check`.
