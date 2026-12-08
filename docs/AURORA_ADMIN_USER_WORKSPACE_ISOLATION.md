# AURORA Admin and User Workspace Isolation

## Product boundary
- The main AURORA chat remains the user-facing entry point.
- Creative capabilities are invoked from chat; Creative Studio is not a standalone user workspace.
- Every signed-in account has a private user workspace.
- The privileged Admin Workspace is a separate backend namespace and is available only to identities carrying the trusted Supabase `app_metadata.aurora_role=admin` claim.
- User-editable `user_metadata`, email text supplied by the browser, and local storage owner keys are never authorization evidence.

## Cloud storage
Apply `supabase/migrations/202612080001_aurora_account_workspaces.sql`.
The migration creates:
- `aurora_user_workspaces`: account-owned workspace snapshots, isolated by `auth.uid()`.
- `aurora_admin_workspaces`: admin-owned snapshots, additionally restricted by the trusted app_metadata role claim.

Both tables enable RLS, revoke anonymous access, and derive ownership from the authenticated JWT. The client cannot submit a `user_id`. The application uses only the public anon/publishable key plus the signed-in user's access token; service-role credentials must remain server-side.

## Adapter contract
`src/core/aurora-supabase-workspace-adapter.js` exposes list/get/save/remove for the user and admin namespaces. It validates keys and snapshot size, requires a signed-in token, returns explicit permission errors, and supports revision conflict detection. Admin authorization is finally enforced by database RLS, not by hiding a UI tab.

## Required activation
1. Apply the SQL migration in the target Supabase project.
2. Assign `aurora_role=admin` only through a trusted administrator-controlled Supabase server process. Never let a client update app_metadata.
3. Configure the existing public Supabase URL and anon/publishable key.
4. Connect the workspace UI to this adapter and add migration/merge UX for existing local projects before enabling automatic cloud writes.
5. Verify two ordinary accounts cannot read one another's records and a non-admin cannot access the admin table using real JWTs.

## Honest delivery boundary
This commit provides the isolated database schema, tested adapter contract, and activation documentation. It does not claim that the existing browser-local project editor has already been migrated to cloud storage, that an admin role has been assigned, or that live RLS tests have run. Those require the Supabase migration and trusted admin provisioning.


## Backup-first client bridge
`src/core/aurora-workspace-cloud-bridge.js` is exposed as `auroraRuntime.workspaceCloudBridge`. It provides account status, a local backup snapshot, a confirmed upload operation, and read-only remote retrieval. The workspace overview now exposes Download backup and Upload reviewed backup controls. Upload is rejected unless the caller explicitly confirms, uses a backup issued in the current session, and the local workspace still exactly matches the reviewed backup. Remote retrieval never overwrites local projects. Admin reads require identity verification through Supabase Auth's `/auth/v1/user` endpoint and the trusted `app_metadata.aurora_role=admin` claim; database RLS remains the final enforcement layer. Automatic sync and destructive restore are deliberately not enabled.


## Admin workspace console
The verified Admin page now mounts `AdminWorkspacePanel`. It independently checks the signed-in Supabase identity and trusted `app_metadata.aurora_role=admin` claim before requesting the admin workspace inventory. The initial console is intentionally read-only and shows record keys, revisions, timestamps, and top-level snapshot section names only; it does not render snapshot values, user workspaces, provider credentials, or secrets. Each request remains protected by the database RLS policies. The existing email-based navigation gate is only a UI gate and is not treated as authorization.
