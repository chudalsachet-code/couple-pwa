# Household invites and email confirmation

## Apply the database migration

Apply `supabase/migrations/20261223090000_secure_household_invites.sql` to the Supabase project before enabling invites. Do not run the old `supabase/setup/ADMIN_ACCOUNT_APPROVAL.sql` file over a hardened production database. The migration stores only a SHA-256 hash of each invite code, requires a household admin to create an invite, and limits each code to one use and seven days.

## Allow the confirmation redirect

In Supabase Dashboard, open **Authentication → URL Configuration → Redirect URLs** and add the exact deployed app origin/path (for example, your GitHub Pages app URL). The app requests an email-confirmation redirect to the same app URL with `?email-confirmed=1`. Keep your normal Site URL set to the deployed app URL as well.

## Invite a household member

1. Sign in as a household admin.
2. Open **More options → Invite to this household**. The app creates a one-use code and copies it to the clipboard when the browser permits.
3. Share the code privately with the person you want to join.
4. They open the PWA, expand **Create a separate household account**, complete their details, and paste the code into **Household invite code**.
5. They confirm their email, then sign in. The signup trigger adds them to the inviting household; it does not create a new household or expose any other household's records.

Without an invite code, the existing separate-household registration and administrator approval flow remains unchanged. Invite codes are single-use and expire after seven days. A code must be supplied during registration; this first version does not attach an already-registered account to a household.

## Test checklist

- Register without an invite: confirm email, verify the success page, then check the existing admin approval workflow.
- As a household admin, generate an invite and confirm it is copied.
- Register a new email with the invite; after email confirmation and sign-in, verify the new member appears in the invited household.
- Attempt to reuse the code and confirm it is rejected.
- Verify the new member cannot read a different household's roster, pay, expenses, reminders or shopping items.
