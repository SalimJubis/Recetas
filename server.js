const express = require('express');
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

function normalizeState(raw) {
  const state = raw && typeof raw === 'object' ? raw : {};
  return {
    insumos: Array.isArray(state.insumos) ? state.insumos : [],
    compuestos: Array.isArray(state.compuestos) ? state.compuestos : [],
    recetas: Array.isArray(state.recetas) ? state.recetas : [],
  };
}

function createStore({ dbPath, seedPath }) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const getStmt = db.prepare('SELECT data FROM app_state WHERE id = 1');
  const upsertStmt = db.prepare(
    'INSERT INTO app_state (id, data, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at'
  );

  function getState() {
    const row = getStmt.get();
    if (row && row.data) {
      try {
        return normalizeState(JSON.parse(row.data));
      } catch (e) {
        return normalizeState(null);
      }
    }

    let seed = null;
    try {
      const raw = fs.readFileSync(seedPath, 'utf8');
      seed = JSON.parse(raw);
    } catch (e) {
      seed = null;
    }

    const initial = normalizeState(seed);
    const now = new Date().toISOString();
    upsertStmt.run(JSON.stringify(initial), now);
    return initial;
  }

  function setState(nextState) {
    const normalized = normalizeState(nextState);
    const now = new Date().toISOString();
    upsertStmt.run(JSON.stringify(normalized), now);
    return normalized;
  }

  return { getState, setState };
}

function createApp({ dbPath, seedPath }) {
  const app = express();
  const store = createStore({ dbPath, seedPath });

  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.get('/api/db', (req, res) => {
    res.json(store.getState());
  });

  app.post('/api/db', (req, res) => {
    const updated = store.setState(req.body);
    res.json(updated);
  });

  app.use(express.static(path.resolve(__dirname), { index: false }));

  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
    res.sendFile(path.resolve(__dirname, 'recetas_app.html'));
  });

  return app;
}

function start() {
  const port = parseInt(process.env.PORT || '3000', 10);
  const dbPath = process.env.DB_PATH || path.resolve(__dirname, 'data', 'recetas.sqlite');
  const seedPath = process.env.SEED_PATH || path.resolve(__dirname, 'seed_data.json');

  const app = createApp({ dbPath, seedPath });
  app.listen(port, () => {
    process.stdout.write(`Server running on http://localhost:${port}\n`);
  });
}

if (require.main === module) start();

module.exports = { createApp };

