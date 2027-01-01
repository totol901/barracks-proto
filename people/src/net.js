'use strict';
// v0.32 online co-op, transport only (the game messages live in src/coop.js). Host-authoritative: the host's browser runs
// the battle, the guest sends commands and draws snapshots. No server of ours: PeerJS (vendor/peerjs.min.js) uses the
// public PeerJS cloud broker for the handshake, then a direct WebRTC data channel (reliable, JSON).
// ?net=loop swaps in a BroadcastChannel loopback between two tabs of the same origin (headless tests: tools/netcheck.mjs).
// Globals: netRole, Net. Hooks called if coop.js defines them: coopOnConnected(), coopOnMessage(msg), coopOnPeerLeft().
// Messages whose t starts with '_' stay in here: _hi (host welcomes the guest), _full (room taken), _ping/_pong, _bye.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

let netRole = null; // null = solo, 'host', 'guest'
const NET_PREFIX = 'barracksproto-';
const NET_LOOP = new URLSearchParams(location.search).get('net') === 'loop';
const NET_ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] };
const NET_CHUNK = 4000; // chars per piece: even all-Korean text (3 bytes a char) stays under PeerJS's 16300-byte JSON limit
let netChunkId = 0, netChunks = new Map();
const NET_HB = 1000, NET_TIMEOUT = 6000, NET_JOIN_TIMEOUT = 20000;

