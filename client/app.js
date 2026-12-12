// Mekan istemcisi: giriş, sunucular, kanallar, roller, arkadaşlar, özel mesajlar, sesli sohbet (WebRTC)
'use strict';

// Bulut sunucusunu kurduktan sonra buraya onun adresini yaz (ör. 'wss://mekan.duckdns.org')
// ve .exe'yi yeniden derle. Böylece kullanıcılar hiçbir adres girmeden doğrudan bağlanır.
const DEFAULT_SERVER_URL = 'wss://mekan.mekan-cloudflare.workers.dev';

// Ses bağlantısı sunucuları: girişte sunucudan gelir (bulutta TURN aktarıcısı da içerir), yoksa yalnızca STUN
let iceServers = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
const PERM = { ADMIN: 1, MANAGE_CHANNELS: 2, MANAGE_ROLES: 4, KICK: 8, MUTE_MEMBERS: 16, MANAGE_MESSAGES: 32 };
const ALL_PERMS = 63;
const BIO_MAX = 190;
// Kanal izinleri (sunucudaki CH ile aynı)
const CH = { VIEW: 1, SEND: 2, CONNECT: 4, SPEAK: 8 };
const CH_PERM_INFO = {
  text: [
    [CH.VIEW, 'Kanalı görüntüle', 'Kanalı listede görür ve mesajları okur.'],
    [CH.SEND, 'Mesaj gönder', 'Bu kanala mesaj yazabilir.'],
  ],
  voice: [
    [CH.VIEW, 'Kanalı görüntüle', 'Kanalı listede görür, içeride kimlerin olduğunu görür.'],
    [CH.CONNECT, 'Bağlan', 'Ses kanalına katılabilir.'],
    [CH.SPEAK, 'Konuş', 'Kapalıysa kanala girer ama mikrofonu kapalı kalır.'],
  ],
};
const PERM_INFO = [
  [PERM.ADMIN, 'Yönetici', 'Bütün yetkilere sahip olur. Dikkatli ver.'],
  [PERM.MANAGE_CHANNELS, 'Kanalları yönet', 'Yazı ve ses kanalı oluşturabilir, silebilir.'],
  [PERM.MANAGE_ROLES, 'Rolleri yönet', 'Rol oluşturabilir, düzenleyebilir, üyelere rol verebilir.'],
  [PERM.KICK, 'Üyeleri at', 'Üyeleri sunucudan çıkarabilir.'],
  [PERM.MUTE_MEMBERS, 'Üyeleri sustur', 'Ses kanalındaki üyelerin mikrofonunu herkes için kapatabilir.'],
  [PERM.MANAGE_MESSAGES, 'Mesajları yönet', 'Başkalarının mesajlarını silebilir.'],
];
const ROLE_COLORS = ['#e5484d', '#f2a541', '#46a758', '#12a594', '#3e63dd', '#8e4ec6', '#d6409f', '#9a97a8'];
const desktop = window.mekanDesktop || null; // Electron'un önyükleme betiğinden gelir

const PHONE_PATH = '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>';
// Ekran paylaşımı kalite seçenekleri
const SCREEN_QUALITY = {
  '720': { label: '720p · 30 kare (önerilen)', width: 1280, height: 720, frameRate: 30, bitrate: 2500000, hint: 'motion' },
  '1080': { label: '1080p · 30 kare (güçlü internet)', width: 1920, height: 1080, frameRate: 30, bitrate: 4500000, hint: 'motion' },
  text: { label: '1080p · 15 kare (yazı ve kod için net)', width: 1920, height: 1080, frameRate: 15, bitrate: 3000000, hint: 'detail' },
};
const SVG = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const ICON = {
  mic: SVG('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4"/>'),
  micOff: SVG('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4"/><path d="M3 3l18 18"/>'),
  head: SVG('<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/>'),
  headOff: SVG('<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/><path d="M3 3l18 18"/>'),
  volOff: SVG('<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M23 9l-6 6M17 9l6 6"/>'),
  gear: SVG('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
  home: SVG('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'),
  phone: SVG(PHONE_PATH),
  hangup: SVG(`<g transform="rotate(135 12 12)">${PHONE_PATH}</g>`),
  lock: SVG('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  screen: SVG('<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>'),
};

// ---------- Kalıcı ayarlar ----------
function loadJson(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch { return fallback; }
}
const settings = Object.assign(
  { inputMode: 'vad', inputDevice: '', outputDevice: '' },
  loadJson('mekan_settings', {}),
);
settings.keys = Object.assign({ toggleMute: '', toggleDeafen: '', ptt: '' }, settings.keys || {});
const volumes = loadJson('mekan_volumes', {}); // userId -> yüzde
const localMutes = new Set(loadJson('mekan_local_mutes', []));
function saveSettings() { localStorage.setItem('mekan_settings', JSON.stringify(settings)); }
function saveVolumes() {
  localStorage.setItem('mekan_volumes', JSON.stringify(volumes));
  localStorage.setItem('mekan_local_mutes', JSON.stringify([...localMutes]));
}

const state = {
  ws: null,
  token: localStorage.getItem('mekan_token'),
  user: null,
  servers: [],
  serverId: Number(localStorage.getItem('mekan_server_id')) || null,
  channelId: null,
  view: 'server', // 'server' | 'home'
  homeSel: 'friends', // 'friends' | özel mesajlaşılan kişinin id'si
  friendsTab: 'online',
  friends: [],
  dmList: [],
  messages: new Map(), // 'c:<kanal>' veya 'd:<kişi>' -> mesajlar
  unread: new Set(),
  dmUnread: new Set(),
  authMode: 'login',
  reconnectTimer: null,
  capturing: null,
  rolesModal: null,
  editing: null, // düzenlenen mesaj
  permModal: null, // açık kanal izinleri penceresi { serverId, channelId, target }
  // call: birebir arama { userId, username, status: 'outgoing'|'incoming'|'active', users, startedAt }
  // screen: kendi ekran yayınım { stream, track, quality }; stage: yayınını izlediğim kişinin id'si
  voice: { channelId: null, stream: null, peers: new Map(), muted: false, deafened: false, serverMuted: false, pttDown: false, call: null, screen: null, stage: null },
};

// ---------- Yardımcılar ----------
const $ = (s) => document.querySelector(s);
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function linkify(text) {
  return esc(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
}
function colorFor(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)) % 360;
  return `hsl(${h} 55% 45%)`;
}
// Profil fotoğrafı sürümleri: userId -> ver (0: fotoğraf yok). Sunucudan gelen her kullanıcı listesiyle güncellenir.
const avatars = new Map();
function noteAvatars(list) {
  for (const u of list || []) if (u && u.id != null && u.av !== undefined) avatars.set(u.id, u.av);
}
function avatarUrl(uid) {
  const v = avatars.get(uid);
  if (!v) return null;
  const base = serverUrl().replace(/^ws(s?):\/\//i, 'http$1://').replace(/\/+$/, '');
  return `${base}/avatar/${uid}?v=${v}`;
}
function avatarHtml(name, uid, extra = '') {
  const url = avatarUrl(uid);
  const inner = url ? `<img src="${esc(url)}" alt="" draggable="false" />` : esc(name.slice(0, 1).toLocaleUpperCase('tr-TR'));
  return `<div class="avatar ${extra}" data-uid="${uid}" style="background:${colorFor(name)}">${inner}</div>`;
}
function userAttrs(id, name) {
  return `data-user="${id}" data-name="${esc(name)}"`;
}
function timeStr(ts) {
  const d = new Date(ts);
  const today = new Date().toDateString() === d.toDateString();
  const hm = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  return today ? `Bugün ${hm}` : `${d.toLocaleDateString('tr-TR')} ${hm}`;
}
let toastTimer;
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}
function notice(html, buttons, cls = '') {
  const el = document.createElement('div');
  el.className = `notice ${cls}`;
  el.innerHTML = `<p>${html}</p><div class="row"></div>`;
  for (const b of buttons) {
    const btn = document.createElement('button');
    btn.className = `btn ${b.primary ? 'primary' : ''}`;
    btn.textContent = b.label;
    btn.onclick = () => { el.remove(); if (b.onClick) b.onClick(); };
    el.querySelector('.row').appendChild(btn);
  }
  $('#notices').appendChild(el);
  setTimeout(() => el.remove(), 45000);
  return el;
}
function send(obj) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN) state.ws.send(JSON.stringify(obj));
}
function serverUrl() {
  return localStorage.getItem('mekan_server_url') || DEFAULT_SERVER_URL;
}
function currentServer() {
  return state.servers.find((s) => s.id === state.serverId);
}
function permsIn(server, uid = state.user && state.user.id) {
  if (!server || !uid) return 0;
  if (server.ownerId === uid) return ALL_PERMS;
  const m = server.members.find((x) => x.id === uid);
  if (!m) return 0;
  let p = 0;
  for (const r of server.roles) if (m.roleIds.includes(r.id)) p |= r.perms;
  return p & PERM.ADMIN ? ALL_PERMS : p;
}
function has(server, perm) {
  return (permsIn(server) & perm) === perm;
}
function topRole(server, uid) {
  const m = server && server.members.find((x) => x.id === uid);
  if (!m) return null;
  return server.roles.find((r) => m.roleIds.includes(r.id)) || null; // roller yüksekten düşüğe sıralı gelir
}
function nameColor(uid) {
  if (state.view !== 'server') return '';
  const r = topRole(currentServer(), uid);
  return r ? r.color : '';
}
function voiceChannelById(id) {
  for (const s of state.servers) {
    const c = s.channels.find((x) => x.id === id);
    if (c) return { server: s, channel: c };
  }
  return null;
}
// Ses kanalında ya da kurulmuş bir aramada mıyım?
function inVoice() {
  const v = state.voice;
  return !!(v.stream && (v.channelId || (v.call && v.call.status === 'active')));
}
function isFriend(uid) {
  return state.friends.some((f) => f.id === uid && f.status === 'accepted');
}
function voiceEntry(uid) {
  const c = state.voice.call;
  if (c && c.status === 'active') return (c.users || []).find((u) => u.id === uid) || null;
  const v = state.voice.channelId && voiceChannelById(state.voice.channelId);
  return v ? (v.channel.voiceUsers || []).find((u) => u.id === uid) : null;
}
function voiceUserInServer(server, uid) {
  for (const c of server.channels) {
    const u = c.type === 'voice' && (c.voiceUsers || []).find((x) => x.id === uid);
    if (u) return u;
  }
  return null;
}
function convKey() {
  if (state.view === 'server') return state.channelId ? `c:${state.channelId}` : null;
  return typeof state.homeSel === 'number' ? `d:${state.homeSel}` : null;
}

// ---------- Bağlantı ----------
function connect(onOpen) {
  if (state.ws) { state.ws.onclose = null; state.ws.close(); }
  let ws;
  try { ws = new WebSocket(serverUrl()); } catch {
    showAuthError('Sunucu adresi geçersiz.');
    return;
  }
  state.ws = ws;
  ws.onopen = () => { $('#banner').classList.add('hidden'); if (onOpen) onOpen(); };
  ws.onmessage = (e) => { try { handle(JSON.parse(e.data)); } catch (err) { console.error(err); } };
  ws.onerror = () => { if (!state.user) showAuthError('Sunucuya bağlanılamadı. Adresi kontrol et.'); };
  ws.onclose = () => {
    if (!state.user) return;
    $('#banner').classList.remove('hidden');
    if (state.voice.channelId || state.voice.call) leaveVoice(false);
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = setTimeout(() => connect(() => send({ t: 'resume', token: state.token })), 2500);
  };
}

