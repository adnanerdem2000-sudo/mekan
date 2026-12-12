// Mekan sunucusunun Cloudflare sürümü.
// Bütün bağlantılar tek bir Durable Object'e ("mekan") gider; o nesne kendi SQLite veritabanını tutar
// ve asıl mantığı Node sunucusuyla aynı dosyadan (server/core.js) çalıştırır.
import { DurableObject } from 'cloudflare:workers';
import { createMekan } from '../../server/core.js';

// node:sqlite'ın prepare().get/all/run arayüzünü Durable Object SQLite'ı üzerinde taklit eder
function sqliteAdapter(sql) {
  const fix = (args) => args.map((a) => (ArrayBuffer.isView(a) ? a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength) : a));
  return {
    exec(text) { sql.exec(text); },
    prepare(text) {
      return {
        get: (...a) => sql.exec(text, ...fix(a)).toArray()[0],
        all: (...a) => sql.exec(text, ...fix(a)).toArray(),
        run: (...a) => {
          const cur = sql.exec(text, ...fix(a));
          cur.toArray();
          const changes = cur.rowsWritten;
          const lastInsertRowid = sql.exec('SELECT last_insert_rowid() AS id').one().id;
          return { changes, lastInsertRowid };
        },
      };
    },
  };
}

export class Mekan extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.mekan = createMekan({
      db: sqliteAdapter(ctx.storage.sql),
      // Cloudflare'in ücretsiz planında istek başına işlemci süresi kısıtlı: şifreler için scrypt yerine PBKDF2
      passwordKind: 'pbkdf2',
      pbkdf2Iterations: Number(env.PBKDF2_ITER) || 20000,
    });
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.headers.get('Upgrade') === 'websocket') {
      const [client, server] = Object.values(new WebSocketPair());
      server.accept();
      const mekan = this.mekan;
      // core.js'in beklediği bağlantı nesnesi
      const conn = {
        get readyState() { return server.readyState; },
        send(text) { try { server.send(text); } catch { /* kapanmış */ } },
        close() {
          try { server.close(1000, 'bye'); } catch { /* zaten kapalı */ }
          mekan.close(conn); // sunucu kapattığında kapanma olayı gelmeyebilir
        },
      };
      server.addEventListener('message', (e) => {
        const text = typeof e.data === 'string' ? e.data : new TextDecoder().decode(e.data);
        return this.mekan.message(conn, text);
      });
      const done = () => this.mekan.close(conn);
      server.addEventListener('close', done);
      server.addEventListener('error', done);
      return new Response(null, { status: 101, webSocket: client });
    }

    // Profil fotoğrafları: /avatar/<kullanıcı id>?v=<sürüm>
    const am = /^\/avatar\/(\d+)$/.exec(url.pathname);
    if (am && request.method === 'GET') {
      const row = this.mekan.avatar(am[1]);
      if (!row) return new Response(null, { status: 404 });
      return new Response(row.data, {
        headers: {
          'Content-Type': row.mime,
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    return new Response('Mekan sunucusu çalışıyor.\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

export default {
  fetch(request, env) {
    return env.MEKAN.get(env.MEKAN.idFromName('mekan')).fetch(request);
  },
};
