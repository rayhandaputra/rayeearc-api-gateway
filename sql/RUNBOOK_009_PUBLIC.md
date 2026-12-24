# Runbook Penerapan & Rollback Migrasi 009 (`public`)

## 1. Pra-Syarat & Penerapan ke `public` (Apply)
1. **Cadangan Tambahan (Neon Branch):** Buat branch Neon dari database produksi (`neondb`) sebelum migrasi `public`.
2. **Backup `public` terbaru sebelum migrasi (sertakan ACL):**
   ```bash
   docker run --rm -e DATABASE_URL="$DATABASE_URL" -v "$(pwd)/sql/backups:/backups" postgres:17-alpine \
     sh -c 'pg_dump "$DATABASE_URL" --schema=public --no-owner -f /backups/public_pre_009_$(date +%Y%m%d_%H%M%S).sql'
   ```
3. **Jalankan migrasi `009_accounting_double_entry_v2.sql` dalam satu transaksi:**
   ```bash
   docker run --rm -e DATABASE_URL="$DATABASE_URL" -v "$(pwd)/sql:/sql" postgres:17-alpine \
     sh -c 'psql "$DATABASE_URL" --single-transaction -v ON_ERROR_STOP=1 -f /sql/009_accounting_double_entry_v2.sql'
   ```
4. **Verifikasi database `public` pasca-migrasi:**
   - Cek jumlah baris semua tabel (`users`, `accounting_groups`, `accounting_coas`, `accounting_ledger_journals`, `accounting_ledger_mutations`).
   - Cek constraint & index (`uq_auto_salary_period`, `uq_journal_idempotency`).
   - Cek `grp_05.meta.installments` (`Cicilan Bank Mega` & `Cicilan Seabank` -> `EXTERNAL_INSTALLMENT`, `coa_22`).
5. **Deploy kode baru (`rayeearc-api-gateway` & `rayeearc`)** setelah langkah 1–4 sukses.

---

## 2. Langkah Rollback (Prioritas: Kode Dulu, DB Hanya Jika Rusak)

### A. Rollback Kode (Langkah Pertama Jika Ada Masalah)
Gunakan commit rollback `fed93b6` di branch `rollback/5d659d8-no-autopost` (berbasis `5d659d8` dengan auto-post gaji dimatikan):
```bash
cd /home/rayhan/Workspaces/Project/rayeetech/rayeearc-api-gateway
git checkout rollback/5d659d8-no-autopost && bun run build:vercel
# Redeploy ke produksi
```

### B. Rollback Database (`public`) — HANYA Jika Data/Skema Rusak
> **SYARAT WAJIB:** Hanya dijalankan setelah **persetujuan user**, dengan **aplikasi dihentikan sementara**, dan **data terbaru dibackup terlebih dahulu**.

1. **Backup data terbaru sebelum rollback DB** (`pg_dump --schema=public --no-owner`).
2. **Saring hanya baris `ALTER DEFAULT PRIVILEGES FOR ROLE cloud_admin` saat restore dalam SATU transaksi (`--single-transaction`):**
   ```bash
   docker run --rm -e DATABASE_URL="$DATABASE_URL" -v "$(pwd)/sql/backups:/backups" postgres:17-alpine \
     sh -c '{ echo "DROP SCHEMA IF EXISTS public CASCADE;"; grep -v "^ALTER DEFAULT PRIVILEGES FOR ROLE cloud_admin" /backups/public_pre_009_<timestamp>.sql; } | psql "$DATABASE_URL" --single-transaction -v ON_ERROR_STOP=1'
   ```
   *(Catatan: Baris `ALTER DEFAULT PRIVILEGES FOR ROLE cloud_admin IN SCHEMA public GRANT ALL ON SEQUENCES/TABLES TO neon_superuser WITH GRANT OPTION` dilewati karena role `neondb_owner` tidak memiliki hak `cloud_admin`.)*
3. **Verifikasi pasca-rollback DB:** Cek jumlah baris, constraint, index, dan GRANT tabel.
