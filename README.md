# Stok Tinta Printer

Vite (JavaScript) + Supabase (database, auth, RLS) + Vercel (hosting).

## 1. Supabase
1. Buat proyek di supabase.com.
2. SQL Editor → tempel isi `supabase/migrations/001_init.sql` → Run (membuat tabel, RLS, fungsi, dan data contoh).
3. Authentication → Users → **Add user** (email + kata sandi, centang auto-confirm). **Pengguna pertama otomatis menjadi Admin**; berikutnya berperan Pengguna (ubah di menu Admin).
4. Project Settings → API: salin **Project URL** dan **anon public key**. Jangan pernah memakai `service_role` di aplikasi ini.

## 2. Jalankan lokal
```
cp .env.example .env.local   # isi URL dan anon key
npm install
npm run dev
```

## 3. Deploy ke Vercel
1. Push proyek ke GitHub, lalu Vercel → Add New Project → pilih repo (preset Vite terdeteksi otomatis).
2. Settings → Environment Variables: `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
3. Deploy. Tambahkan URL Vercel di Supabase → Authentication → URL Configuration.

## Hak akses
- **Admin**: kelola printer, kode tinta, stok, catatan pengambilan, peran/status akun, dan pengaturan pengurangan stok otomatis.
- **Pengguna**: melihat/mencari/mencetak stok dan mencatat pengambilan. Izin ditegakkan oleh RLS dan fungsi `catat_pengambilan`, bukan hanya oleh tampilan.
- Stok otomatis berkurang setiap ada pengambilan (atomik di database); transaksi ditolak bila stok kurang.
- Jika Anda sudah menjalankan `001_init.sql` versi lama, jalankan juga `002_stok_selalu_berkurang.sql`.
