# Easton Made

Shop app for Easton Made, a father and son 3D print shop. *Made on our street, for yours.*

- `/` public progress page: sales, startup budget, purchases, launch checklist. No login, so it can be shared.
- `/admin` owner login: add or delete sales and purchases, tick off tasks, change budget lines.

Built with Next.js (hosted on Vercel) and Supabase (database and login).

## One-time setup

### 1. Supabase
1. Create a project at supabase.com (free plan is fine).
2. **SQL Editor > New query**: paste all of `supabase/migrations/0001_init.sql` and click **Run**. This creates the tables, the security rules and loads the current numbers.
3. **Authentication > Users > Add user > Create new user**: your email and a password. Tick "Auto Confirm User".
4. **Authentication > Sign In / Providers**: turn off "Allow new users to sign up".
5. Back in **SQL Editor**, run (with your email):
   ```sql
   insert into public.admins (email) values ('you@example.com');
   ```
6. **Project Settings > API**: copy the Project URL and the `anon` public key.

### 2. Vercel
1. vercel.com > **Add New > Project** > import `jvel125/Easton-Made`.
2. Under **Environment Variables** add:
   - `NEXT_PUBLIC_SUPABASE_URL` = the Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = the anon key
3. Click **Deploy**. Every push to `main` redeploys.

## Security
Anyone can read the shop numbers (that is what lets the progress page work without a login). Only emails in `public.admins` can add, change or delete. Never put the Supabase `service_role` key in Vercel or this repo.

## Local development
```bash
cp .env.example .env.local   # fill in the two values
npm install
npm run dev
```
