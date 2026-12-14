# KR Villa — Project Plan

Rent management system for our family house, at krvilla.com.
Two repos: `krvilla_backend` (API) and `krvilla_frontend` (website). Both hold this same plan; keep them in sync.
Coding rules are in `CLAUDE.md`, not here.

## Goal
Stop writing receipts by hand. Track rent, advance and bills per tenant, send receipts on WhatsApp / Imo, and get reminded to put up the to-let sign before a tenant leaves.

## Decisions made
- Built for our own house only. No product, no templates, no multi-building for now. The database still has a clean structure so it could grow later.
- Version 1 is admin only. Roles: SUPER_ADMIN (only one, made by a manual GitHub workflow from GitHub Secrets; adds and disables ADMINs) and ADMIN. Tenant signup and login come in phase 8.
- No online payment gateway (bKash/Nagad fees). Money is received by hand or by bKash send-money, and the admin records it.
- Stack: Next.js + TypeScript (frontend), Express + Prisma + TypeScript (backend), PostgreSQL on Neon.
- Everything in English (code, UI). Receipts can be Bangla or English, chosen when generating.
- Domains and the login cookie: see "Website and login cookie" below. Now the website calls the backend through its own `/api` (a Next.js rewrite), so no domain is needed. Later `krvilla.com` and `api.krvilla.com`, and only settings change.
- Reminders for the owner: Telegram bot (free). Only the owner's own reminders, never messages to tenants. A GitHub Actions schedule calls a protected endpoint on the backend every hour (Render's free plan has no scheduled jobs). Telegram reaches the bot by webhook, not by polling, because the free server sleeps and restarts.
- Messages to tenants: WhatsApp or Imo, never Telegram (tenants use WhatsApp and Imo). Sent with a free WhatsApp click-to-chat link (`wa.me`), not the WhatsApp Cloud API, which costs money per message and needs Meta business verification, approved message templates and a separate number. Imo has no API, so Imo messages stay manual.
- API docs: Swagger (OpenAPI), generated from the Zod schemas so docs and code cannot drift. Served at `/docs` to logged-in admins only, in production too, so it can be checked from a phone. Every backend change updates it.
- API URLs: every endpoint lives under `/api/v1` (health included). Each feature has its own route file; one main router lists them all. The API version only moves to `/api/v2` when a change breaks existing clients. This is not the same as project "version 1".
- Build order: the whole backend first (with Swagger), then the frontend. The frontend repo stays untouched until then.
- File storage: Cloudflare R2, a private bucket named `krvilla` (same Cloudflare account as StoreOps, separate bucket and a token that reaches only this bucket). The free 10 GB is plenty because photos are shrunk before they are stored.
- Test data reset: a manual "Reset database" GitHub workflow (type `RESET` to run it) deletes all data and the tenant files in R2, but keeps the SUPER_ADMIN and the tables. Never run it once real tenants are entered. There is no "delete everything" button in the app or the API.
- Full live test: a manual "Full test" GitHub workflow runs the whole backend end to end against the live API (login, flats and tenants, NID upload, Generate, payments and receipts, electricity, advance and move-out, safe deletes, income report, tenant messages, one Telegram message) and prints PASS or FAIL per step with a summary. All its data is named `TEST...`; it refuses to run if a real tenant exists. Run "Reset database" after it. It needs the `API_URL` and `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` GitHub Secrets, so `SUPER_ADMIN_PASSWORD` must always be the super admin's real password. The test admin it makes has to change its password first, like a real one, so each run sends the owner one Telegram note about it. WhatsApp is never sent, only links are built. The repository is public, so the log shows no password, receipt link or phone number.
- Backups: a "Back up database" GitHub workflow runs every Friday at 11 PM Dhaka time (and by hand any time). It copies the whole database to the private R2 bucket under `backups/weekly/` and keeps the last 8 (two months); older ones are deleted. It uses the same secrets as "Reset database". The `pg_dump` version must match Neon's PostgreSQL version (18 now); the workflow stops with a clear message if they differ. The repository is public, so the log shows only file names, sizes and row counts, never the database address or any data. Tenant files in R2 (NID photos and the rest) are not in the backup; they stay in R2.
- Restore: a manual "Restore database" workflow, type `RESTORE` to run it. It takes the latest backup or one named by file name. First it saves a copy of the database as it is now under `backups/before-restore/` (last 3 kept), so a wrong restore can be undone, then it replaces everything in one step: if anything fails, nothing changes. If the backup is older than the newest migration, it says so, and "Apply migrations" must be run after it.

