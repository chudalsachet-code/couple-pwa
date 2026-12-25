# Household owner management — 25 December 2026

## Authorization boundary
The existing `household_members.role = 'admin'` is the household-owner role. It is distinct from `account_approvers`, which remains exclusively app-wide administration.

Household admins can transfer ownership or remove another member only within their own household. The SQL RPCs derive the actor and household from `auth.uid()`, require the actor's household role to be `admin`, lock the household row, validate the target membership and typed display-name confirmation, and prevent self-removal and removal of the last admin. Each operation writes a household audit entry.

Removing a member deletes only their `household_members` row. It does not delete the Supabase Auth user, profile, or any data they own in another household. The app UI deliberately exposes no global account deletion action to household admins.

The `delete-account` Edge Function remains a self-service endpoint: it uses the caller's JWT and anon key to invoke `delete_my_account`. It does not accept a target user ID and does not use a service-role key. Therefore a household admin cannot delete another person's global account. Any future app-wide admin deletion capability must be a separate endpoint that independently verifies membership in `account_approvers` and must not reuse household-owner authorization.

## Migration
- Forward: `20261225120000_household_owner_member_management.sql`
- Rollback: `20261225120000_household_owner_member_management.down.sql`

The rollback drops the audit table and therefore its audit history. Export that history before rollback if retention is required.

## Deployment
1. Review and merge the branch/PR.
2. Apply the migration once using the normal reviewed Supabase migration process.
3. Deploy the PWA with `js/household-admin.js` loaded after `js/db.js` and before `js/account.js`.
4. Smoke-test as a household admin, a regular member, and an app-wide approver in separate test accounts.
5. Do not deploy an app-wide account deletion endpoint as part of household member management.
