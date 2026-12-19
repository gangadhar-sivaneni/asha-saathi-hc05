# Connect demo: one ASHA account and one family account

Fictional training data only.

1. Sign in to the app once with each account (Google or email), so both exist in Supabase.
2. In Supabase, open **SQL Editor → New query**, paste the setup script, set the two e-mail addresses at the top, and press **Run**.
   The script (kept outside this public repository because it names real accounts) does this:
   - adds the ASHA account to `connect_staff` with role `asha` and availability `available`;
   - makes sure the family account is not staff (so it is a family member, `citizen`);
   - creates the six Chandrapuri villages with the ASHA as main worker;
   - adds three family members to the family account;
   - creates seven test requests from different fictional villagers (SOS, home visit, referral) and routes each one to the ASHA with `connect_route`.
3. Close and reopen the app on both phones.
   - **Family phone:** tabs *Ask, Book, My ASHA, About*. *My ASHA* shows the village, the ASHA and the requests.
   - **ASHA phone:** tabs *Ask, Visits, Book, Inbox, About*. *Inbox* lists the seven requests with Acknowledge, Forward to backup, Mark assistance arranged and Close.
4. Test the link: from the family phone send a new request; within about 30 seconds it appears in the ASHA inbox. Acknowledge it on the ASHA phone and the status changes on the family phone.

To make an account an administrator instead (to manage workers in the app):
`insert into public.connect_staff(uid,display_name,role) select id,'Admin','admin' from auth.users where lower(email)='ADMIN-EMAIL' on conflict (uid) do update set role='admin';`
