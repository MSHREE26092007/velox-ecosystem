# Velox Connect platform setup

Velox Connect keeps every member's (customer's) data in one central Supabase project, kept apart by member. This
guide sets up that project, deploys the site, makes you the owner who supports members, and switches on the card
shop and pre-written cards.

## How it fits together

| Piece | Where it lives | What it holds |
| --- | --- | --- |
| NFC card (NTAG213/215/216) | The physical card | Only a short link: `<your site>/c/<card-address>` on individually prepared cards, or `<your site>/t/<CODE>` on cards you write before selling them |
| Central project | One Supabase project | Accounts (sign-in), the member registry, every member's card profile, products and photos, leads and received brochures, saved contacts and wallets (each record marked with its member), card codes, card view counts, the shop and its orders, owner admins and the support access log |

- Member data is locked down: browsers never receive a key that can read it. Only the Velox server reads it, with
  the project's secret key, and every query it makes is limited to one member.
- Files (photos, catalog PDFs, brochures people send) go straight from the browser into the member's own folder in
  storage, using one-time upload links issued by the server.
- Members can download everything in their workspace from **Dashboard → Card → Your data**.

Velox can instead keep each member's data in a Supabase project in the member's own Supabase account, which you
connect from the owner console; see [Members' own databases](#members-own-databases). Or it can create a project
for each member in your own account, which costs more; see
[Separate member databases](#separate-member-databases-optional) at the end.

## What it costs

- **Supabase Free plan:** enough to try everything with real sign-ups. Free projects are paused after one week
  without activity and have no daily backups, so move to **Pro** (from $25 per month, with daily backups kept for
  7 days) before customers depend on the site.
- **Vercel Hobby plan:** meant for personal, non-commercial projects. Move to **Pro** before you sell from the site;
  see Vercel's [fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines).

Check the current numbers: [Supabase pricing](https://supabase.com/pricing), [Vercel pricing](https://vercel.com/pricing).

## 1. Create the central project

1. Create one Supabase project for Velox, for example `velox-connect`, in **South Asia (Mumbai)**.
2. Open **SQL Editor** and run every file in `supabase/migrations/`, in name order (or run `supabase db push` with
   the Supabase CLI linked to this project):

   | File | Adds |
   | --- | --- |
   | `20261220000000_control_plane.sql` | Member registry, founder directory, owner admins, support access log |
   | `20261221000000_platform_settings.sql` | Encrypted settings, used only with separate member databases |
   | `20261221100000_shared_member_data.sql` | Members' card profiles, products, leads, contacts and wallets, and their file storage |
   | `20261221110000_card_view_stats.sql` | Daily card view counts |
   | `20261221120000_card_codes.sql` | Pre-written card codes |
   | `20261221130000_card_shop.sql` | Shop settings, products and orders |
   | `20261221140000_support_inbox.sql` | Messages from the Contact us page, and the contact details it shows |
   | `20261221150000_card_links_and_entry_check_in.sql` | Links on cards (social media, shop, payments, maps, files), and entry passes and the entry log |
   | `20261221160000_customer_owned_databases.sql` | Members' own databases: card details, storage use and the connection to each member's project |
   | `20261224120000_bulk_orders.sql` | Bulk quote requests in the support inbox |

   Paste a whole file, press **Run** and wait for "Success" before the next one. Every file is safe to run again.
   If the editor warns about destructive operations, that is the `drop policy if exists` and `drop trigger if
   exists` lines, which only replace the file's own policies and triggers; confirm. If the editor answers
   "Success. No rows returned" but the check below says `false`, only part of a file ran (often only the comments
   were copied) or it ran in another project; copy it again with GitHub's **Copy raw file** button.
   Then run this check in a new query. Every column should say `true`:

   ```sql
   -- Velox central project check: every column should say true.
   select
     (select count(*) = 20 from pg_tables
        where schemaname = 'public'
          and tablename in ('tenants', 'platform_settings', 'platform_admins', 'directory_listings', 'support_access_log',
                            'profiles', 'products', 'connections', 'saved_contacts', 'wallets', 'wallet_transactions',
                            'card_view_stats', 'card_codes', 'shop_settings', 'shop_products', 'shop_orders',
                            'site_settings', 'support_messages', 'entry_passes', 'entry_logs')) as tables_created,
     exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'profiles' and column_name = 'links') as card_links_ready,
     exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'support_messages' and column_name = 'card_count') as quotes_ready,
     coalesce((select bool_and(rowsecurity) from pg_tables where schemaname = 'public'), false) as row_security_on,
     coalesce(not has_table_privilege('anon', to_regclass('public.tenants'), 'select'), false) as member_list_private,
     coalesce(not has_table_privilege('anon', to_regclass('public.connections'), 'select'), false) as leads_private,
     coalesce(not has_table_privilege('anon', to_regclass('public.shop_orders'), 'select'), false) as orders_private,
     coalesce(not has_table_privilege('anon', to_regclass('public.support_messages'), 'select'), false) as messages_private,
     coalesce(not has_table_privilege('anon', to_regclass('public.entry_logs'), 'select'), false) as entry_log_private,
     coalesce(not has_function_privilege('anon', to_regprocedure('public.search_tenants(text, integer)'), 'execute'), false) as member_search_private,
     coalesce(not has_function_privilege('anon', to_regprocedure('public.tenant_file_usage(uuid)'), 'execute'), false) as storage_use_private,
     coalesce(has_function_privilege('anon', to_regprocedure('public.search_directory(text, integer)'), 'execute'), false) as directory_search_public;
   ```
3. **Authentication → URL Configuration:**
   - Site URL: your site, for example `https://velox-connect.vercel.app` (or your own domain)
   - Redirect URLs: add `<your site>/auth/callback` (and `http://localhost:3000/auth/callback` for
     local development)
4. **Authentication → Providers → Email:** keep **Confirm email** on, and set the minimum password length to 8
   (the app asks for 8). New members confirm their email, come back through `/auth/callback`, and continue to
   `/onboarding`.
   If members often open the email on a different device, change the email templates so the link works in any
   browser (the callback accepts both link styles):
   - **Confirm signup:** `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email&next=/onboarding`
   - **Reset password:** `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`

   Supabase lets you edit these templates only on a paid plan or with your own email sender (step 5).

   **The confirmation after a card request** uses the **Reauthentication** template, which this site needs for nothing
   else: set its subject to `We got your Velox card request` and its text to
   [`supabase/templates/card-request-received.html`](../supabase/templates/card-request-received.html). Until you do,
   customers get a code that means nothing to them. It goes out through the sender of step 5 and counts towards
   Supabase's hourly email limit, like password resets.
5. **Authentication → Emails → SMTP Settings:** before members sign up, connect an email sending service (for
   example Resend, Amazon SES or Postmark). Supabase's built-in sender only delivers to members of your
   organization's team, about 2 emails an hour, so other people never receive their confirmation email.
   These services send from a domain you own, so you need one for this step.
6. **Authentication → Sign In / Providers → Google** (optional): lets members sign up with their Google account.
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
        (`https://<project-ref>.supabase.co/auth/v1/callback`)
   4. Paste the client ID and client secret into Supabase's Google provider page, switch it on and save.

   **Continue with Google** then appears on the sign-in and sign-up pages within 5 minutes, without a redeploy.

## 2. Collect the settings

Copy `.env.local.example` to `.env.local` (or add the same names in your hosting provider) and fill in:

| Setting | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Central project → **Project Settings → Data API** → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Project Settings → API Keys** → publishable key (or the legacy `anon` key) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Project Settings → API Keys** → secret key (or the legacy `service_role` key) |
| `NEXT_PUBLIC_SITE_URL` | Your public site address, for example `https://velox-connect.vercel.app`. Used in email links and card links |
| `NEXT_PUBLIC_CARD_BASE_URL` | Optional. A different address for card links (see "Card links and your domain") |

Keep `SUPABASE_SERVICE_ROLE_KEY` private: it must never start with `NEXT_PUBLIC_` and must never be committed. It can
read every member's data, so treat it like a password.

Until every setting is present, the site shows a "Platform setup needed" notice listing what is missing (names
only, never values). The site's `/setup` page then says **No setup needed**.

## 3. Deploy

Deploy the Next.js app as usual (for example on Vercel) with the settings above.

On Vercel, set the function region to **Mumbai (bom1)** under **Settings → Functions**, so the server sits next to
the Supabase project instead of in the default US region. Changes to settings and environment variables apply
to the next deployment: after adding one, open **Deployments**, choose **⋯** on the latest one and **Redeploy**.

### Card links and your domain

NFC cards, QR codes and saved contacts point to `<your site>/c/<card-address>`. The site address comes from
`NEXT_PUBLIC_CARD_BASE_URL` if you set it, else `NEXT_PUBLIC_SITE_URL` (see `src/lib/validators/velox.ts`).
Both are read when the site is built, so redeploy after changing them.

A written card keeps its link for life, so choose the address before you write cards in bulk:

- `https://velox-connect.vercel.app` works today, but only while this Vercel project exists.
- Your own domain is safer for cards you sell. Buy it, add it in Vercel under **Settings → Domains**, set
  `NEXT_PUBLIC_CARD_BASE_URL` (and `NEXT_PUBLIC_SITE_URL`, Supabase's Site URL and Redirect URLs, section 1,
  step 3) to it, then redeploy. Cards already written with the Vercel address keep working.

Card addresses can be up to 18 characters, so the full link is at most 120 bytes. It fits every common card chip
with room to spare: NTAG213 (144 bytes), NTAG215 (504 bytes) and NTAG216 (888 bytes).

The chip holds a link. Once you issue a card, use **Card clients → Manage card** to update the public
profile and tap destination without touching the chip. Keep the saved card address stable. If you change
a direct card address, earlier cards and QR codes still point to the old one.

**Protect the physical card before handing it over.** Test the final URL on another phone. Web NFC cannot
set a chip password. If you need to rewrite the tag later, use a compatible chip and a vendor tool that
supports authenticated writes while leaving reading public. Keep the write credential private. If the
URL will never change, a permanent read-only lock is another option. That cannot be undone, even by you.
A site login cannot stop another NFC app writing to an unprotected chip or copying a public URL to another tag.

### Troubleshooting a card or dashboard

1. Open the existing public `/c/<card-address>` in a signed-out browser. Confirm the correct details and test **Save contact** before writing. A working public card can be shared while its owner is signed out.
2. For a blank NDEF tag, sign in as the card administrator and open `/admin/encode`. Select the correct member and keep the saved address. In Android Chrome, turn on NFC and choose **Write & Verify Card**. Hold the same card against the phone through the initial read, the write and verification. Lift and tap it again if prompted.
3. If the web writer is unavailable, use a phone NFC app to write a **URL/URI** record with the verified public link ending in `?src=nfc`. This shares the profile without registering the chip number in Velox. Test with the writing app closed. Record the handover date under **Manage card** and protect the chip after testing.
4. For a card with an existing `/t/<code>` link, assign the code in **Manage card**. Rewriting it would bypass the lost-card controls.
5. If `/dashboard` still fails after a fresh load, record the time, route and error reference if one is shown. Match them in the Vercel project's **Runtime Logs**. Check Supabase **Logs** for failed Auth and REST requests around the same time. Avoid sharing authorization headers, sign-in URLs or session cookies.
6. For a Google account, use **Continue with Google** with the original email address. If Auth logs show SMTP 535, verify the sender and replace the SMTP credential in Supabase **Authentication → Emails → SMTP Settings**. For Gmail with two-step verification, use a valid [app password](https://support.google.com/accounts/answer/185833) if available. Test delivery to a mailbox you control.

## 4. Make yourself the owner

1. Sign up on your site with your own email. Until an email sender is connected (step 5 of section 1), use the
   email address of your Supabase account so the confirmation email arrives, or use **Continue with Google** if
   you switched it on (step 6). You don't need a card of your own to run the console.
2. In the SQL editor, run (with your email):

   ```sql
   insert into public.platform_admins (user_id)
   select id from auth.users where email = 'you@yourcompany.com';
   ```

3. Open `/owner` (or **Owner console** on your dashboard, or **Go to the owner console** on the setup page).

### Card clients and NFC access

Open **Owner console → Card clients** at `/owner/clients`. With a single row in `public.platform_admins`,
that account is the card administrator by default. To keep the role pinned to your account even when
adding staff, set **NFC_OWNER_USER_ID** in the server environment to your Supabase Auth user UUID and
redeploy. The account must also be a platform admin. If there are multiple admins and no pin, the site
blocks all card production. No browser setting or signup grants this permission.

1. Check **Shop buyers** for confirmed orders. This view groups paid, shipped and delivered orders by
   account. Orders awaiting payment or verification and cancelled orders do not count. You can also go
   from a paid order to **Manage client cards**. A buyer without a profile has a **Create profile** link.
   Confirm the details and the public email address with the buyer before creating their page.
2. For an in-person sale, find the registered client under **All accounts**. For a team order, choose
   each intended recipient's account. **Cards on file** also lists manually recorded cards. A manual
   record does not add revenue to shop sales.
3. Open **Manage card**, check the name and address and edit the profile and tap mode. For one blank
   card choose **Write NFC card**. For stock with printed codes, use section 6. Test before delivery.
4. Save the card model, handover date and any private notes. A linked chip, assigned code (even if
   switched off), handover date, or shipped or delivered order makes the profile and tap destination editable only by the card
   administrator in the app. For older cards written outside the site, enter the handover date now.
   Members can edit their digital profile before issuance. Their workspace, catalog and QR sharing
   remain available afterwards. Anyone with independent database access, such as a customer who
   owns their own database, retains the permissions granted by that database.

### Other owner tools

The owner console lets you:

- find any member by name, business, email, phone, card address or chip UID;
- see each member's workspace: status and how many leads, products, wallets and contacts it holds;
- search **inside every member's workspace at once** (for example, "who received a lead from this phone
  number?"), or inside one member's workspace;
- retry a member's setup, and suspend or reactivate a member's card;
- keep your own record of each member's card (model, date given, a private note) and see their storage use;
- connect a member's own database (see [Members' own databases](#members-own-databases));
- create and write **pre-written cards** (section 6);
- run the **card shop**: products, UPI details and orders (section 7);
- answer **messages** from the Contact us page, and set the contact details it shows (section 9);
- get **email alerts** (`/owner/alerts`) for messages on your own cards, shop orders and payments, card requests and
  Contact us messages. They are sent from your own Gmail with an app password, which is stored encrypted with
  `TENANT_SECRETS_KEY`. At most 30 go out per hour, because Gmail limits how many emails an account sends a day.

Every owner action on a member is written to `support_access_log` before it runs: searches inside member
workspaces, setup retries, suspend and reactivate, switching or unlinking a member's Velox card, connecting their
own database, checking storage use and saving card details. The log keeps
who did it, when, and what was searched; the console lists it with each member's name.

## 5. What happens when a member signs up

1. They create an account (email and password, or Google) and choose their card address (up to 18 characters).
2. Their workspace is ready at once: the app creates their card profile in the central project.
3. They can prepare a digital profile. Only the card administrator can program and assign physical cards.

Setup is safe to retry. If it fails, the app tries again by itself; after six failed attempts in a row the member
sees **Try again**, and the owner console shows the error and a **Try setup again** button.

## 6. Pre-written cards

Prepare and assign stock before handover so buyers can share their profile on the first tap.

1. **Owner console → Pre-written cards → New batch:** give the batch a name and say how many cards (up to 500 at a
   time). Each card gets an 8-character code such as `ABCD-2345` and its own link, `<your site>/t/ABCD2345`. Set your
   card address first (see "Card links and your domain"): written cards keep their link for life.
2. **Write the cards.** Open the batch on an Android phone in Chrome (over https), press **Start writing** and hold
   blank cards to the back of the phone one after another: each card is written, read back to check it, and
   marked as written. On other phones, download the batch's **CSV** and write each `link` with an NFC writing app.
3. **Print each code** on the card or its sleeve for identification.
4. **Assign the card.** In **Card clients → Manage card**, enter the printed code and confirm the client.
   The limit is 25 assigned codes per member. A tap on an assigned card opens the member's page. An
   unassigned code only shows setup status. The old `/activate` link is now a read-only lookup.
5. You can switch a lost card off or unlink a returned card in **Manage card** or the batch page.
   Only the card administrator can switch it on again or assign it to a different client. For control
   over individual cards in a multi-card order, give each its own code. Direct `/c/` links share a
   single public page and cannot be individually disabled.

## 7. Card shop

The shop sells your cards at `/shop`. Buyers pay you directly by UPI: no payment gateway, and no money passes
through Velox.

1. **Owner console → Card shop & orders → Products:** add each product with its price in rupees, a description
   and a photo.
2. Under **Payments & delivery**, set the fee per order (₹0 for free delivery), tick **Shop is open** and save.
   With both UPI fields blank, customers can browse, select quantities and send enquiries to the support inbox.
   Save your merchant UPI ID and the payee name buyers see in their UPI app to enable checkout while the shop is open.
3. A buyer chooses cards, signs in, enters a delivery address in India and places the order (numbers start at
   `VC-1001`). They pay the total to your UPI ID by scanning the QR code or with the button on their phone, then
   enter the 12-digit UPI reference number (UTR). Each reference number can be used for one order only.
4. Check the reference in your bank or UPI app, then press **Mark paid**, **Mark shipped** (with the courier and
   tracking number) and **Mark delivered**. The buyer sees each step on their order page. **Payment not found**
   sends an order back to waiting for payment. Make refunds from your UPI app.
5. **Sales**, at the top of the same page, adds up the orders you marked paid: today, this month and all time (days
   start at midnight in India), with your best-selling cards. The total includes the delivery fee, and a cancelled
   order drops out. Payments to check and orders to ship are counted there and on the **Card shop & orders** button.
   The **Owner console** button on your dashboard counts them together with new support messages.

## 8. Card view counts

**Dashboard → Card activity** shows each member how often their card page was opened: today, the last 7 and 30
days, a chart of the last 14 days, and how many views came from NFC taps and QR scans. Only daily totals are
stored, nothing about the visitor. Link previews (WhatsApp and others), search engines, browser prefetches and the
member's own visits are not counted.

Cards written from **Encode card** carry `?src=nfc` in their link, pre-written cards add it when they open the card
page, and the dashboard's QR code carries `?src=qr`. Cards written before this was added count as shared-link views.

## 9. Policy pages and the Contact us page

The site has five public pages that payment providers, app stores and Google's sign-in screen ask for:
**Privacy Policy** (`/privacy`), **Terms** (`/terms`), **Refunds & cancellations** (`/refunds`), **Shipping**
(`/shipping`) and **Contact us** (`/contact`). They are linked from the home page footer, the shop, the sign-in and
sign-up pages, and the sitemap. Their text is in `src/app/<name>/page.tsx`; a page is linked only while its flag in
`src/lib/site/policies.ts` is `true`. If you change how the site handles personal data, orders or refunds, update
these pages too.

**Contact us** has a message form, so people can always reach you. Messages arrive in **Owner console → Support
inbox**: reply by email, phone or WhatsApp, then press **Mark as done**. On the same page, fill in **Your contact
details**: support email, phone, hours, the person who handles complaints (shown as your Grievance Officer) and
your business address. They appear on the Contact us page at once, and empty boxes are hidden. Indian
online-selling rules ask sellers to show the address, the complaints person and a support email or phone, so fill
them in before you open the shop; the shop page reminds you until you do. Acknowledge complaints within 48 hours
and resolve them within one month.

## 10. Links, files and Save Contact

**Links on your card** in the profile editor holds up to 20 buttons for the card page: social media (Facebook,
YouTube, X, Telegram and others), an online store, payment pages (Razorpay, PayPal, Instamojo and similar), Google
Maps and Google review links, a booking page, or any web address. **Upload a file** adds a PDF or photo of up to
10 MB (a price list, brochure or menu) as a button that opens it. The icon follows the address, links can be
renamed and reordered, and a removed file is deleted from storage. Only `http` and `https` links are accepted.

**Tap modes** decide what a tap opens. Besides the full card page and the LinkedIn, WhatsApp, Instagram and UPI
modes, **Direct link** sends a tap straight to the member's website or one of their links (for example their
store or a review page). The card itself is never rewritten. If that link is later removed, taps go back to the
full card page.

**Save Contact** on a card page downloads a contact file (`/c/<card-address>/vcard`) with the name, business,
phone, WhatsApp, email, city, website and links, which iPhone and Android phones add to their contacts.

## 11. Entry check-in

**Dashboard → Entry check-in** (`/checkin`) turns an Android phone into a check-in desk for a gym, office, club or
event:

1. **Passes → Add a pass:** the person's name, an optional phone and plan, an optional last day, and their card's
   number. Press **Tap card** and hold their card to the phone to fill the number in; on other devices type the
   number shown by an NFC reading app. NTAG cards (NTAG213, 215 or 216) work, blank or written, including the
   person's own Velox card.
2. **Check in → Start check-in** and keep the phone at the door. Each tap shows **Let in** or **Not allowed**
   (no pass, pass paused, or pass ended) with a beep, and counts the day's entries. On a phone without Web NFC, type
   the card number instead. A card that has no pass yet can be given one from the same screen.
3. **Entry log** lists every tap, who was let in or turned away; **Download (CSV)** saves it for attendance or
   billing. Pause a pass to stop entry without deleting it; deleting a pass keeps its past entries.

This is a desk for a person at the door, not a lock. To open a door or turnstile by itself, fit a standalone NFC
reader (13.56 MHz, ISO 14443A) that accepts NTAG cards and enter each card's number from the Passes list into it.
Card numbers can be copied with special equipment, so don't rely on them alone for high-security rooms.

## 12. Changing the database later

1. Add a new file to `supabase/migrations/`, named so it sorts after the others, for example
   `20270115000000_meeting_notes.sql`. Write it so it can run twice (`create table if not exists`,
   `add column if not exists`, `create or replace function`), and revoke browser access to new tables and functions
   as the existing files do.
2. Run it in the SQL editor (or `supabase db push`) before you deploy code that uses it.

## Members' own databases

Set `TENANT_DATABASE_MODE=customer` to keep each new member's card data in a Supabase project in the member's own
Supabase account. Your central project then keeps only the member list, your card details for each member (card
model, date given, a private note), their storage use, and the address of their project with its secret key,
encrypted. Members who joined before keep their data where it is.

This mode also needs `TENANT_SECRETS_KEY` (generate it with `openssl rand -base64 32`). **Back it up:** without it
the app cannot open members' databases, and every member would have to give you their keys again.

Each member's project is theirs: a Supabase Free project costs them nothing, includes 500 MB of database and 1 GB
of files, and is paused after a week without activity (their card then shows "temporarily unavailable" until they
restore it in their Supabase dashboard). The Pro plan (from $25 per month, paid by the member) is never paused and
has daily backups. Check the current numbers on [Supabase pricing](https://supabase.com/pricing).

### Connecting a new member

1. The member signs up as usual. Their onboarding page says the Velox team is setting up their database, and the
   owner console counts them under **Need a database**.
2. The member makes a free account at [supabase.com](https://supabase.com) and creates a project in
   **South Asia (Mumbai)**. They keep the database password themselves.
3. They invite you to their organization as a **Developer** (**Organization settings → Team → Invite**).
   Developers can run SQL and read the project's keys, but cannot delete the project, create projects or change
   billing. Supabase counts the two free projects per person only in organizations where you are Owner or
   Administrator, so their project doesn't use up yours. Instead of inviting you, they can also run step 4
   themselves and send you the address and keys.
4. Open the member in the owner console and press **Download setup SQL**. Paste all of it into the project's
   **SQL Editor** and press **Run**; it answers "Success. No rows returned" and is safe to run twice. If the
   Supabase access token saved on `/setup` belongs to your account and the member invited you, Velox runs it for
   you in step 5. That automatic install also needs `SUPABASE_ORG_SLUG` (your own organization's slug) in the
   hosting settings: `/setup` does not accept a token without it. The SQL by hand works without either.
5. Copy the project URL from the project's **Connect** button, and the publishable key (`sb_publishable_…`)
   and a secret key (`sb_secret_…`) from **Project Settings → API Keys**, into the member's page and press
   **Connect and switch on**. The older `anon` and `service_role` keys work too, but Supabase plans to retire them.
   Velox checks that both keys belong to the project and that the tables are there, stores the secret key
   encrypted, publishes the member's card and switches them on.

To skip all this for one member, press **Use the shared Velox database instead** on their page while they wait;
their card goes live at once in your central project. Moving them to their own database later is not available.

If the member creates new keys (for example after a leak), paste them under **Change keys** on their page. The
project itself can't be changed once the member is live.

### Storage use and updates

Each member's page shows their database and file sizes against the Free plan's limits, with a warning from 80%.
Press **Check now** to read them again; the members list shows the last reading. The same check reads which
setup files the member's database has.

When a deploy adds a file to `supabase/tenant-migrations/`, members' own databases need it too. Their page then
says which updates are missing: press **Install updates** (works when your saved access token can open their
project), or **Download update SQL**, run it in their SQL Editor and press **Check now**. If a member restores
their project from an older backup, **Check now** finds the usage report missing and offers every setup file
again; each one is safe to run twice.

## Separate member databases (optional)

Set `TENANT_DATABASE_MODE=dedicated` to give each new member a Supabase project of their own instead. Members who
joined before keep their data where it is: each member's record says where it lives.

Supabase bills per project, so the cost grows with the number of members: the Pro plan ($25 per month per
organization, with $10 of compute credit) plus about $10 per month for each member's smallest (Micro) compute, or
roughly **$25 + $10 × N per month**. The Free plan allows only two active projects. See
[billing on Supabase](https://supabase.com/docs/guides/platform/billing-on-supabase) and
[compute costs](https://supabase.com/docs/guides/platform/manage-your-usage/compute). Create the central project
in an organization on the Pro plan; member projects are created in the same organization.

This mode needs these settings as well:

| Setting | Where to find it |
| --- | --- |
| `SUPABASE_ACCESS_TOKEN` | [Account → Access Tokens](https://supabase.com/dashboard/account/tokens) → **Create legacy token** (see below). Or skip it here and paste it on the site's `/setup` page after deploying (see "The easy way" below) |
| `SUPABASE_ORG_SLUG` | The part after `/org/` in your organization's dashboard address |
| `TENANT_SECRETS_KEY` | Generate it: `openssl rand -base64 32` |
| `TENANT_DEFAULT_REGION` | Optional. Region for member databases, default `ap-south-1` (Mumbai) |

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

### What happens when a member signs up in this mode

1. They create an account and choose their card address.
2. The app creates their Supabase project through the Management API, waits for it to start (usually one to
   three minutes), applies `supabase/tenant-migrations/*.sql`, stores the project's keys (secret key encrypted),
   and creates their card profile.
3. The onboarding page shows each step and moves to the dashboard when it is ready.

Setup is safe to retry. If Supabase times out after creating the project, the next attempt finds the project by
name instead of creating a second one. After six failed attempts in a row, automatic retries stop and the
member sees **Try again**; the owner console shows the error and the same controls.

### Changing member databases in this mode

Member databases are created from `supabase/tenant-migrations/`. To change them:

1. Add a new file such as `supabase/tenant-migrations/0004_add_meeting_notes.sql`. Write it so it can run twice
   (`create table if not exists`, `add column if not exists`, `create or replace function`), and end it by
   recording its own name, which is how members' own databases report their version:

   ```sql
   insert into public.velox_schema_versions (name) values ('0004_add_meeting_notes') on conflict do nothing;
   notify pgrst, 'reload schema';
   ```
2. Deploy. New members get every file automatically.
3. Existing members show "latest: 0004_..." in the owner console; press **Apply schema updates** for each one
   (or the update steps in [Storage use and updates](#storage-use-and-updates) for members' own databases).

## Limits to know about

- **Wallet payments** are a closed loop: members issue prepaid NFC wallet cards, top them up and charge them at
  the POS screen. No money moves through a bank or payment gateway; the UPI button on a card only opens the
  visitor's UPI app with the member's UPI ID.
- **Shop payments** go by UPI straight to your UPI ID. You confirm each one by hand from its reference number;
  nothing is checked or refunded automatically.
- **Web NFC** (writing cards and the check-in desk's tap reading) works only in Chrome on Android, over https.
  iPhones and other browsers can read the cards, and can write them with an NFC writing app such as NFC Tools.
- **Entry check-in** identifies a card by its chip number, which can be copied; use it where someone watches the
  door or the risk is low. Door locks need their own NFC reader (section 11).
- **With separate member databases or members' own databases,** updates are applied per member from the owner
  console; there is no "update everyone" button yet. Members' own databases may need the update SQL run by hand.
- **Members' own databases** are connected by hand, and a member's card stops working while their free project is
  paused. You see this as an error on their page after **Check now**.
- **Dates** are shown in India Standard Time everywhere (`APP_TIME_ZONE` in `src/lib/format.ts`), so pages
  render the same on the server and on members' phones.
- **Spam protection** on public card forms is a hidden trap field plus a per-server limit of 30 submissions per
  10 minutes per card and IP address. For heavy traffic, add rate limiting at your hosting edge as well.
- **Emails** from Supabase's built-in sender are limited to about 2 an hour for the whole project, and every
  sign-up attempt counts, including tests. Connect your own sender (section 1, step 5) before launch.

## Testing changes

The end-to-end tests in `e2e/` use the whole app in a browser against a local stand-in for Supabase, so they
never touch your live project. See [e2e/README.md](../e2e/README.md) for how to run them.