## Business rules
**Accounts and passwords**
- A password is 12 to 72 characters.
- Changing your own password needs the current one, and the new one must be different. After the change, every other phone or browser is logged out, but the one used for the change stays logged in.
- The super admin chooses the first password of a new admin, and can set a temporary password for an admin who forgot theirs. Either way the admin must choose their own password at the next login and can do nothing else before that. Setting a temporary password logs the admin out everywhere.
- The super admin's own forgotten password is reset by a manual "Reset super admin password" GitHub workflow (type `PASSWORD` to run it): first put the new password in the `SUPER_ADMIN_PASSWORD` GitHub Secret, then run it. It logs out every old session.
- Wrong current passwords are limited to 5 tries in 15 minutes, like wrong logins.
- Every password change or reset is written to the AuditLog (never the password itself), and the owner gets a Telegram message, so a change nobody expected is seen at once.

**Building**
- Admin adds floors (max 5, a setting). Floors are numbered 1 to 5 (ekotola, dotola, ...). There is no ground floor. Each floor has 2 flats: side A and B.
- Flat codes: `1A`, `1B`, `2A`, `2B`. A floor that has any tenant record (one who left counts too) cannot be deleted. Flats are only deleted together with their floor.

**Tenancy**
- Name in English, optional name in Bangla, optional gender (male / female), language for messages and receipts (Bangla / English, Bangla by default). Phone, NID and other documents, rent, advance.
- Sublet: the sub-tenant pays the main tenant. The record is linked to the main tenancy. The admin chooses whose name goes on the receipt.
- Wifi: yes/no and fee. Waste bill: yes/no and fee.
- Electricity: PREPAID or POSTPAID. Prepaid is the tenant's own business and is not tracked (the meter number can be stored). Postpaid bills are tracked per month and paid to us.
- Move-out date can be set at any time. A to-let flag records that the sign is up. Clearing the move-out date takes the to-let flag down.
- "Mark as left" makes the tenant LEFT, on a move-out day that is not in the future. A main tenant's sublet tenants must leave first, and an advance we still hold must be adjusted, refunded or forfeited first. After that the Generate button makes no charges for them and the flat is free for a new main tenant. Old charges, payments, the advance and documents stay. A person who comes back later gets a new tenant record.
- If "Mark as left" was pressed by mistake, the super admin can undo it with a reason (written to the audit log). A main tenant comes back only if no other main tenant lives in the flat now. A sublet tenant comes back only under an active main tenant, so the main tenant comes back first. The move-out day, the advance and money records stay as they are. Rent for the months in between is not made by itself.
- A tenant added by mistake can be deleted by the SUPER_ADMIN only, and only while no money is linked: no rent payment (a voided one counts too), no advance, no utility bill. Their unpaid rent charges and documents (files in R2 too) are deleted with them. A main tenant's sublet tenants must be deleted first. The delete is written to the AuditLog.

**Rent**
- One rent charge per tenant per month, due by the rent last day (default the 8th, see Tenant message schedule). After that day it shows as overdue. Each charge keeps the last day it was made with.
- The admin creates a month's charges with a "Generate this month's rent" button: one charge for every active main tenant, at their current rent. Pressing it again only adds the tenants still missing, never a double charge. A sublet tenant gets no charge, because they pay the main tenant. It is never pressed by itself: from the 1st the Telegram bot reminds the owner to press it.
- A tenant who moved in by that month and had not moved out before it started gets the full rent. For a mid-month move-in or move-out, the admin changes the amount with a reason.
- Status is calculated: Paid (nothing left), Unpaid (nothing paid, not past the last day), Partial (some paid, not past the last day), Overdue (money left after the last day).
- Partial payments are allowed. Each payment has its own receipt that shows: paid now, total paid, remaining.
- Paying more than what is remaining is not allowed (checked on the server).
- A bKash or Nagad transaction id (TrxID) is only a note the admin copies from their own bKash app or SMS. The website cannot check it. One transfer can pay several months, so the same TrxID can appear on different months, but not twice on the same month.
- The admin can change a month's rent amount with a reason (for example a tenant who moves in mid-month pays half). The change is logged. The amount cannot go below what was already paid. There is no "force paid" button; the status comes from the numbers.
- A wrong payment is never deleted. The admin voids it with a reason: it stays in the month's history, no longer counts, and the void is logged. The same TrxID can then be entered again.

