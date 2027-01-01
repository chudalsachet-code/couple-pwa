# Before changing this app

Fixes have been lost twice because changes were built on an old copy.

1. Pull the latest `main` first and edit those files. Never upload a whole file from an older copy.
2. Run `node --test tests/*.test.js` after the change. Do not publish if anything fails.
3. Do not delete a test to make it pass. A failing test usually means a fix was overwritten.
4. Bump the version in `sw.js` and `js/account.js` (and in the tests that check it) for every release.
