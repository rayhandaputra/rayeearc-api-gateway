# Remote MCP Server (`/mcp`) — Read-Only Finance Connector

Endpoint MCP (Streamable HTTP stateless) untuk menghubungkan **Claude Custom Connector** ke data keuangan keluarga secara **read-only**.

## 1. Konfigurasi Env
- `MCP_READONLY_TOKENS`: daftar token read-only dipisahkan koma (minimal 16 karakter per token), atau `MCP_READONLY_TOKEN` untuk satu token.
- `MCP_FAMILY_CODE`: kode keluarga yang ditetapkan di server (default: `FAM_RAYHAN`). Tidak bisa diubah dari parameter tool.
- `MCP_RATE_LIMIT_MAX`: batas request per window (default: `60`).
- `MCP_RATE_LIMIT_WINDOW_MS`: durasi window dalam ms (default: `60000`).

> **Penting (Pencabutan Token):**  
> Karena token dibaca dari environment variable (`MCP_READONLY_TOKENS` / `MCP_READONLY_TOKEN`), **pencabutan atau rotasi token membutuhkan penghapusan/perubahan env di Vercel diikuti redeploy** agar efektif di produksi.

## 2. Autentikasi
- Kirim token **hanya lewat header**:
  - `Authorization: Bearer <token>` atau
  - `X-API-Key: <token>`
- Token yang dikirim melalui query string URL (`?token=...` atau `?api_key=...`) **ditolak (401)** dan tidak pernah dicatat di log.

## 3. Jaminan Read-Only & Privasi
- **Hanya 7 tool `get_*`** yang didaftarkan (`get_dashboard`, `get_categories`, `get_bills`, `get_salary_timeline`, `get_opening_balance_preview`, `get_hot_money`, `get_family_members`).
- Setiap eksekusi tool dibungkus transaksi PostgreSQL **`SET TRANSACTION READ ONLY`** (`runInReadOnlyTransaction`), sehingga operasi tulis (`INSERT`/`UPDATE`/`DELETE`) ditolak langsung oleh database.
- Output setiap tool disaring lewat **allowlist field eksplisit** (`sanitizer.ts`) — tanpa `email`, `password_hash`, `tv_pin`, `token`, atau `idempotency_key`.
