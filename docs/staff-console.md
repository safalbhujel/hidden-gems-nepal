# Staff console

Sign in through the site's regular sign-in page, open **Profile**, and choose **Admin console**. Only the configured owner sees this link. On first use, scan the QR code with an authenticator app and enter the six-digit code. On subsequent sessions, verify with that authenticator to open the console.

## Rollout

1. Back up the Supabase database and confirm TOTP enrollment and verification are enabled in the project’s Auth settings.
2. Apply [the operations migration](../supabase/migrations/20261221000000_secure_operations_console.sql) and [the owner-only migration](../supabase/migrations/20261221161607_operations_single_owner.sql) in that order. The operations migration replaces app-table policies and makes destination media buckets private. Deploy the matching application build alongside the migrations so uploaded photos and videos use the new visibility-checked routes.
3. Sign in with the verified site owner account. The owner-only migration provisions that account by its Supabase Auth UUID. The old admin login route returns 404. Signed-out visitors and other accounts also receive 404 for console pages. All privileged actions additionally require a live session verified with TOTP.
4. Open **Profile → Admin console**, complete authenticator setup, and confirm the account can open the console. Check that a regular account sees only the normal profile features. Review one pending destination and check its media and audit entry on the deployment URL.

Configure the application with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and the server-side `SUPABASE_SERVICE_ROLE_KEY`. Keep the service key in the hosting provider’s server environment. The console rate-limits authenticator setup and verification. Keep Supabase Auth's rate limits enabled for the site's regular sign-in.

## Owner setup in another environment

A staging project without the provisioned Auth UUID starts with admin access closed. To provision its owner, sign in to the Supabase dashboard, verify the intended account and copy its UUID. Then run the following in the SQL Editor. The transaction also supports replacing the owner and immediately removing the previous account's admin access.

```sql
begin;

do $$
declare
  owner_id uuid := '<verified Auth user UUID>';
begin
  if not exists (select 1 from auth.users where id = owner_id and email_confirmed_at is not null) then
    raise exception 'The account must have a confirmed email address';
  end if;

  update public.admin_users set active = false, changed_at = now()
    where active and user_id <> owner_id;

  insert into hgn_private.admin_owner (user_id) values (owner_id)
    on conflict (singleton) do update set user_id = excluded.user_id;

  insert into public.admin_users (user_id, active) values (owner_id, true)
    on conflict (user_id) do update set active = true, changed_at = now();
end $$;

commit;
```

## Operation

- **Settings → Appearance** controls the theme for the console and public site in the current browser. New visitors start in Light.
- **Places** supports editing, individual and batch status changes, and tag assignments. Owner edits return a destination to pending. Publication checks the version the moderator reviewed.
- **Reviews** and **Comments** moderate ratings and follow-up discussion. Staff removal of a follow-up comment is recorded in the database and survives concurrent writes to the legacy comment store.
- **Photos & video** manages gallery references and order. Use a place’s management panel to upload a photo or replace its video. **Storage** lists uploaded media and offers deletion for unused uploads more than an hour old. Unlink a file from its destination or profile before removing it.
- **Accounts** lets the owner suspend and restore user accounts. **Profiles**, **Categories**, **Districts**, **Provinces**, and **Tags** manage their respective records.
- **Audit log** records database mutations in the same transaction. Auth and object-storage operations record the request and then the provider outcome. If an external request has no recorded outcome, inspect the current account or file state before retrying.

## Account closure requests

In **Settings → Account closure requests**, match the request's account ID to the user in **Supabase → Authentication → Users**. Recheck that the request is still present before closing the account. The member can cancel it from Profile Settings while it is pending.

Review the member's published submissions before closure. Remove any legacy follow-up comments through **Comments**, and review uploaded media for ownership and references. The database removes the profile, saved places, ratings, and closure request when the Auth account is deleted. Submitted places stay in the catalog with their account attribution cleared. Review place text and media for any identifying details that need separate removal.

Process approved closures through Supabase only after verifying the requester and documenting the decision. Transfer site ownership before processing a closure for the current owner account.

Legacy passwords and signing values may still exist in previous Git commits. Rotate any values that were reused, and retire deployments that still run the old panel. Review access to the Git history and take a backup before any separately authorized history cleanup.

[Supabase TOTP setup](https://supabase.com/docs/guides/auth/auth-mfa/totp) · [Storage bucket access](https://supabase.com/docs/guides/storage/buckets/fundamentals)
