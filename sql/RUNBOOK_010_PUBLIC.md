# Runbook Deploy Fase 2: Migrasi 010 (`public`)

**Target:** `rayeearc-api-gateway` + `rayeearc` (Fase 2: Siklus 28–27, `is_spendable_cash`, Saldo Awal Cut-Off, Pokok+Bunga Cicilan)  
**Prinsip:** Nol perubahan destruktif. Migrasi `010` bersifat **additive** (aman untuk kode produksi lama `b944c26`).

---

## 1. Pra-Syarat
1. Pastikan branch cadangan Neon sudah dibuat dari `main`/`public` sebelum migrasi.
2. Pastikan backup `pg_dump` terbaru dari `public` dibuat **tanpa `--no-acl`**:
   ```bash
   docker run --rm -i -e PGURL="$PUBLIC_DATABASE_URL" postgres:17-alpine \
     pg_dump "$PUBLIC_DATABASE_URL" --schema=public --clean --if-exists > sql/backups/public_pre_010.sql
   ```
3. Uji terlebih dahulu di `rayeearc_restore_test` (termasuk uji kompatibilitas kode produksi `b944c26` terhadap skema `010`).

---

## 2. Urutan Eksekusi Deploy
1. **Backup `public`** (`pg_dump` tanpa `--no-acl`).
2. **Jalankan Migrasi `010` di `public` dalam 1 transaksi:**
   ```bash
   docker run --rm -i -e PGURL="$PUBLIC_DATABASE_URL" -v "$PWD/sql:/sql:ro" postgres:17-alpine \
     psql "$PUBLIC_DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f /sql/010_phase2_spendable_cash_and_installment_parts.sql
   ```
3. **Verifikasi Skema & Data `010` di `public`:**
   - Cek `is_spendable_cash` di `accounting_coas` (`coa_06`, `Kantong Suami`, `Kantong Sisa Anggaran` = `false`; `coa_01`, `coa_20` = `true`).
   - Cek index unik `uq_active_opening_balance` pada `accounting_ledger_journals`.
4. **Deploy Backend (`rayeearc-api-gateway`)** ke `origin/main` (Vercel build `bun run build:vercel`).
5. **Deploy Frontend (`rayeearc`)** ke `origin/main` (`npm run typecheck` lulus).
6. **Verifikasi Read-Only Produksi:**
   - Cek `GET /api/dashboard` (siklus berjalan `28 Des 2026 - 27 Jan 2027` atau sesuai tanggal aktif).
   - Cek `GET /api/opening-balance/preview?cutoff_date=2026-12-28` (`coa_22` = `0`).
   - **Jangan** posting saldo awal otomatis — biarkan Mr. Rayhan memverifikasi angka di modal `Saldo Awal`.

---

## 3. Rencana Rollback
1. **Rollback Kode Terlebih Dahulu (Zero DB Downtime):**
   - Karena migrasi `010` hanya menambah kolom `is_spendable_cash BOOLEAN NOT NULL DEFAULT TRUE` dan unique partial index `uq_active_opening_balance` (`reference_type = 'OPENING_BALANCE'`), kode produksi lama (`b944c26`) tetap kompatibel penuh.
   - Rollback `rayeearc-api-gateway` ke commit `b944c26` dan `rayeearc` ke commit `059ec81`.
2. **Rollback Database (Hanya Jika Skema/Data Rusak, Setelah Persetujuan Mr. Rayhan):**
   - Hentikan aplikasi sementara, backup state terbaru, lalu jalankan:
     ```sql
     BEGIN;
     DROP INDEX IF EXISTS uq_active_opening_balance;
     ALTER TABLE accounting_coas DROP COLUMN IF EXISTS is_spendable_cash;
     COMMIT;
     ```
   - Atau restore penuh dari `sql/backups/public_pre_010.sql` dalam `--single-transaction` (saring baris `ALTER DEFAULT PRIVILEGES FOR ROLE cloud_admin` jika perlu).