function handle(m) {
  switch (m.t) {
    case 'auth_ok':
      state.token = m.token;
      state.user = m.user;
      noteAvatars([m.user]);
      if (Array.isArray(m.ice) && m.ice.length) iceServers = m.ice;
      localStorage.setItem('mekan_token', m.token);
      showApp();
      break;
    case 'auth_error':
      if (m.silent) { localStorage.removeItem('mekan_token'); state.token = null; state.user = null; showAuth(); }
      else showAuthError(m.error);
      break;
    case 'state':
      state.servers = m.servers;
      for (const s of m.servers) noteAvatars(s.members);
      if (!currentServer()) state.serverId = state.servers[0] && state.servers[0].id;
      if (state.view === 'server') selectServer(state.serverId, true);
      else renderAll();
      break;
    case 'server_update': {
      noteAvatars(m.server.members);
      const i = state.servers.findIndex((s) => s.id === m.server.id);
      if (i >= 0) state.servers[i] = m.server; else state.servers.push(m.server);
      renderServers();
      if (m.server.id === state.serverId && state.view === 'server') { renderChannels(); renderMembers(); fixChannelSelection(); }
      if (state.rolesModal && state.rolesModal.serverId === m.server.id) renderRolesModal(false);
      if (state.permModal && state.permModal.serverId === m.server.id) renderPermModal();
      break;
    }
    case 'select_server':
      selectServer(m.serverId);
      break;
    case 'select_channel':
      if (state.view === 'server') openChannel(m.channelId);
      break;
    case 'presence': {
      const s = state.servers.find((x) => x.id === m.serverId);
      const mem = s && s.members.find((x) => x.id === m.userId);
      if (mem) mem.online = m.online;
      if (m.serverId === state.serverId && state.view === 'server') renderMembers();
      break;
    }
    case 'voice_state': {
      // Benim kanalıma biri geldi ya da gitti mi? (kendi giriş/çıkışım ayrıca çalınır)
      if (m.channelId === state.voice.channelId) {
        const found = voiceChannelById(m.channelId);
        const before = new Set(((found && found.channel.voiceUsers) || []).map((u) => u.id));
        const after = new Set(m.users.map((u) => u.id));
        const me = state.user.id;
        if (before.has(me) && after.has(me)) {
          if ([...after].some((id) => !before.has(id))) sfx.play('join');
          else if ([...before].some((id) => !after.has(id))) sfx.play('leave');
        }
      }
      for (const s of state.servers) {
        const ch = s.channels.find((c) => c.id === m.channelId);
        if (ch) ch.voiceUsers = m.users;
      }
      if (m.channelId === state.voice.channelId) {
        const me = m.users.find((u) => u.id === state.user.id);
        const sm = !!(me && (me.serverMuted || me.suppressed));
        if (sm !== state.voice.serverMuted) {
          state.voice.serverMuted = sm;
          if (sm) toast(me.suppressed && !me.serverMuted ? 'Bu kanalda konuşma iznin yok, mikrofonun kapalı.' : 'Bir yetkili seni bu sunucuda susturdu.');
          else toast('Artık konuşabilirsin.');
          applyMute();
        }
        checkStage();
      }
      if (state.view === 'server') renderChannels();
      break;
    }
    case 'ice':
      if (Array.isArray(m.ice) && m.ice.length) iceServers = m.ice;
      break;
    case 'call_state':
      noteAvatars(m.users);
      onCallState(m);
      break;
    case 'message_update':
    case 'message_delete':
      onMessageChange(m);
      break;
    case 'avatar':
      avatars.set(m.userId, m.av);
      refreshAvatars();
      break;
    case 'profile':
      noteAvatars([m.profile]);
      fillProfileCard(m.profile);
      if (m.profile.id === state.user.id && bioDraft == null) fillBioInput();
      break;
    case 'bio_saved':
      state.user.bio = m.bio;
      profileCache.delete(state.user.id);
      fillBioInput();
      toast('Profilin kaydedildi.');
      break;
    case 'call_connect':
      // Aranan kişi kabul etti: bağlantı teklifini arayan taraf başlatır
      if (inVoice() && state.voice.call.userId === m.userId) createPeer(m.userId, true);
      break;
    case 'call_ended':
      onCallEnded(m);
      break;
    case 'history':
      state.messages.set(`c:${m.channelId}`, m.messages);
      if (convKey() === `c:${m.channelId}`) renderMessages();
      break;
    case 'message': {
      const msg = m.message;
      const key = `c:${msg.channelId}`;
      if (state.messages.has(key)) state.messages.get(key).push(msg);
      if (convKey() === key) appendMessage(msg);
      else if (msg.userId !== state.user.id) { state.unread.add(msg.channelId); if (state.view === 'server') renderChannels(); }
      maybeNotify(msg.username, msg.content, msg.userId);
      break;
    }
    case 'friends':
      state.friends = m.list;
      noteAvatars(m.list);
      renderServers();
      if (state.view === 'home') { renderHomeSide(); if (state.homeSel === 'friends') renderFriends(); else renderChatHeader(); }
      break;
    case 'friend_incoming':
      notice(`<b>${esc(m.from.username)}</b> sana arkadaşlık isteği gönderdi.`, [
        { label: 'Reddet', onClick: () => send({ t: 'friend_respond', userId: m.from.id, accept: false }) },
        { label: 'Kabul et', primary: true, onClick: () => send({ t: 'friend_respond', userId: m.from.id, accept: true }) },
      ]);
      break;
    case 'friend_result': {
      const el = $('#friendResult');
      if (el) { el.textContent = m.text; el.className = m.ok ? 'result-ok' : 'result-bad'; if (m.ok) $('#friendName').value = ''; }
      else toast(m.text);
      break;
    }
    case 'dm_list':
      state.dmList = m.list;
      noteAvatars(m.list);
      if (state.view === 'home') renderHomeSide();
      break;
    case 'dm_history':
      state.messages.set(`d:${m.userId}`, m.messages);
      if (convKey() === `d:${m.userId}`) renderMessages();
      break;
    case 'dm': {
      const msg = m.message;
      const mine = msg.userId === state.user.id;
      const otherId = mine ? msg.toId : msg.userId;
      const otherName = mine ? msg.toName : msg.username;
      state.dmList = [{ id: otherId, username: otherName }, ...state.dmList.filter((d) => d.id !== otherId)];
      const key = `d:${otherId}`;
      if (state.messages.has(key)) state.messages.get(key).push(msg);
      if (convKey() === key) appendMessage(msg);
      else if (!mine) state.dmUnread.add(otherId);
      renderServers();
      if (state.view === 'home') renderHomeSide();
      maybeNotify(msg.username, msg.content, msg.userId, true);
      break;
    }
    case 'server_invite':
      notice(`<b>${esc(m.from.username)}</b> seni <b>${esc(m.server.name)}</b> sunucusuna davet ediyor.`, [
        { label: 'Yoksay' },
        { label: 'Katıl', primary: true, onClick: () => send({ t: 'join_server', invite: m.server.invite }) },
      ]);
      break;
    case 'kicked':
      toast(`${m.name} sunucusundan çıkarıldın.`);
      break;
    case 'role_created':
      if (state.rolesModal) { state.rolesModal.selected = m.roleId; renderRolesModal(true); }
      break;
    case 'voice_joined':
      sfx.play('join');
      for (const p of m.peers) createPeer(p.id, true);
      break;
    case 'voice_peer_left':
      closePeer(m.userId);
      break;
    case 'voice_denied':
      if (state.voice.channelId === m.channelId) leaveVoice(false);
      toast(m.error);
      break;
    case 'voice_kicked':
      if (state.voice.channelId) { leaveVoice(false); toast('Ses kanalından çıkarıldın.'); }
      break;
    case 'signal':
      handleSignal(m.from, m.data);
      break;
    case 'error':
      toast(m.error);
      break;
  }
}

function maybeNotify(title, body, fromId, isDm = false) {
  if (fromId === state.user.id || document.hasFocus() || !('Notification' in window)) return;
  // Windows'un kendi bildirim sesi yerine yumuşak bir ses çal
  try { new Notification(isDm ? `${title} (özel mesaj)` : title, { body: body.slice(0, 120), silent: true }); } catch {}
  sfx.play('message');
}

// ---------- Giriş ekranı ----------
function showAuth() {
  $('#app').classList.add('hidden');
  $('#auth').classList.remove('hidden');
  $('#serverUrl').value = serverUrl();
}
function showAuthError(text) {
  $('#authError').textContent = text || '';
  $('#authSubmit').disabled = false;
}
function setAuthMode(mode) {
  state.authMode = mode;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.mode === mode));
  $('#authSubmit').textContent = mode === 'login' ? 'Giriş yap' : 'Hesap oluştur';
  showAuthError('');
}
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => setAuthMode(t.dataset.mode)));
$('#authForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#serverUrl').value.trim();
  if (v) localStorage.setItem('mekan_server_url', v); else localStorage.removeItem('mekan_server_url');
  showAuthError('');
  $('#authSubmit').disabled = true;
  const payload = { t: state.authMode, username: $('#authUser').value.trim(), password: $('#authPass').value };
  connect(() => send(payload));
});

// ---------- Ana ekran ----------
function showApp() {
  $('#auth').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#authSubmit').disabled = false;
  $('#authPass').value = '';
  $('#meName').textContent = state.user.username;
  renderMeAvatar();
  $('#settingsBtn').innerHTML = ICON.gear;
  $('#screenBtn').innerHTML = ICON.screen;
  $('#callBtn').innerHTML = ICON.phone;
  applyMute();
  applyShortcuts();
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}

function renderMeAvatar() {
  const u = state.user;
  $('#meAvatar').outerHTML = avatarHtml(u.username, u.id).replace('class="avatar', `id="meAvatar" ${userAttrs(u.id, u.username)} title="Profilin" class="avatar clickable-av`);
}
// Bir profil fotoğrafı değişince görünen her şeyi yeniden çiz
function refreshAvatars() {
  if (!state.user) return;
  renderMeAvatar();
  renderAll();
  if (convKey()) renderMessages(true);
  const card = document.querySelector('.profile-card');
  if (card) { const p = profileCache.get(Number(card.dataset.pid)); if (p) fillProfileCard({ ...p, av: avatars.get(p.id) || 0 }); }
  const prev = $('#avatarPreview');
  if (prev) prev.outerHTML = avatarHtml(state.user.username, state.user.id).replace('class="avatar', 'id="avatarPreview" class="avatar big');
  const rm = $('#avatarRemove');
  if (rm) rm.classList.toggle('hidden', !avatars.get(state.user.id));
}

function renderAll() {
  renderServers();
  const home = state.view === 'home';
  $('#app').classList.toggle('home', home);
  $('#serverSide').classList.toggle('hidden', home);
  $('#homeSide').classList.toggle('hidden', !home);
  if (home) {
    renderHomeSide();
    const friends = state.homeSel === 'friends';
    $('#friendsView').classList.toggle('hidden', !friends);
    $('#chatView').classList.toggle('hidden', friends);
    if (friends) renderFriends(); else renderChatHeader();
  } else {
    $('#friendsView').classList.add('hidden');
    $('#chatView').classList.remove('hidden');
    renderChannels();
    renderMembers();
    renderChatHeader();
  }
  renderVoicePanel();
  renderCall();
  // Bir yayın izleniyorsa sohbetin yerine izleme ekranı görünür
  const stage = state.voice.stage != null;
  $('#stageView').classList.toggle('hidden', !stage);
  if (stage) { $('#chatView').classList.add('hidden'); $('#friendsView').classList.add('hidden'); }
}

function goHome(sel = state.homeSel) {
  closeStage();
  state.view = 'home';
  state.homeSel = sel;
  if (typeof sel === 'number') {
    state.dmUnread.delete(sel);
    const key = `d:${sel}`;
    if (state.messages.has(key)) { renderAll(); renderMessages(); }
    else { renderAll(); $('#messages').innerHTML = '<div class="empty">Yükleniyor…</div>'; send({ t: 'open_dm', userId: sel }); }
    $('#msgInput').focus();
  } else renderAll();
}

function openDm(userId, username) {
  if (!state.dmList.some((d) => d.id === userId)) state.dmList.unshift({ id: userId, username });
  goHome(userId);
}

function selectServer(id, keepChannel = false) {
  const s = state.servers.find((x) => x.id === id) || state.servers[0];
  if (!s) return;
  closeStage();
  state.view = 'server';
  state.serverId = s.id;
  localStorage.setItem('mekan_server_id', s.id);
  const textChannels = s.channels.filter((c) => c.type === 'text');
  const stillHere = keepChannel && textChannels.some((c) => c.id === state.channelId);
  if (!stillHere && textChannels[0]) { openChannel(textChannels[0].id); return; }
  if (!textChannels.length) state.channelId = null;
  renderAll();
  if (!textChannels.length) $('#messages').innerHTML = '<div class="empty">Bu sunucuda görebileceğin bir yazı kanalı yok.</div>';
  if (stillHere) {
    if (state.messages.has(convKey())) renderMessages();
    send({ t: 'open_channel', channelId: state.channelId }); // yeniden bağlanınca kaçanları al
  }
}

function fixChannelSelection() {
  const s = currentServer();
  if (s && !s.channels.some((c) => c.id === state.channelId && c.type === 'text')) {
    const first = s.channels.find((c) => c.type === 'text');
    if (first) openChannel(first.id);
    else if (state.channelId) {
      state.channelId = null;
      renderAll();
      $('#messages').innerHTML = '<div class="empty">Bu sunucuda görebileceğin bir yazı kanalı yok.</div>';
    }
  }
}

function openChannel(id) {
  closeStage();
  state.view = 'server';
  state.channelId = id;
  state.unread.delete(id);
  renderAll();
  if (state.messages.has(`c:${id}`)) renderMessages();
  else $('#messages').innerHTML = '<div class="empty">Yükleniyor…</div>';
  send({ t: 'open_channel', channelId: id });
  $('#msgInput').focus();
}

function renderServers() {
  const pending = state.friends.filter((f) => f.status === 'incoming').length + state.dmUnread.size;
  // Üst çubuk: önce arkadaşlar, sonra her sunucu ("mekan") için bir sekme, en sonda yeni mekan / davetle katıl
  const home = `<button class="stab home-btn ${state.view === 'home' ? 'active' : ''}" id="homeBtn" title="Arkadaşlar ve özel mesajlar">
      ${ICON.home}<span>Arkadaşlar</span>${pending ? `<span class="dot">${pending}</span>` : ''}</button><span class="stab-sep"></span>`;
  const list = state.servers.map((s) => {
    const initials = s.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toLocaleUpperCase('tr-TR');
    const active = state.view === 'server' && s.id === state.serverId;
    return `<button class="stab ${active ? 'active' : ''}" data-sid="${s.id}" title="${esc(s.name)}">
      <span class="stab-mark" style="background:${colorFor(s.name)}">${esc(initials)}</span><span class="stab-name">${esc(s.name)}</span></button>`;
  }).join('');
  $('#serverList').innerHTML = home + list +
    '<button class="stab action" id="createServerBtn" title="Kendi mekanını (sunucunu) aç">+ Mekan aç</button>' +
    '<button class="stab action" id="joinServerBtn" title="Davet koduyla katıl">Davetle katıl</button>';
}

function voiceIcons(u) {
  let h = u.screen ? `<span class="live-tag" data-watch="${u.id}" title="Yayını izle">CANLI</span>` : '';
  if (localMutes.has(u.id) && u.id !== state.user.id) h += `<span title="Senin için sessizde">${ICON.volOff}</span>`;
  if (u.serverMuted) h += `<span class="red" title="Sunucuda susturuldu">${ICON.micOff}</span>`;
  else if (u.suppressed) h += `<span class="red" title="Bu kanalda konuşma izni yok">${ICON.micOff}</span>`;
  else if (u.muted) h += `<span title="Mikrofonu kapalı">${ICON.micOff}</span>`;
  if (u.deafened) h += `<span title="Sesi kapalı">${ICON.headOff}</span>`;
  return h;
}

function renderChannels() {
  const s = currentServer();
  if (!s) return;
  $('#serverName').textContent = s.name;
  const canManage = has(s, PERM.MANAGE_CHANNELS);
  document.querySelectorAll('.group-title .add').forEach((b) => b.classList.toggle('hidden', !canManage));

  $('#textChannels').innerHTML = s.channels.filter((c) => c.type === 'text').map((c) =>
    `<li class="channel ${c.id === state.channelId ? 'active' : ''} ${state.unread.has(c.id) ? 'unread' : ''}" data-text="${c.id}">
       <span class="ico">#</span><span class="cname">${esc(c.name)}</span>${c.private ? `<span class="lock" title="Özel kanal">${ICON.lock}</span>` : ''}</li>`).join('');

  $('#voiceChannels').innerHTML = s.channels.filter((c) => c.type === 'voice').map((c) => {
    const users = (c.voiceUsers || []).map((u) =>
      `<div class="voice-user" ${userAttrs(u.id, u.username)}>${avatarHtml(u.username, u.id)}
         <span class="vname" style="color:${nameColor(u.id)}">${esc(u.username)}</span><span class="vicons">${voiceIcons(u)}</span></div>`).join('');
    const locked = !(c.perms & CH.CONNECT);
    const here = c.id === state.voice.channelId;
    const count = (c.voiceUsers || []).length;
    // Her ses kanalı bir "masa" kartıdır: başlığa tıklayınca otururuz, içinde oturanlar görünür
    return `<li class="table-card ${here ? 'here' : ''} ${locked ? 'locked' : ''}">
              <div class="channel table-head ${here ? 'active' : ''} ${locked ? 'locked' : ''}" data-voice="${c.id}" title="${locked ? 'Bu masaya oturma iznin yok' : 'Masaya otur'}">
                <span class="ico">☕</span><span class="cname">${esc(c.name)}</span>${c.private || locked ? `<span class="lock">${ICON.lock}</span>` : ''}${count ? `<span class="seat-count">${count}</span>` : ''}</div>
              <div class="voice-users">${users || (locked ? '' : `<div class="empty-seat" data-voice="${c.id}">Boş masa · otur</div>`)}</div></li>`;
  }).join('');
  renderVoicePanel();
}

