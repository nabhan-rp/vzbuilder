-- Cloudflare D1 SQLite Schema for VZ Builder 3-in-1 Worker (Fresh Database Install)
-- Services: Go-Blog (*.kaca.blog), VZ Web Builder Personal (*.orgz.top, *.kopi.pw), VZ Business Marketplace (*.jajanan.online)
-- NOTE: Jika tabel `sites` SUDAH ADA di D1 (`vzbuilder-db`), jalankan `cloudflare/migration-002-recycle-bin-media.sql` terlebih dahulu!

CREATE TABLE IF NOT EXISTS sites (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  service TEXT NOT NULL CHECK (service IN ('blog', 'builder', 'business')),
  account_mode TEXT NOT NULL CHECK (account_mode IN ('personal', 'business')),
  slug TEXT NOT NULL,
  root_domain TEXT NOT NULL CHECK (root_domain IN ('kaca.blog', 'orgz.top', 'jajanan.online', 'kopi.pw')),
  hostname TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'draft')),
  owner_sub TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  seo_title TEXT NOT NULL,
  seo_description TEXT NOT NULL DEFAULT '',
  theme_json TEXT NOT NULL DEFAULT '{}',
  blocks_json TEXT NOT NULL DEFAULT '[]',
  webhook_enabled INTEGER NOT NULL DEFAULT 1,
  rss_enabled INTEGER NOT NULL DEFAULT 1,
  monthly_views INTEGER NOT NULL DEFAULT 0,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_at TEXT,
  deleted_at TEXT,
  purge_at TEXT,
  deleted_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_sites_hostname ON sites(hostname);
CREATE INDEX IF NOT EXISTS idx_sites_owner ON sites(owner_sub);
CREATE INDEX IF NOT EXISTS idx_sites_service ON sites(service);
CREATE INDEX IF NOT EXISTS idx_sites_purge ON sites(deleted_at, purge_at);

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

CREATE TABLE IF NOT EXISTS blog_posts (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  author_name TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL CHECK (status IN ('published', 'scheduled', 'draft')),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'cron_autopost', 'webhook')),
  published_at TEXT,
  scheduled_at TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE,
  UNIQUE(site_id, slug)
);

CREATE TABLE IF NOT EXISTS marketplace_products (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  price_idr INTEGER NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  checkout_url TEXT NOT NULL DEFAULT '',
  qris_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'scheduled', 'archived')),
  featured INTEGER NOT NULL DEFAULT 0,
  published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS autopost_jobs (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL,
  site_hostname TEXT NOT NULL,
  service TEXT NOT NULL CHECK (service IN ('blog', 'builder', 'business')),
  payload_type TEXT NOT NULL CHECK (payload_type IN ('blog_article', 'site_announcement', 'product_launch')),
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  product_price_idr INTEGER,
  product_category TEXT,
  product_stock INTEGER,
  scheduled_at TEXT NOT NULL,
  recurrence TEXT NOT NULL DEFAULT 'once' CHECK (recurrence IN ('once', 'daily', 'weekly')),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'published', 'failed', 'paused')),
  last_run_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_autopost_due ON autopost_jobs(status, scheduled_at);

CREATE TABLE IF NOT EXISTS autopost_logs (
  id TEXT PRIMARY KEY,
  job_id TEXT,
  site_id TEXT NOT NULL,
  site_hostname TEXT NOT NULL,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('cron', 'manual_run', 'webhook')),
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'skipped', 'error')),
  message TEXT NOT NULL,
  executed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS abuse_reports (
  ticket_id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  target_url TEXT NOT NULL,
  reporter_email TEXT NOT NULL,
  details TEXT NOT NULL,
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
