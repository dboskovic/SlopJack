CREATE TABLE IF NOT EXISTS rounds(id TEXT PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP, session TEXT, rules TEXT, dealer TEXT, running INTEGER);
CREATE TABLE IF NOT EXISTS hands(round_id TEXT, position INTEGER, seat INTEGER, cards TEXT, bet REAL, net REAL, PRIMARY KEY(round_id, position));
CREATE TABLE IF NOT EXISTS decisions(round_id TEXT, step INTEGER, seat INTEGER, cards TEXT, situation TEXT, up INTEGER, running INTEGER, true_count REAL, guided INTEGER, action TEXT, book TEXT, target TEXT, odds TEXT, PRIMARY KEY(round_id, step));
CREATE TABLE IF NOT EXISTS simulations(id TEXT PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP, rules TEXT, results TEXT);
CREATE TABLE IF NOT EXISTS preferences(id INTEGER PRIMARY KEY, data TEXT);