function renderVoicePanel() {
  const v = state.voice;
  const ch = v.channelId && voiceChannelById(v.channelId);
  const call = v.call && v.call.status !== 'incoming' ? v.call : null;
  $('#voicePanel').classList.toggle('hidden', !ch && !call);
  if (call) {
    $('#voiceTitle').textContent = call.status === 'active' ? 'Sesli aramada' : 'Aranıyor…';
    $('#voiceChannelName').textContent = `@${call.username}`;
    $('#leaveVoice').title = call.status === 'active' ? 'Aramayı bitir' : 'Aramayı iptal et';
  } else if (ch) {
    $('#voiceTitle').textContent = 'Masadasın';
    $('#voiceChannelName').textContent = `${ch.channel.name} / ${ch.server.name}`;
    $('#leaveVoice').title = 'Sesten ayrıl';
  }
  const btn = $('#screenBtn');
  btn.classList.toggle('hidden', !inVoice());
  btn.classList.toggle('on', !!v.screen);
  btn.title = v.screen ? 'Ekran paylaşımını durdur' : 'Ekranını paylaş';
}
$('#voiceChannelName').addEventListener('click', () => {
  const v = state.voice;
  if (v.call) openDm(v.call.userId, v.call.username);
  else if (v.channelId) { const ch = voiceChannelById(v.channelId); if (ch) selectServer(ch.server.id, ch.server.id === state.serverId); }
});

function renderMembers() {
  const s = currentServer();
  if (!s) return;
  const row = (m, cls) => {
    const r = topRole(s, m.id);
    const crown = m.id === s.ownerId ? ' <span title="Sunucu sahibi">👑</span>' : '';
    return `<div class="member ${cls}" ${userAttrs(m.id, m.username)}>${avatarHtml(m.username, m.id)}
      <span class="member-name" style="color:${r ? r.color : ''}">${esc(m.username)}</span>${crown}</div>`;
  };
  const online = s.members.filter((m) => m.online);
  const offline = s.members.filter((m) => !m.online);
  let html = '';
  const placed = new Set();
  for (const r of s.roles) {
    const group = online.filter((m) => !placed.has(m.id) && topRole(s, m.id) && topRole(s, m.id).id === r.id);
    if (!group.length) continue;
    group.forEach((m) => placed.add(m.id));
    html += `<div class="group-title">${esc(r.name)} — ${group.length}</div>` + group.map((m) => row(m, 'on')).join('');
  }
  const rest = online.filter((m) => !placed.has(m.id));
  if (rest.length) html += `<div class="group-title">Burada — ${rest.length}</div>` + rest.map((m) => row(m, 'on')).join('');
  if (offline.length) html += `<div class="group-title">Uzakta — ${offline.length}</div>` + offline.map((m) => row(m, 'off')).join('');
  $('#memberList').innerHTML = html;
}

function renderHomeSide() {
  const pending = state.friends.filter((f) => f.status === 'incoming').length;
  $('#friendsNav').classList.toggle('active', state.homeSel === 'friends');
  $('#pendingBadge').textContent = pending;
  $('#pendingBadge').classList.toggle('hidden', !pending);
  $('#dmList').innerHTML = state.dmList.map((d) =>
    `<li class="channel ${state.homeSel === d.id ? 'active' : ''} ${state.dmUnread.has(d.id) ? 'unread' : ''}" data-dm="${d.id}" ${userAttrs(d.id, d.username)}>
       ${avatarHtml(d.username, d.id)}<span>${esc(d.username)}</span></li>`).join('') ||
    '<li class="muted-text" style="padding:6px 8px">Henüz özel mesaj yok.</li>';
}

function renderFriends() {
  document.querySelectorAll('.ftab').forEach((t) => t.classList.toggle('active', t.dataset.ftab === state.friendsTab));
  const body = $('#friendsBody');
  if (state.friendsTab === 'add') {
    body.innerHTML = `<h3 style="margin:0 0 4px">Arkadaş ekle</h3>
      <p class="muted-text">Kullanıcı adını yazarak arkadaşlık isteği gönderebilirsin.</p>
      <form id="addFriendForm" class="add-box"><input id="friendName" placeholder="Kullanıcı adı" maxlength="20" autocomplete="off" />
      <button class="btn primary" type="submit">İstek gönder</button></form><p id="friendResult"></p>`;
    $('#addFriendForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#friendName').value.trim();
      if (name) send({ t: 'friend_request', username: name });
    });
    $('#friendName').focus();
    return;
  }
  let list = state.friends;
  if (state.friendsTab === 'online') list = list.filter((f) => f.status === 'accepted' && f.online);
  if (state.friendsTab === 'all') list = list.filter((f) => f.status === 'accepted');
  if (state.friendsTab === 'pending') list = list.filter((f) => f.status !== 'accepted');
  const titles = { online: 'Çevrim içi', all: 'Tüm arkadaşlar', pending: 'Bekleyen' };
  const statusText = (f) => f.status === 'incoming' ? 'Gelen arkadaşlık isteği' : f.status === 'outgoing' ? 'Giden arkadaşlık isteği' : (f.online ? 'Çevrim içi' : 'Çevrim dışı');
  const buttons = (f) => {
    if (f.status === 'incoming') return `<button class="round-btn" data-fact="accept" data-fid="${f.id}" title="Kabul et">✓</button><button class="round-btn no" data-fact="decline" data-fid="${f.id}" title="Reddet">✕</button>`;
    if (f.status === 'outgoing') return `<button class="round-btn no" data-fact="cancel" data-fid="${f.id}" title="İptal et">✕</button>`;
    return `<button class="round-btn" data-fact="dm" data-fid="${f.id}" data-fname="${esc(f.username)}" title="Mesaj gönder">✉</button>` +
      (f.online ? `<button class="round-btn" data-fact="call" data-fid="${f.id}" data-fname="${esc(f.username)}" title="Sesli ara">${ICON.phone}</button>` : '') +
      `<button class="round-btn no" data-fact="remove" data-fid="${f.id}" title="Arkadaşlıktan çıkar">✕</button>`;
  };
  body.innerHTML = `<div class="group-title" style="padding-left:8px">${titles[state.friendsTab]} — ${list.length}</div>` +
    (list.length ? list.map((f) => `<div class="friend-row" ${userAttrs(f.id, f.username)}>${avatarHtml(f.username, f.id)}
        <div class="fname"><strong>${esc(f.username)}</strong><span class="muted-text">${statusText(f)}</span></div>${buttons(f)}</div>`).join('')
      : `<p class="empty">${state.friendsTab === 'pending' ? 'Bekleyen istek yok.' : 'Burada kimse yok. "Arkadaş ekle" ile başla!'}</p>`);
}

function renderChatHeader() {
  if (state.view === 'server') {
    const s = currentServer();
    const ch = s && s.channels.find((c) => c.id === state.channelId);
    $('#chatIcon').textContent = '#';
    $('#channelTitle').textContent = ch ? ch.name : '';
    const canSend = !!ch && !!(ch.perms & CH.SEND);
    $('#msgInput').disabled = !canSend;
    $('#msgInput').placeholder = !ch ? '' : canSend ? `#${ch.name} kanalına mesaj gönder` : 'Bu kanala mesaj gönderme iznin yok.';
    $('#callBtn').classList.add('hidden');
  } else if (typeof state.homeSel === 'number') {
    const d = state.dmList.find((x) => x.id === state.homeSel);
    const name = d ? d.username : '';
    $('#msgInput').disabled = false;
    $('#chatIcon').textContent = '@';
    $('#channelTitle').textContent = name;
    $('#msgInput').placeholder = `@${name} kişisine mesaj gönder`;
    const c = state.voice.call;
    $('#callBtn').classList.toggle('hidden', !isFriend(state.homeSel) || !!(c && c.userId === state.homeSel));
  }
}
$('#callBtn').addEventListener('click', () => {
  const d = state.dmList.find((x) => x.id === state.homeSel);
  if (d) startCall(d.id, d.username);
});

// Bu mesajı düzenleyebilir / silebilir miyim?
function canEditMsg(msg) {
  return !!state.user && msg.userId === state.user.id;
}
function canDeleteMsg(msg) {
  if (canEditMsg(msg)) return true;
  return state.view === 'server' && has(currentServer(), PERM.MANAGE_MESSAGES);
}
function msgActionsHtml(msg) {
  let h = '';
  if (canEditMsg(msg)) h += `<button type="button" data-medit="${msg.id}" title="Düzenle">✎</button>`;
  if (canDeleteMsg(msg)) h += `<button type="button" class="del" data-mdel="${msg.id}" title="Sil (Shift ile tıklarsan sormadan siler)">🗑</button>`;
  return h ? `<div class="msg-actions">${h}</div>` : '';
}
function msgTextHtml(msg) {
  const edited = msg.edited ? ` <span class="edited" title="${esc(timeStr(msg.edited))}">(düzenlendi)</span>` : '';
  return `<div class="msg-text">${linkify(msg.content)}${edited}</div>`;
}
function messageHtml(msg, prev) {
  const grouped = prev && prev.userId === msg.userId && msg.ts - prev.ts < 5 * 60 * 1000;
  // Benim mesajlarım sağda, avatarsız, kehribar baloncukta
  if (state.user && msg.userId === state.user.id) {
    return `<div class="msg mine ${grouped ? '' : 'first'}" data-mid="${msg.id}"><div class="msg-body">
      ${grouped ? '' : `<div class="msg-meta"><time>${timeStr(msg.ts)}</time></div>`}${msgTextHtml(msg)}</div>${msgActionsHtml(msg)}</div>`;
  }
  if (grouped) {
    return `<div class="msg" data-mid="${msg.id}"><div class="spacer"></div><div class="msg-body">${msgTextHtml(msg)}</div>${msgActionsHtml(msg)}</div>`;
  }
  return `<div class="msg first" data-mid="${msg.id}"><div ${userAttrs(msg.userId, msg.username)}>${avatarHtml(msg.username, msg.userId)}</div>
    <div class="msg-body"><div class="msg-meta"><strong ${userAttrs(msg.userId, msg.username)} style="color:${nameColor(msg.userId)}">${esc(msg.username)}</strong><time>${timeStr(msg.ts)}</time></div>
    ${msgTextHtml(msg)}</div>${msgActionsHtml(msg)}</div>`;
}
function renderMessages(keepScroll = false) {
  const list = state.messages.get(convKey()) || [];
  const box = $('#messages');
  const fromBottom = box.scrollHeight - box.scrollTop;
  box.innerHTML = list.length
    ? list.map((m, i) => messageHtml(m, list[i - 1])).join('')
    : `<div class="empty">${state.view === 'home' ? 'Sohbetin başlangıcı. Bir selam ver! 👋' : 'Burası çok sessiz. İlk mesajı sen yaz!'}</div>`;
  box.scrollTop = keepScroll ? box.scrollHeight - fromBottom : box.scrollHeight;
  restoreEditor();
}
function appendMessage(msg) {
  const list = state.messages.get(convKey()) || [msg];
  const box = $('#messages');
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  const empty = box.querySelector('.empty');
  if (empty) empty.remove();
  box.insertAdjacentHTML('beforeend', messageHtml(msg, list[list.length - 2]));
  const editingHere = state.editing && state.editing.key === convKey();
  if (atBottom || (msg.userId === state.user.id && !editingHere)) box.scrollTop = box.scrollHeight;
}

// ---------- Mesaj düzenleme ve silme ----------
// state.editing: { key, id, value } — düzenlenen mesaj; liste yeniden çizilse de düzenleyici korunur
function findMsg(id, key = convKey()) {
  return (state.messages.get(key) || []).find((x) => x.id === id) || null;
}
function startEdit(id) {
  const msg = findMsg(id);
  if (!msg || !canEditMsg(msg)) return;
  if (state.editing) cancelEdit(false);
  state.editing = { key: convKey(), id, value: msg.content };
  restoreEditor(true);
}
function restoreEditor(focus = false) {
  const ed = state.editing;
  if (!ed || ed.key !== convKey()) return;
  const el = document.querySelector(`.msg[data-mid="${ed.id}"]`);
  if (!el) { state.editing = null; return; }
  el.classList.add('editing');
  const text = el.querySelector('.msg-text');
  text.outerHTML = `<div class="msg-edit"><textarea maxlength="2000" rows="1"></textarea>
    <small>Esc ile <a href="#" data-ecancel>vazgeç</a> · Enter ile <a href="#" data-esave>kaydet</a></small></div>`;
  const ta = el.querySelector('.msg-edit textarea');
  ta.value = ed.value;
  const fit = () => { ta.style.height = 'auto'; ta.style.height = `${ta.scrollHeight}px`; };
  fit();
  ta.addEventListener('input', () => { ed.value = ta.value; fit(); });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelEdit(); }
    else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit(); }
  });
  if (focus) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
}
function cancelEdit(rerender = true) {
  if (!state.editing) return;
  state.editing = null;
  if (rerender) { renderMessages(true); $('#msgInput').focus(); }
}
function saveEdit() {
  const ed = state.editing;
  if (!ed) return;
  const msg = findMsg(ed.id, ed.key);
  const content = ed.value.trim();
  if (!msg) return cancelEdit();
  if (!content) { cancelEdit(); askDeleteMsg(msg.id); return; }
  if (content !== msg.content) send({ t: 'edit_message', id: msg.id, content, dm: ed.key.startsWith('d:') });
  cancelEdit();
}
function askDeleteMsg(id, skipConfirm = false) {
  const msg = findMsg(id);
  if (!msg || !canDeleteMsg(msg)) return;
  const dm = convKey().startsWith('d:');
  const go = () => send({ t: 'delete_message', id, dm });
  if (skipConfirm) return go();
  const preview = msg.content.length > 160 ? `${msg.content.slice(0, 160)}…` : msg.content;
  confirmModal('Mesajı sil', `Bu mesajı silmek istediğine emin misin? Bu işlem geri alınamaz.<span class="quote">${esc(preview)}</span>`, 'Sil', go);
}
function onMessageChange(m) {
  let key;
  if (m.dm) {
    const other = m.pair[0] === state.user.id ? m.pair[1] : m.pair[0];
    key = `d:${other}`;
  } else key = `c:${m.channelId}`;
  const list = state.messages.get(key);
  if (!list) return;
  if (m.t === 'message_update') {
    const msg = list.find((x) => x.id === m.message.id);
    if (!msg) return;
    msg.content = m.message.content;
    msg.edited = m.message.edited;
  } else {
    const i = list.findIndex((x) => x.id === m.id);
    if (i < 0) return;
    list.splice(i, 1);
    if (state.editing && state.editing.key === key && state.editing.id === m.id) state.editing = null;
  }
  if (convKey() === key) renderMessages(true);
}
$('#messages').addEventListener('click', (e) => {
  const ed = e.target.closest('[data-medit]');
  const del = e.target.closest('[data-mdel]');
  if (ed) startEdit(Number(ed.dataset.medit));
  else if (del) askDeleteMsg(Number(del.dataset.mdel), e.shiftKey);
  else if (e.target.closest('[data-ecancel]')) { e.preventDefault(); cancelEdit(); }
  else if (e.target.closest('[data-esave]')) { e.preventDefault(); saveEdit(); }
});
// Boş mesaj kutusunda Yukarı ok: son mesajını düzenle
$('#msgInput').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowUp' || e.target.value) return;
  const list = state.messages.get(convKey()) || [];
  const mine = [...list].reverse().find((x) => x.userId === state.user.id);
  if (mine) { e.preventDefault(); startEdit(mine.id); }
});
function messageMenuItems(id) {
  const msg = findMsg(id);
  if (!msg) return [];
  const items = [];
  if (canEditMsg(msg)) items.push({ label: 'Mesajı düzenle', onClick: () => startEdit(id) });
  items.push({
    label: 'Metni kopyala',
    onClick: async () => { try { await navigator.clipboard.writeText(msg.content); toast('Kopyalandı.'); } catch { toast('Kopyalanamadı.'); } },
  });
  if (canDeleteMsg(msg)) items.push({ sep: true }, { label: 'Mesajı sil', danger: true, onClick: () => askDeleteMsg(id) });
  return items;
}

