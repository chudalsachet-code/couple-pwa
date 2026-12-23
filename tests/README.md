# Lightweight tests

The project uses Node's built-in test runner for pure JavaScript helpers and database-client validation. No runtime dependency is added.

Run from the repository root with Node.js 22 or newer:

```sh
node --test tests/*.test.js
```

- `pay-utils.test.js` covers shift-overlap boundaries, overnight shifts, household-member separation, and event/all-day exclusions.
- `db-household-members.test.js` covers persisted member-name loading, generic-name fallback, household-scoped member queries, signup-name validation, and expense/reminder name limits.