const Net = {
  status: 'idle',  // 'idle' | 'connecting' | 'waiting' (host room open, no guest) | 'connected' | 'closed' | 'error'
  ping: 0,         // ms, rolling average of the heartbeat round trip
  roomId: null,    // the short 6-char room code
  peerHere: false, // true while the other side is connected
  error: '',       // L(ko, en) text when status is 'error'
  host() { return netStart(true, netNewRoom()); },
  join(id) {
    netRole = 'guest';
    const r = netParseRoom(id);
    if (!r) { netClose(); netFail(L('링크나 방 코드가 올바르지 않습니다 (영문 소문자와 숫자 6자).', 'That link or room code doesn\'t look right (6 lowercase letters and digits).')); return false; }
    return netStart(false, r);
  },
  send(msg) {
    if (!netTr || !Net.peerHere) return false;
    try { // v0.32.1: PeerJS's JSON channel drops any message of 16300 bytes or more, so big ones go in pieces ('_c')
      const s = JSON.stringify(msg);
      if (s.length <= NET_CHUNK) netTr.send(msg);
      else { const id = ++netChunkId, n = Math.ceil(s.length / NET_CHUNK); for (let i = 0; i < n; i++) netTr.send({ t: '_c', id, i, n, d: s.slice(i * NET_CHUNK, (i + 1) * NET_CHUNK) }); }
      return true;
    } catch (e) { console.error('Net.send', e); return false; }
  },
  close() { netClose(); netRefresh(); },
  shareLink() {
    if (!Net.roomId) return '';
    const q = new URLSearchParams(location.search), o = new URLSearchParams();
    o.set('join', Net.roomId);
    if (q.get('lang')) o.set('lang', q.get('lang'));
    if (NET_LOOP) o.set('net', 'loop');
    return location.href.split(/[?#]/)[0] + '?' + o; // = origin + pathname (also on file://)
  },
};

let netTr = null;   // current transport: { send(obj), close() }
let netGen = 0;     // bumped on every start/close; events from an older transport are ignored
let netLastRecv = 0, netHbTimer = null, netJoinTimer = null, netLeftFired = false, netRetries = 0;

function netNewRoom() {
  const a = 'abcdefghijklmnopqrstuvwxyz0123456789', b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return Array.from(b, x => a[x % 36]).join('');
}
// a pasted link (…?join=abc123), a full peer id (barracksproto-abc123) or the bare code; null if it isn't one
function netParseRoom(s) {
  s = String(s || '').trim();
  if (/[?&]join=/.test(s)) { try { s = new URL(s, location.href).searchParams.get('join') || ''; } catch (e) { s = (/[?&]join=([^&#\s]*)/.exec(s) || [])[1] || ''; } }
  s = s.toLowerCase().replace(NET_PREFIX, '').trim();
  return /^[a-z0-9]{6}$/.test(s) ? s : null;
}
function netHook(f, arg) { try { f(arg); } catch (e) { console.error(e); } }
function netRefresh() { netDrawStat(); if (typeof metaScreen !== 'undefined' && metaScreen === 'coop') renderMeta(); }
function netSetStatus(s) { if (Net.status !== s) { Net.status = s; netRefresh(); } }

function netStart(asHost, room) {
  netClose();
  netRole = asHost ? 'host' : 'guest';
  const gen = ++netGen;
  Net.roomId = room; Net.status = 'connecting'; Net.error = ''; Net.ping = 0; Net.peerHere = false; netLeftFired = false;
  try { netTr = (NET_LOOP ? netLoopTransport : netPeerTransport)(gen, asHost, room); }
  catch (e) { console.error(e); netFail(L('연결을 시작하지 못했습니다: ', 'Could not start the connection: ') + (e && e.message || e)); return false; }
  if (!asHost) netJoinTimer = setTimeout(() => {
    if (gen === netGen && !Net.peerHere && Net.status === 'connecting')
      netFail(L('호스트에 닿지 못했습니다. 방이 닫혔거나, 네트워크가 직접 연결을 막고 있을 수 있습니다 (다른 와이파이나 모바일 데이터로 다시 해 보세요).',
                'Could not reach the host. The room may be closed, or the network blocks direct connections (try another Wi-Fi or mobile data).'));
  }, NET_JOIN_TIMEOUT);
  netRefresh();
  return true;
}
function netClose() {
  const tr = netTr;
  netTr = null; netGen++; // first, so the close events of the old transport are ignored (no coopOnPeerLeft for our own leaving)
  if (tr) {
    if (Net.peerHere) try { tr.send({ t: '_bye' }); } catch (e) { /* already gone */ }
    try { tr.close(); } catch (e) { /* already gone */ }
  }
  clearInterval(netHbTimer); clearTimeout(netJoinTimer); netHbTimer = netJoinTimer = null;
  Net.status = 'idle'; Net.peerHere = false; Net.ping = 0; Net.roomId = null; Net.error = ''; netRetries = 0;
}
function netFail(text) {
  const was = Net.peerHere, room = Net.roomId;
  netClose();
  Net.roomId = room; Net.status = 'error'; Net.error = text;
  netRefresh();
  if (was && !netLeftFired) { netLeftFired = true; if (typeof coopOnPeerLeft === 'function') netHook(coopOnPeerLeft); }
}

// ---- events from the transports ----
function netLinked(gen) { // the channel to the other side is open (host: a guest is in; guest: wait for the host's _hi)
  if (gen !== netGen || netRole !== 'host') return;
  netTr.send({ t: '_hi' });
  netOpened();
}
function netOpened() {
  clearTimeout(netJoinTimer); netJoinTimer = null;
  Net.peerHere = true; Net.error = ''; Net.ping = 0; netLeftFired = false; netLastRecv = performance.now();
  clearInterval(netHbTimer); netHbTimer = 1; // v0.32.1: beats come from the worker ticker
  Net.status = 'connected'; netRefresh();
  if (typeof coopOnConnected === 'function') netHook(coopOnConnected);
  netBeat();
}
function netData(gen, m) {
  if (gen !== netGen) return;
  netLastRecv = performance.now();
  if (!m || typeof m !== 'object') return;
  const t = typeof m.t === 'string' ? m.t : '';
  if (!Net.peerHere && netLeftFired && t !== '_bye' && t !== '_full' && netTr) { netOpened(); } // v0.32.1: a false timeout (a stalled tab) heals when data flows again
  if (t[0] === '_') {
    if (t === '_ping') netTr.send({ t: '_pong', ts: m.ts });
    else if (t === '_pong' && typeof m.ts === 'number') { const r = performance.now() - m.ts; Net.ping = Math.round(Net.ping ? Net.ping * 0.7 + r * 0.3 : r); }
    else if (t === '_hi' && netRole === 'guest' && !Net.peerHere) netOpened();
    else if (t === '_full' && netRole === 'guest') netFail(L('그 방에는 이미 다른 친구가 있습니다.', 'Someone else is already in that room.'));
    else if (t === '_bye') netDown(gen);
    else if (t === '_c' && typeof m.d === 'string') { // a piece of a big message: put it back together, then handle it as one
      let c = netChunks.get(m.id); if (!c) { c = { n: m.n, got: 0, parts: [] }; netChunks.set(m.id, c); if (netChunks.size > 8) netChunks.delete(netChunks.keys().next().value); }
      if (c.parts[m.i] === undefined) { c.parts[m.i] = m.d; c.got++; }
      if (c.got === c.n) { netChunks.delete(m.id); let whole = null; try { whole = JSON.parse(c.parts.join('')); } catch (e) { /* broken: dropped, the game asks for a full snapshot */ } if (whole) netData(gen, whole); }
    }
    return;
  }
  if (Net.peerHere && typeof coopOnMessage === 'function') netHook(coopOnMessage, m);
}
function netDown(gen) { // the other side left (bye, channel closed, or silent for NET_TIMEOUT)
  if (gen !== netGen || !Net.peerHere) return;
  Net.peerHere = false; Net.ping = 0;
  clearInterval(netHbTimer); netHbTimer = null;
  Net.status = 'closed'; netRefresh();
  if (!netLeftFired) { netLeftFired = true; if (typeof coopOnPeerLeft === 'function') netHook(coopOnPeerLeft); }
  // the host keeps its room open: the same friend (or a new one) can join again and coopOnConnected fires again
}
// v0.32.1: a Web Worker ticker (~30 Hz). Worker timers keep running while the tab is hidden, occluded or unfocused, where
// requestAnimationFrame stops and page timers get throttled; the co-op host runs its sim from it (src/main.js).
const netTicks = [];
const netTicker = (() => {
  let w = null;
  try { w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33);'], { type: 'text/javascript' }))); w.onmessage = () => { for (const f of netTicks) f(); }; }
  catch (e) { setInterval(() => { for (const f of netTicks) f(); }, 33); } // no workers: plain timer
  return w;
})();
let netBeatAt = 0;
netTicks.push(() => { const now = performance.now(); if (now - netBeatAt >= NET_HB) { netBeatAt = now; if (netHbTimer) netBeat(); } });
function netBeat() {
  if (!Net.peerHere || !netTr) return;
  if (performance.now() - netLastRecv > NET_TIMEOUT) { netDown(netGen); return; }
  try { netTr.send({ t: '_ping', ts: performance.now() }); } catch (e) { /* the close event follows */ }
}

// ---- transport 1: PeerJS (cloud broker + WebRTC data channel) ----
function netPeerTransport(gen, asHost, room) {
  if (typeof Peer !== 'function') throw new Error(L('PeerJS를 읽지 못했습니다', 'PeerJS did not load'));
  const live = () => gen === netGen;
  const peer = asHost ? new Peer(NET_PREFIX + room, { config: NET_ICE }) : new Peer({ config: NET_ICE });
  let conn = null;
  const attach = c => {
    conn = c;
    c.on('open', () => { if (live() && conn === c && asHost) netLinked(gen); });
    c.on('data', d => { if (live() && conn === c) netData(gen, d); });
    c.on('close', () => { if (live() && conn === c) netDown(gen); });
    c.on('error', e => { console.warn('Net conn error', e); if (live() && conn === c) netDown(gen); });
  };
  peer.on('open', () => {
    if (!live()) return;
    if (asHost) netSetStatus(Net.peerHere ? 'connected' : 'waiting');
    else attach(peer.connect(NET_PREFIX + room, { reliable: true, serialization: 'json' }));
  });
  if (asHost) peer.on('connection', c => {
    if (!live()) { c.close(); return; }
    if (Net.peerHere) { // one guest only: tell the newcomer and hang up
      c.on('open', () => { try { c.send({ t: '_full' }); } catch (e) { /* gone */ } setTimeout(() => c.close(), 500); });
      return;
    }
    if (conn) try { conn.close(); } catch (e) { /* a stale half-open one */ }
    attach(c);
  });
  peer.on('disconnected', () => { // lost the broker (the data channel may live on); keep the id so a guest can still find us
    setTimeout(() => { if (live() && !peer.destroyed && peer.disconnected) try { peer.reconnect(); } catch (e) { /* error event follows */ } }, 2000);
  });
  peer.on('error', e => {
    if (!live()) return;
    const type = e && e.type || '';
    console.warn('Net peer error', type, e);
    if (type === 'unavailable-id' && asHost && netRetries < 3) { const n = netRetries + 1; netStart(true, netNewRoom()); netRetries = n; return; }
    if (Net.peerHere) return; // broker hiccups don't matter once the data channel is up
    netFail(type === 'peer-unavailable' ? L('방을 찾지 못했습니다. 링크를 확인하거나, 호스트에게 방을 새로 만들어 달라고 하세요.', 'Room not found. Check the link, or ask the host to open a new room.')
      : type === 'network' || type === 'server-error' || type === 'socket-error' || type === 'socket-closed' ? L('연결 중개 서버에 닿지 못했습니다. 인터넷 연결을 확인하세요.', 'Could not reach the connection broker. Check your internet connection.')
      : type === 'browser-incompatible' ? L('이 브라우저는 WebRTC를 지원하지 않습니다.', 'This browser does not support WebRTC.')
      : type === 'unavailable-id' ? L('방 코드가 겹칩니다. 다시 만들어 보세요.', 'Room code clash. Try hosting again.')
      : L('연결 오류: ', 'Connection error: ') + (type || (e && e.message) || e));
  });
  return {
    send: m => { if (conn && conn.open) conn.send(m); },
    close: () => { try { if (conn) conn.close(); } catch (e) { /* gone */ } try { peer.destroy(); } catch (e) { /* gone */ } },
  };
}

// ---- transport 2: ?net=loop, BroadcastChannel between tabs of one origin, same semantics (hello / welcome / refuse / bye) ----
function netLoopTransport(gen, asHost, room) {
  const live = () => gen === netGen;
  const me = netNewRoom() + netNewRoom(), bc = new BroadcastChannel(NET_PREFIX + room);
  let mate = null, helloT = null;
  const post = (k, m, to) => bc.postMessage({ k, from: me, to: to || mate, m });
  bc.onmessage = ev => {
    const d = ev.data;
    if (!live() || !d || d.from === me) return;
    if (asHost && d.k === 'hello') {
      if (Net.peerHere && d.from !== mate) { post('refuse', null, d.from); return; }
      mate = d.from; post('welcome'); netLinked(gen); return;
    }
    if (d.to !== me) return;
    if (!asHost && d.k === 'welcome' && !mate) { mate = d.from; clearInterval(helloT); return; } // then the host's _hi arrives
    if (!asHost && d.k === 'refuse') { clearInterval(helloT); netFail(L('그 방에는 이미 다른 친구가 있습니다.', 'Someone else is already in that room.')); return; }
    if (d.from !== mate) return;
    if (d.k === 'msg') netData(gen, d.m); else if (d.k === 'bye') netDown(gen);
  };
  if (asHost) setTimeout(() => { if (live()) netSetStatus('waiting'); }, 0);
  else { const hello = () => { if (live() && !mate) post('hello', null, '*'); }; hello(); helloT = setInterval(hello, 1000); }
  return {
    send: m => { if (!mate) return; const s = JSON.stringify(m); if (new Blob([s]).size >= 16300) { console.error('loop: message too big for a JSON channel (PeerJS drops these)'); return; } post('msg', JSON.parse(s)); }, // JSON round trip and size limit like the real channel
    close: () => { clearInterval(helloT); if (mate) try { post('bye'); } catch (e) { /* closed */ } bc.close(); },
  };
}

// ---- #netstat: role, status and ping in the top-right corner while netRole is set ----
const netStatEl = document.getElementById('netstat');
function netDrawStat() {
  if (!netStatEl) return;
  netStatEl.className = netRole ? 'on' + (Net.peerHere ? '' : ' bad') : '';
  if (!netRole) return;
  const st = { idle: L('대기', 'idle'), connecting: L('연결 중', 'connecting'), waiting: L('친구 기다림', 'waiting'), connected: L('연결됨', 'connected'), closed: L('끊김', 'disconnected'), error: L('오류', 'error') }[Net.status] || Net.status;
  netStatEl.textContent = (netRole === 'host' ? L('호스트', 'Host') : L('손님', 'Guest')) + ' \u00b7 ' + st + (Net.peerHere ? ' \u00b7 ' + Net.ping + ' ms' : '');
  const p = document.getElementById('coopping'); // the ping in the lobby's player list
  if (p) p.textContent = Net.peerHere ? Net.ping + ' ms' : '';
}
setInterval(netDrawStat, 500);

window.addEventListener('pagehide', () => { if (netTr) netClose(); }); // says _bye so the other side notices at once
// Escape on the lobby leaves like the back button (input.js would only switch to the menu and leave the room open)
window.addEventListener('keydown', e => { if (e.code === 'Escape' && typeof metaScreen !== 'undefined' && metaScreen === 'coop') { Net.close(); netRole = null; } }, true);

// a shared link (?join=abc123): after boot (main.js loaded the save and showed the menu) go straight to the lobby as the guest.
// DOMContentLoaded, not a bare setTimeout: the parser may run timers between two external scripts.
document.addEventListener('DOMContentLoaded', () => setTimeout(() => {
  if (/^#(autotest|shot|langscan)/.test(location.hash)) return;
  const u = new URL(location.href), j = u.searchParams.get('join');
  if (!j) return;
  u.searchParams.delete('join');
  try { history.replaceState(null, '', u.href); } catch (e) { /* file:// or sandboxed */ }
  if (typeof coopJoinText !== 'undefined') coopJoinText = j;
  netRole = 'guest'; Net.join(j); showMeta('coop');
}, 0));
