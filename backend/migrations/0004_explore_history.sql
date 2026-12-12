-- Retrieval timestamps can collide. Keep existing public IDs, using the
-- original inbox sequence to order simultaneous domestic observations.
DROP TRIGGER explore_advance;
-- statement-breakpoint
ALTER TABLE explore_versions RENAME TO explore_old_versions;
-- statement-breakpoint
CREATE TABLE explore_versions (
  id INTEGER PRIMARY KEY, notice_key TEXT NOT NULL, source TEXT NOT NULL, slug TEXT, observed INTEGER NOT NULL,
  published TEXT NOT NULL, digest TEXT NOT NULL, raw TEXT NOT NULL,
  edits TEXT NOT NULL DEFAULT '[]', data TEXT NOT NULL CHECK(json_valid(data)), search_text TEXT NOT NULL, previous INTEGER,
  ordinal INTEGER NOT NULL DEFAULT 0
);
-- statement-breakpoint
INSERT INTO explore_versions SELECT *,0 FROM explore_old_versions;
-- statement-breakpoint
DROP TABLE explore_old_versions;
-- statement-breakpoint
CREATE INDEX explore_by_slug ON explore_versions(slug, observed DESC);
-- statement-breakpoint
CREATE INDEX explore_chronology ON explore_versions(notice_key, observed, ordinal, id);
-- statement-breakpoint
CREATE UNIQUE INDEX explore_capture ON explore_versions(ordinal) WHERE ordinal>0;
-- statement-breakpoint
-- Late arrivals change the next observation's predecessor. Keep those links
-- separately so a pinned export can read the chain as it existed at that ID.
CREATE TABLE explore_repairs (
  successor INTEGER NOT NULL, previous INTEGER NOT NULL, edits TEXT NOT NULL,
  PRIMARY KEY(successor,previous)
);
-- statement-breakpoint
CREATE TRIGGER explore_advance AFTER INSERT ON explore_versions
WHEN NOT EXISTS (
  SELECT 1 FROM explore_versions v WHERE v.notice_key=NEW.notice_key
  AND (v.observed,v.ordinal,v.id)>(NEW.observed,NEW.ordinal,NEW.id)
)
BEGIN
  DELETE FROM explore_fields WHERE notice_key=NEW.notice_key;
  INSERT OR IGNORE INTO explore_fields(notice_key,role,value,search,source,published)
    SELECT DISTINCT NEW.notice_key,json_extract(f.value,'$.role'),json_extract(f.value,'$.value'),
      json_extract(f.value,'$.search'),NEW.source,NEW.published FROM json_each(NEW.data,'$.facts') f;
  INSERT INTO explore_latest(notice_key,version,source,published)
  VALUES(NEW.notice_key,NEW.id,NEW.source,NEW.published)
  ON CONFLICT(notice_key) DO UPDATE SET version=NEW.id, published=NEW.published;
END;
