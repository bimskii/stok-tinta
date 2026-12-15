# Printer Ink Inventory

Vite (JavaScript) + Supabase (Database, Auth, RLS) + Vercel (Hosting).

## 1. Supabase Setup

1. Create a new project at supabase.com.
2. Go to **SQL Editor** → paste the contents of `supabase/migrations/001_init.sql` → click **Run** (creates tables, RLS policies, functions, and sample data).
3. Go to **Authentication** → **Users** → **Add user** (enter email + password, check *Auto Confirm User*). **The first user automatically becomes an Admin**; subsequent users are assigned the User role (can be updated in the Admin menu).
4. Go to **Project Settings** → **API**: copy the **Project URL** and **anon public key**. Never use the `service_role` key in this application.

## 2. Running Locally

```bash
cp .env.example .env.local   # populate the Project URL and anon key
npm install
npm run dev

```

## 3. Deploying to Vercel

1. Push the project to GitHub, then go to **Vercel** → **Add New Project** → select the repository (the Vite preset is detected automatically).
2. Go to **Settings** → **Environment Variables**: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Deploy. Add your Vercel URL in **Supabase** → **Authentication** → **URL Configuration**.

## Access Permissions

* **Admin**: Manage printers, ink codes, inventory stock, withdrawal logs, account roles/statuses, and automatic stock deduction settings.
* **User**: View, search, and print inventory stock, as well as log ink withdrawals. Permissions are enforced via Row Level Security (RLS) and the `catat_pengambilan` database function, rather than relying solely on the UI.
* Inventory stock is automatically deducted upon each withdrawal (executed atomically at the database level); transactions are rejected if available stock is insufficient.
* If you previously executed an older version of `001_init.sql`, also run `002_stok_selalu_berkurang.sql`.
