# AURORA Universal Environment cloud storage

The Agents page can keep environments in memory for an unsigned/local session. To sync records across sessions and devices for a signed-in account, apply the Supabase migration:

`supabase/migrations/202611270001_aurora_environment_records.sql`

Run it once in the project's Supabase SQL Editor. The table derives `user_id` from `auth.uid()`; the app never supplies an owner ID. Row Level Security restricts reads, inserts, updates and deletes to the signed-in account. The app uses only the public anon key plus the user's access token; never place a service-role key in the client.

After applying the migration, sign in and reopen Agents → Environments. Existing in-memory records from before cloud sync are not automatically uploaded; create or re-create records while signed in to save them to the account. Check the workspace's storage status for sync errors.

## Scope and limits

- Environment, role, mission and adaptation records are account-scoped.
- The app waits for a signed-in session before loading cloud records.
- A missing migration or failed network request is surfaced as a sync error; it is not reported as successful persistence.
- Specialist recommendations are suggestions based on the environment description and type. They do not grant capabilities.
- External provider integrations, credential vaulting, multi-organisation memberships, background autonomy and independent agent code generation remain separate future work.
