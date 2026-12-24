import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CONFIG } from '../config.js';

let _db = null;

export function openDatabase(dbPath = CONFIG.dbPath) {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  return db;
}

export function getDb() {
  if (!_db) {
    _db = openDatabase(CONFIG.dbPath);
  }
  return _db;
}

export function setDb(db) {
  _db = db;
}

export function closeDb() {
  if (_db) {
    _db.close();
    _db = null;
  }
}

export function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS organisations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      name_en TEXT NOT NULL,
      name_ta TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('temple','church','mosque','gurudwara','trust','festival_committee','community_hall')),
      deity_or_tradition_en TEXT DEFAULT '',
      deity_or_tradition_ta TEXT DEFAULT '',
      area_en TEXT NOT NULL,
      area_ta TEXT NOT NULL,
      address_en TEXT NOT NULL,
      address_ta TEXT NOT NULL,
      lat REAL,
      lng REAL,
      contact_phone TEXT DEFAULT '',
      contact_email TEXT DEFAULT '',
      show_contact INTEGER NOT NULL DEFAULT 0,
      languages TEXT NOT NULL DEFAULT 'ta,en',
      verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending','verified','unverified','revoked','removed')),
      verification_method TEXT DEFAULT '' CHECK (verification_method IN ('','written_permission','callback','official_email')),
      verification_note TEXT DEFAULT '',
      verified_at TEXT,
      permission_status TEXT NOT NULL DEFAULT 'pending' CHECK (permission_status IN ('pending','granted','withdrawn','removed')),
      permission_date TEXT,
      permission_reference TEXT DEFAULT '',
      visiting_entry_en TEXT DEFAULT '',
      visiting_entry_ta TEXT DEFAULT '',
      dress_code_en TEXT DEFAULT '',
      dress_code_ta TEXT DEFAULT '',
      accessibility_en TEXT DEFAULT '',
      accessibility_ta TEXT DEFAULT '',
      queue_info_en TEXT DEFAULT '',
      queue_info_ta TEXT DEFAULT '',
      photo_rules_en TEXT DEFAULT '',
      photo_rules_ta TEXT DEFAULT '',
      nearest_metro_en TEXT DEFAULT '',
      nearest_metro_ta TEXT DEFAULT '',
      nearest_bus_en TEXT DEFAULT '',
      nearest_bus_ta TEXT DEFAULT '',
      parking_en TEXT DEFAULT '',
      parking_ta TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      website_url TEXT DEFAULT '',
      is_fictional INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin','organiser','curator')),
      org_id INTEGER REFERENCES organisations(id) ON DELETE SET NULL,
      mfa_enabled INTEGER NOT NULL DEFAULT 0,
      mfa_secret TEXT DEFAULT '',
      revoked INTEGER NOT NULL DEFAULT 0,
      revoked_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS org_claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER REFERENCES organisations(id) ON DELETE SET NULL,
      org_name_en TEXT NOT NULL,
      org_name_ta TEXT DEFAULT '',
      org_type TEXT NOT NULL,
      area_en TEXT NOT NULL,
      requester_name TEXT NOT NULL,
      requester_email TEXT NOT NULL,
      requester_phone TEXT DEFAULT '',
      verification_method_requested TEXT NOT NULL DEFAULT 'written_permission',
      permission_statement INTEGER NOT NULL DEFAULT 0,
      evidence_note TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS festivals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      org_id INTEGER NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      title_en TEXT NOT NULL,
      title_ta TEXT NOT NULL,
      description_en TEXT DEFAULT '',
      description_ta TEXT DEFAULT '',
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      route_notes_en TEXT DEFAULT '',
      route_notes_ta TEXT DEFAULT '',
      route_stops_json TEXT DEFAULT '[]',
      diversion_notice_en TEXT DEFAULT '',
      diversion_notice_ta TEXT DEFAULT '',
      diversion_source_name TEXT DEFAULT '',
      diversion_source_url TEXT DEFAULT '',
      diversion_verified_date TEXT,
      is_fictional INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled','removed')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uid TEXT UNIQUE NOT NULL,
      org_id INTEGER NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
      festival_id INTEGER REFERENCES festivals(id) ON DELETE SET NULL,
      festival_day INTEGER,
      title_en TEXT NOT NULL,
      title_ta TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('daily_pooja','special_pooja','festival_day','procession','annadhanam','cultural','discourse','closure','other')),
      start_at TEXT NOT NULL,
      end_at TEXT NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      is_outdoor INTEGER NOT NULL DEFAULT 0,
      recurrence_rule TEXT DEFAULT '',
      recurrence_label_en TEXT DEFAULT '',
      recurrence_label_ta TEXT DEFAULT '',
      recurrence_exceptions TEXT DEFAULT '',
      venue_en TEXT DEFAULT '',
      venue_ta TEXT DEFAULT '',
      notes_en TEXT DEFAULT '',
      notes_ta TEXT DEFAULT '',
      entry_info_en TEXT DEFAULT '',
      entry_info_ta TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','changed','cancelled','completed','removed')),
      supersedes_id INTEGER REFERENCES events(id) ON DELETE SET NULL,
      sequence_num INTEGER NOT NULL DEFAULT 0,
      verification_state TEXT NOT NULL DEFAULT 'verified' CHECK (verification_state IN ('verified','unverified','pending')),
      source_label TEXT DEFAULT '',
      source_url TEXT DEFAULT '',
      notice_image_path TEXT DEFAULT '',
      publisher_name TEXT DEFAULT '',
      published_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      change_reason_en TEXT DEFAULT '',
      change_reason_ta TEXT DEFAULT '',
      diversion_notice_en TEXT DEFAULT '',
      diversion_notice_ta TEXT DEFAULT '',
      diversion_source_name TEXT DEFAULT '',
      diversion_source_url TEXT DEFAULT '',
      diversion_verified_date TEXT,
      is_fictional INTEGER NOT NULL DEFAULT 0,
      is_superseded INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS event_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      version_seq INTEGER NOT NULL,
      previous_start_at TEXT,
      previous_end_at TEXT,
      previous_venue_en TEXT,
      previous_status TEXT,
      new_start_at TEXT,
      new_end_at TEXT,
      new_venue_en TEXT,
      new_status TEXT,
      reason_en TEXT DEFAULT '',
      reason_ta TEXT DEFAULT '',
      actor_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS follows (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subscriber_hash TEXT NOT NULL,
      target_type TEXT NOT NULL CHECK (target_type IN ('org','festival')),
      target_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(subscriber_hash, target_type, target_id)
    );

    CREATE TABLE IF NOT EXISTS subscribers (
      subscriber_hash TEXT PRIMARY KEY,
      feed_token_hash TEXT UNIQUE NOT NULL,
      feed_token_hint TEXT NOT NULL,
      feed_revoked INTEGER NOT NULL DEFAULT 0,
      include_unverified INTEGER NOT NULL DEFAULT 0,
      reminders_enabled INTEGER NOT NULL DEFAULT 0,
      quiet_start TEXT DEFAULT '22:00',
      quiet_end TEXT DEFAULT '06:00',
      digest_frequency TEXT NOT NULL DEFAULT 'none' CHECK (digest_frequency IN ('none','daily','weekly')),
      digest_contact TEXT DEFAULT '',
      unsubscribe_token_hash TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subscriber_hash TEXT NOT NULL REFERENCES subscribers(subscriber_hash) ON DELETE CASCADE,
      endpoint TEXT NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(subscriber_hash, endpoint)
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_type TEXT NOT NULL CHECK (target_type IN ('event','org','festival')),
      target_id INTEGER NOT NULL,
      reason TEXT NOT NULL CHECK (reason IN ('outdated','fake','scam','political','hate','commercial','privacy','other')),
      details TEXT DEFAULT '',
      reporter_note TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
      resolution_note TEXT DEFAULT '',
      resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS share_card_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      snapshot_updated_at TEXT NOT NULL,
      viewed_at TEXT NOT NULL,
      was_stale INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT DEFAULT '',
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS uploaded_assets (
      id TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      data_blob BLOB NOT NULL,
      uploaded_by_role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS weather_cache (
      cache_key TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      fetched_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pilot_metrics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id INTEGER REFERENCES organisations(id) ON DELETE SET NULL,
      metric_type TEXT NOT NULL,
      value_num REAL,
      notes TEXT DEFAULT '',
      recorded_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_events_org ON events(org_id);
    CREATE INDEX IF NOT EXISTS idx_events_festival ON events(festival_id);
    CREATE INDEX IF NOT EXISTS idx_events_start ON events(start_at);
    CREATE INDEX IF NOT EXISTS idx_events_status ON events(status, verification_state);
    CREATE INDEX IF NOT EXISTS idx_follows_sub ON follows(subscriber_hash);
    CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);
  `);
}
