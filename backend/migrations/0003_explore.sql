-- The inbox is transactional with food updates. Work to process it runs separately.
CREATE TABLE explore_inbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, queued INTEGER NOT NULL DEFAULT (unixepoch()*1000), incident TEXT NOT NULL, run TEXT, snapshot TEXT,
  baseline INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0
);
-- statement-breakpoint
CREATE INDEX explore_inbox_record ON explore_inbox(incident);
-- statement-breakpoint
CREATE INDEX explore_inbox_run ON explore_inbox(run);
-- statement-breakpoint
CREATE TABLE explore_retry(incident TEXT PRIMARY KEY);
-- statement-breakpoint
INSERT INTO explore_inbox(incident, run, baseline)
SELECT id, json_extract(payload,'$.sourceRunId'), 1 FROM records
WHERE table_name='incidents' AND json_extract(payload,'$.isDemo')=0 AND json_extract(payload,'$.status')<>'draft'
 AND json_extract(payload,'$.sourceKey') IN ('fsa','fsis','fda','fda-announcements');
-- statement-breakpoint
INSERT INTO explore_retry(incident)
SELECT p.incident FROM explore_inbox p JOIN records r ON r.id=p.run
WHERE json_extract(r.payload,'$.status') IN ('failed','partial');
-- statement-breakpoint
-- A failed run may have updated the live incident. When a later run verifies
-- the same content, capture it again under the new run before the fast path.
CREATE TRIGGER explore_retry_run AFTER UPDATE OF payload ON records
WHEN NEW.table_name='ingestionRuns' AND json_extract(NEW.payload,'$.status') IN ('failed','partial')
BEGIN
  INSERT OR IGNORE INTO explore_retry(incident)
    SELECT incident FROM explore_inbox WHERE run=NEW.id AND snapshot IS NULL;
END;
-- statement-breakpoint
CREATE TRIGGER explore_clear_retry AFTER INSERT ON explore_inbox
BEGIN
  DELETE FROM explore_retry WHERE incident=NEW.incident;
END;
-- statement-breakpoint
CREATE TRIGGER explore_food_insert AFTER INSERT ON records
WHEN NEW.table_name='incidents' AND json_extract(NEW.payload,'$.isDemo')=0 AND json_extract(NEW.payload,'$.status')<>'draft'
 AND json_extract(NEW.payload,'$.sourceKey') IN ('fsa','fsis','fda','fda-announcements')
BEGIN
  INSERT INTO explore_inbox(incident,run) VALUES(NEW.id,json_extract(NEW.payload,'$.sourceRunId'));
END;
-- statement-breakpoint
CREATE TRIGGER explore_food_update BEFORE UPDATE OF payload ON records
WHEN NEW.table_name='incidents' AND json_extract(NEW.payload,'$.isDemo')=0 AND json_extract(NEW.payload,'$.status')<>'draft'
 AND json_extract(NEW.payload,'$.sourceKey') IN ('fsa','fsis','fda','fda-announcements')
 AND (json_extract(NEW.payload,'$.sourceRunId') IS NOT json_extract(OLD.payload,'$.sourceRunId')
      OR json_extract(NEW.payload,'$.retrievedAt') IS NOT json_extract(OLD.payload,'$.retrievedAt')
      OR json_extract(NEW.payload,'$.status') IS NOT json_extract(OLD.payload,'$.status'))
BEGIN
  UPDATE explore_inbox SET snapshot=OLD.payload WHERE incident=OLD.id AND snapshot IS NULL;
  INSERT INTO explore_inbox(incident,run) VALUES(NEW.id,json_extract(NEW.payload,'$.sourceRunId'));
END;
-- statement-breakpoint
CREATE TABLE explore_versions (
  id INTEGER PRIMARY KEY, notice_key TEXT NOT NULL, source TEXT NOT NULL, slug TEXT, observed INTEGER NOT NULL,
  published TEXT NOT NULL, digest TEXT NOT NULL, raw TEXT NOT NULL,
  edits TEXT NOT NULL DEFAULT '[]', data TEXT NOT NULL CHECK(json_valid(data)), search_text TEXT NOT NULL, previous INTEGER,
  UNIQUE(notice_key, observed)
);
-- statement-breakpoint
CREATE INDEX explore_by_slug ON explore_versions(slug, observed DESC);
-- statement-breakpoint
CREATE TABLE explore_latest(notice_key TEXT PRIMARY KEY, version INTEGER NOT NULL, source TEXT NOT NULL, published TEXT NOT NULL);
-- statement-breakpoint
CREATE INDEX explore_date ON explore_latest(published DESC, notice_key);
-- statement-breakpoint
CREATE INDEX explore_source_date ON explore_latest(source,published DESC);
-- statement-breakpoint
-- A name is a searchable field, never an assertion of corporate identity.
CREATE TABLE explore_fields(
  notice_key TEXT NOT NULL, role TEXT NOT NULL, value TEXT NOT NULL, search TEXT NOT NULL, source TEXT NOT NULL, published TEXT NOT NULL,
  PRIMARY KEY(notice_key,role,value)
);
-- statement-breakpoint
CREATE INDEX explore_field_lookup ON explore_fields(role,value,source,published);
-- statement-breakpoint
CREATE TRIGGER explore_advance AFTER INSERT ON explore_versions BEGIN
  DELETE FROM explore_fields WHERE notice_key=NEW.notice_key;
  INSERT OR IGNORE INTO explore_fields(notice_key,role,value,search,source,published)
    SELECT DISTINCT NEW.notice_key,json_extract(f.value,'$.role'),json_extract(f.value,'$.value'),
      json_extract(f.value,'$.search'),NEW.source,NEW.published FROM json_each(NEW.data,'$.facts') f;
  INSERT INTO explore_latest(notice_key,version,source,published)
  VALUES(NEW.notice_key,NEW.id,NEW.source,NEW.published)
  ON CONFLICT(notice_key) DO UPDATE SET version=NEW.id, published=NEW.published;
END;
-- statement-breakpoint
CREATE TABLE explore_runs(source TEXT PRIMARY KEY, attempted INTEGER NOT NULL, succeeded INTEGER, items INTEGER, failed INTEGER NOT NULL);
