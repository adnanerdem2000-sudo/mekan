// Mekan sunucusu (Node.js): veritabanını açar, HTTP + WebSocket bağlantılarını core.js'teki mantığa iletir.
// Çalıştırmak için: Node.js 22.13+  ->  npm install  ->  npm start
'use strict';

const http = require('http');
const path = require('path');
const { WebSocketServer } = require('ws');
const { DatabaseSync } = require('node:sqlite');
const { createMekan } = require('./core');

const PORT = Number(process.env.PORT) || 3000;
const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'mekan.db');

const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

// TURN_SECRET verilirse (bulut kurulumu coturn'ü bununla kurar) her kullanıcıya 24 saat geçerli TURN kimliği üretilir
const mekan = createMekan({
  db,
  turnSecret: process.env.TURN_SECRET,
  turnHost: process.env.TURN_HOST,
});

const httpServer = http.createServer((req, res) => {
  // Profil fotoğrafları: /avatar/<kullanıcı id>?v=<sürüm>. Adres sürüm içerdiği için uzun süre önbelleğe alınabilir.
  const am = /^\/avatar\/(\d+)(?:\?.*)?$/.exec(req.url || '');
  if (am && req.method === 'GET') {
    const row = mekan.avatar(am[1]);
    if (!row) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, {
      'Content-Type': row.mime,
      'Content-Length': row.data.length,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(Buffer.from(row.data));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Mekan sunucusu çalışıyor.\n');
});

const wss = new WebSocketServer({ server: httpServer, maxPayload: 64 * 1024 });

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', (raw) => mekan.message(ws, raw.toString()));
  ws.on('close', () => mekan.close(ws));
});

// Kopan bağlantıları temizle
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

httpServer.listen(PORT, () => {
  console.log(`Mekan sunucusu ${PORT} portunda çalışıyor.`);
});
