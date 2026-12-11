-- SQLite schema. Applied automatically on the first request (includes/app.php → db()).

CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT    NOT NULL,
    email         TEXT    NOT NULL UNIQUE,
    password_hash TEXT    NOT NULL,
    created_at    TEXT    NOT NULL
);

-- Short links. "code" is unique without regard to case, so "Menu" and "menu" cannot both exist.
CREATE TABLE IF NOT EXISTS links (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    code          TEXT    NOT NULL COLLATE NOCASE UNIQUE,
    custom        INTEGER NOT NULL DEFAULT 0,
    target_url    TEXT    NOT NULL,
    title         TEXT    NOT NULL DEFAULT '',
    password_hash TEXT    NULL,
    expires_at    TEXT    NULL,
    max_clicks    INTEGER NULL,
    clicks        INTEGER NOT NULL DEFAULT 0,
    paused        INTEGER NOT NULL DEFAULT 0,
    bytes         INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT    NOT NULL,
    updated_at    TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_links_user ON links (user_id, created_at);

-- One row per click. No IP address is stored: only device / OS / browser, the referring site's name
-- and a daily salted hash used to count unique visitors.
CREATE TABLE IF NOT EXISTS link_clicks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    link_id    INTEGER NOT NULL REFERENCES links (id) ON DELETE CASCADE,
    clicked_at TEXT    NOT NULL,
    device     TEXT    NOT NULL,
    os         TEXT    NOT NULL,
    browser    TEXT    NOT NULL,
    referer    TEXT    NOT NULL DEFAULT '',
    visitor    TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_lc_link ON link_clicks (link_id, clicked_at);
