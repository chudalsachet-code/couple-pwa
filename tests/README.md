# Lightweight tests

The project uses Node's built-in test runner for pure JavaScript helpers. No runtime dependency is added.

Run from the repository root with Node.js 22 or newer:

```sh
node --test tests/*.test.js
```

`pay-utils.test.js` loads the browser helper in a small VM context and covers shift-overlap boundaries, overnight shifts, household-member separation, and event/all-day exclusions. The same command runs in GitHub Actions for every push and pull request.