// ---------- Tıklamalar ----------
document.addEventListener('click', (e) => {
  if (!e.target.closest('.ctx')) closeMenu();
  if (e.target.closest('.ctx')) return; // menü ya da profil kartının içindeki tıklamalar kendi işleyicilerinde
  const t = e.target.closest('[data-watch],[data-callact],[data-sid],[data-text],[data-voice],[data-add],[data-dm],[data-ftab],[data-fact],#createServerBtn,#joinServerBtn,#homeBtn,#friendsNav,#serverHead,[data-user]');
  if (!t) return;
  if (t.dataset.user && !t.dataset.dm) { e.stopPropagation(); openProfileCard(Number(t.dataset.user), t.dataset.name, t); return; }
  if (t.dataset.watch) watchScreen(Number(t.dataset.watch));
  else if (t.dataset.callact) callAction(t.dataset.callact);
  else if (t.dataset.sid) selectServer(Number(t.dataset.sid), Number(t.dataset.sid) === state.serverId);
  else if (t.dataset.text) openChannel(Number(t.dataset.text));
  else if (t.dataset.voice) joinVoice(Number(t.dataset.voice));
  else if (t.dataset.add) createChannelModal(t.dataset.add);
  else if (t.dataset.dm) goHome(Number(t.dataset.dm));
  else if (t.dataset.ftab) { state.friendsTab = t.dataset.ftab; renderFriends(); }
  else if (t.dataset.fact) {
    const id = Number(t.dataset.fid);
    const act = t.dataset.fact;
    if (act === 'accept') send({ t: 'friend_respond', userId: id, accept: true });
    if (act === 'decline') send({ t: 'friend_respond', userId: id, accept: false });
    if (act === 'cancel' || act === 'remove') send({ t: 'friend_remove', userId: id });
    if (act === 'dm') openDm(id, t.dataset.fname);
    if (act === 'call') startCall(id, t.dataset.fname);
  } else if (t.id === 'homeBtn') goHome();
  else if (t.id === 'friendsNav') goHome('friends');
  else if (t.id === 'serverHead') {
    e.stopPropagation();
    const r = t.getBoundingClientRect();
    openMenu(r.left + 8, r.bottom + 4, serverMenuItems(), { width: r.width - 16 });
  } else if (t.id === 'createServerBtn') {
    promptModal('Sunucu oluştur', 'Kendi sunucunu kur, sonra arkadaşlarını davet et.', 'Benim Sunucum', (name) => send({ t: 'create_server', name }));
  } else if (t.id === 'joinServerBtn') {
    promptModal('Sunucuya katıl', 'Arkadaşının verdiği davet kodunu yaz.', 'ör. 3fa9c21b', (invite) => send({ t: 'join_server', invite }));
  }
});

// Sağ tık
document.addEventListener('contextmenu', (e) => {
  if (!state.user || e.target.closest('input, textarea')) return;
  const u = e.target.closest('[data-user]');
  const ch = e.target.closest('[data-text],[data-voice]');
  const msgEl = e.target.closest('.msg[data-mid]');
  if (u) { e.preventDefault(); openMenu(e.clientX, e.clientY, userMenuItems(Number(u.dataset.user), u.dataset.name)); }
  else if (msgEl) { e.preventDefault(); const items = messageMenuItems(Number(msgEl.dataset.mid)); if (items.length) openMenu(e.clientX, e.clientY, items); }
  else if (ch) { e.preventDefault(); const items = channelMenuItems(Number(ch.dataset.text || ch.dataset.voice)); if (items.length) openMenu(e.clientX, e.clientY, items); }
  else if (e.target.closest('#serverHead')) { e.preventDefault(); openMenu(e.clientX, e.clientY, serverMenuItems()); }
  else e.preventDefault();
});

$('#msgForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('#msgInput');
  const content = input.value.trim();
  if (!content) return;
  if (state.view === 'server' && state.channelId) send({ t: 'send_message', channelId: state.channelId, content });
  else if (state.view === 'home' && typeof state.homeSel === 'number') send({ t: 'send_dm', userId: state.homeSel, content });
  else return;
  input.value = '';
});

function logout() {
  if (state.voice.channelId || state.voice.call) leaveVoice();
  send({ t: 'logout' });
  localStorage.removeItem('mekan_token');
  Object.assign(state, { token: null, user: null, servers: [], channelId: null, messages: new Map(), friends: [], dmList: [], view: 'server', editing: null });
  avatars.clear();
  if (state.ws) { state.ws.onclose = null; state.ws.close(); }
  closeModal();
  showAuth();
}

// ---------- Sağ tık menüsü ----------
function closeMenu() {
  document.querySelectorAll('.ctx').forEach((el) => el.remove());
}
function buildMenu(items, cls = 'ctx') {
  const el = document.createElement('div');
  el.className = cls;
  for (const it of items) {
    if (it.head) {
      const h = document.createElement('div');
      h.className = 'ctx-head';
      h.textContent = it.head;
      el.appendChild(h);
    } else if (it.sep) {
      el.insertAdjacentHTML('beforeend', '<div class="ctx-sep"></div>');
    } else if (it.slider) {
      const w = document.createElement('div');
      w.className = 'ctx-slider';
      w.innerHTML = `<label><span>${esc(it.label)}</span><span class="val">${it.value}%</span></label><input type="range" min="${it.min}" max="${it.max}" value="${it.value}" />`;
      const range = w.querySelector('input');
      range.addEventListener('input', () => { w.querySelector('.val').textContent = `${range.value}%`; it.onInput(Number(range.value)); });
      w.addEventListener('click', (e) => e.stopPropagation());
      el.appendChild(w);
    } else {
      const row = document.createElement('div');
      row.className = `ctx-item ${it.danger ? 'danger' : ''} ${it.disabled ? 'disabled' : ''}`;
      const label = document.createElement('span');
      label.className = 'row-gap';
      label.innerHTML = (it.color ? `<span class="role-dot" style="background:${it.color}"></span>` : '') + esc(it.label);
      row.appendChild(label);
      if (it.check) {
        const box = document.createElement('span');
        box.className = `ctx-check ${it.checked ? 'on' : ''}`;
        box.textContent = it.checked ? '✓' : '';
        row.appendChild(box);
        row.addEventListener('click', (e) => {
          e.stopPropagation();
          const on = !box.classList.contains('on');
          box.classList.toggle('on', on);
          box.textContent = on ? '✓' : '';
          it.onClick(on);
        });
      } else if (it.sub) {
        row.insertAdjacentHTML('beforeend', '<span>›</span>');
        row.appendChild(buildMenu(it.sub, 'ctx sub'));
        row.addEventListener('click', (e) => e.stopPropagation());
      } else {
        row.addEventListener('click', (e) => { e.stopPropagation(); closeMenu(); if (it.onClick) it.onClick(); });
      }
      el.appendChild(row);
    }
  }
  return el;
}
function openMenu(x, y, items, opts = {}) {
  closeMenu();
  const el = buildMenu(items);
  if (opts.width) el.style.width = `${opts.width}px`;
  document.body.appendChild(el);
  const r = el.getBoundingClientRect();
  const left = Math.max(8, Math.min(x, innerWidth - r.width - 8));
  const top = Math.max(8, Math.min(y, innerHeight - r.height - 8));
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  if (left + r.width * 2 + 16 > innerWidth) el.classList.add('flip');
}

function userMenuItems(uid, name) {
  const isMe = uid === state.user.id;
  const items = [{ head: name }];
  if (!isMe) {
    const ve = voiceEntry(uid);
    if (ve && ve.screen && inVoice()) items.push({ label: 'Yayını izle', onClick: () => watchScreen(uid) });
    if (ve) {
      items.push({ slider: true, label: 'Kullanıcı ses seviyesi', value: volumes[uid] ?? 100, min: 0, max: 200, onInput: (v) => setVolume(uid, v) });
      items.push({ check: true, label: 'Sessize al (yalnızca sende)', checked: localMutes.has(uid), onClick: (on) => setLocalMute(uid, on) });
      items.push({ sep: true });
    }
    items.push({ label: 'Mesaj gönder', onClick: () => openDm(uid, name) });
    if (isFriend(uid) && !(state.voice.call && state.voice.call.userId === uid)) items.push({ label: 'Sesli ara', onClick: () => startCall(uid, name) });
    const f = state.friends.find((x) => x.id === uid);
    if (!f) items.push({ label: 'Arkadaş ekle', onClick: () => send({ t: 'friend_request', userId: uid }) });
    else if (f.status === 'incoming') items.push({ label: 'Arkadaşlık isteğini kabul et', onClick: () => send({ t: 'friend_respond', userId: uid, accept: true }) });
    else if (f.status === 'outgoing') items.push({ label: 'Arkadaşlık isteğini geri çek', onClick: () => send({ t: 'friend_remove', userId: uid }) });
    else items.push({ label: 'Arkadaşlıktan çıkar', danger: true, onClick: () => send({ t: 'friend_remove', userId: uid }) });
    const invitable = state.servers.filter((s) => !s.isPublic && !s.members.some((m) => m.id === uid));
    items.push({
      label: 'Sunucuya davet et',
      sub: invitable.length
        ? invitable.map((s) => ({ label: s.name, onClick: () => send({ t: 'invite_user', serverId: s.id, userId: uid }) }))
        : [{ label: 'Davet edebileceğin sunucu yok', disabled: true }],
    });
  }
  const s = currentServer();
  if (state.view === 'server' && s && s.members.some((m) => m.id === uid)) {
    const mgmt = [];
    const member = s.members.find((m) => m.id === uid);
    if (has(s, PERM.MANAGE_ROLES) && !s.isPublic) {
      mgmt.push({
        label: 'Roller',
        sub: s.roles.length
          ? s.roles.map((r) => ({ check: true, label: r.name, color: r.color, checked: member.roleIds.includes(r.id), onClick: (on) => send({ t: 'set_member_role', roleId: r.id, userId: uid, on }) }))
          : [{ label: 'Henüz rol yok. Sunucu menüsü → Roller', disabled: true }],
      });
    }
    if (!isMe && uid !== s.ownerId) {
      const vu = voiceUserInServer(s, uid);
      if (has(s, PERM.MUTE_MEMBERS) && vu) {
        mgmt.push({ label: vu.serverMuted ? 'Sunucu susturmasını kaldır' : 'Sunucuda sustur', onClick: () => send({ t: 'server_mute', serverId: s.id, userId: uid, muted: !vu.serverMuted }) });
      }
      if (has(s, PERM.KICK) && !s.isPublic) {
        mgmt.push({ label: `${name} kişisini at`, danger: true, onClick: () => confirmModal('Sunucudan at', `<b>${esc(name)}</b> kişisini <b>${esc(s.name)}</b> sunucusundan atmak istediğine emin misin? Davet koduyla yeniden katılabilir.`, 'At', () => send({ t: 'kick', serverId: s.id, userId: uid })) });
      }
    }
    if (mgmt.length) items.push({ sep: true }, ...mgmt);
  }
  if (items.length === 1) items.push({ label: 'Bu sensin 🙂', disabled: true });
  return items;
}

function channelMenuItems(channelId) {
  const s = currentServer();
  const ch = s && s.channels.find((c) => c.id === channelId);
  if (!ch) return [];
  const items = [{ head: ch.type === 'text' ? `# ${ch.name}` : `🔊 ${ch.name}` }];
  if (ch.type === 'voice') items.push({ label: state.voice.channelId === ch.id ? 'Sesten ayrıl' : 'Kanala katıl', onClick: () => (state.voice.channelId === ch.id ? leaveVoice() : joinVoice(ch.id)) });
  if (has(s, PERM.MANAGE_CHANNELS)) {
    items.push({ label: 'Kanal izinleri', onClick: () => openPermModal(ch.id) });
    items.push({ label: 'Kanal oluştur', onClick: () => createChannelModal(ch.type) });
    items.push({ label: 'Kanalı sil', danger: true, onClick: () => confirmModal('Kanalı sil', `<b>${esc(ch.name)}</b> kanalı ve içindeki tüm mesajlar silinecek. Emin misin?`, 'Sil', () => send({ t: 'delete_channel', channelId: ch.id })) });
  }
  return items.length > 1 ? items : [];
}

function serverMenuItems() {
  const s = currentServer();
  if (!s) return [];
  const items = [{
    label: 'Arkadaşlarını davet et',
    onClick: async () => {
      try { await navigator.clipboard.writeText(s.invite); toast(`Davet kodu kopyalandı: ${s.invite}`); } catch { toast(`Davet kodu: ${s.invite}`); }
    },
  }];
  if (has(s, PERM.MANAGE_CHANNELS)) items.push({ label: 'Kanal oluştur', onClick: () => createChannelModal('text') });
  if (has(s, PERM.MANAGE_ROLES) && !s.isPublic) items.push({ label: 'Roller', onClick: () => openRolesModal(s.id) });
  if (!s.isPublic && s.ownerId !== state.user.id) {
    items.push({ sep: true }, { label: 'Sunucudan ayrıl', danger: true, onClick: () => confirmModal('Sunucudan ayrıl', `<b>${esc(s.name)}</b> sunucusundan ayrılmak istediğine emin misin?`, 'Ayrıl', () => send({ t: 'leave_server', serverId: s.id })) });
  }
  return items;
}

