-- npx wrangler d1 execute frametimer --remote --file schema.sql
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  country TEXT NOT NULL,
  avatar TEXT,
  score INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS players_score ON players (score DESC);
CREATE INDEX IF NOT EXISTS players_country ON players (country, score DESC);

-- عدّاد استخدام مجهول: رقم عشوائي + الإصدار فقط
CREATE TABLE IF NOT EXISTS installs (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  first INTEGER NOT NULL,
  last INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS installs_last ON installs (last);
