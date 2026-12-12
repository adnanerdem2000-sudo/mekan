// Mekan'ın asıl mantığı: hesaplar, sunucular, kanallar, roller, arkadaşlar, özel mesajlar, sesli sohbet ve arama.
// Hem Node sunucusu (server.js) hem Cloudflare sürümü (cloudflare/src/index.js) bu dosyayı kullanır.
// Bağlantı nesnesi (ws) için gereken: readyState (1 = açık), send(metin), close().
'use strict';

const crypto = require('node:crypto');
const { Buffer } = require('node:buffer');

function createMekan(opts) {
  const log = opts.log || console;
  // Yetkiler (bit maskesi)
  const P = { ADMIN: 1, MANAGE_CHANNELS: 2, MANAGE_ROLES: 4, KICK: 8, MUTE_MEMBERS: 16, MANAGE_MESSAGES: 32 };
  const ALL_PERMS = 63;
  // Ses bağlantısı sunucuları. TURN_SECRET verilirse (bulut kurulumu coturn'ü bununla kurar) her kullanıcıya
  // 24 saat geçerli TURN kimliği üretilir; sıkı ağlarda (mobil, okul, bazı modemler) ses bu aktarıcı üzerinden akar.
  const TURN_SECRET = opts.turnSecret || '';
  const TURN_HOST = opts.turnHost || '';
  const TURN_TTL = 24 * 3600;
  function iceServers(userId) {
    const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
    if (TURN_SECRET && TURN_HOST) {
      // coturn "use-auth-secret" biçimi: kullanıcı adı = bitiş zamanı:id, şifre = HMAC-SHA1(gizli anahtar, kullanıcı adı)
      const username = `${Math.floor(Date.now() / 1000) + TURN_TTL}:${userId}`;
      const credential = crypto.createHmac('sha1', TURN_SECRET).update(username).digest('base64');
      list.push({ urls: [`stun:${TURN_HOST}:3478`, `turn:${TURN_HOST}:3478?transport=udp`, `turn:${TURN_HOST}:3478?transport=tcp`], username, credential });
    }
    return list;
  }
  const MAX_AVATAR_BYTES = 40 * 1024;
  const BIO_MAX = 190;

  // ---------- Veritabanı ----------
  const db = opts.db;
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      pass_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS servers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      owner_id INTEGER REFERENCES users(id),
      invite TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS members (
      server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (server_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('text','voice')),
      position INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_messages_channel ON messages(channel_id, id);
    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#9a97a8',
      perms INTEGER NOT NULL DEFAULT 0,
      position INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS member_roles (
      server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
      PRIMARY KEY (user_id, role_id)
    );
    CREATE TABLE IF NOT EXISTS friends (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      friend_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('pending','accepted')),
      created_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, friend_id)
    );
    CREATE TABLE IF NOT EXISTS dm_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_a INTEGER NOT NULL REFERENCES users(id),
      user_b INTEGER NOT NULL REFERENCES users(id),
      sender_id INTEGER NOT NULL REFERENCES users(id),
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_dm_pair ON dm_messages(user_a, user_b, id);
    CREATE TABLE IF NOT EXISTS channel_overrides (
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      role_id INTEGER NOT NULL, -- 0: @everyone
      allow INTEGER NOT NULL DEFAULT 0,
      deny INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (channel_id, role_id)
    );
    CREATE TABLE IF NOT EXISTS avatars (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      data BLOB NOT NULL,
      mime TEXT NOT NULL,
      ver INTEGER NOT NULL
    );
  `);

  // Eski veritabanları için sütun geçişleri (sütun yoksa ekle)
  function addColumn(table, column, definition) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
  addColumn('users', 'bio', "TEXT NOT NULL DEFAULT ''");
  addColumn('messages', 'edited_at', 'INTEGER');
  addColumn('dm_messages', 'edited_at', 'INTEGER');

  const q = {
    userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
    userById: db.prepare('SELECT id, username FROM users WHERE id = ?'),
    insertUser: db.prepare('INSERT INTO users (username, pass_hash, salt, created_at) VALUES (?, ?, ?, ?)'),
    insertSession: db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)'),
    sessionUser: db.prepare('SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?'),
    deleteSession: db.prepare('DELETE FROM sessions WHERE token = ?'),

    insertServer: db.prepare('INSERT INTO servers (name, owner_id, invite, created_at) VALUES (?, ?, ?, ?)'),
    serverById: db.prepare('SELECT * FROM servers WHERE id = ?'),
    serverByInvite: db.prepare('SELECT * FROM servers WHERE invite = ?'),
    serverCount: db.prepare('SELECT COUNT(*) AS n FROM servers'),
    insertMember: db.prepare('INSERT OR IGNORE INTO members (server_id, user_id) VALUES (?, ?)'),
    deleteMember: db.prepare('DELETE FROM members WHERE server_id = ? AND user_id = ?'),
    isMember: db.prepare('SELECT 1 FROM members WHERE server_id = ? AND user_id = ?'),
    serversOfUser: db.prepare('SELECT s.* FROM servers s JOIN members m ON m.server_id = s.id WHERE m.user_id = ? ORDER BY s.id'),
    membersOfServer: db.prepare('SELECT u.id, u.username FROM members m JOIN users u ON u.id = m.user_id WHERE m.server_id = ? ORDER BY u.username'),
    sharedServer: db.prepare('SELECT 1 FROM members a JOIN members b ON a.server_id = b.server_id WHERE a.user_id = ? AND b.user_id = ? LIMIT 1'),

    insertChannel: db.prepare('INSERT INTO channels (server_id, name, type, position) VALUES (?, ?, ?, ?)'),
    channelsOfServer: db.prepare('SELECT * FROM channels WHERE server_id = ? ORDER BY position, id'),
    channelById: db.prepare('SELECT * FROM channels WHERE id = ?'),
    deleteChannel: db.prepare('DELETE FROM channels WHERE id = ?'),
    insertMessage: db.prepare('INSERT INTO messages (channel_id, user_id, content, created_at) VALUES (?, ?, ?, ?)'),
    overridesOf: db.prepare('SELECT role_id, allow, deny FROM channel_overrides WHERE channel_id = ?'),
    setOverride: db.prepare('INSERT INTO channel_overrides (channel_id, role_id, allow, deny) VALUES (?, ?, ?, ?) ON CONFLICT(channel_id, role_id) DO UPDATE SET allow = excluded.allow, deny = excluded.deny'),
    deleteOverride: db.prepare('DELETE FROM channel_overrides WHERE channel_id = ? AND role_id = ?'),
    deleteRoleOverrides: db.prepare('DELETE FROM channel_overrides WHERE role_id = ?'),
    memberRoleIds: db.prepare('SELECT role_id FROM member_roles WHERE server_id = ? AND user_id = ?'),
    messageById: db.prepare('SELECT * FROM messages WHERE id = ?'),
    editMessage: db.prepare('UPDATE messages SET content = ?, edited_at = ? WHERE id = ?'),
    deleteMessage: db.prepare('DELETE FROM messages WHERE id = ?'),
    dmById: db.prepare('SELECT * FROM dm_messages WHERE id = ?'),
    editDm: db.prepare('UPDATE dm_messages SET content = ?, edited_at = ? WHERE id = ?'),
    deleteDm: db.prepare('DELETE FROM dm_messages WHERE id = ?'),

    profile: db.prepare('SELECT id, username, bio, created_at FROM users WHERE id = ?'),
    setBio: db.prepare('UPDATE users SET bio = ? WHERE id = ?'),
    avatarOf: db.prepare('SELECT data, mime, ver FROM avatars WHERE user_id = ?'),
    avatarVersions: db.prepare('SELECT user_id, ver FROM avatars'),
    setAvatar: db.prepare('INSERT INTO avatars (user_id, data, mime, ver) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, mime = excluded.mime, ver = excluded.ver'),
    deleteAvatar: db.prepare('DELETE FROM avatars WHERE user_id = ?'),

    history: db.prepare(`SELECT m.id, m.channel_id AS channelId, m.content, m.created_at AS ts, m.edited_at AS edited, u.id AS userId, u.username
                         FROM messages m JOIN users u ON u.id = m.user_id
                         WHERE m.channel_id = ? ORDER BY m.id DESC LIMIT 50`),

    rolesOfServer: db.prepare('SELECT id, name, color, perms, position FROM roles WHERE server_id = ? ORDER BY position DESC, id'),
    roleById: db.prepare('SELECT * FROM roles WHERE id = ?'),
    insertRole: db.prepare('INSERT INTO roles (server_id, name, color, perms, position) VALUES (?, ?, ?, ?, ?)'),
    updateRole: db.prepare('UPDATE roles SET name = ?, color = ?, perms = ? WHERE id = ?'),
    deleteRole: db.prepare('DELETE FROM roles WHERE id = ?'),
    maxRolePos: db.prepare('SELECT COALESCE(MAX(position), 0) AS p FROM roles WHERE server_id = ?'),
    rolesOfMember: db.prepare('SELECT r.perms FROM member_roles mr JOIN roles r ON r.id = mr.role_id WHERE mr.server_id = ? AND mr.user_id = ?'),
    memberRoleRows: db.prepare('SELECT user_id, role_id FROM member_roles WHERE server_id = ?'),
    addMemberRole: db.prepare('INSERT OR IGNORE INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)'),
    removeMemberRole: db.prepare('DELETE FROM member_roles WHERE user_id = ? AND role_id = ?'),
    clearMemberRoles: db.prepare('DELETE FROM member_roles WHERE server_id = ? AND user_id = ?'),

    friendRow: db.prepare('SELECT * FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)'),
    insertFriend: db.prepare("INSERT INTO friends (user_id, friend_id, status, created_at) VALUES (?, ?, 'pending', ?)"),
    acceptFriend: db.prepare("UPDATE friends SET status = 'accepted' WHERE user_id = ? AND friend_id = ?"),
    deleteFriend: db.prepare('DELETE FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)'),
    friendsOf: db.prepare(`SELECT u.id, u.username, f.status, f.user_id AS requester
                           FROM friends f JOIN users u ON u.id = CASE WHEN f.user_id = ? THEN f.friend_id ELSE f.user_id END
                           WHERE f.user_id = ? OR f.friend_id = ? ORDER BY u.username`),

    insertDm: db.prepare('INSERT INTO dm_messages (user_a, user_b, sender_id, content, created_at) VALUES (?, ?, ?, ?, ?)'),
    dmHistory: db.prepare(`SELECT d.id, d.content, d.created_at AS ts, d.edited_at AS edited, u.id AS userId, u.username
                           FROM dm_messages d JOIN users u ON u.id = d.sender_id
                           WHERE d.user_a = ? AND d.user_b = ? ORDER BY d.id DESC LIMIT 50`),
    dmPartners: db.prepare(`SELECT CASE WHEN user_a = ? THEN user_b ELSE user_a END AS pid, MAX(id) AS last
                            FROM dm_messages WHERE user_a = ? OR user_b = ? GROUP BY pid ORDER BY last DESC LIMIT 30`),
  };

  // Profil fotoğrafı sürümleri: userId -> ver (fotoğraf yoksa kayıt da yok). İstemci fotoğrafı /avatar/<id>?v=<ver> adresinden alır.
  const avatarVer = new Map(q.avatarVersions.all().map((r) => [r.user_id, r.ver]));
  const av = (userId) => avatarVer.get(userId) || 0;

  function newInvite() {
    return crypto.randomBytes(4).toString('hex');
  }

  function createServer(name, ownerId) {
    const { lastInsertRowid } = q.insertServer.run(name, ownerId, newInvite(), Date.now());
    const serverId = Number(lastInsertRowid);
    q.insertChannel.run(serverId, 'genel', 'text', 0);
    q.insertChannel.run(serverId, 'Sesli Sohbet', 'voice', 0);
    if (ownerId) q.insertMember.run(serverId, ownerId);
    return serverId;
  }

  // Herkesin otomatik katıldığı ortak sunucu
  if (q.serverCount.get().n === 0) createServer('Mekan Meydanı', null);
  const PUBLIC_SERVER_ID = 1;

  // ---------- Yardımcılar ----------
  // Şifreler: Node sunucusunda scrypt; Cloudflare'de (işlemci süresi kısıtlı) PBKDF2. Kayıtlı şifre hangi yöntemle
  // üretildiyse onunla doğrulanır; PBKDF2 kayıtları "pbkdf2$" ön ekiyle saklanır.
  const PBKDF2_ITER = opts.pbkdf2Iterations || 20000;
  async function pbkdf2(password, salt, iter) {
    const key = await crypto.webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.webcrypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: iter }, key, 256);
    return Buffer.from(bits).toString('hex');
  }
  async function hashPassword(password, salt) {
    if (opts.passwordKind === 'pbkdf2') return `pbkdf2$${PBKDF2_ITER}$${await pbkdf2(password, salt, PBKDF2_ITER)}`;
    return crypto.scryptSync(password, salt, 64).toString('hex');
  }
  async function checkPassword(password, salt, stored) {
    let given;
    if (stored.startsWith('pbkdf2$')) {
      const [, iter, hex] = stored.split('$');
      given = await pbkdf2(password, salt, Number(iter));
      stored = hex;
    } else {
      given = crypto.scryptSync(password, salt, 64).toString('hex');
    }
    const a = Buffer.from(given, 'hex');
    const b = Buffer.from(stored, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const USERNAME_RE = /^[a-zA-Z0-9_.çğıöşüÇĞİÖŞÜ]{3,20}$/u;
  const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
  function cleanName(s, max) {
    return String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);
  }

  function permsOf(serverId, userId) {
    const s = q.serverById.get(serverId);
    if (!s) return 0;
    if (s.owner_id === userId) return ALL_PERMS;
    let p = 0;
    for (const r of q.rolesOfMember.all(serverId, userId)) p |= r.perms;
    return p & P.ADMIN ? ALL_PERMS : p;
  }
  function can(userId, serverId, perm) {
    return (permsOf(serverId, userId) & perm) === perm;
  }

  // ---------- Kanal izinleri ----------
  // Varsayılan olarak herkes her şeyi yapabilir; kanal ayarları @everyone ve roller için izin verir ya da yasaklar.
  // Sıra: önce @everyone ayarı, sonra kişinin rollerinin ayarları (rollerden biri izin veriyorsa izin kazanır).
  // Sahip ve yöneticiler her şeyi yapar; "Kanalları yönet" yetkisi olanlar kanalı her zaman görür (kimse kendini kilitlemesin).
  const CH = { VIEW: 1, SEND: 2, CONNECT: 4, SPEAK: 8 };
  const CH_ALL = 15;
  function channelPerms(userId, ch, overrides = q.overridesOf.all(ch.id)) {
    if (!q.isMember.get(ch.server_id, userId)) return 0;
    const sp = permsOf(ch.server_id, userId);
    if (sp & P.ADMIN) return CH_ALL;
    let p = CH_ALL;
    const everyone = overrides.find((o) => o.role_id === 0);
    if (everyone) p = (p & ~everyone.deny) | everyone.allow;
    if (overrides.some((o) => o.role_id !== 0)) {
      const mine = new Set(q.memberRoleIds.all(ch.server_id, userId).map((r) => r.role_id));
      let allow = 0;
      let deny = 0;
      for (const o of overrides) if (o.role_id !== 0 && mine.has(o.role_id)) { allow |= o.allow; deny |= o.deny; }
      p = (p & ~deny) | allow;
    }
    if (sp & P.MANAGE_CHANNELS) p |= CH.VIEW;
    return p & CH.VIEW ? p : 0; // kanalı göremeyen hiçbir şey yapamaz
  }
  function canInChannel(userId, ch, bit) {
    return (channelPerms(userId, ch) & bit) === bit;
  }
  // Yalnızca kanalı görebilen üyelere gönder
  function sendToChannel(ch, obj) {
    const ovs = q.overridesOf.all(ch.id);
    for (const m of q.membersOfServer.all(ch.server_id)) if (channelPerms(m.id, ch, ovs) & CH.VIEW) sendToUser(m.id, obj);
  }

  // Çevrim içi bağlantılar: userId -> Set<ws>
  const online = new Map();
  // Sesli kanallar: channelId -> Set<userId>
  const voiceRooms = new Map();
  // userId -> channelId
  const userVoice = new Map();
  // userId -> { muted, deafened, screen }
  const voiceStatus = new Map();
  // Birebir aramalar: userId -> arama nesnesi { users: [arayan, aranan], sockets: Map<userId, ws>, status, timer }
  const calls = new Map();
  const RING_MS = 30000;
  // serverId -> Set<userId> (yetkili tarafından susturulanlar)
  const serverMutes = new Map();

  function send(ws, obj) {
    if (ws.readyState === 1) ws.send(JSON.stringify(obj));
  }
  function sendToUser(userId, obj) {
    const set = online.get(userId);
    if (set) for (const ws of set) send(ws, obj);
  }
  function sendToServer(serverId, obj) {
    for (const m of q.membersOfServer.all(serverId)) sendToUser(m.id, obj);
  }

  function voiceUsers(channelId) {
    const set = voiceRooms.get(channelId);
    if (!set) return [];
    const ch = q.channelById.get(channelId);
    const mutes = ch ? serverMutes.get(ch.server_id) : null;
    const ovs = ch ? q.overridesOf.all(ch.id) : [];
    return [...set].map((id) => {
      const u = q.userById.get(id);
      if (!u) return null;
      const st = voiceStatus.get(id) || {};
      return {
        id: u.id, username: u.username, muted: !!st.muted, deafened: !!st.deafened, screen: !!st.screen,
        serverMuted: !!(mutes && mutes.has(id)),
        suppressed: !!ch && !(channelPerms(id, ch, ovs) & CH.SPEAK), // bu kanalda konuşma izni yok
      };
    }).filter(Boolean);
  }

  // Sunucu paketi kişiye özeldir: göremediği kanallar listede hiç yer almaz
  function serverPayload(s, userId) {
    const roleMap = new Map();
    for (const r of q.memberRoleRows.all(s.id)) {
      if (!roleMap.has(r.user_id)) roleMap.set(r.user_id, []);
      roleMap.get(r.user_id).push(r.role_id);
    }
    const manage = can(userId, s.id, P.MANAGE_CHANNELS);
    const channels = [];
    for (const c of q.channelsOfServer.all(s.id)) {
      const ovs = q.overridesOf.all(c.id);
      const perms = channelPerms(userId, c, ovs);
      if (!(perms & CH.VIEW)) continue;
      const everyone = ovs.find((o) => o.role_id === 0);
      channels.push({
        id: c.id, name: c.name, type: c.type, perms,
        private: !!(everyone && everyone.deny & CH.VIEW),
        voiceUsers: c.type === 'voice' ? voiceUsers(c.id) : undefined,
        overrides: manage ? ovs.map((o) => ({ roleId: o.role_id, allow: o.allow, deny: o.deny })) : undefined,
      });
    }
    return {
      id: s.id, name: s.name, ownerId: s.owner_id, invite: s.invite, isPublic: s.id === PUBLIC_SERVER_ID,
      roles: q.rolesOfServer.all(s.id),
      channels,
      members: q.membersOfServer.all(s.id).map((m) => ({
        id: m.id, username: m.username, av: av(m.id), online: online.has(m.id), roleIds: roleMap.get(m.id) || [],
      })),
    };
  }
  function pushServer(serverId) {
    const s = q.serverById.get(serverId);
    if (!s) return;
    for (const m of q.membersOfServer.all(serverId)) {
      if (online.has(m.id)) sendToUser(m.id, { t: 'server_update', server: serverPayload(s, m.id) });
    }
  }
  function statePayload(userId) {
    return { t: 'state', servers: q.serversOfUser.all(userId).map((s) => serverPayload(s, userId)) };
  }
  // İzinler değişince: artık bağlanamayanları ses kanalından çıkar, konuşma izinlerini herkese yansıt
  function enforceVoice(serverId) {
    for (const c of q.channelsOfServer.all(serverId)) {
      if (c.type !== 'voice' || !voiceRooms.has(c.id)) continue;
      const ovs = q.overridesOf.all(c.id);
      for (const uid of [...voiceRooms.get(c.id)]) if (!(channelPerms(uid, c, ovs) & CH.CONNECT)) leaveVoice(uid, true);
      if (voiceRooms.has(c.id)) broadcastVoice(c.id);
    }
  }

  function friendsPayload(userId) {
    return {
      t: 'friends',
      list: q.friendsOf.all(userId, userId, userId).map((f) => ({
        id: f.id, username: f.username, av: av(f.id), online: online.has(f.id),
        status: f.status === 'accepted' ? 'accepted' : (f.requester === userId ? 'outgoing' : 'incoming'),
      })),
    };
  }
  function pushFriends(userId) {
    sendToUser(userId, friendsPayload(userId));
  }
  function dmListPayload(userId) {
    return {
      t: 'dm_list',
      list: q.dmPartners.all(userId, userId, userId).map((r) => q.userById.get(r.pid)).filter(Boolean).map((u) => ({ ...u, av: av(u.id) })),
    };
  }

  function broadcastPresence(userId) {
    const isOnline = online.has(userId);
    for (const s of q.serversOfUser.all(userId)) {
      sendToServer(s.id, { t: 'presence', serverId: s.id, userId, online: isOnline });
    }
    for (const f of q.friendsOf.all(userId, userId, userId)) pushFriends(f.id);
  }

  function broadcastVoice(channelId) {
    const ch = q.channelById.get(channelId);
    if (!ch) return;
    sendToChannel(ch, { t: 'voice_state', channelId, users: voiceUsers(channelId) });
  }

  function leaveVoice(userId, forced = false) {
    const channelId = userVoice.get(userId);
    if (!channelId) return;
    userVoice.delete(userId);
    const set = voiceRooms.get(channelId);
    if (set) {
      set.delete(userId);
      for (const other of set) sendToUser(other, { t: 'voice_peer_left', userId });
      if (set.size === 0) voiceRooms.delete(channelId);
    }
    if (forced) sendToUser(userId, { t: 'voice_kicked' });
    broadcastVoice(channelId);
  }

  function dmPair(a, b) {
    return a < b ? [a, b] : [b, a];
  }
  function areFriends(a, b) {
    const fr = q.friendRow.get(a, b, b, a);
    return !!(fr && fr.status === 'accepted');
  }

  // ---------- Birebir arama ----------
  function callPayload(call) {
    return {
      t: 'call_state',
      status: call.status,
      callerId: call.users[0],
      users: call.users.map((id) => {
        const u = q.userById.get(id);
        const st = call.status === 'active' ? voiceStatus.get(id) || {} : {};
        return { id, username: u ? u.username : '?', av: av(id), muted: !!st.muted, deafened: !!st.deafened, screen: !!st.screen };
      }),
    };
  }
  // Aramaya katılan soketlere (ya da çalarken aranan kişinin bütün soketlerine) gönder
  function sendToCall(call, obj) {
    for (const id of call.users) {
      const ws = call.sockets.get(id);
      if (ws) send(ws, obj); else sendToUser(id, obj);
    }
  }
  function endCall(userId, reason = 'ended') {
    const call = calls.get(userId);
    if (!call) return;
    clearTimeout(call.timer);
    for (const id of call.users) {
      calls.delete(id);
      const st = voiceStatus.get(id);
      if (st && !userVoice.has(id)) st.screen = false;
    }
    sendToCall(call, { t: 'call_ended', reason, by: userId, users: call.users });
  }

  // ---------- İstek işleyicileri ----------
  function authOk(ws, user, token) {
    if (ws.user || ws.closed) return;
    ws.user = user;
    ws.token = token;
    const wasOnline = online.has(user.id);
    if (!wasOnline) online.set(user.id, new Set());
    online.get(user.id).add(ws);
    const newcomer = q.insertMember.run(PUBLIC_SERVER_ID, user.id).changes > 0;
    send(ws, { t: 'auth_ok', token, user: { ...user, av: av(user.id) }, ice: iceServers(user.id) });
    send(ws, statePayload(user.id));
    send(ws, friendsPayload(user.id));
    send(ws, dmListPayload(user.id));
    // Ortak sunucuya ilk kez katılan kişi diğer üyelerin listesinde de görünsün
    if (newcomer) pushServer(PUBLIC_SERVER_ID);
    if (!wasOnline) broadcastPresence(user.id);
    // Çalan bir arama varsa yeni açılan pencere de görsün
    const call = calls.get(user.id);
    if (call && call.status === 'ringing' && call.users[1] === user.id) send(ws, callPayload(call));
  }
  function newSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    q.insertSession.run(token, userId, Date.now());
    return token;
  }
  function err(ws, text) {
    send(ws, { t: 'error', error: text });
  }
  function rateOk(ws) {
    const now = Date.now();
    ws.msgTimes = (ws.msgTimes || []).filter((t) => now - t < 1000);
    if (ws.msgTimes.length >= 5) { err(ws, 'Çok hızlı yazıyorsun, biraz yavaşla.'); return false; }
    ws.msgTimes.push(now);
    return true;
  }

  const handlers = {
    // --- Hesap ---
    async register(ws, m) {
      const username = cleanName(m.username, 20);
      const password = String(m.password || '');
      if (!USERNAME_RE.test(username)) return send(ws, { t: 'auth_error', error: 'Kullanıcı adı 3-20 karakter olmalı; harf, rakam, _ ve . kullanılabilir.' });
      if (password.length < 6) return send(ws, { t: 'auth_error', error: 'Şifre en az 6 karakter olmalı.' });
      if (q.userByName.get(username)) return send(ws, { t: 'auth_error', error: 'Bu kullanıcı adı alınmış.' });
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = await hashPassword(password, salt);
      if (q.userByName.get(username)) return send(ws, { t: 'auth_error', error: 'Bu kullanıcı adı alınmış.' });
      const { lastInsertRowid } = q.insertUser.run(username, hash, salt, Date.now());
      const user = { id: Number(lastInsertRowid), username };
      authOk(ws, user, newSession(user.id));
    },
    async login(ws, m) {
      const row = q.userByName.get(cleanName(m.username, 20));
      if (!row) return send(ws, { t: 'auth_error', error: 'Kullanıcı adı veya şifre yanlış.' });
      if (!(await checkPassword(String(m.password || ''), row.salt, row.pass_hash))) {
        return send(ws, { t: 'auth_error', error: 'Kullanıcı adı veya şifre yanlış.' });
      }
      authOk(ws, { id: row.id, username: row.username }, newSession(row.id));
    },
    resume(ws, m) {
      const user = q.sessionUser.get(String(m.token || ''));
      if (!user) return send(ws, { t: 'auth_error', error: 'Oturum süresi doldu, lütfen tekrar giriş yap.', silent: true });
      authOk(ws, { id: user.id, username: user.username }, m.token);
    },
    logout(ws) {
      if (ws.token) q.deleteSession.run(ws.token);
      ws.close();
    },

    // --- Sunucular ---
    create_server(ws, m) {
      const name = cleanName(m.name, 40);
      if (name.length < 2) return err(ws, 'Sunucu adı en az 2 karakter olmalı.');
      const id = createServer(name, ws.user.id);
      send(ws, statePayload(ws.user.id));
      send(ws, { t: 'select_server', serverId: id });
    },
    join_server(ws, m) {
      const s = q.serverByInvite.get(cleanName(m.invite, 20).toLowerCase());
      if (!s) return err(ws, 'Davet kodu bulunamadı.');
      q.insertMember.run(s.id, ws.user.id);
      pushServer(s.id);
      send(ws, { t: 'select_server', serverId: s.id });
    },
    leave_server(ws, m) {
      const s = q.serverById.get(Number(m.serverId));
      if (!s || s.id === PUBLIC_SERVER_ID) return err(ws, 'Bu sunucudan ayrılamazsın.');
      if (s.owner_id === ws.user.id) return err(ws, 'Sunucunun sahibi ayrılamaz.');
      removeFromServer(s.id, ws.user.id);
      sendToUser(ws.user.id, statePayload(ws.user.id));
    },
    invite_user(ws, m) {
      const s = q.serverById.get(Number(m.serverId));
      const target = q.userById.get(Number(m.userId));
      if (!s || !target || !q.isMember.get(s.id, ws.user.id)) return;
      if (q.isMember.get(s.id, target.id)) return err(ws, `${target.username} zaten bu sunucuda.`);
      if (!online.has(target.id)) return err(ws, `${target.username} şu an çevrim dışı.`);
      sendToUser(target.id, { t: 'server_invite', server: { id: s.id, name: s.name, invite: s.invite }, from: ws.user });
      err(ws, `${target.username} kullanıcısına davet gönderildi.`);
    },
    kick(ws, m) {
      const s = q.serverById.get(Number(m.serverId));
      const targetId = Number(m.userId);
      if (!s || s.id === PUBLIC_SERVER_ID || !can(ws.user.id, s.id, P.KICK)) return err(ws, 'Üye atma yetkin yok.');
      if (targetId === s.owner_id || targetId === ws.user.id) return err(ws, 'Bu kişiyi atamazsın.');
      if (!q.isMember.get(s.id, targetId)) return;
      removeFromServer(s.id, targetId);
      sendToUser(targetId, { t: 'kicked', serverId: s.id, name: s.name });
      sendToUser(targetId, statePayload(targetId));
    },
    server_mute(ws, m) {
      const serverId = Number(m.serverId);
      const targetId = Number(m.userId);
      if (!can(ws.user.id, serverId, P.MUTE_MEMBERS)) return err(ws, 'Susturma yetkin yok.');
      const s = q.serverById.get(serverId);
      if (!s || targetId === s.owner_id) return err(ws, 'Sunucu sahibi susturulamaz.');
      if (!serverMutes.has(serverId)) serverMutes.set(serverId, new Set());
      const set = serverMutes.get(serverId);
      if (m.muted) set.add(targetId); else set.delete(targetId);
      const ch = userVoice.get(targetId);
      if (ch) broadcastVoice(ch);
    },

    // --- Kanallar ---
    create_channel(ws, m) {
      const s = q.serverById.get(Number(m.serverId));
      if (!s || !can(ws.user.id, s.id, P.MANAGE_CHANNELS)) return err(ws, 'Kanal açma yetkin yok.');
      const type = m.type === 'voice' ? 'voice' : 'text';
      let name = cleanName(m.name, 30);
      if (type === 'text') name = name.toLocaleLowerCase('tr-TR').replace(/ /g, '-');
      if (name.length < 1) return err(ws, 'Kanal adı boş olamaz.');
      const { lastInsertRowid } = q.insertChannel.run(s.id, name, type, Date.now() % 1e9);
      pushServer(s.id);
      if (type === 'text') send(ws, { t: 'select_channel', channelId: Number(lastInsertRowid) });
    },
    delete_channel(ws, m) {
      const ch = q.channelById.get(Number(m.channelId));
      if (!ch || !can(ws.user.id, ch.server_id, P.MANAGE_CHANNELS)) return err(ws, 'Kanal silme yetkin yok.');
      const sameType = q.channelsOfServer.all(ch.server_id).filter((c) => c.type === ch.type);
      if (ch.type === 'text' && sameType.length <= 1) return err(ws, 'Sunucuda en az bir yazı kanalı kalmalı.');
      for (const uid of [...(voiceRooms.get(ch.id) || [])]) leaveVoice(uid, true);
      q.deleteChannel.run(ch.id);
      pushServer(ch.server_id);
    },
    open_channel(ws, m) {
      const ch = q.channelById.get(Number(m.channelId));
      if (!ch || ch.type !== 'text' || !canInChannel(ws.user.id, ch, CH.VIEW)) return;
      send(ws, { t: 'history', channelId: ch.id, messages: q.history.all(ch.id).reverse() });
    },
    send_message(ws, m) {
      const ch = q.channelById.get(Number(m.channelId));
      if (!ch || ch.type !== 'text') return;
      if (!canInChannel(ws.user.id, ch, CH.VIEW | CH.SEND)) return err(ws, 'Bu kanala mesaj gönderme iznin yok.');
      const content = String(m.content || '').trim().slice(0, 2000);
      if (!content || !rateOk(ws)) return;
      const now = Date.now();
      const { lastInsertRowid } = q.insertMessage.run(ch.id, ws.user.id, content, now);
      sendToChannel(ch, {
        t: 'message',
        message: { id: Number(lastInsertRowid), channelId: ch.id, content, ts: now, userId: ws.user.id, username: ws.user.username },
      });
    },

    // --- Roller ---
    create_role(ws, m) {
      const serverId = Number(m.serverId);
      if (!can(ws.user.id, serverId, P.MANAGE_ROLES) || serverId === PUBLIC_SERVER_ID) return err(ws, 'Rol yönetme yetkin yok.');
      const name = cleanName(m.name, 30) || 'yeni rol';
      const color = COLOR_RE.test(m.color) ? m.color : '#9a97a8';
      const perms = (Number(m.perms) | 0) & permsOf(serverId, ws.user.id);
      const pos = q.maxRolePos.get(serverId).p + 1;
      const { lastInsertRowid } = q.insertRole.run(serverId, name, color, perms, pos);
      pushServer(serverId);
      send(ws, { t: 'role_created', roleId: Number(lastInsertRowid) });
    },
    update_role(ws, m) {
      const r = q.roleById.get(Number(m.roleId));
      if (!r || !can(ws.user.id, r.server_id, P.MANAGE_ROLES)) return err(ws, 'Rol yönetme yetkin yok.');
      const mine = permsOf(r.server_id, ws.user.id);
      const name = cleanName(m.name, 30) || r.name;
      const color = COLOR_RE.test(m.color) ? m.color : r.color;
      // Sahip olmadığın yetkiyi veremezsin; sahip olmadığın yetkiler olduğu gibi kalır
      const perms = ((Number(m.perms) | 0) & mine) | (r.perms & ~mine);
      q.updateRole.run(name, color, perms, r.id);
      pushServer(r.server_id);
      enforceVoice(r.server_id);
    },
    delete_role(ws, m) {
      const r = q.roleById.get(Number(m.roleId));
      if (!r || !can(ws.user.id, r.server_id, P.MANAGE_ROLES)) return err(ws, 'Rol yönetme yetkin yok.');
      q.deleteRole.run(r.id);
      q.deleteRoleOverrides.run(r.id);
      pushServer(r.server_id);
      enforceVoice(r.server_id);
    },
    set_member_role(ws, m) {
      const r = q.roleById.get(Number(m.roleId));
      const targetId = Number(m.userId);
      if (!r || !can(ws.user.id, r.server_id, P.MANAGE_ROLES)) return err(ws, 'Rol verme yetkin yok.');
      if (!q.isMember.get(r.server_id, targetId)) return;
      if (m.on) q.addMemberRole.run(r.server_id, targetId, r.id); else q.removeMemberRole.run(targetId, r.id);
      pushServer(r.server_id);
      enforceVoice(r.server_id);
    },
    set_channel_override(ws, m) {
      const ch = q.channelById.get(Number(m.channelId));
      if (!ch || !can(ws.user.id, ch.server_id, P.MANAGE_CHANNELS)) return err(ws, 'Kanal izinlerini değiştirme yetkin yok.');
      const roleId = Number(m.roleId) | 0;
      if (roleId !== 0) {
        const r = q.roleById.get(roleId);
        if (!r || r.server_id !== ch.server_id) return;
      }
      const deny = (Number(m.deny) | 0) & CH_ALL;
      const allow = (Number(m.allow) | 0) & CH_ALL & ~deny;
      if (!allow && !deny) q.deleteOverride.run(ch.id, roleId); else q.setOverride.run(ch.id, roleId, allow, deny);
      pushServer(ch.server_id);
      enforceVoice(ch.server_id);
    },

    // --- Arkadaşlar ---
    friend_request(ws, m) {
      const target = m.userId ? q.userById.get(Number(m.userId)) : q.userByName.get(cleanName(m.username, 20));
      if (!target) return send(ws, { t: 'friend_result', ok: false, text: 'Bu kullanıcı adıyla kimse bulunamadı.' });
      if (target.id === ws.user.id) return send(ws, { t: 'friend_result', ok: false, text: 'Kendine arkadaşlık isteği gönderemezsin.' });
      const row = q.friendRow.get(ws.user.id, target.id, target.id, ws.user.id);
      if (row && row.status === 'accepted') return send(ws, { t: 'friend_result', ok: false, text: `${target.username} zaten arkadaşın.` });
      if (row && row.user_id === target.id) {
        // Karşı taraf zaten istek göndermiş: kabul et
        q.acceptFriend.run(target.id, ws.user.id);
      } else if (!row) {
        q.insertFriend.run(ws.user.id, target.id, Date.now());
        sendToUser(target.id, { t: 'friend_incoming', from: ws.user });
      }
      send(ws, { t: 'friend_result', ok: true, text: `${target.username} kullanıcısına arkadaşlık isteği gönderildi.` });
      pushFriends(ws.user.id);
      pushFriends(target.id);
    },
    friend_respond(ws, m) {
      const otherId = Number(m.userId);
      const row = q.friendRow.get(otherId, ws.user.id, otherId, ws.user.id);
      if (!row || row.status !== 'pending' || row.user_id !== otherId) return;
      if (m.accept) q.acceptFriend.run(otherId, ws.user.id); else q.deleteFriend.run(otherId, ws.user.id, ws.user.id, otherId);
      pushFriends(ws.user.id);
      pushFriends(otherId);
    },
    friend_remove(ws, m) {
      const otherId = Number(m.userId);
      q.deleteFriend.run(ws.user.id, otherId, otherId, ws.user.id);
      pushFriends(ws.user.id);
      pushFriends(otherId);
    },

    // --- Özel mesajlar ---
    open_dm(ws, m) {
      const other = q.userById.get(Number(m.userId));
      if (!other) return;
      const [a, b] = dmPair(ws.user.id, other.id);
      send(ws, { t: 'dm_history', userId: other.id, messages: q.dmHistory.all(a, b).reverse() });
    },
    send_dm(ws, m) {
      const other = q.userById.get(Number(m.userId));
      if (!other || other.id === ws.user.id) return;
      const fr = q.friendRow.get(ws.user.id, other.id, other.id, ws.user.id);
      const friends = fr && fr.status === 'accepted';
      if (!friends && !q.sharedServer.get(ws.user.id, other.id)) return err(ws, 'Bu kişiye mesaj gönderemezsin.');
      const content = String(m.content || '').trim().slice(0, 2000);
      if (!content || !rateOk(ws)) return;
      const [a, b] = dmPair(ws.user.id, other.id);
      const now = Date.now();
      const { lastInsertRowid } = q.insertDm.run(a, b, ws.user.id, content, now);
      const message = { id: Number(lastInsertRowid), content, ts: now, userId: ws.user.id, username: ws.user.username, toId: other.id, toName: other.username };
      sendToUser(ws.user.id, { t: 'dm', message });
      sendToUser(other.id, { t: 'dm', message });
    },

    // --- Mesaj düzenleme ve silme ---
    edit_message(ws, m) {
      const uid = ws.user.id;
      const id = Number(m.id);
      const content = String(m.content || '').trim().slice(0, 2000);
      if (!content || !rateOk(ws)) return;
      const now = Date.now();
      if (m.dm) {
        const row = q.dmById.get(id);
        if (!row || row.sender_id !== uid) return err(ws, 'Yalnızca kendi mesajını düzenleyebilirsin.');
        if (row.content === content) return;
        q.editDm.run(content, now, id);
        const upd = { t: 'message_update', dm: true, pair: [row.user_a, row.user_b], message: { id, content, edited: now } };
        sendToUser(row.user_a, upd);
        if (row.user_b !== row.user_a) sendToUser(row.user_b, upd);
      } else {
        const row = q.messageById.get(id);
        if (!row || row.user_id !== uid) return err(ws, 'Yalnızca kendi mesajını düzenleyebilirsin.');
        const ch = q.channelById.get(row.channel_id);
        if (!ch || !canInChannel(uid, ch, CH.VIEW | CH.SEND) || row.content === content) return;
        q.editMessage.run(content, now, id);
        sendToChannel(ch, { t: 'message_update', channelId: ch.id, message: { id, content, edited: now } });
      }
    },
    delete_message(ws, m) {
      const uid = ws.user.id;
      const id = Number(m.id);
      if (m.dm) {
        const row = q.dmById.get(id);
        if (!row || row.sender_id !== uid) return err(ws, 'Yalnızca kendi mesajını silebilirsin.');
        q.deleteDm.run(id);
        const del = { t: 'message_delete', dm: true, pair: [row.user_a, row.user_b], id };
        sendToUser(row.user_a, del);
        if (row.user_b !== row.user_a) sendToUser(row.user_b, del);
      } else {
        const row = q.messageById.get(id);
        const ch = row && q.channelById.get(row.channel_id);
        if (!ch || !canInChannel(uid, ch, CH.VIEW)) return;
        // Kendi mesajını herkes silebilir; başkasınınkini yalnızca "Mesajları yönet" yetkisi olan
        if (row.user_id !== uid && !can(uid, ch.server_id, P.MANAGE_MESSAGES)) return err(ws, 'Bu mesajı silme yetkin yok.');
        q.deleteMessage.run(id);
        sendToChannel(ch, { t: 'message_delete', channelId: ch.id, id });
      }
    },

    // --- Ses bağlantısı sunucuları (TURN kimliği süresi dolmasın diye istemci düzenli yeniler) ---
    get_ice(ws) {
      send(ws, { t: 'ice', ice: iceServers(ws.user.id) });
    },

    // --- Profil ---
    get_profile(ws, m) {
      const p = q.profile.get(Number(m.userId));
      if (!p) return;
      send(ws, { t: 'profile', profile: { id: p.id, username: p.username, bio: p.bio || '', av: av(p.id), createdAt: p.created_at, online: online.has(p.id) } });
    },
    set_bio(ws, m) {
      const bio = String(m.bio || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, BIO_MAX);
      q.setBio.run(bio, ws.user.id);
      send(ws, { t: 'bio_saved', bio });
    },
    set_avatar(ws, m) {
      const uid = ws.user.id;
      if (m.data === null) {
        q.deleteAvatar.run(uid);
        avatarVer.delete(uid);
      } else {
        const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(m.data || ''));
        if (!match) return err(ws, 'Fotoğraf PNG, JPEG ya da WEBP olmalı.');
        const buf = Buffer.from(match[2], 'base64');
        if (buf.length > MAX_AVATAR_BYTES) return err(ws, 'Fotoğraf çok büyük.');
        // Dosyanın gerçekten belirtilen türde olduğunu ilk baytlarından doğrula
        const okType = (match[1] === 'image/png' && buf.subarray(0, 4).toString('hex') === '89504e47')
          || (match[1] === 'image/jpeg' && buf.subarray(0, 3).toString('hex') === 'ffd8ff')
          || (match[1] === 'image/webp' && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP');
        if (!okType) return err(ws, 'Fotoğraf dosyası bozuk görünüyor.');
        const ver = Date.now();
        q.setAvatar.run(uid, buf, match[1], ver);
        avatarVer.set(uid, ver);
      }
      // Çevrim içi herkese bildir (kişi sayısı küçükken en basit yol)
      const msg = { t: 'avatar', userId: uid, av: av(uid) };
      for (const id of online.keys()) sendToUser(id, msg);
    },

    // --- Ses ---
    voice_join(ws, m) {
      const ch = q.channelById.get(Number(m.channelId));
      if (!ch || ch.type !== 'voice') return;
      if (!canInChannel(ws.user.id, ch, CH.VIEW | CH.CONNECT)) return send(ws, { t: 'voice_denied', channelId: ch.id, error: 'Bu ses kanalına katılma iznin yok.' });
      const uid = ws.user.id;
      voiceStatus.set(uid, { muted: !!m.muted, deafened: !!m.deafened, screen: false });
      if (userVoice.get(uid) === ch.id) return;
      endCall(uid); // Aynı anda hem aramada hem ses kanalında olunmaz
      leaveVoice(uid);
      if (!voiceRooms.has(ch.id)) voiceRooms.set(ch.id, new Set());
      const room = voiceRooms.get(ch.id);
      const peers = [...room].map((id) => q.userById.get(id)).filter(Boolean);
      room.add(uid);
      userVoice.set(uid, ch.id);
      ws.voiceSocket = true;
      // Yeni gelen kişi, odadakilere bağlantı teklifini kendisi gönderir
      send(ws, { t: 'voice_joined', channelId: ch.id, peers });
      broadcastVoice(ch.id);
    },
    voice_leave(ws) {
      leaveVoice(ws.user.id);
    },
    voice_status(ws, m) {
      const uid = ws.user.id;
      voiceStatus.set(uid, { muted: !!m.muted, deafened: !!m.deafened, screen: !!m.screen });
      const ch = userVoice.get(uid);
      if (ch) broadcastVoice(ch);
      const call = calls.get(uid);
      if (call && call.status === 'active') sendToCall(call, callPayload(call));
    },
    signal(ws, m) {
      const to = Number(m.to);
      const uid = ws.user.id;
      const mine = userVoice.get(uid);
      const call = calls.get(uid);
      if (mine && userVoice.get(to) === mine) return sendToUser(to, { t: 'signal', from: uid, data: m.data });
      if (call && call.status === 'active' && call.users.includes(to) && call.sockets.get(uid) === ws) {
        const target = call.sockets.get(to);
        if (target) send(target, { t: 'signal', from: uid, data: m.data });
      }
    },

    // --- Birebir sesli arama (yalnızca arkadaşlar arasında) ---
    call_start(ws, m) {
      const uid = ws.user.id;
      const target = q.userById.get(Number(m.userId));
      const fail = (error) => send(ws, { t: 'call_ended', reason: 'failed', error, users: [uid, Number(m.userId)] });
      if (!target || target.id === uid) return fail('Bu kişi aranamaz.');
      if (!areFriends(uid, target.id)) return fail('Yalnızca arkadaşlarını arayabilirsin.');
      if (!online.has(target.id)) return fail(`${target.username} şu an çevrim dışı.`);
      if (calls.has(uid)) return fail('Zaten bir aramadasın.');
      if (calls.has(target.id)) return fail(`${target.username} şu an başka bir görüşmede.`);
      leaveVoice(uid);
      const call = { users: [uid, target.id], sockets: new Map([[uid, ws]]), status: 'ringing', timer: null };
      call.timer = setTimeout(() => endCall(uid, 'no_answer'), RING_MS);
      calls.set(uid, call);
      calls.set(target.id, call);
      voiceStatus.set(uid, { muted: !!m.muted, deafened: !!m.deafened, screen: false });
      sendToCall(call, callPayload(call));
    },
    call_accept(ws, m) {
      const uid = ws.user.id;
      const call = calls.get(uid);
      if (!call || call.status !== 'ringing' || call.users[1] !== uid) return;
      clearTimeout(call.timer);
      leaveVoice(uid);
      call.status = 'active';
      call.sockets.set(uid, ws);
      voiceStatus.set(uid, { muted: !!m.muted, deafened: !!m.deafened, screen: false });
      // Aranan kişinin diğer pencereleri artık çalmasın
      for (const other of online.get(uid) || []) if (other !== ws) send(other, { t: 'call_ended', reason: 'elsewhere', users: call.users });
      sendToCall(call, callPayload(call));
      // Bağlantı teklifini arayan taraf başlatır
      send(call.sockets.get(call.users[0]), { t: 'call_connect', userId: uid });
    },
    call_decline(ws) {
      const call = calls.get(ws.user.id);
      if (call && call.status === 'ringing' && call.users[1] === ws.user.id) endCall(ws.user.id, 'declined');
    },
    call_end(ws) {
      const call = calls.get(ws.user.id);
      if (!call) return;
      const mine = call.sockets.get(ws.user.id);
      if (mine && mine !== ws) return; // başka bir penceredeki aramayı kapatma
      endCall(ws.user.id, call.status === 'ringing' && call.users[0] === ws.user.id ? 'cancelled' : 'ended');
    },
  };

  function removeFromServer(serverId, userId) {
    const ch = userVoice.get(userId);
    if (ch) {
      const c = q.channelById.get(ch);
      if (c && c.server_id === serverId) leaveVoice(userId, true);
    }
    q.clearMemberRoles.run(serverId, userId);
    q.deleteMember.run(serverId, userId);
    const mutes = serverMutes.get(serverId);
    if (mutes) mutes.delete(userId);
    pushServer(serverId);
  }

  const PUBLIC_TYPES = new Set(['register', 'login', 'resume']);

  const MAX_PAYLOAD = 64 * 1024;
  return {
    // Gelen ham mesajı işle
    async message(ws, raw) {
      if (ws.closed) return;
      const text = typeof raw === 'string' ? raw : raw.toString();
      if (text.length > MAX_PAYLOAD) return;
      let m;
      try { m = JSON.parse(text); } catch { return; }
      if (!m || typeof m.t !== 'string' || !Object.hasOwn(handlers, m.t)) return;
      if (!ws.user && !PUBLIC_TYPES.has(m.t)) return send(ws, { t: 'auth_error', error: 'Önce giriş yapmalısın.' });
      if (ws.user && PUBLIC_TYPES.has(m.t)) return;
      try {
        await handlers[m.t](ws, m);
      } catch (e) {
        log.error('Hata:', m.t, e);
        err(ws, 'Sunucuda bir hata oluştu.');
      }
    },
    // Bağlantı kapandı (birden fazla çağrılsa da bir kez işlenir)
    close(ws) {
      if (ws.closed) return;
      ws.closed = true;
      if (!ws.user) return;
      const uid = ws.user.id;
      const set = online.get(uid);
      if (ws.voiceSocket && userVoice.has(uid)) leaveVoice(uid);
      if (set) set.delete(ws);
      // Aramadaki pencere kapandıysa ya da kişi tamamen çevrim dışı kaldıysa aramayı bitir
      const call = calls.get(uid);
      if (call && (call.sockets.get(uid) === ws || !(set && set.size))) endCall(uid, 'ended');
      if (set && set.size === 0) {
        online.delete(uid);
        broadcastPresence(uid);
      }
    },
    // Profil fotoğrafı: { data, mime } ya da null
    avatar(userId) {
      return q.avatarOf.get(Number(userId)) || null;
    },
  };
}

module.exports = { createMekan };