**Advance**
- A new tenant pays advance (usually one month's rent) plus the first month's rent by the rent last day.
- The admin records the advance (amount and day) for an active main tenant, one per tenant. A sublet tenant pays the main tenant, so no advance is recorded for them. A typing mistake can be fixed with a reason while the advance is still held.
- Leaves with notice: the last month's rent is covered by the advance. The admin presses an "Adjust from advance" button for that month. It becomes one payment with its own receipt that says "Adjusted from advance", and it never pays more than what is left of the month.
- If the advance is bigger than that, the rest is given back, and the refund amount and day are saved (advance 9,000, last rent 8,500: 500 back). Keeping part of it needs a note. If the advance is smaller, the tenant pays the rest as usual.
- Leaves without notice: the advance is kept (Forfeited), with a reason. The month's rent was already paid.
- Pays the last month's rent as usual: the admin presses "Refund advance" and the whole advance is given back (Refunded), with the amount and day saved. Giving back less needs a note saying why the rest is kept. No rent payment or receipt is made, and the income report shows it as a refund.
- Voiding the adjustment payment puts the advance back to Held and clears its refund, so it can be adjusted again.
- A refund or a forfeit saved by mistake can be voided by the super admin with a reason. The advance goes back to Held, so the right refund (or adjustment) can be saved again, and its kept amount drops out of the report. Nothing is deleted: the old values and the reason stay in the audit log.
- Whatever part of the advance we keep (all of it when forfeited, or the part not given back after a refund or an adjustment) is saved as the kept amount, so it can be seen later.

**Utility bills**
- Bills are per tenant and month: postpaid electricity, wifi and waste. Like rent, only a main tenant gets bills; a sublet tenant pays the main tenant.
- A postpaid flat keeps its Palli Bidyut bill ID (bill account number) on the flat, not on the tenant, because the meter stays when tenants change. The admin copies it into bKash to see the bill. Two flats cannot have the same bill ID.
- Electricity: the admin types in the month's amount by hand (from the paper bill or bKash), once per tenant and month. Only for a postpaid meter, for this month or an earlier one, and only for a month the tenant lived here. A tenant who has left can still get their last month's bill. Palli Bidyut's last date from the paper bill is entered with it (required), and both it and the day the owner paid Palli Bidyut can be changed later.
- Wifi and waste: the "Generate this month's rent" button also makes them from the tenant's fixed fees. Pressing it again only adds the bills still missing, never a double bill (also when wifi is turned on later in the month).
- A bill is paid in full, never in parts: cash, bKash or Nagad, with the TrxID (only a note) and the day. There is no receipt for bills for now.
- A wrong "paid" mark is never deleted. The admin voids it with a reason: it stays in the bill's history, no longer counts, and the bill is unpaid again.
- The amount can be changed with a reason while the bill is unpaid (logged). 0 cancels a bill entered by mistake, because bills are never deleted.
- Paid or unpaid is calculated from the payments, never stored.

**Reports**
- Monthly income report: the money that came in each month, counted by the day it came. Rent by cash, bKash and Nagad, and new advances. Rent paid from an advance is shown on its own and not counted again, because the advance was counted in the month it came. Refunds are money going out. Voided payments do not count.
- Utility bills paid are shown on their own line ("bills collected"), by type and by how they were paid, in the month they were paid. They are not added to the rent money, because that money goes on to Palli Bidyut, the wifi provider and the waste collector.
- Advance money we keep is shown on its own line ("advance kept") in the month it was decided, and listed per tenant and flat with the note saying why (advance 9,000, refunded 8,000: 1,000 kept). It is not counted as new money again, because the advance was counted when it came.

**Tenant messages**
- The admin page has a "Send on WhatsApp" button. It opens WhatsApp on the admin's phone with the tenant's number and the message already written; the admin taps Send. Nothing is sent by the server.
- For Imo there is a "Copy message" button; the admin pastes it into Imo by hand.
- Monthly message to each main tenant: the rent, waste and wifi still unpaid for that month, together with the total, because tenants skip the waste bill when it is asked for alone. Wifi only shows for a tenant who has a wifi bill. Paid items are left out. It asks to pay by the month's last day (the 8th by default), or to pay soon once that day has passed.
- Palli Bidyut's paper bill always comes the month after: December's bill arrives around 15-20 January and is entered as December. So electricity gets its own message once the admin enters the bill. The monthly message also has a "+ current bill" option that adds every electricity bill of the tenant that is still unpaid, whatever its month, each on its own line with its own month (November's and December's bill both, if both are unpaid), and counts them in the total. The "+" button only shows when there is one.
- Receipt message after a rent payment: the amount and the receipt link (the receipt PDF for now, the receipt page once the website has it). Not for a voided payment.
- Every message is laid out like a small bill: the house name in bold, a greeting (Bangla: "আসসালামু আলাইকুম, {name} ভাই।" for a man, "আসসালামু আলাইকুম, {name} আপু।" for a woman, only "আসসালামু আলাইকুম।" with no name when no gender is saved; English: always "Dear {name},"), the month and flat, the amounts, a divider line, the total in bold, the request to pay, "ধন্যবাদ।" and a last line with the house name and mobile number ("কে.আর ভিলা | 01880230924"). The wording comes from the owner's final text (Dec 2026); Bangla always says "বিলম্ব মাশুল" for a late fee. WhatsApp shows `*text*` in bold. No bKash or Nagad number for now. The receipt message has the amount paid and the receipt link, and no request to pay.
- Messages use the tenant's language, and the other language can be chosen when sending. A new payment's receipt also starts in the tenant's language unless another is chosen. A receipt message uses the payment's receipt language.
- The backend builds the message text and the `wa.me` link for each tenant, so the frontend only opens it. Phone `01XXXXXXXXX` becomes `8801XXXXXXXXX` in the link.

**Tenant message schedule**
- Rent last day: the last day to pay rent each month. Default the 8th, any day from the 3rd to the 20th. Only the super admin can change it.
- Every other rent day is counted from the last day: the bill on the 1st, a friendly reminder 2 days before the last day ("2 days left"), an overdue message 3 days after it (polite but firm), and 5 days after it the bot tells the owner to phone whoever has still not paid; no more messages after that. With the 8th that is the 1st, 6th, 11th and 13th. A tenant gets at most 3 rent messages. Paid tenants get nothing but their receipt. Each message has its own wording, in Bangla and English, with ভাই/আপু.
- The three "days before / after" numbers are super admin settings too (default 2, 3, 5).
- If the reminder would fall on the 1st or earlier (last day the 3rd), there is no reminder; the bill on the 1st already says the last day.
- A change applies from the next month's bill. The month whose bill is already made keeps its old last day, because each rent charge stores its own due date, and the messages and reminders for that month read it from there.
- A message is offered from its day until the next one's day, so a day the owner misses is not lost. Nothing new is offered between the last day and the overdue day.
- Electricity: the paper bill comes by hand any day between the 15th and 25th, with Palli Bidyut's last date on it. The admin enters the amount and that date. The tenant's last day is Palli Bidyut's date minus 2 days, so the owner can pay Palli Bidyut in time and there is no late fee. The tenant only ever sees their own last day. The bill message goes out when the bill is entered, a reminder 2 days before the tenant's last day, and after that day the bot tells the owner to phone.
- Both electricity numbers (days before Palli Bidyut's date, days before the reminder) are settings the admin can change. The rent days are super admin settings (above).
- For now all of these are changed in Swagger. Later the website gets a settings page with a live preview line under the rent last day, for example "reminder 6th, overdue 11th, phone 13th, starts from January bill".
- The bot never sends anything to a tenant. It shows a WhatsApp button per tenant; the owner taps it, WhatsApp opens with the message written, and he taps Send. Then he presses "মেসেজ পাঠালাম" so the bot stops offering it. Sent is not paid: a message is only built for what is still unpaid at that moment.

**Owner's Telegram bot**
- One daily message at the owner's hour (default 9 AM, Dhaka time), sorted in sections, and nothing at all when there is nothing to do. It only answers the owner's own Telegram account.
- Each tenant who needs something shows once, in one block: flat and name, what is still unpaid (each amount once), the message to send today, a phone call, a move-out in the next 7 days, and the to-let sign for a move-out in the next 30 days. Tenants with nothing to do are left out.
- After the tenant blocks, one house block: "Generate" not pressed this month (from the 1st); last month's electricity bill not entered yet (from the 15th); Palli Bidyut bills to pay before their last date (the owner pays them himself).
- Buttons: "📲 {flat} মেসেজ পাঠান" (opens WhatsApp) and "✅ {flat} মেসেজ পাঠালাম"; when one tenant has a rent and an electricity message the same day, the names say "ভাড়ার" / "বিদ্যুতের"; "🪧 {flat} To-Let লাগালাম"; "⚡ আজ বিল আসেনি" (hides the electricity entry for the day); "✅ {flat} বিদ্যুৎ বিল দিলাম".
- Snooze buttons under the message (up to 3, settings; default "⏰ ১ ঘণ্টা পর মনে করাও" and "⏰ বিকাল ৪টায় মনে করাও") send it again later the same day.
- A short summary of the month just ended on the 1st (rent, waste and wifi due and collected; electricity is left out because its bill has not come yet).
- /today sends the message again, any time.
- The hourly call is safe to repeat: the bot remembers what it sent today, so nothing goes twice, and a missed hour is caught by the next one.
- The WhatsApp buttons open a signed link on the backend that is valid for 2 days. It writes the message with the amounts of that moment, so a tenant who paid in between is not asked again.
- Replaced idea: making each month's rent charges by itself on the 1st. The bot reminds the owner to press "Generate" instead, so a wrong rent or a tenant who just left can be fixed first.

## Data model (draft)
- **User**: email, password hash, role, status (Pending / Approved / Rejected / Disabled), a token version that goes up with every password change (so older login cookies stop working), and "must change password".
- **Floor**, **Flat**: unique flat code, and the postpaid electricity bill ID (unique, empty for prepaid).
- **Tenancy**: all tenant details above. Separate from User; linked when a signup is approved.
- **Document**: tenant files. Private storage; the database keeps only the file key. One file per type (NID front, NID back, photo, agreement); a new upload replaces the old file and deletes it from storage. Photos are stored as JPG (NID photos only lightly compressed so they stay clear for police verification and printing); the agreement may also be a PDF. Max 5 MB. Viewing and downloading use 5-minute links, and every upload, replace, delete, view and download is written to the AuditLog.
- **Advance**: amount, day received, status (Held / Adjusted / Forfeited / Refunded), the day it was settled, refund amount and day, the kept amount, and the reason it was forfeited or part of it kept.
- **RentCharge**: tenancy, month, amount due. Unique per tenancy and month.
- **RentPayment**: charge, amount, source (cash / bKash / Nagad / advance adjustment), paid date, TrxID, note, receipt token, receipt language, and when, why and by whom it was voided.
- **PaymentClaim** (phase 8): a tenant says "I paid" with amount and TrxID. Status Pending / Accepted / Rejected. It is never a payment by itself.
- **UtilityBill**: tenancy, type (electricity / wifi / waste), month, amount, the reason of the last amount change, and for electricity Palli Bidyut's last date and the day the owner paid Palli Bidyut. Unique per tenancy, type and month.
- **UtilityBillPayment**: bill, amount (always the whole bill), source (cash / bKash / Nagad), paid date, TrxID, note, and when, why and by whom it was voided. Only one payment per bill that is not voided.
- **ReminderSetting** (one row): daily hour, snooze buttons, rent message days, electricity days. **BotState** (one row): what the bot sent today, a snooze, the electricity hide. **TenantMessageSend**: which tenant message the owner sent, for which month (one per tenant, kind and month).
- **ReminderLog**, **AuditLog**.
- Remaining amount, Paid / Partial / Overdue and profile completion % are calculated, never stored.

## Receipts
- The backend generates the PDF (A5) with the Hind Siliguri font embedded, the same font for Bangla and English. HarfBuzz shapes the Bangla letters and each letter is drawn as a shape, because pdfkit alone gets some Bangla letters wrong (like ে in ডিসেম্বর). The cost: text in the PDF cannot be selected.
- Each receipt shows: receipt number (KRV- and the end of the payment id), date, tenant, flat, month, monthly rent, paid before, paid now, total paid, remaining, and how it was paid (with TrxID). Header: K.R Villa, address and mobile. No signature; the footer says it is computer-generated.
- A voided payment's receipt still opens, stamped "বাতিল" / "CANCELLED" with the date and reason.
- Every other receipt has a small stamp: "পরিশোধিত" / "PAID" in green when the month was fully paid after that payment, "আংশিক" / "PARTIAL" in red when money was still due. It is decided as of that payment, so an old receipt never changes when a later payment comes in.
- Bangla receipts use Bangla digits and month names from standard formatting, not AI translation. Names are stored in two fields instead.
- Receipts are shared by a link with a long random token. Buttons: "Send on WhatsApp" (see Tenant messages) and "Copy message" for Imo.
- The shared link opens a receipt page on the website (`krvilla.com`), not a raw PDF. The page shows the receipt as a picture (PNG), because Android phones cannot show a PDF inside the page. At the top is a "বাংলা | English" switch; it starts in the tenant's receipt language. Below is a "Download PDF" button for the language shown. No login needed.

## Brand colors
The website and the receipt use the same colors, so they look like one brand. The house is not painted yet, so the colors are not taken from it.
- Primary green `#1E5B4B`: header, buttons, headings
- Light green `#EEF5F2`: header band, highlighted rows, light backgrounds
- Text `#1F2328`, muted text `#5F6670`
- Border `#D5DBD8`
- Red `#B3261E`: money still due, cancelled, errors
- Paid green `#1E7A46`: fully paid
- Font: Hind Siliguri (Bangla and English). The website will use it too.

## Website and login cookie
- The website calls only its own address: `/api/...`. A Next.js rewrite in `next.config` sends `/api/:path*` on to the backend (`BACKEND_URL`, the Render address for now). To the browser it is one website, so the login cookie is the website's own cookie and works on every phone, with no domain bought.
- On the backend, `FRONTEND_URL` is the website's address, so the check that every change comes from our own website still passes.
- To check after the first deploy: the login and password limits must still see each phone's own IP through the proxy (`TRUST_PROXY_HOPS` may need to go from 1 to 2).
- Later, own domain: the website on `krvilla.com` (Vercel) and the backend on `api.krvilla.com` (Render custom domain). Then only settings change, no code: `BACKEND_URL` on Vercel becomes `https://api.krvilla.com`, and `FRONTEND_URL` on Render becomes `https://krvilla.com`.

## Website pages (admin)
Built in this order, one page at a time, each one usable on a phone (375 px wide) before the next is started. Endpoints are under `/api/v1`. "Super admin" marks what an admin does not see.

0. **Setup**: the `/api` rewrite, one small API helper (sends the cookie, shows errors in plain words), Hind Siliguri font and the brand colors, a layout with a bottom menu on the phone. A blank home page that shows the backend health (`GET /health`).
1. **Login** `/login`: `POST /auth/login`, then `GET /auth/me` on every admin page (not logged in goes back to `/login`). Logout button: `POST /auth/logout`.
2. **Change password** `/account/password`: `POST /auth/change-password`. When `GET /auth/me` says `mustChangePassword`, every page sends the admin here first.
3. **Building** `/admin/building`: floors and flats, the floor limit, each postpaid flat's bill ID. `GET /building`, `POST /building/floors`, `DELETE /building/floors/{id}`, `PATCH /building/flats/{id}`, `PATCH /building/settings`.
4. **Tenants** `/admin/tenants`: list by flat (active and left) and an "Add tenant" form, sublets under their main tenant. `GET /tenancies`, `POST /tenancies`.
5. **Tenant page** `/admin/tenants/[id]`, in parts:
   - Details and edit, move-out date, to-let sign: `GET /tenancies/{id}`, `PATCH /tenancies/{id}`.
   - Documents (NID front and back, photo, agreement): `GET /tenancies/{id}/documents`, `PUT /tenancies/{id}/documents/{type}`, `GET .../{type}/view`, `GET .../{type}/download`, `DELETE .../{type}`. Photos are shrunk on the phone before upload.
   - "Mark as left": `POST /tenancies/{id}/leave`. Super admin: undo `POST /tenancies/{id}/undo-leave`, delete a tenant added by mistake `DELETE /tenancies/{id}`.
6. **Rent** `/admin/rent`: this month by flat with Paid / Partial / Unpaid / Overdue, the "Generate this month's rent" button, add a payment, change an amount, void a payment. `GET /rent-charges`, `POST /rent-charges/generate`, `GET /rent-charges/{id}`, `PATCH /rent-charges/{id}/amount`, `POST /rent-payments`, `POST /rent-payments/{id}/void`. After a payment: the receipt message with "Send on WhatsApp" and "Copy message" (`GET /messages/receipts/{id}`).
7. **Receipt page** `/r/[token]`, public, no login: the receipt picture `GET /receipts/{token}/png`, a "বাংলা | English" switch (starts in the tenant's receipt language) and "Download PDF" `GET /receipts/{token}`. The receipt link sent to tenants then points here instead of the raw PDF.
8. **Tenant messages** `/admin/messages`: each tenant's monthly message with "Send on WhatsApp", "Copy message" for Imo and "+ current bill". `GET /messages/monthly`.
9. **Bills** `/admin/bills`: electricity entry (amount and Palli Bidyut's last date), wifi and waste, mark paid, void, change amount, the day Palli Bidyut was paid. `GET /utility-bills`, `POST /utility-bills/electricity`, `GET /utility-bills/{id}`, `PATCH /utility-bills/{id}/amount`, `PATCH /utility-bills/{id}/palli-bidyut`, `POST /utility-bills/{id}/pay`, `POST /utility-bills/payments/{id}/void`. Bill message: `GET /messages/bills/{id}`.
10. **Advance** (a part of the tenant page): record, fix, adjust from advance, refund, forfeit. `GET`, `POST`, `PATCH /tenancies/{id}/advance`, `POST .../advance/adjust`, `POST .../advance/refund`, `POST .../advance/forfeit`. Super admin: `POST .../advance/refund/void`, `POST .../advance/forfeit/void`.
11. **Income report** `/admin/reports`: money in by month (cash, bKash, Nagad, new advances), rent paid from advance, refunds, bills collected, advance kept. `GET /reports/income`.
12. **Reminder settings** `/admin/settings`: daily hour, snooze buttons, electricity days; super admin also the rent last day and its three day numbers, with the live preview line ("reminder 6th, overdue 11th, phone 13th, starts from January bill"), worked out in the browser while typing. "Send today's message now". `GET /reminders/settings`, `PATCH /reminders/settings`, `GET /reminders/preview`, `POST /reminders/send-now`.
13. **Admins** `/admin/admins`, super admin only: list, add (the new admin must change the password at first login), disable, set a temporary password. `GET /admins`, `POST /admins`, `PATCH /admins/{id}/status`, `POST /admins/{id}/temporary-password`.
14. **Public pages**: landing page with house photos and a Login button.

Not a page: Telegram setup (`POST /telegram/setup`, once, in Swagger) and the machine routes under `/hooks` (Telegram, the hourly tick, the signed WhatsApp link).

## Phases
**Phase 1 — Foundation**
- [x] Repos created
- [x] `CLAUDE.md` and `plan.md`
- [x] CI for both repos (checks only; frontend deploys itself on Vercel)
- [x] Scaffold backend and frontend
- [x] Swagger API docs on the backend (now also in production, admins only)
- [x] Neon database, Prisma schema, first migration
- [x] Health check endpoint that reads from the database, safe server shutdown
- [x] "Reset database" workflow to wipe test data (keeps the SUPER_ADMIN)
- [x] "Full test" workflow: one click checks the live backend end to end
- [x] Weekly database backup to R2 (last 8 kept) and a "Restore database" workflow

**Phase 2 — Admin login and building**
- [x] Create the first SUPER_ADMIN (manual workflow, only one can exist)
- [x] Admin login (JWT in httpOnly cookie), roles
- [x] SUPER_ADMIN adds and disables ADMINs
- [x] Change own password (logs out other sessions), temporary password for an admin, "Reset super admin password" workflow
- [x] Add floors and flats

**Phase 3 — Tenants**
- [x] Add and edit tenants, sublets, wifi, waste, meter info
- [x] Document upload to private storage
- [x] SUPER_ADMIN deletes a tenant added by mistake (only when no money is linked)

**Phase 4 — Rent and receipts** (the main pain point)
- [x] Rent charges, partial payments, change-amount with reason, void with reason
- [x] Receipt PDF in Bangla and English, opened by a link with a long random token
- [x] Receipt as a PNG picture (same token, same `lang` choice as the PDF), for the receipt page
- [ ] Receipt page on the website (picture, language switch, Download PDF) and share buttons

**Phase 5 — Advance, move-out and bills**
- [x] Advance records and adjust-from-advance (with refund amount and day)
- [x] Move-out date, forfeiting, refunding and "Mark as left" (with a super admin undo)
- [x] Monthly income report
- [x] Postpaid electricity, wifi and waste bills (bill ID on the flat, paid in full, void with reason, "bills collected" in the income report)

**Phase 6 — Reminders and tenant messages**
- [x] Telegram bot (owner's reminders only, webhook) and hourly GitHub Actions call
- [x] Daily message with buttons, snooze, /today and the monthly summary; settings editable in Swagger
- [x] Tenant message schedule with its own wordings, counted from the rent last day (super admin setting, default the 8th)
- [ ] Settings page on the website with a live preview of the rent days (comes with the frontend)
- [x] Electricity: Palli Bidyut's last date, the tenant's last day, the reminder and "জমা দিয়েছি"
- [x] To-let sign reminder and move-out reminder
- [x] Unpaid rent reminder to the owner on Telegram
- [x] ~~Create each month's rent charges by itself on the 1st~~ replaced by a "Generate" reminder
- [x] Message text and WhatsApp link per tenant from the backend (monthly rent + waste + wifi with a "+ current bill" option, a bill on its own, receipt link)
- [ ] "Send on WhatsApp", "Copy message" and "+ current bill" buttons on the admin pages (come with the frontend)

**Phase 7 — Website** (page order and endpoints in "Website pages (admin)")
- [ ] Setup: `/api` rewrite to the backend, API helper, font, colors, layout, health on the home page
- [ ] Login and change password (forced when the password must be changed)
- [ ] Building, tenants and the tenant page (details, documents, move-out)
- [ ] Rent page with payments, and the receipt page
- [ ] Tenant messages and bills
- [ ] Advance, income report, reminder settings, admins
- [ ] Landing page with house photos and a Login button

**Phase 8 — Tenant signup (later, if needed)**
- [ ] Signup with email code, admin approval, tenant fills own profile with completion %
- [ ] Tenant sees own receipts and documents only
- [ ] Payment claim flow: the tenant submits amount and TrxID, the admin sees it as pending, checks their own bKash app, and presses Accept. Accept creates the real payment and its receipt in one transaction, and the tenant can then download the receipt. A claim never marks rent as paid on its own.

Phases 1–7 solve the real problem. Phase 8 is a bonus.

## Open items
- Buy `krvilla.com`, then move to the own domain (see "Website and login cookie"). The website works on its Vercel address until then.
- After the first website deploy: check that the login limits see each phone's own IP through the `/api` rewrite.
- Email provider for signup codes (phase 8), for example Resend.
- Check whether Imo supports a prefilled message link.
- Is the 5-floor limit enough? (It is a setting, so it can change.)

## Later ideas (not planned)
- NID auto-fill: read the NID photo with an AI vision API (Claude or Gemini) to fill the tenant's name, NID number, date of birth, parents' names and address, and let the admin check before saving. Put off because every NID would go to another company's server (privacy) and, with 10 flats and 2–3 new tenants a year, it saves about 30 seconds per tenant. Worth building if this ever becomes a product for other landlords.