// ---------- Pencereler ----------
let modalSubmit = null;
let modalClose = null;
function openModal({ title, body, ok = 'Tamam', cancel = 'Vazgeç', wide = false, danger = false, onSubmit, onClose }) {
  closeMenu();
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = body;
  $('#modalOk').textContent = ok || '';
  $('#modalOk').classList.toggle('hidden', !ok);
  $('#modalOk').style.background = danger ? 'var(--red)' : '';
  $('#modalOk').style.color = danger ? '#fff' : '';
  $('#modalCancel').textContent = cancel;
  $('#modalForm').classList.toggle('wide', wide);
  modalSubmit = onSubmit || null;
  modalClose = onClose || null;
  $('#modal').classList.remove('hidden');
  const first = $('#modalBody input:not([type=radio]):not([type=checkbox]):not([type=range])');
  if (first) first.focus();
}
function closeModal() {
  if ($('#modal').classList.contains('hidden')) return;
  $('#modal').classList.add('hidden');
  const cb = modalClose;
  modalSubmit = null;
  modalClose = null;
  state.capturing = null;
  if (cb) cb();
}
$('#modalCancel').addEventListener('click', closeModal);
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });
$('#modalForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const result = modalSubmit ? modalSubmit($('#modalForm')) : undefined;
  if (result !== false) closeModal();
});

function promptModal(title, text, placeholder, cb) {
  openModal({
    title,
    body: `<p class="muted-text">${esc(text)}</p><input id="promptInput" placeholder="${esc(placeholder)}" required />`,
    onSubmit: () => { const v = $('#promptInput').value.trim(); if (v) cb(v); },
  });
}
function confirmModal(title, html, ok, cb) {
  openModal({ title, body: `<p>${html}</p>`, ok, danger: true, onSubmit: () => cb() });
}

function createChannelModal(type = 'text') {
  openModal({
    title: 'Kanal oluştur',
    ok: 'Kanal oluştur',
    body: `<span class="field-label">Kanal türü</span>
      <div class="type-pick">
        <label class="type-opt"><span class="big">#</span><span style="flex:1">Metin<small>Mesaj, link ve sohbet</small></span><input type="radio" name="ctype" value="text" ${type === 'text' ? 'checked' : ''}></label>
        <label class="type-opt"><span class="big">🔊</span><span style="flex:1">Ses<small>Sesli sohbet ve takılma</small></span><input type="radio" name="ctype" value="voice" ${type === 'voice' ? 'checked' : ''}></label>
      </div>
      <span class="field-label">Kanal adı</span>
      <input id="channelName" placeholder="${type === 'voice' ? 'Oyun Odası' : 'yeni-kanal'}" maxlength="30" required />`,
    onSubmit: (form) => {
      const t = form.querySelector('input[name=ctype]:checked').value;
      const name = $('#channelName').value.trim();
      if (name) send({ t: 'create_channel', serverId: state.serverId, name, type: t });
    },
  });
  document.querySelectorAll('input[name=ctype]').forEach((r) => r.addEventListener('change', () => {
    $('#channelName').placeholder = r.value === 'voice' ? 'Oyun Odası' : 'yeni-kanal';
  }));
}

// --- Roller penceresi ---
function openRolesModal(serverId) {
  state.rolesModal = { serverId, selected: null };
  openModal({ title: 'Roller', body: '', ok: null, cancel: 'Kapat', wide: true, onClose: () => { state.rolesModal = null; } });
  renderRolesModal(true);
}
function renderRolesModal(full) {
  const rm = state.rolesModal;
  const s = rm && state.servers.find((x) => x.id === rm.serverId);
  if (!s) return closeModal();
  if (rm.selected && !s.roles.some((r) => r.id === rm.selected)) { rm.selected = null; full = true; }
  const listHtml = s.roles.map((r) =>
    `<div class="role-item ${r.id === rm.selected ? 'active' : ''}" data-role="${r.id}"><span class="role-dot" style="background:${r.color}"></span>${esc(r.name)}
       <span class="muted-text" style="margin-left:auto">${s.members.filter((m) => m.roleIds.includes(r.id)).length}</span></div>`).join('') +
    '<button type="button" class="btn sm" id="newRole" style="margin-top:8px">+ Rol oluştur</button>';
  if (!full && $('#rolesList')) { $('#rolesList').innerHTML = listHtml; return; }
  const role = s.roles.find((r) => r.id === rm.selected);
  const myPerms = permsIn(s);
  const editor = role
    ? `<span class="field-label" style="margin-top:0">Rol adı</span>
       <div class="row-gap"><input id="roleName" value="${esc(role.name)}" maxlength="30" /><input id="roleColor" type="color" value="${role.color}" /></div>
       <span class="field-label">Yetkiler</span>
       ${PERM_INFO.map(([bit, title, desc]) => `<label class="perm-row"><span>${title}<small>${desc}</small></span>
          <input type="checkbox" data-perm="${bit}" ${role.perms & bit ? 'checked' : ''} ${myPerms & bit ? '' : 'disabled'} /></label>`).join('')}
       <div class="row-gap" style="margin-top:14px;justify-content:space-between">
         <button type="button" class="btn sm" id="delRole" style="color:var(--red)">Rolü sil</button>
         <button type="button" class="btn primary sm" id="saveRole">Değişiklikleri kaydet</button>
       </div>
       <p class="hint">Rolü birine vermek için üyeye sağ tıkla → Roller.</p>`
    : '<p class="muted-text">Soldan bir rol seç ya da yeni bir rol oluştur.<br><br>Roller, üyelere renk ve yetki verir (ör. "Moderatör": üyeleri susturabilir ve atabilir). Rolü birine vermek için üyenin üzerine sağ tıkla → Roller.</p>';
  $('#modalBody').innerHTML = `<div class="roles-wrap"><div class="roles-list" id="rolesList">${listHtml}</div><div>${editor}</div></div>`;
}
$('#modalBody').addEventListener('click', (e) => {
  const rm = state.rolesModal;
  if (!rm) return;
  const item = e.target.closest('[data-role]');
  if (item) { rm.selected = Number(item.dataset.role); renderRolesModal(true); return; }
  if (e.target.id === 'newRole') {
    const s = state.servers.find((x) => x.id === rm.serverId);
    send({ t: 'create_role', serverId: rm.serverId, name: 'yeni rol', color: ROLE_COLORS[(s ? s.roles.length : 0) % ROLE_COLORS.length], perms: 0 });
  }
  if (e.target.id === 'saveRole') {
    let perms = 0;
    document.querySelectorAll('[data-perm]').forEach((c) => { if (c.checked) perms |= Number(c.dataset.perm); });
    send({ t: 'update_role', roleId: rm.selected, name: $('#roleName').value, color: $('#roleColor').value, perms });
    toast('Rol kaydedildi.');
  }
  if (e.target.id === 'delRole') {
    send({ t: 'delete_role', roleId: rm.selected });
    rm.selected = null;
  }
});

// --- Kanal izinleri penceresi ---
// Solda @everyone ve roller, sağda seçilen için her iznin üç durumu: yasak (✕) / varsayılan (/) / izin (✓).
// Her tıklama hemen sunucuya gider; sunucunun gönderdiği güncel durumla pencere yeniden çizilir.
function openPermModal(channelId) {
  const found = voiceChannelById(channelId); // kanal türünden bağımsız: sunucularda kanalı bulur
  if (!found) return;
  state.permModal = { serverId: found.server.id, channelId, target: 0 };
  openModal({ title: 'Kanal izinleri', body: '', ok: null, cancel: 'Kapat', wide: true, onClose: () => { state.permModal = null; } });
  renderPermModal();
}
function permTargetOverride(ch, roleId) {
  return (ch.overrides || []).find((o) => o.roleId === roleId) || { roleId, allow: 0, deny: 0 };
}
function renderPermModal() {
  const pm = state.permModal;
  const s = pm && state.servers.find((x) => x.id === pm.serverId);
  const ch = s && s.channels.find((c) => c.id === pm.channelId);
  if (!ch || !ch.overrides) { closeModal(); return; } // kanal silindi ya da yetki gitti
  if (pm.target && !s.roles.some((r) => r.id === pm.target)) pm.target = 0;
  $('#modalTitle').textContent = `Kanal izinleri: ${ch.type === 'text' ? '#' : '🔊 '}${ch.name}`;
  const targets = [{ id: 0, name: '@everyone', color: null }, ...s.roles];
  const list = targets.map((t) => {
    const o = permTargetOverride(ch, t.id);
    const custom = o.allow || o.deny;
    return `<div class="role-item ${t.id === pm.target ? 'active' : ''}" data-ptarget="${t.id}">
      ${t.color ? `<span class="role-dot" style="background:${t.color}"></span>` : '<span class="role-dot everyone"></span>'}${esc(t.name)}
      ${custom ? '<span class="pchanged" title="Bu kanal için özel ayarı var">●</span>' : ''}</div>`;
  }).join('') + (s.roles.length ? '' : '<p class="hint">Rollere ayrı izin vermek için önce sunucu menüsü → Roller ile rol oluştur.</p>');
  const o = permTargetOverride(ch, pm.target);
  const tri = (bit) => {
    const st = o.deny & bit ? 'deny' : o.allow & bit ? 'allow' : 'inherit';
    const b = (val, sym, title) => `<button type="button" class="tri-${val} ${st === val ? 'on' : ''}" data-pset="${val}" data-bit="${bit}" title="${title}">${sym}</button>`;
    return `<div class="tri">${b('deny', '✕', 'Yasakla')}${b('inherit', '/', 'Varsayılan')}${b('allow', '✓', 'İzin ver')}</div>`;
  };
  const everyone = permTargetOverride(ch, 0);
  const isPrivate = !!(everyone.deny & CH.VIEW);
  const targetName = pm.target ? (s.roles.find((r) => r.id === pm.target) || {}).name : '@everyone';
  $('#modalBody').innerHTML = `
    <label class="perm-row private-row"><span>${ICON.lock} Özel kanal<small>Açıkken kanalı yalnızca "Kanalı görüntüle" izni verdiğin roller görür.
      Sunucu sahibi, yöneticiler ve kanalları yönetenler her zaman görür.</small></span>
      <input type="checkbox" id="privToggle" ${isPrivate ? 'checked' : ''} /></label>
    <div class="roles-wrap">
      <div class="roles-list">${list}</div>
      <div>
        <span class="field-label" style="margin-top:0">${esc(targetName)} için izinler</span>
        ${CH_PERM_INFO[ch.type].map(([bit, title, desc]) => `<div class="perm-row"><span>${title}<small>${desc}</small></span>${tri(bit)}</div>`).join('')}
        <p class="hint">${pm.target ? 'Rol ayarı @everyone ayarının önüne geçer. Kişinin rollerinden biri izin veriyorsa izin kazanır.' : '@everyone sunucudaki herkesi kapsar. / işareti: varsayılan (izinli).'}</p>
      </div>
    </div>`;
}
function setOverride(ch, roleId, bit, mode) {
  const o = permTargetOverride(ch, roleId);
  let allow = o.allow & ~bit;
  let deny = o.deny & ~bit;
  if (mode === 'allow') allow |= bit;
  if (mode === 'deny') deny |= bit;
  send({ t: 'set_channel_override', channelId: ch.id, roleId, allow, deny });
}
$('#modalBody').addEventListener('click', (e) => {
  const pm = state.permModal;
  if (!pm) return;
  const s = state.servers.find((x) => x.id === pm.serverId);
  const ch = s && s.channels.find((c) => c.id === pm.channelId);
  if (!ch) return;
  const t = e.target.closest('[data-ptarget]');
  if (t) { pm.target = Number(t.dataset.ptarget); renderPermModal(); return; }
  const b = e.target.closest('[data-pset]');
  if (b) setOverride(ch, pm.target, Number(b.dataset.bit), b.dataset.pset);
});
$('#modalBody').addEventListener('change', (e) => {
  const pm = state.permModal;
  if (!pm || e.target.id !== 'privToggle') return;
  const s = state.servers.find((x) => x.id === pm.serverId);
  const ch = s && s.channels.find((c) => c.id === pm.channelId);
  if (!ch) return;
  setOverride(ch, 0, CH.VIEW, e.target.checked ? 'deny' : 'inherit');
  if (e.target.checked) toast('Kanal artık özel. Görmesini istediğin rolü seç ve "Kanalı görüntüle" iznini ✓ yap.');
});

