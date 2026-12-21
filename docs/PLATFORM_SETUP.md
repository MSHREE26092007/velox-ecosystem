# Velox Connect platform setup

Velox Connect gives every member (customer) their own private Supabase database. This guide sets up the
central project, connects the app to Supabase so it can create member databases, and makes you the owner
who can support members.

## How it fits together

| Piece | Where it lives | What it holds |
| --- | --- | --- |
| NFC card (NTAG213/215) | The physical card | Only a short link: `https://veloxconnect.app/c/<card-address>` |
| Control plane | One central Supabase project | Accounts (sign-in), the member registry, the founder directory, owner admins, the support access log |
| Member database | One Supabase project **per member**, created automatically at sign-up | That member's card profile, products and photos, leads and received brochures, saved contacts, wallets and payments |

- Member databases are locked down: browsers never receive a key that can read them. The Velox server talks to
  each one with that project's secret key, which is stored **encrypted** (AES-256-GCM) in the control plane.
- Files (photos, catalog PDFs, brochures people send) go straight from the browser into the member's own
  storage using one-time upload links issued by the server.
- Members can download everything in their database from **Dashboard → Card → Your data**.

## What it costs

Supabase bills per project, so the cost grows with the number of members:

- **Free plan:** at most 2 active projects, and free projects pause after a week without activity. That is enough
  to try the control plane plus one member, not to run the service.
- **Pro plan:** $25 per month per organization, which includes $10 of compute credit. Each project runs on its own
  compute; the smallest size (Micro) is about $10 per month. The control plane plus *N* member projects costs
  roughly **$25 + $10 × N per month** before usage-based extras (for example, 100 members ≈ $1,025/month).

