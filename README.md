# Kim Dohoon-Md Database

Website private untuk mengelola nomor bot/jadibot. Dibangun dengan Next.js, Supabase, dan Vercel.

## Fitur yang tersedia
- Login email/password melalui Supabase Auth.
- Role admin, editor, viewer.
- Dashboard ringkasan total, aktif, segera expired (3 hari), dan expired.
- CRUD data nomor bot.
- Data pemilik, layanan, tanggal mulai/berakhir, dan keterangan.
- Status dan sisa durasi dihitung otomatis dari tanggal berakhir.
- Pencarian, filter status, dan export CSV.
- Catatan riwayat saat data dibuat dan saat tanggal berakhir diubah.
- Row Level Security (RLS) pada tabel.

## 1. Siapkan Supabase
1. Buat project baru di https://supabase.com/.
2. Buka **SQL Editor**.
3. Buka file `supabase/schema.sql` dari project ini, salin seluruh isinya, lalu jalankan.
4. Buka **Project Settings > API** (atau API Keys) dan salin Project URL serta publishable/anon key.
5. Jangan pernah menaruh `service_role` key di website atau di variabel `NEXT_PUBLIC_*`.

## 2. Buat akun owner pertama
1. Di Supabase, buka **Authentication > Users**.
2. Tambahkan user dengan email dan password yang kamu kendalikan.
3. Trigger SQL akan membuat profil dengan role `viewer`.
4. Di SQL Editor, jalankan query ini dengan email owner:
   ```sql
   update public.profiles set role = 'admin' where email = 'EMAIL_OWNER_KAMU';
   ```
5. Login ke website memakai akun tersebut.

## 3. Tambahkan pengelola
1. Tambahkan user pengelola dari **Authentication > Users** di Supabase.
2. User baru otomatis mendapat role `viewer`.
3. Ubah role sesuai kebutuhan lewat SQL Editor:
   ```sql
   update public.profiles set role = 'editor' where email = 'EMAIL_EDITOR';
   ```
   Pilih `viewer` untuk akun yang hanya boleh melihat.
4. Bagikan alamat website dan kredensial login secara pribadi. Jangan kirim password melalui grup publik.

## 4. Jalankan lokal
Pastikan Node.js versi 20 atau lebih baru sudah terpasang.

1. Salin `.env.example` menjadi `.env.local`.
2. Isi variabel:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_ID.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=SUPABASE_PUBLISHABLE_OR_ANON_KEY
   ```
3. Jalankan:
   ```bash
   npm install
   npm run dev
   ```
4. Buka http://localhost:3000.

## 5. Deploy ke Vercel
1. Upload project ke repository GitHub milikmu.
2. Masuk ke https://vercel.com/ lalu pilih **Add New > Project**.
3. Import repository tersebut.
4. Pada **Environment Variables**, masukkan:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
5. Klik **Deploy**.
6. Setelah berhasil, buka **Settings > Domains** pada project Vercel dan tambahkan domain milikmu.
7. Ikuti instruksi DNS yang ditampilkan Vercel di pengelola domain. Jangan menebak record DNS; gunakan nilai persis dari Vercel.
8. Di Supabase, buka **Authentication > URL Configuration**:
   - Site URL: domain website yang sudah aktif.
   - Redirect URLs: tambahkan domain website, misalnya `https://domainkamu.com/**`.

## Catatan keamanan
- Publishable/anon key memang digunakan di browser; keamanan data bergantung pada RLS yang disiapkan di `schema.sql`.
- Jangan pernah menambahkan `service_role` key ke frontend, GitHub, atau variabel `NEXT_PUBLIC_*`.
- Batasi pembuatan akun hanya oleh owner melalui Supabase Dashboard. Jangan aktifkan pendaftaran publik.
- Gunakan password unik dan aktifkan keamanan akun email.
- Backup database secara berkala melalui fitur backup/export Supabase.
- Aplikasi ini adalah fondasi awal. Uji login, hak akses tiap role, tambah/edit/hapus, dan export sebelum dipakai untuk data operasional penting.

## Batasan versi awal
- Akun pengelola ditambahkan melalui Supabase Dashboard, bukan dari halaman website.
- Riwayat perubahan tanggal berakhir dicatat. Riwayat lengkap semua perubahan field dan halaman audit khusus belum disediakan.
- Notifikasi WhatsApp/email otomatis belum disediakan.
