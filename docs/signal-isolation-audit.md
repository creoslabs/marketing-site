# Isolation audit: authentication, workspaces, roles and uploads (2026-12-13)

Read from the code and the 36 migrations. Nothing was run against the live database, so every database finding below needs the
live check at the end before the work is called verified.

## Fixed in this change

| # | Finding | Fix |
|---|---|---|
| 1 | **High.** `signal_assets` could be written from the browser. Policies from `0001` let any signed-in user (a viewer too) insert, update or delete a row where `user_id` was theirs, with no check of organisation, workspace or role. That allowed planting a row in another organisation, moving a row between organisations, and editing or deleting own rows to reset the monthly usage count. | `0037` drops the three write policies. Every write the app makes uses the service role, so nothing depends on them. |
| 2 | `requireOrg` treated **any** error reading memberships as "no organisations set up yet" and returned owner with no organisation. A timeout would skip the role, allowance and plan checks. | Only a missing-table error keeps that behaviour; anything else returns 503. `src/lib/signal/org.ts` |
| 3 | Shared Outlier scripts could be listed by anyone with the public key (policy `using (is_public = true)`), including owner and creator ids. | `0037` drops the policy; the share page reads the one script it is asked for on the server (`getPublicRepurpose`). |
| 4 | Upload key used the raw browser file name, and `analyze` only checked the key started with the user's id. `..` segments could aim the service role at another folder. | `upload-url` keeps only the base file name. `analyze` accepts only `<user id>/<uuid>/<file>` with no `.`/`..` segment. |
| 5 | The public report page sent the raw file name, client id and campaign to the browser (hidden in the UI, present in the page source). | They are replaced by the name the page already shows. |
| 6 | `outlier_handles` update could repoint `creator_id` at another user's creator. | `0037` re-creates the policy with the same check the insert policy has. |
| 7 | Direct storage uploads were open to any signed-in user, viewers included, with no size cap. | `0037`: needs a role above viewer, and a 500 MB object limit. |

| 8 | Two owners removing or demoting each other at the same instant could leave an organisation with no owner (the route checked, then wrote). | `0038` adds a database trigger that serialises owner changes per organisation and refuses to leave none. Removing the only member of an organisation, or deleting an organisation, still works. The route turns the refusal into the usual "needs an owner" message. |
| 9 | Mutating API calls did not check where they came from, and the auth cookie is shared across `.creos-labs.com`. | `proxy.ts` refuses a POST, PUT, PATCH or DELETE to `/api/*` whose `Origin` is not the page's own host (`src/lib/same-origin.ts`, tested). Requests with no `Origin` (webhooks, cron) are unaffected and still use their own credential. |

## Open, for your decision

- **Client workspaces are not a security boundary.** Row-level security and the route checks are per organisation, so every member sees every
  client's creative. The workspace picker is a filter. Say so to customers if agencies expect client-level privacy, or add per-client membership.
- **Roles are flat for most actions.** Any member can archive, rename, re-status or bulk-edit a teammate's creative, and create or revoke
  share links for anyone's report. Only hard delete needs admin for other people's work. Probably intended; confirm.
- **Viewers can read** internal notes, brand documents and every client of the organisation (row-level security is membership only).
- **Deleting an account that is the last owner** of an organisation with other members is now refused by `0038`; they must make someone
  else an owner first. Check the account-deletion flow shows a clear message for it.
- **Raw database errors** are returned to the caller on a few routes (constraint and column names, no other tenant's data).
- **Search** is not filtered by organisation (it is limited to the caller's own organisations by row-level security).
- **Invite accept** compares the email but not whether it is confirmed. Safe if Supabase "Confirm email" is on. Check that setting.
- **Integrations are per user, not per organisation.** Library export and "send to" cover the person's own uploads only.
- **Storage reads and deletes** stay tied to the user's own folder: a removed member can still read their old uploads.

## Regression tests

- `src/lib/signal/roles.test.ts` (93 tests): the full permission matrix, written from the stated rules: who can upload, share, manage
  clients and the team; every actor x target x next combination for changing a role; removing and leaving; who can invite whom.
- `src/lib/signal/asset-actions.test.ts` (10 tests): two synthetic organisations against the single and bulk asset actions. A viewer
  can do nothing; a member cannot read or change another organisation's creative and gets the same answer as for a missing id; mixed
  batches change only the caller's rows; the active client workspace narrows a batch; tags and review events are written for the
  caller's organisation, never one from the request; the bulk limit holds. Breaking the organisation check makes four of them fail.
- `src/lib/same-origin.test.ts`: the cross-site write rule.

Not covered by tests: the team and invite routes end to end, and reads through row-level security (checked from the policy list instead).

## Live checks (run in the Supabase SQL editor, then compare)

```sql
select tablename, rowsecurity from pg_tables where schemaname = 'public' order by 1;
select tablename, policyname, cmd from pg_policies where schemaname in ('public', 'storage') order by 1, 2;
select id, public, file_size_limit, allowed_mime_types from storage.buckets;
```

- Every `public` table should show `rowsecurity = true`. After `0037`, `signal_assets` should have only its select policy.
- Look for any policy or table created in the dashboard that is not in `supabase/migrations`.
- In Supabase Auth settings: is public sign-up disabled (the app is invite-only) and is "Confirm email" on?
