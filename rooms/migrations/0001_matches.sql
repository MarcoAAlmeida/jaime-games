-- Attrition's finished matches between people, one row each (rooms/src/attrition.ts writes it
-- when a match ends). The match itself (settings, input log, event log, outcome) is one gzipped
-- JSON file in the R2 bucket jaime-games-matches, at r2_key.
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,          -- the room id
  started INTEGER NOT NULL,     -- ms since the epoch: the first round's orders
  ended INTEGER NOT NULL,       -- ms since the epoch
  nations TEXT NOT NULL,        -- "<side 1> v <side 2>", e.g. "dunes v qasr"
  result TEXT NOT NULL,         -- "side 1 won", "side 2 won", "draw"
  reason TEXT NOT NULL,         -- battery, front, surrender, left, rules, both out
  rounds INTEGER NOT NULL,
  rules_version INTEGER NOT NULL,
  r2_key TEXT NOT NULL          -- matches/<yyyy>/<mm>/<id>.json.gz
);
CREATE INDEX IF NOT EXISTS matches_ended ON matches (ended);