Check the current numbers before you set prices for your members:
[Supabase pricing](https://supabase.com/pricing),
[billing on Supabase](https://supabase.com/docs/guides/platform/billing-on-supabase),
[compute costs](https://supabase.com/docs/guides/platform/manage-your-usage/compute).
If you expect hundreds of members, ask Supabase about any limit on projects per organization.

## 1. Create the control-plane project

1. Create a Supabase organization on the Pro plan (needed for more than two projects). All member projects are
   created in this organization.
2. Create one project for Velox itself, for example `velox-control-plane`, in **South Asia (Mumbai)**.
3. Open **SQL Editor**, paste all of `supabase/migrations/20261220000000_control_plane.sql` and press **Run**
   (or run `supabase db push` with the Supabase CLI linked to this project). If the editor warns about destructive
   operations, that is the `drop policy if exists` and `drop trigger if exists` lines, which only replace this
   script's own policies and triggers; confirm. It is safe to run again.
   The file opens with 21 lines of comments. If the editor answers "Success. No rows returned" but the check below
   says `false`, only part of the file ran (often only the comments were copied) or it ran in another project; copy
   it again with GitHub's **Copy raw file** button.
   Then run this check in a new query. Every column should say `true`:

   ```sql
   -- Velox central project check: every column should say true.
   select
     (select count(*) = 4 from pg_tables
        where schemaname = 'public'
          and tablename in ('tenants', 'platform_admins', 'directory_listings', 'support_access_log')) as tables_created,
     coalesce((select bool_and(rowsecurity) from pg_tables
        where schemaname = 'public'
          and tablename in ('tenants', 'platform_admins', 'directory_listings', 'support_access_log')), false) as row_security_on,
     coalesce(not has_table_privilege('anon', to_regclass('public.tenants'), 'select'), false) as member_list_private,
     coalesce(not has_table_privilege('anon', to_regclass('public.directory_listings'), 'select'), false) as directory_table_private,
     coalesce(not has_function_privilege('anon', to_regprocedure('public.search_tenants(text, integer)'), 'execute'), false) as member_search_private,
     coalesce(has_function_privilege('anon', to_regprocedure('public.search_directory(text, integer)'), 'execute'), false) as directory_search_public;
   ```
   Then run `supabase/migrations/20261221000000_platform_settings.sql` the same way. It adds the table that keeps
   the access token when you paste it on the site (see "The easy way" in step 2). It is safe to run again.
4. **Authentication → URL Configuration:**
   - Site URL: your site, for example `https://veloxconnect.app`
   - Redirect URLs: add `https://veloxconnect.app/auth/callback` (and `http://localhost:3000/auth/callback` for
     local development)
5. **Authentication → Providers → Email:** keep **Confirm email** on, and set the minimum password length to 8
   (the app asks for 8). New members confirm their email, come back through `/auth/callback`, and continue to
   `/onboarding`.
   If members often open the email on a different device, change the email templates so the link works in any
   browser (the callback accepts both link styles):
   - **Confirm signup:** `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email&next=/onboarding`
   - **Reset password:** `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`

   Supabase lets you edit these templates only on a paid plan or with your own email sender (step 6).
6. **Authentication → Emails → SMTP Settings:** before members sign up, connect an email sending service (for
   example Resend, Amazon SES or Postmark). Supabase's built-in sender only delivers to members of your
   organization's team, about 2 emails an hour, so other people never receive their confirmation email.
   These services send from a domain you own, so you need one for this step.
7. **Authentication → Sign In / Providers → Google** (optional): lets members sign up with their Google account.
   Google has already confirmed the address, so these members get no confirmation email, and you need neither an
   email sending service nor a domain for them.
   1. In the [Google Auth Platform console](https://console.cloud.google.com/auth/overview), create or pick a
      project. Fill in **Branding** (app name "Velox Connect" and a support email), then under **Audience** choose
      External and publish the app so anyone with a Google account can sign in.
   2. Under **Data Access**, add the `openid` scope (`userinfo.email` and `userinfo.profile` are there by
      default). Don't add other scopes: they can trigger a long Google review.
   3. Under **Clients**, create an OAuth client ID of type **Web application**:
      - Authorized JavaScript origins: your site, for example `https://velox-connect.vercel.app`
      - Authorized redirect URIs: the **Callback URL** shown on Supabase's Google provider page
        (`https://<control-plane-ref>.supabase.co/auth/v1/callback`)
   4. Paste the client ID and client secret into Supabase's Google provider page, switch it on and save.

   **Continue with Google** then appears on the sign-in and sign-up pages within 5 minutes, without a redeploy.

## 2. Collect the settings

Copy `.env.local.example` to `.env.local` (or add the same names in your hosting provider) and fill in:

| Setting | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Control-plane project → **Project Settings → Data API** → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Project Settings → API Keys** → publishable key (or the legacy `anon` key) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Project Settings → API Keys** → secret key (or the legacy `service_role` key) |
| `SUPABASE_ACCESS_TOKEN` | [Account → Access Tokens](https://supabase.com/dashboard/account/tokens) → **Create legacy token** (see below). Or skip it here and paste it on the site's `/setup` page after deploying (see "The easy way" below) |
| `SUPABASE_ORG_SLUG` | The part after `/org/` in your organization's dashboard address |
| `TENANT_SECRETS_KEY` | Generate it: `openssl rand -base64 32` |
| `TENANT_DEFAULT_REGION` | Optional. Region for member databases, default `ap-south-1` (Mumbai) |
| `NEXT_PUBLIC_SITE_URL` | Optional. Your public site address, used in email links |

Tokens created in the Supabase Dashboard are scoped by default, and a token's permissions are fixed when you create
it. The token for `SUPABASE_ACCESS_TOKEN` creates a new project for every member, so it must reach projects that do
not exist yet. The dependable choice is **Create legacy token** on the access tokens page: it carries your account's
full access, the token list marks it with a **Legacy** badge, and Supabase documents that it covers projects you
create later. If you scope the token instead, don't accept the form's suggestion of a single project: choose all
projects in your organization as the resources, then the **Full access** preset or exactly these permissions, as
named in [Supabase's permission scopes](https://supabase.com/docs/guides/platform/personal-access-tokens#permission-scopes):

| Permission | Access | Used for |
| --- | --- | --- |
| Organization projects | Read and write | Create a member's project; find it again by name after a timeout |
| Project settings | Read only | Wait for the new project to start |
| Migrations | Read and write | Apply and list `supabase/tenant-migrations` |
| Database | Read and write | Run SQL (fallback when the migrations endpoint is unavailable) |
| API keys | Read and write | Read the project's keys, create them if missing |
| API key secrets | Read only | Reveal the project's secret key so it can be stored encrypted |

With a missing permission, member setup stops with "Supabase rejected the access token (403) ... Missing required
permission(s): ..." on the onboarding page and in the owner console. Supabase doesn't say whether an
organization-scoped token covers projects created after it; if a new member's setup stops with a plain "Forbidden"
that names no permission, the token doesn't reach that project, so switch to a legacy token.

### The easy way: paste the access token on the site

You can leave `SUPABASE_ACCESS_TOKEN` out of the hosting settings. Once the site is deployed with the other
settings, open `/setup` on it (for example `https://velox-connect.vercel.app/setup`), create the token as above and
paste it into the one box there. The site checks the token with Supabase straight away: it must belong to an
account in the organization named by `SUPABASE_ORG_SLUG`, so nobody else can set it. Then it stores the token
encrypted with `TENANT_SECRETS_KEY` in the central `platform_settings` table and uses it for every new member.
No redeploy is needed, and members who signed up while it was missing carry on by themselves. To change the
token later, paste a new one on the same page. If `SUPABASE_ACCESS_TOKEN` is also set in the hosting settings,
that one is used and the page says so.

Keep these private: `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ACCESS_TOKEN` and `TENANT_SECRETS_KEY` must never
start with `NEXT_PUBLIC_` and must never be committed. The access token can create and change projects in your
Supabase account, so treat it like a password.

**Back up `TENANT_SECRETS_KEY`.** Without it the app cannot open existing member databases. If it leaks, rotate
the secret key of each member project in Supabase, set a new `TENANT_SECRETS_KEY`, then for each member set
`provisioning_state = 'storing_keys'` in the `tenants` table and press **Continue setup** in the owner console;
the app fetches and re-encrypts the keys.

Until every setting is present, the site shows a "Platform setup needed" notice listing what is missing (names
only, never values).

## 3. Deploy

Deploy the Next.js app as usual (for example on Vercel) with the settings above. The SQL files in
`supabase/tenant-migrations/` are read at runtime when a member database is created, and the build includes them
automatically (`next.config.ts`).

On Vercel, set the function region to **Mumbai (bom1)** under **Settings → Functions**, so the server sits next to
the Supabase projects instead of in the default US region. Changes to settings and environment variables apply
to the next deployment: after adding one, open **Deployments**, choose **⋯** on the latest one and **Redeploy**.

### Card links and your domain

NFC cards are written with `https://veloxconnect.app/c/<card-address>` (`VELOX_CARD_BASE_URL` in
`src/lib/validators/velox.ts`). Before you encode real cards, make sure that domain is yours and add it to the
Vercel project under **Settings → Domains**, so taps reach this site. Then set `NEXT_PUBLIC_SITE_URL`, Supabase's
Site URL and its Redirect URLs (section 1, step 4) to the same domain. Cards written while the domain isn't
connected open nothing, and if someone else owns the domain, taps go to their site.

To use another domain, change `VELOX_CARD_BASE_URL` before any cards are written. The link must fit the
45-byte budget of an NTAG213 chip, so a shorter domain leaves room for longer card addresses: with
`https://veloxconnect.app/c/` (27 bytes), card addresses can be up to 18 characters.

## 4. Make yourself the owner

1. Sign up on your site with your own email. Until an email sender is connected (step 6 of section 1), use the
   email address of your Supabase account so the confirmation email arrives, or use **Continue with Google** if
   you switched it on (step 7). You don't need a card of your own to run the console: on the free Supabase plan,
   skip **Create my private workspace** so the one free member database stays for a customer.
2. In the control-plane SQL editor, run (with your email):

   ```sql
   insert into public.platform_admins (user_id)
   select id from auth.users where email = 'you@yourcompany.com';
   ```

3. Open `/owner` (or **Owner console** on your dashboard, or **Go to the owner console** on the setup page).

The owner console lets you:

- find any member by name, business, email, phone, card address, chip UID or project ref;
- see each member's database: Supabase project link, status, schema version and how many leads, products,
  wallets and contacts it holds;
- search **inside every member database at once** (for example, "who received a lead from this phone number?"),
  or inside one member's database;
- continue or retry a member's setup, start over with a new project, apply schema updates;
- suspend and reactivate a member's card.

Every owner action on a member is written to `support_access_log` before it runs: searches inside member
databases, setup retries, starting over, schema updates, suspend and reactivate. The log keeps who did it, when,
and what was searched; the console lists it with each member's name.

## 5. What happens when a member signs up

1. They create an account and choose their card address (up to 18 characters so the link fits on an NTAG213).
2. The app creates their Supabase project through the Management API, waits for it to start (usually one to
   three minutes), applies `supabase/tenant-migrations/*.sql`, stores the project's keys (secret key encrypted),
   and creates their card profile.
3. The onboarding page shows each step and moves to the dashboard when it is ready.

Setup is safe to retry. If Supabase times out after creating the project, the next attempt finds the project by
name instead of creating a second one. After six failed attempts in a row, automatic retries stop and the
member sees **Try again**; the owner console shows the error and the same controls.

## 6. Changing the member database later

Member databases are created from `supabase/tenant-migrations/`. To change them:

1. Add a new file such as `supabase/tenant-migrations/0002_add_meeting_notes.sql`. Write it so it can run twice
   (`create table if not exists`, `add column if not exists`, `create or replace function`).
2. Deploy. New members get every file automatically.
3. Existing members show "latest: 0002_..." in the owner console; press **Apply schema updates** for each one.

## Limits to know about

- **Payments** are a closed-loop wallet: you issue prepaid NFC wallet cards, top them up and charge them at the
  POS screen. No money moves through a bank or payment gateway; the UPI button on a card only opens the
  visitor's UPI app with the member's UPI ID.
- **Applying schema updates** is per member from the owner console; there is no "update everyone" button yet.
- **Dates** are shown in India Standard Time everywhere (`APP_TIME_ZONE` in `src/lib/format.ts`), so pages
  render the same on the server and on members' phones.
- **Spam protection** on public card forms is a hidden trap field plus a per-server limit of 30 submissions per
  10 minutes per card and IP address. For heavy traffic, add rate limiting at your hosting edge as well.
- **Emails** from Supabase's built-in sender are limited to about 2 an hour for the whole project, and every
  sign-up attempt counts, including tests. Connect your own sender (section 1, step 6) before launch.
