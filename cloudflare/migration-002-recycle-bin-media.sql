-- Migration 002: Upgrade existing Cloudflare D1 `vzbuilder-db`
-- Jalankan file ini pada D1 Console jika tabel `sites` SUDAH ADA sebelumnya.
-- (Untuk database baru yang masih kosong, jalankan `cloudflare/schema.sql`.)

-- 1. Tambahkan kolom baru pada tabel `sites` yang sudah ada
ALTER TABLE sites ADD COLUMN payload_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE sites ADD COLUMN deleted_at TEXT;
ALTER TABLE sites ADD COLUMN purge_at TEXT;
ALTER TABLE sites ADD COLUMN deleted_by TEXT;

-- 2. Buat indeks Recycle Bin pada tabel `sites`
CREATE INDEX IF NOT EXISTS idx_sites_purge ON sites(deleted_at, purge_at);

-- 3. Buat tabel baru `media_assets` untuk isolasi aset, berbagi SSO, audio, & Recycle Bin
CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  filename TEXT NOT NULL,
  url TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  original_mime_type TEXT NOT NULL,
  original_bytes INTEGER NOT NULL DEFAULT 0,
  compressed_bytes INTEGER NOT NULL DEFAULT 0,
  asset_kind TEXT NOT NULL DEFAULT 'image' CHECK (asset_kind IN ('image', 'audio', 'pdf', 'svg')),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'shared', 'public_site')),
  shared_with_json TEXT NOT NULL DEFAULT '[]',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT,
  purge_at TEXT,
  deleted_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_media_owner ON media_assets(owner_email);
CREATE INDEX IF NOT EXISTS idx_media_purge ON media_assets(deleted_at, purge_at);

-- 4. Buat tabel `media_folders` untuk sinkronisasi folder kustom per akun
CREATE TABLE IF NOT EXISTS media_folders (
  id TEXT PRIMARY KEY,
  owner_email TEXT NOT NULL,
  name TEXT NOT NULL,
  parent_id TEXT,
  path TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_media_folders_owner ON media_folders(owner_email);