// --- Profil kartı ---
const profileCache = new Map(); // userId -> son gelen profil
function openProfileCard(uid, name, anchor) {
  closeMenu();
  const el = document.createElement('div');
  el.className = 'ctx profile-card';
  el.dataset.pid = uid;
  document.body.appendChild(el);
  const cached = profileCache.get(uid);
  fillProfileCard(cached ? { ...cached, av: avatars.get(uid) ?? cached.av } : { id: uid, username: name, bio: null, av: avatars.get(uid) || 0 });
  // Tıklanan öğenin yanına yerleştir
  const a = anchor.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  let left = a.right + 10;
  if (left + r.width > innerWidth - 8) left = a.left - r.width - 10;
  el.style.left = `${Math.max(8, left)}px`;
  el.style.top = `${Math.max(8, Math.min(a.top, innerHeight - r.height - 8))}px`;
  send({ t: 'get_profile', userId: uid });
}
function fillProfileCard(p) {
  profileCache.set(p.id, p);
  if (state.user && p.id === state.user.id && p.bio != null) state.user.bio = p.bio;
  const el = document.querySelector(`.profile-card[data-pid="${p.id}"]`);
  if (!el) return;
  const me = state.user && p.id === state.user.id;
  const friend = state.friends.find((f) => f.id === p.id);
  const online = p.online != null ? p.online : !!(friend && friend.online);
  const since = p.createdAt ? new Date(p.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const bio = p.bio == null ? '<span class="muted-text">Yükleniyor…</span>'
    : p.bio ? linkify(p.bio) : `<span class="muted-text">${me ? 'Henüz bir şey yazmadın.' : 'Henüz bir şey yazmamış.'}</span>`;
  let actions = '';
  if (me) actions = '<button type="button" class="btn sm primary" data-pact="edit">Profili düzenle</button>';
  else {
    actions = '<button type="button" class="btn sm" data-pact="dm">Mesaj gönder</button>';
    if (friend && friend.status === 'accepted' && online) actions += '<button type="button" class="btn sm" data-pact="call">Sesli ara</button>';
    if (!friend) actions += '<button type="button" class="btn sm primary" data-pact="friend">Arkadaş ekle</button>';
  }
  el.innerHTML = `<div class="pc-banner" style="background:${colorFor(p.username)}"></div>
    <div class="pc-av">${avatarHtml(p.username, p.id, 'big')}<span class="pc-dot ${online ? 'on' : ''}" title="${online ? 'Çevrim içi' : 'Çevrim dışı'}"></span></div>
    <div class="pc-body">
      <div class="pc-name">${esc(p.username)}</div>
      <div class="muted-text">${online ? 'Çevrim içi' : 'Çevrim dışı'}${since ? ` · ${since} tarihinden beri Mekan'da` : ''}</div>
      <div class="pc-sec">Hakkımda</div>
      <div class="pc-bio">${bio}</div>
      <div class="pc-actions">${actions}</div>
    </div>`;
  el.querySelectorAll('[data-pact]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    closeMenu();
    const act = b.dataset.pact;
    if (act === 'edit') openSettings();
    if (act === 'dm') openDm(p.id, p.username);
    if (act === 'call') startCall(p.id, p.username);
    if (act === 'friend') send({ t: 'friend_request', userId: p.id });
  }));
}

// --- Profil fotoğrafı: seçilen resmi kare kırpıp küçültür (256x256 WEBP) ve sunucuya gönderir ---
async function uploadAvatar(file) {
  if (!file || !file.type.startsWith('image/')) { toast('Lütfen bir resim dosyası seç.'); return; }
  if (file.size > 20 * 1024 * 1024) { toast('Bu resim çok büyük (en fazla 20 MB).'); return; }
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { toast('Bu resim açılamadı.'); return; }
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256);
  bmp.close();
  let data = '';
  for (const quality of [0.88, 0.75, 0.6, 0.45]) {
    data = canvas.toDataURL('image/webp', quality);
    if (data.length * 0.75 < 38 * 1024) break;
  }
  if (!data.startsWith('data:image/webp') || data.length * 0.75 >= 38 * 1024) { toast('Fotoğraf küçültülemedi, başka bir resim dene.'); return; }
  send({ t: 'set_avatar', data });
  toast('Profil fotoğrafın güncellendi.');
}

// --- Ayarlar penceresi ---
const KEY_LABELS = { toggleMute: 'Mikrofonu aç / kapat', toggleDeafen: 'Sesi aç / kapat', ptt: 'Bas-konuş' };
let bioDraft = null; // ayarlarda yazılan ama henüz kaydedilmemiş "Hakkımda" metni
function openSettings() {
  bioDraft = null;
  openModal({ title: 'Ayarlar', body: '', ok: null, cancel: 'Kapat', wide: true });
  renderSettings();
  fillDevices();
  send({ t: 'get_profile', userId: state.user.id }); // güncel "Hakkımda" metnini al
}
function fillBioInput() {
  const ta = $('#bioInput');
  if (!ta) return;
  ta.value = bioDraft ?? state.user.bio ?? '';
  $('#bioCount').textContent = `${ta.value.length}/${BIO_MAX}`;
}
function renderSettings() {
  const kb = (action) => `<div class="kb-row"><span class="lbl">${KEY_LABELS[action]}</span>
      <span class="kbd ${state.capturing === action ? 'listening' : ''}">${state.capturing === action ? 'Bir tuşa bas… (Esc: iptal)' : esc(settings.keys[action] || 'Atanmadı')}</span>
      <button type="button" class="btn sm" data-bind="${action}">Değiştir</button>
      <button type="button" class="btn sm" data-unbind="${action}">Temizle</button></div>`;
  const u = state.user;
  $('#modalBody').innerHTML = `
    <div class="settings-sec"><h3>Profil</h3>
      <div class="profile-edit">
        ${avatarHtml(u.username, u.id).replace('class="avatar', 'id="avatarPreview" class="avatar big')}
        <div class="row-gap" style="flex-wrap:wrap">
          <button type="button" class="btn sm primary" id="avatarPick">Fotoğraf yükle</button>
          <button type="button" class="btn sm ${avatars.get(u.id) ? '' : 'hidden'}" id="avatarRemove">Fotoğrafı kaldır</button>
          <input type="file" id="avatarFile" accept="image/png,image/jpeg,image/webp,image/gif" class="hidden" />
        </div>
      </div>
      <span class="field-label">Hakkımda <span class="muted-text" id="bioCount"></span></span>
      <textarea id="bioInput" maxlength="${BIO_MAX}" rows="3" placeholder="Kendinden biraz bahset…"></textarea>
      <div class="row-gap" style="justify-content:flex-end;margin-top:8px"><button type="button" class="btn sm" id="bioSave">Kaydet</button></div>
    </div>
    <div class="settings-sec"><h3>Ses</h3>
      <span class="field-label" style="margin-top:0">Mikrofon</span><select id="inDev"><option value="">Varsayılan</option></select>
      <span class="field-label">Hoparlör / kulaklık</span><select id="outDev"><option value="">Varsayılan</option></select>
      <span class="field-label">Bildirim ve zil sesleri <span class="muted-text" id="sfxVal">%${settings.sfxVolume ?? 50}</span></span>
      <div class="row-gap"><input type="range" id="sfxVol" min="0" max="100" step="5" value="${settings.sfxVolume ?? 50}" />
</div>
      <div class="row-gap sfx-tests"><span class="muted-text">Dinle:</span>
        <button type="button" class="btn sm" data-sfx="join">Kanala katılma</button>
        <button type="button" class="btn sm" data-sfx="leave">Kanaldan ayrılma</button>
        <button type="button" class="btn sm" data-sfx="ring">Gelen arama</button>
        <button type="button" class="btn sm" data-sfx="ringback">Aranıyor</button>
        <button type="button" class="btn sm" data-sfx="message">Mesaj</button>
        <button type="button" class="btn sm" data-sfx="end">Arama bitti</button></div>
      <span class="field-label">Konuşma modu</span>
      <div class="radio-row">
        <label class="type-opt"><span style="flex:1">Ses etkinliği<small>Konuştuğunda mikrofon açık</small></span><input type="radio" name="imode" value="vad" ${settings.inputMode === 'vad' ? 'checked' : ''}></label>
        <label class="type-opt"><span style="flex:1">Bas-konuş<small>Yalnızca tuşa basılıyken</small></span><input type="radio" name="imode" value="ptt" ${settings.inputMode === 'ptt' ? 'checked' : ''}></label>
      </div>
    </div>
    <div class="settings-sec"><h3>Tuş atamaları</h3>
      ${kb('toggleMute')}${kb('toggleDeafen')}${kb('ptt')}
      <p class="hint">${desktop ? 'Mikrofon ve ses kısayolları Mekan arka plandayken de (oyundayken bile) çalışır. Bas-konuş tuşu şimdilik yalnızca Mekan penceresi öndeyken çalışır.' : 'Kısayollar Mekan penceresi öndeyken çalışır.'}</p>
    </div>
    <div class="settings-sec"><h3>Hesap</h3>
      <div class="row-gap"><span style="flex:1"><b>${esc(state.user.username)}</b> olarak giriş yaptın.</span><button type="button" class="btn sm" id="logoutBtn2" style="color:var(--red)">Çıkış yap</button></div>
    </div>`;
  fillBioInput();
  $('#bioInput').addEventListener('input', (e) => { bioDraft = e.target.value; $('#bioCount').textContent = `${bioDraft.length}/${BIO_MAX}`; });
  $('#avatarPick').addEventListener('click', () => $('#avatarFile').click());
  $('#avatarFile').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) uploadAvatar(f); });
  $('#avatarRemove').addEventListener('click', () => { send({ t: 'set_avatar', data: null }); toast('Profil fotoğrafın kaldırıldı.'); });
  $('#sfxVol').addEventListener('input', (e) => {
    settings.sfxVolume = Number(e.target.value);
    $('#sfxVal').textContent = settings.sfxVolume ? `%${settings.sfxVolume}` : 'kapalı';
    applySfxVolume();
    saveSettings();
  });
  document.querySelectorAll('[data-sfx]').forEach((b) => b.addEventListener('click', () => {
    if (!(settings.sfxVolume ?? 50)) toast('Bildirim sesleri kapalı; önce kaydırıcıyı aç.');
    sfx.play(b.dataset.sfx);
  }));
  $('#bioSave').addEventListener('click', () => { send({ t: 'set_bio', bio: $('#bioInput').value }); bioDraft = null; });
  fillDevices();
}
async function fillDevices() {
  if (!navigator.mediaDevices || !$('#inDev')) return;
  let devs = [];
  try { devs = await navigator.mediaDevices.enumerateDevices(); } catch { return; }
  const opts = (kind, sel) => '<option value="">Varsayılan</option>' + devs.filter((d) => d.kind === kind && d.deviceId && d.deviceId !== 'default').map((d, i) =>
    `<option value="${esc(d.deviceId)}" ${d.deviceId === sel ? 'selected' : ''}>${esc(d.label || `${kind === 'audioinput' ? 'Mikrofon' : 'Hoparlör'} ${i + 1}`)}</option>`).join('');
  if ($('#inDev')) $('#inDev').innerHTML = opts('audioinput', settings.inputDevice);
  if ($('#outDev')) $('#outDev').innerHTML = opts('audiooutput', settings.outputDevice);
}
$('#modalBody').addEventListener('change', (e) => {
  if (e.target.id === 'inDev') { settings.inputDevice = e.target.value; saveSettings(); changeInputDevice(); }
  if (e.target.id === 'outDev') { settings.outputDevice = e.target.value; saveSettings(); applyOutputDevice(); }
  if (e.target.name === 'imode') { settings.inputMode = e.target.value; saveSettings(); state.voice.pttDown = false; applyMute(); }
});
$('#modalBody').addEventListener('click', (e) => {
  const b = e.target.closest('[data-bind],[data-unbind],#logoutBtn2');
  if (!b) return;
  if (b.id === 'logoutBtn2') return logout();
  if (b.dataset.bind) { state.capturing = b.dataset.bind; renderSettingsKeys(); }
  if (b.dataset.unbind) { settings.keys[b.dataset.unbind] = ''; saveSettings(); applyShortcuts(); renderSettingsKeys(); }
});
function renderSettingsKeys() {
  // Cihaz seçimlerini kaybetmemek için yalnızca tuş satırlarını yenile
  const inDev = $('#inDev') && $('#inDev').innerHTML;
  const outDev = $('#outDev') && $('#outDev').innerHTML;
  renderSettings();
  if (inDev) $('#inDev').innerHTML = inDev;
  if (outDev) $('#outDev').innerHTML = outDev;
}
$('#settingsBtn').addEventListener('click', openSettings);

// ---------- Kısayollar ----------
const CODE_NAMES = {
  Space: 'Space', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Tab: 'Tab', Enter: 'Enter', Backspace: 'Backspace',
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Insert: 'Insert', Delete: 'Delete',
  Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', IntlBackslash: '<',
};
function keyName(code) {
  let m;
  if ((m = /^Key([A-Z])$/.exec(code))) return m[1];
  if ((m = /^Digit(\d)$/.exec(code))) return m[1];
  if ((m = /^Numpad(\d)$/.exec(code))) return `num${m[1]}`;
  if (/^F\d{1,2}$/.test(code)) return code;
  return CODE_NAMES[code] || null;
}
function accelFromEvent(e) {
  const k = keyName(e.code);
  if (!k) return null;
  const mods = [];
  if (e.ctrlKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Super');
  return [...mods, k].join('+');
}
function applyShortcuts() {
  if (desktop && desktop.setShortcuts) {
    desktop.setShortcuts({ toggleMute: settings.keys.toggleMute, toggleDeafen: settings.keys.toggleDeafen })
      .then((failed) => { if (failed && failed.length) toast(`Şu kısayol başka bir program tarafından kullanılıyor: ${failed.join(', ')}`); })
      .catch(() => {});
  }
}
if (desktop && desktop.onShortcut) {
  desktop.onShortcut((action) => {
    if (action === 'toggleMute') toggleMute();
    if (action === 'toggleDeafen') toggleDeafen();
  });
}

document.addEventListener('keydown', (e) => {
  if (state.capturing) {
    e.preventDefault();
    e.stopPropagation();
    if (e.code === 'Escape') { state.capturing = null; renderSettingsKeys(); return; }
    const accel = accelFromEvent(e);
    if (!accel) return; // yalnızca Ctrl/Shift gibi bir tuşa basıldı, devamını bekle
    const action = state.capturing;
    const hasMod = accel.includes('+');
    if (action !== 'ptt' && !hasMod && !/^F\d/.test(accel) && !/^num/.test(accel)) {
      toast('Bu kısayol her yerde çalışacağı için Ctrl, Alt veya Shift ile birlikte seç (ya da F1-F12 kullan).');
      return;
    }
    settings.keys[action] = accel;
    state.capturing = null;
    saveSettings();
    applyShortcuts();
    renderSettingsKeys();
    return;
  }
  if (e.key === 'Escape') { closeMenu(); closeModal(); return; }
  if (!state.user) return;
  const accel = accelFromEvent(e);
  if (settings.inputMode === 'ptt' && settings.keys.ptt && accel === settings.keys.ptt) {
    if (!e.repeat && !state.voice.pttDown) { state.voice.pttDown = true; applyMute(); }
    return;
  }
  if (!desktop && accel) {
    if (accel === settings.keys.toggleMute) { e.preventDefault(); toggleMute(); }
    if (accel === settings.keys.toggleDeafen) { e.preventDefault(); toggleDeafen(); }
  }
}, true);
document.addEventListener('keyup', (e) => {
  if (!settings.keys.ptt || !state.voice.pttDown) return;
  const main = settings.keys.ptt.split('+').pop();
  if (keyName(e.code) === main) { state.voice.pttDown = false; applyMute(); }
});
window.addEventListener('blur', () => { if (state.voice.pttDown) { state.voice.pttDown = false; applyMute(); } });

// ---------- Sesli sohbet (WebRTC) ----------
// Bütün sesler (konuşmalar ve efektler) tek bir sınırlayıcıdan (limiter) geçer:
// ses %200'e açılsa ya da birkaç kişi aynı anda bağırsa bile çıkış kırpılıp patlamaz.
let audioCtx = null;
let masterIn = null; // konuşma sesleri buraya bağlanır
let sfxGain = null; // efekt sesleri (zil, bildirim) buraya bağlanır; ses düzeyi ayarlardan gelir
function getCtx() {
  if (!audioCtx) {
    audioCtx = new AudioContext();
    const limiter = audioCtx.createDynamicsCompressor();
    limiter.threshold.value = -10; // -10 dB üstünü sıkıştır
    limiter.knee.value = 8;
    limiter.ratio.value = 14;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    limiter.connect(audioCtx.destination);
    masterIn = limiter;
    sfxGain = audioCtx.createGain();
    sfxGain.connect(limiter);
    applySfxVolume();
    applyOutputDevice();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}
function applySfxVolume() {
  if (sfxGain) sfxGain.gain.value = (settings.sfxVolume ?? 50) / 100;
}

// ---------- Efekt sesleri ----------
// Kulak tırmalamayan yumuşak tonlar: yalnızca saf sinüs (tiz üst ton yok), orta-alçak notalar,
// yavaşça açılıp uzun sönen zarf (tık ya da "tak" yok), 1200 Hz üstünü kesen filtre ve düşük ses düzeyi.
const sfx = {
  note(freq, at, dur, vol) {
    const ctx = getCtx();
    const t = ctx.currentTime + at;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(vol, t + 0.04);
    out.gain.setTargetAtTime(0.0001, t + 0.06, dur / 4);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1200;
    lp.Q.value = 0.5;
    lp.connect(out);
    out.connect(sfxGain);
    // Ana ton + bir oktav alttan hafif, tok bir ton (sıcaklık katar, tizlik katmaz)
    for (const [mult, level] of [[1, 1], [0.5, 0.25]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq * mult;
      g.gain.value = level;
      o.connect(g);
      g.connect(lp);
      o.start(t);
      o.stop(t + dur * 1.5 + 0.1);
    }
  },
  play(name) {
    if (!(settings.sfxVolume ?? 50)) return;
    try {
      // Notalar: Sol4=392, Si4=494, Do5=523, Re5=587, Mi4=330, La4=440
      if (name === 'ring') { this.note(392, 0, 0.7, 0.068); this.note(494, 0.22, 0.7, 0.06); this.note(587, 0.44, 1.0, 0.053); }
      if (name === 'ringback') { this.note(392, 0, 1.2, 0.045); }
      if (name === 'message') { this.note(523, 0, 0.45, 0.038); this.note(440, 0.12, 0.6, 0.034); }
      if (name === 'join') { this.note(392, 0, 0.5, 0.045); this.note(523, 0.13, 0.7, 0.041); }
      if (name === 'leave') { this.note(523, 0, 0.5, 0.041); this.note(392, 0.13, 0.7, 0.041); }
      if (name === 'end') { this.note(440, 0, 0.5, 0.045); this.note(330, 0.16, 0.8, 0.041); }
    } catch {}
  },
};
function applyOutputDevice() {
  if (audioCtx && audioCtx.setSinkId) audioCtx.setSinkId(settings.outputDevice || '').catch(() => {});
}

async function getMic() {
  const base = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: settings.inputDevice ? { ...base, deviceId: { exact: settings.inputDevice } } : base, video: false,
    });
  } catch {
    try { return await navigator.mediaDevices.getUserMedia({ audio: base, video: false }); } catch { return null; }
  }
}

async function joinVoice(channelId) {
  if (state.voice.channelId === channelId) return;
  const target = voiceChannelById(channelId);
  if (target && !(target.channel.perms & CH.CONNECT)) { toast('Bu ses kanalına katılma iznin yok.'); return; }
  if (state.voice.channelId || state.voice.call) leaveVoice();
  getCtx();
  const stream = await getMic();
  if (!stream) { toast('Mikrofona erişilemedi. Mikrofon bağlı mı?'); return; }
  const v = state.voice;
  v.stream = stream;
  v.channelId = channelId;
  v.serverMuted = false;
  startMeter(state.user.id, stream);
  applyMute();
  send({ t: 'voice_join', channelId, muted: v.muted || v.deafened, deafened: v.deafened });
  if (state.view === 'server') renderChannels(); else renderVoicePanel();
}

// Ses kanalından ayrıl ya da aramayı bitir (gelen aramayı reddetmek de buradan geçer)
function leaveVoice(notify = true) {
  const v = state.voice;
  if (v.call) {
    if (v.call.status === 'active') sfx.play('end');
    if (notify) send({ t: v.call.status === 'incoming' ? 'call_decline' : 'call_end' });
    v.call = null;
    ringer.stop();
    dismissCallNotice();
  } else if (v.channelId) {
    if (notify) send({ t: 'voice_leave' });
    sfx.play('leave');
  }
  closeStage(false);
  stopScreenShare();
  for (const id of [...v.peers.keys()]) closePeer(id);
  if (v.stream) v.stream.getTracks().forEach((t) => t.stop());
  stopMeter(state.user && state.user.id);
  v.stream = null;
  v.channelId = null;
  v.serverMuted = false;
  applyMute();
  if (state.view === 'server') renderChannels(); else { renderVoicePanel(); renderChatHeader(); }
  renderCall();
}

async function changeInputDevice() {
  const v = state.voice;
  if (!v.stream) return;
  const stream = await getMic();
  if (!stream) return toast('Bu mikrofon açılamadı.');
  const track = stream.getAudioTracks()[0];
  for (const p of v.peers.values()) {
    const sender = p.pc.getSenders().find((s) => s.track && s.track.kind === 'audio');
    if (sender) await sender.replaceTrack(track).catch(() => {});
  }
  if (v.stream) v.stream.getTracks().forEach((t) => t.stop());
  v.stream = stream;
  startMeter(state.user.id, stream);
  applyMute();
}

function createPeer(userId, initiator) {
  closePeer(userId);
  const pc = new RTCPeerConnection({ iceServers });
  const peer = {
    pc, pending: [], el: null, gain: null, source: null, stream: null,
    // Yeniden müzakere ("perfect negotiation"): iki taraf aynı anda teklif yaparsa id'si küçük olan geri adım atar
    polite: state.user.id < userId, makingOffer: false, ignoreOffer: false,
    screenTx: null, // bu kişiye ekran yayını gönderen video kanalı
    screenStream: null, // bu kişiden gelen ekran yayını
    watching: false, // bu kişi benim yayınımı izliyor mu
  };
  state.voice.peers.set(userId, peer);
  for (const track of state.voice.stream.getTracks()) pc.addTrack(track, state.voice.stream);
  pc.onicecandidate = (e) => { if (e.candidate) send({ t: 'signal', to: userId, data: { candidate: e.candidate } }); };
  pc.onnegotiationneeded = async () => {
    // İlk teklifi yalnızca bağlantıyı başlatan taraf yapar; sonraki değişikliklerde (ekran yayını) iki taraf da yapabilir
    if (!initiator && !pc.currentRemoteDescription) return;
    try {
      peer.makingOffer = true;
      await pc.setLocalDescription();
      send({ t: 'signal', to: userId, data: { sdp: pc.localDescription } });
    } catch (err) {
      console.error('Teklif hatası', err);
    } finally {
      peer.makingOffer = false;
    }
  };
  pc.ontrack = (e) => {
    if (e.track.kind === 'video') {
      // Ekran yayını
      peer.screenStream = e.streams[0] || new MediaStream([e.track]);
      e.track.onunmute = () => { if (state.voice.stage === userId) showStageVideo(peer.screenStream); };
      if (state.voice.stage === userId) showStageVideo(peer.screenStream);
      return;
    }
    const stream = e.streams[0];
    if (!stream || peer.stream === stream) return;
    peer.stream = stream;
    // Chrome'da uzak ses WebAudio'ya ancak bir <audio> öğesine de bağlıyken akar; öğe sessiz, ses GainNode'dan çıkar
    peer.el = new Audio();
    peer.el.srcObject = stream;
    peer.el.muted = true;
    peer.el.play().catch(() => {});
    const ctx = getCtx();
    peer.source = ctx.createMediaStreamSource(stream);
    peer.gain = ctx.createGain();
    peer.source.connect(peer.gain);
    peer.gain.connect(masterIn);
    applyPeerGain(userId);
    startMeter(userId, stream, peer.source);
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') toast('Bir kullanıcıyla ses bağlantısı kurulamadı.');
  };
  return peer;
}

async function handleSignal(from, data) {
  const v = state.voice;
  if (!v.stream) return;
  let peer = v.peers.get(from);
  try {
    if (data.sdp) {
      if (!peer) {
        if (data.sdp.type !== 'offer') return;
        peer = createPeer(from, false);
      }
      const pc = peer.pc;
      const collision = data.sdp.type === 'offer' && (peer.makingOffer || pc.signalingState !== 'stable');
      peer.ignoreOffer = !peer.polite && collision;
      if (peer.ignoreOffer) return;
      await pc.setRemoteDescription(data.sdp); // çakışmada kibar taraf kendi teklifini otomatik geri alır
      if (data.sdp.type === 'offer') {
        await pc.setLocalDescription();
        send({ t: 'signal', to: from, data: { sdp: pc.localDescription } });
      }
      for (const c of peer.pending) await pc.addIceCandidate(c).catch(() => {});
      peer.pending = [];
    } else if (data.candidate) {
      if (!peer) return;
      if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(data.candidate).catch((e) => { if (!peer.ignoreOffer) throw e; });
      else peer.pending.push(data.candidate);
    } else if ('watch' in data) {
      // Karşı taraf yayınımı izlemeye başladı ya da bıraktı
      if (!peer) return;
      peer.watching = !!data.watch;
      if (peer.watching) attachScreen(peer); else detachScreen(peer);
    }
  } catch (err) {
    console.error('Sinyal hatası', err);
  }
}

function closePeer(userId) {
  const peer = state.voice.peers.get(userId);
  if (!peer) return;
  if (state.voice.stage === userId) closeStage(false, 'Yayın sona erdi.');
  peer.pc.close();
  try { if (peer.source) peer.source.disconnect(); if (peer.gain) peer.gain.disconnect(); } catch {}
  if (peer.el) peer.el.srcObject = null;
  stopMeter(userId);
  state.voice.peers.delete(userId);
}

function applyPeerGain(uid) {
  const p = state.voice.peers.get(uid);
  if (!p || !p.gain) return;
  const silent = state.voice.deafened || localMutes.has(uid);
  // Ani değişim çıtırtı yapar; değeri ~30 ms içinde yumuşakça değiştir
  const target = silent ? 0 : (volumes[uid] ?? 100) / 100;
  const ctx = p.gain.context;
  p.gain.gain.cancelScheduledValues(ctx.currentTime);
  p.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.01);
}
function setVolume(uid, percent) {
  if (percent === 100) delete volumes[uid]; else volumes[uid] = percent;
  saveVolumes();
  applyPeerGain(uid);
}
function setLocalMute(uid, on) {
  if (on) localMutes.add(uid); else localMutes.delete(uid);
  saveVolumes();
  applyPeerGain(uid);
  if (state.view === 'server') renderChannels();
}

function micShouldBeOn() {
  const v = state.voice;
  return !v.muted && !v.deafened && !v.serverMuted && (settings.inputMode !== 'ptt' || v.pttDown);
}
let lastSentStatus = '';
function applyMute() {
  const v = state.voice;
  const on = micShouldBeOn();
  if (v.stream) v.stream.getAudioTracks().forEach((t) => { t.enabled = on; });
  for (const uid of v.peers.keys()) applyPeerGain(uid);
  const micOff = v.muted || v.deafened || v.serverMuted;
  $('#muteBtn').innerHTML = micOff ? ICON.micOff : ICON.mic;
  $('#deafBtn').innerHTML = v.deafened ? ICON.headOff : ICON.head;
  $('#muteBtn').classList.toggle('off', micOff);
  $('#deafBtn').classList.toggle('off', v.deafened);
  $('#muteBtn').title = v.serverMuted ? 'Sunucuda susturuldun' : (v.muted ? 'Mikrofonu aç' : 'Mikrofonu kapat');
  $('#deafBtn').title = v.deafened ? 'Sesi aç' : 'Sesi kapat';
  $('#meStatus').textContent = settings.inputMode === 'ptt' && v.stream ? (v.pttDown ? 'konuşuyor (bas-konuş)' : 'bas-konuş') : 'çevrim içi';
  // Durumu sunucuya bildir (ses kanalı veya arama); aramadaki düğmeler de güncellensin
  const session = !!(v.stream && (v.channelId || v.call));
  const status = JSON.stringify({ muted: v.muted || v.deafened, deafened: v.deafened, screen: !!v.screen });
  if (session && status !== lastSentStatus) send({ t: 'voice_status', ...JSON.parse(status) });
  lastSentStatus = session ? status : '';
  if (v.call) renderCall();
}
function toggleMute() {
  const v = state.voice;
  if (v.deafened) { v.deafened = false; v.muted = false; } else v.muted = !v.muted;
  applyMute();
}
function toggleDeafen() {
  state.voice.deafened = !state.voice.deafened;
  applyMute();
}
$('#muteBtn').addEventListener('click', toggleMute);
$('#deafBtn').addEventListener('click', toggleDeafen);
$('#leaveVoice').addEventListener('click', () => leaveVoice());

// Konuşanı yeşil halkayla göster
const meters = new Map(); // userId -> { analyser, source, own, data }
function startMeter(userId, stream, existingSource) {
  try {
    const ctx = getCtx();
    stopMeter(userId);
    const source = existingSource || ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    meters.set(userId, { analyser, source, own: !existingSource, data: new Uint8Array(analyser.fftSize) });
  } catch {}
}
function stopMeter(userId) {
  const m = meters.get(userId);
  if (!m) return;
  try { if (m.own) m.source.disconnect(); else m.source.disconnect(m.analyser); } catch {}
  meters.delete(userId);
}
function levelOf(uid) {
  const m = meters.get(uid);
  if (!m) return 0;
  m.analyser.getByteTimeDomainData(m.data);
  let sum = 0;
  for (const v of m.data) sum += (v - 128) * (v - 128);
  return Math.sqrt(sum / m.data.length);
}
setInterval(() => {
  if (!state.user) return;
  for (const uid of meters.keys()) {
    let speaking = levelOf(uid) > 6;
    if (uid === state.user.id && !micShouldBeOn()) speaking = false;
    document.querySelectorAll(`.voice-user .avatar[data-uid="${uid}"], .call-user .avatar[data-uid="${uid}"]`).forEach((el) => el.classList.toggle('speaking', speaking));
  }
}, 120);

// ---------- Birebir sesli arama ----------
// Arama, iki kişilik bir ses odası gibi çalışır: aynı eş bağlantısı, ses seviyesi, sessize alma ve ekran paylaşımı kullanılır.
const ringer = {
  timer: null,
  start(kind) {
    this.stop();
    const play = () => sfx.play(kind === 'in' ? 'ring' : 'ringback');
    play();
    this.timer = setInterval(play, kind === 'in' ? 2600 : 3500);
  },
  stop() { clearInterval(this.timer); this.timer = null; },
};

let callNotice = null;
function dismissCallNotice() {
  if (callNotice) { callNotice.remove(); callNotice = null; }
}

async function startCall(uid, name) {
  const v = state.voice;
  if (v.call) { toast(v.call.userId === uid ? 'Bu kişiyle zaten görüşüyorsun.' : 'Önce şu anki aramayı bitir.'); return; }
  if (v.channelId) leaveVoice();
  getCtx();
  const stream = await getMic();
  if (!stream) { toast('Mikrofona erişilemedi. Mikrofon bağlı mı?'); return; }
  if (v.call || v.channelId) { stream.getTracks().forEach((t) => t.stop()); return; } // beklerken başka bir şey başladı
  v.stream = stream;
  v.serverMuted = false;
  v.call = { userId: uid, username: name, status: 'outgoing', users: [] };
  startMeter(state.user.id, stream);
  applyMute();
  send({ t: 'call_start', userId: uid, muted: v.muted || v.deafened, deafened: v.deafened });
  ringer.start('out');
  openDm(uid, name);
}

async function acceptCall() {
  const v = state.voice;
  if (!v.call || v.call.status !== 'incoming') return;
  dismissCallNotice();
  ringer.stop();
  const { userId, username } = v.call;
  if (v.channelId) {
    // Ses kanalından çık ama aramayı koru
    const call = v.call;
    v.call = null;
    leaveVoice();
    v.call = call;
  }
  getCtx();
  const stream = await getMic();
  if (!stream) { toast('Mikrofona erişilemedi, arama açılamadı.'); leaveVoice(); return; }
  if (!v.call || v.call.userId !== userId) { stream.getTracks().forEach((t) => t.stop()); return; } // bu arada arama bitti
  v.stream = stream;
  v.serverMuted = false;
  startMeter(state.user.id, stream);
  applyMute();
  send({ t: 'call_accept', muted: v.muted || v.deafened, deafened: v.deafened });
  openDm(userId, username);
}

function onCallState(m) {
  const v = state.voice;
  const me = state.user.id;
  const other = m.users.find((u) => u.id !== me);
  if (!other) return;
  if (m.status === 'ringing') {
    if (m.callerId === me) {
      if (!v.call || v.call.userId !== other.id) return; // başka penceremden başlatılmış
      v.call.users = m.users;
    } else if (!v.call || v.call.userId !== other.id) {
      if (v.call) return; // zaten başka bir görüşmedeyim (sunucu bunu engeller)
      v.call = { userId: other.id, username: other.username, status: 'incoming', users: m.users };
      ringer.start('in');
      callNotice = notice(`<b>${esc(other.username)}</b> seni arıyor…`, [
        { label: 'Reddet', onClick: () => { callNotice = null; leaveVoice(); } },
        { label: 'Kabul et', primary: true, onClick: () => { callNotice = null; acceptCall(); } },
      ], 'call');
      if (!document.hasFocus() && 'Notification' in window) {
        try { new Notification('Gelen arama', { body: `${other.username} seni arıyor`, silent: true }); } catch {}
      }
    }
  } else if (m.status === 'active') {
    if (!v.call || v.call.userId !== other.id) return;
    v.call.status = 'active';
    v.call.users = m.users;
    if (!v.call.startedAt) v.call.startedAt = Date.now();
    ringer.stop();
    dismissCallNotice();
    // Karşı taraf ekranını paylaşmaya başladıysa yayını kendiliğinden aç
    if (other.screen && !v.call.autoWatched && v.stage == null) { v.call.autoWatched = true; watchScreen(other.id); }
    if (!other.screen) v.call.autoWatched = false;
    checkStage();
  }
  renderVoicePanel();
  renderChatHeader();
  renderCall();
}

function onCallEnded(m) {
  const v = state.voice;
  const me = state.user.id;
  const otherId = (m.users || []).find((id) => id !== me);
  if (!v.call || (otherId && v.call.userId !== otherId)) return;
  const { status, username } = v.call;
  const texts = {
    failed: m.error || 'Arama başlatılamadı.',
    no_answer: status === 'incoming' ? `${username} seni aradı (cevapsız arama).` : `${username} cevap vermedi.`,
    declined: m.by === me ? null : `${username} aramayı reddetti.`,
    cancelled: status === 'incoming' ? `${username} seni aradı (cevapsız arama).` : null,
    elsewhere: null,
    ended: m.by === me ? null : 'Arama sona erdi.',
  };
  const text = m.reason in texts ? texts[m.reason] : 'Arama sona erdi.';
  leaveVoice(false);
  if (text) toast(text);
}

function callAction(act) {
  if (act === 'accept') acceptCall();
  if (act === 'hangup') leaveVoice();
  if (act === 'mute') toggleMute();
  if (act === 'deafen') toggleDeafen();
  if (act === 'screen') toggleScreenShare();
}

function callTimeStr() {
  const c = state.voice.call;
  if (!c || !c.startedAt) return '';
  const s = Math.floor((Date.now() - c.startedAt) / 1000);
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function renderCall() {
  const v = state.voice;
  const c = v.call;
  const bar = $('#callBar');
  const show = !!(c && state.user && state.view === 'home' && state.homeSel === c.userId);
  bar.classList.toggle('hidden', !show);
  if (!show) { bar.innerHTML = ''; return; }
  const me = state.user;
  const entry = (id) => (c.users || []).find((u) => u.id === id) || { id };
  const person = (id, name, waiting) => `<div class="call-user ${waiting ? 'waiting' : ''}" ${userAttrs(id, name)}>
      ${avatarHtml(name, id)}<span>${esc(name)}</span><span class="vicons">${c.status === 'active' ? voiceIcons(entry(id)) : ''}</span></div>`;
  const statusText = c.status === 'active' ? `Bağlandı · <span id="callTimer">${callTimeStr()}</span>`
    : c.status === 'outgoing' ? 'Aranıyor…' : 'Seni arıyor…';
  const micOff = v.muted || v.deafened;
  const btn = (act, icon, title, cls = '') => `<button type="button" class="call-btn ${cls}" data-callact="${act}" title="${title}">${icon}</button>`;
  let actions;
  if (c.status === 'incoming') {
    actions = btn('hangup', ICON.hangup, 'Reddet', 'hang') + btn('accept', ICON.phone, 'Kabul et', 'accept');
  } else {
    actions = btn('mute', micOff ? ICON.micOff : ICON.mic, micOff ? 'Mikrofonu aç' : 'Mikrofonu kapat', micOff ? 'off' : '') +
      btn('deafen', v.deafened ? ICON.headOff : ICON.head, v.deafened ? 'Sesi aç' : 'Sesi kapat', v.deafened ? 'off' : '') +
      (c.status === 'active' ? btn('screen', ICON.screen, v.screen ? 'Ekran paylaşımını durdur' : 'Ekranını paylaş', v.screen ? 'on' : '') : '') +
      btn('hangup', ICON.hangup, c.status === 'active' ? 'Aramayı bitir' : 'İptal et', 'hang');
  }
  bar.innerHTML = `<div class="call-users">${person(me.id, me.username, false)}${person(c.userId, c.username, c.status !== 'active')}</div>
    <div class="call-status">${statusText}</div><div class="call-actions">${actions}</div>`;
}
// TURN kimliği 24 saat geçerli: uzun açık kalan oturumlarda 12 saatte bir yenile
setInterval(() => { if (state.user) send({ t: 'get_ice' }); }, 12 * 3600 * 1000);
setInterval(() => { const el = $('#callTimer'); if (el) el.textContent = callTimeStr(); }, 1000);

// ---------- Ekran paylaşımı ----------
function toggleScreenShare() {
  if (state.voice.screen) { stopScreenShare(); return; }
  if (!inVoice()) { toast('Ekranını paylaşmak için önce bir ses kanalına katıl ya da birini ara.'); return; }
  if (desktop && desktop.screenSources) openScreenPicker();
  else captureScreen(null, settings.screenQuality || '720'); // tarayıcıda kendi seçicisi açılır
}
$('#screenBtn').addEventListener('click', toggleScreenShare);

async function openScreenPicker() {
  let sources;
  try { sources = await desktop.screenSources(); } catch { toast('Paylaşılabilecek ekranlar alınamadı.'); return; }
  if (!sources.length) { toast('Paylaşılabilecek ekran bulunamadı.'); return; }
  let tab = 'screen';
  let selected = sources.find((s) => s.screen) || sources[0];
  const quality = settings.screenQuality in SCREEN_QUALITY ? settings.screenQuality : '720';
  openModal({
    title: 'Ekranını paylaş',
    ok: 'Yayına başla',
    wide: true,
    body: `<div class="screen-tabs">
        <button type="button" class="ftab" data-stab="screen">Ekranlar</button>
        <button type="button" class="ftab" data-stab="window">Pencereler</button>
      </div>
      <div id="screenGrid" class="screen-grid"></div>
      <div class="screen-quality"><span class="field-label" style="margin:0">Kalite</span>
        <select id="screenQuality">${Object.entries(SCREEN_QUALITY).map(([k, q]) => `<option value="${k}" ${k === quality ? 'selected' : ''}>${esc(q.label)}</option>`).join('')}</select>
      </div>
      <p class="hint">Şimdilik yalnızca görüntü paylaşılır, bilgisayarın sesi gitmez.</p>`,
    onSubmit: () => {
      if (!selected) { toast('Paylaşmak istediğin ekranı ya da pencereyi seç.'); return false; }
      settings.screenQuality = $('#screenQuality').value;
      saveSettings();
      captureScreen(selected, settings.screenQuality);
    },
  });
  const draw = () => {
    document.querySelectorAll('[data-stab]').forEach((b) => b.classList.toggle('active', b.dataset.stab === tab));
    const list = sources.filter((s) => s.screen === (tab === 'screen'));
    $('#screenGrid').innerHTML = list.map((s) => `<div class="screen-opt ${selected && selected.id === s.id ? 'active' : ''}" data-src="${esc(s.id)}">
        <img class="thumb" src="${esc(s.thumb)}" alt="" />
        <div class="sname">${s.icon ? `<img src="${esc(s.icon)}" alt="" />` : ''}<span title="${esc(s.name)}">${esc(s.name)}</span></div></div>`).join('') ||
      '<p class="muted-text">Burada paylaşılabilecek bir şey yok.</p>';
  };
  $('#modalBody').querySelector('.screen-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-stab]');
    if (b) { tab = b.dataset.stab; draw(); }
  });
  const grid = $('#screenGrid');
  grid.addEventListener('click', (e) => {
    const o = e.target.closest('[data-src]');
    if (o) { selected = sources.find((s) => s.id === o.dataset.src); draw(); }
  });
  grid.addEventListener('dblclick', (e) => {
    if (e.target.closest('[data-src]')) $('#modalForm').requestSubmit();
  });
  draw();
}

async function captureScreen(source, qualityKey) {
  const q = SCREEN_QUALITY[qualityKey] || SCREEN_QUALITY['720'];
  if (desktop && desktop.chooseScreen) await desktop.chooseScreen(source ? { id: source.id, name: source.name } : null);
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { width: { ideal: q.width }, height: { ideal: q.height }, frameRate: { ideal: q.frameRate } },
      audio: false,
    });
  } catch {
    toast('Ekran paylaşımı başlatılamadı.');
    return;
  }
  const track = stream.getVideoTracks()[0];
  if (!track || !inVoice() || state.voice.screen) { stream.getTracks().forEach((t) => t.stop()); return; }
  try { await track.applyConstraints({ width: { max: q.width }, height: { max: q.height }, frameRate: { max: q.frameRate } }); } catch {}
  try { track.contentHint = q.hint; } catch {}
  state.voice.screen = { stream, track, quality: q };
  // Paylaşılan pencere kapanırsa yayın da biter
  track.addEventListener('ended', () => { if (state.voice.screen && state.voice.screen.track === track) stopScreenShare(); });
  for (const p of state.voice.peers.values()) if (p.watching) attachScreen(p);
  applyMute(); // durumu (yayında) sunucuya bildirir
  renderVoicePanel();
  if (state.view === 'server') renderChannels();
  toast('Ekranını paylaşıyorsun. Diğerleri adının yanındaki CANLI etiketine tıklayarak izleyebilir.');
}

function stopScreenShare() {
  const v = state.voice;
  const s = v.screen;
  if (!s) return;
  v.screen = null;
  s.stream.getTracks().forEach((t) => t.stop());
  for (const p of v.peers.values()) detachScreen(p);
  if (v.stage === state.user.id) closeStage(false);
  applyMute();
  renderVoicePanel();
  if (state.view === 'server') renderChannels();
}

// Yayını, izlemek isteyen kişiye gönder (yalnızca izleyenlere gönderilir, böylece internet boşa harcanmaz)
function attachScreen(peer) {
  const s = state.voice.screen;
  if (!s || peer.pc.connectionState === 'closed') return;
  if (peer.screenTx) {
    peer.screenTx.direction = 'sendonly';
    peer.screenTx.sender.replaceTrack(s.track).catch(() => {});
    try { peer.screenTx.sender.setStreams(s.stream); } catch {}
    const params = peer.screenTx.sender.getParameters();
    if (params.encodings && params.encodings[0]) {
      params.encodings[0].maxBitrate = s.quality.bitrate;
      peer.screenTx.sender.setParameters(params).catch(() => {});
    }
  } else {
    peer.screenTx = peer.pc.addTransceiver(s.track, {
      direction: 'sendonly', streams: [s.stream], sendEncodings: [{ maxBitrate: s.quality.bitrate }],
    });
  }
}
function detachScreen(peer) {
  if (!peer.screenTx || peer.pc.connectionState === 'closed') return;
  peer.screenTx.sender.replaceTrack(null).catch(() => {});
  try { peer.screenTx.direction = 'inactive'; } catch {}
}

// ---------- Yayın izleme ekranı ----------
function watchScreen(uid) {
  const v = state.voice;
  const me = state.user.id;
  if (uid === me) {
    if (!v.screen) return;
  } else {
    const entry = voiceEntry(uid);
    if (!inVoice() || !entry) { toast('Yayını izlemek için önce o ses kanalına katıl.'); return; }
    if (!entry.screen) { toast('Bu kişi şu an yayın yapmıyor.'); return; }
    if (!v.peers.has(uid)) { toast('Bu kişiyle henüz bağlantı kurulmadı, birazdan tekrar dene.'); return; }
  }
  if (v.stage === uid) return;
  closeStage();
  v.stage = uid;
  const name = uid === me ? null : (voiceEntry(uid) || {}).username;
  $('#stageTitle').textContent = uid === me ? 'Senin ekranın (önizleme)' : `${name} ekranını paylaşıyor`;
  $('#stageWait').classList.remove('hidden');
  if (uid === me) showStageVideo(v.screen.stream);
  else {
    send({ t: 'signal', to: uid, data: { watch: true } });
    const p = v.peers.get(uid);
    if (p.screenStream) showStageVideo(p.screenStream);
  }
  renderAll();
}
function showStageVideo(stream) {
  const video = $('#stageVideo');
  if (video.srcObject !== stream) video.srcObject = stream;
  video.play().catch(() => {});
}
function closeStage(notify = true, msg) {
  const v = state.voice;
  const uid = v.stage;
  if (uid == null) return;
  v.stage = null;
  if (notify && uid !== state.user.id && v.peers.has(uid)) send({ t: 'signal', to: uid, data: { watch: false } });
  const video = $('#stageVideo');
  video.srcObject = null;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (msg) toast(msg);
  renderAll();
}
// İzlediğim kişi yayını bitirdiyse izleme ekranını kapat
function checkStage() {
  const v = state.voice;
  const uid = v.stage;
  if (uid == null) return;
  if (uid === state.user.id) { if (!v.screen) closeStage(false); return; }
  const e = voiceEntry(uid);
  if (!e || !e.screen) closeStage(true, 'Yayın sona erdi.');
}
const stageVideo = $('#stageVideo');
const hideStageWait = () => { if (stageVideo.videoWidth) $('#stageWait').classList.add('hidden'); };
stageVideo.addEventListener('loadeddata', hideStageWait);
stageVideo.addEventListener('resize', hideStageWait);
stageVideo.addEventListener('dblclick', () => toggleFullscreen());
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else stageVideo.requestFullscreen().catch(() => {});
}
$('#stageFull').addEventListener('click', toggleFullscreen);
$('#stageClose').addEventListener('click', () => closeStage());

// Test ve hata ayıklama için
window.mekan = { state, settings, volumes, localMutes, levelOf, voiceEntry, sfx };

// ---------- Başlangıç ----------
$('#serverUrl').value = serverUrl();
if (state.token) connect(() => send({ t: 'resume', token: state.token }));
else showAuth();
