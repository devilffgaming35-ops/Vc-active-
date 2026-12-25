const { Client, RichPresence, Options } = require('discord.js-selfbot-v13');
// Nijer voice glue: login/gateway purano library, voice join official @discordjs/voice
// (discord.js team-er package, DAVE E2EE support shoho). Kono third-party selfbot fork na.
const { joinVoiceChannel, entersState, VoiceConnectionStatus } = require('@discordjs/voice');
const SILENCE_FRAME = Buffer.from([0xf8, 0xff, 0xfe]); // Opus silence packet
const express = require('express');
const zlib = require('zlib');
const crypto = require('crypto');
const app = express();
app.use(express.json());
app.disable('x-powered-by');
// Render proxy-r pichone asol client IP (rate limit-er jonno)
app.set('trust proxy', 1);

// --- Bandwidth fix (Render free 5GB outbound) ---
// Dec 2026-e Render free 5GB outbound sesh hoye service suspend hoyechilo:
// mot 5.19GB-er moddhe HTTP response matro 3MB, baki 5.18GB service-initiated
// (Discord-er dike), protidin ~200-250MB, shondhay peak. Tai ekhane HTTP
// response gzip + ETag + kom refresh + rate limit, ar ready handler-e
// non-target guild-er event subscription bondho — dutoi outbound komanor
// cheshta. Account undeafened-i thake (Voice XP), VC/presence ek-i thaklo.
const acceptsGzip = (req) => /\bgzip\b/.test(req.headers['accept-encoding'] || '');
const sendBody = (req, res, body, contentType) => {
  res.set('Content-Type', contentType);
  res.set('Vary', 'Accept-Encoding');
  if (acceptsGzip(req)) {
    res.set('Content-Encoding', 'gzip');
    return res.send(zlib.gzipSync(body));
  }
  return res.send(body);
};
// Ek IP theke flood hole bandwidth kheye felto (public URL). Normal use
// (dashboard 30s refresh, monitoring 15min, uptime ping) er onek niche thake.
const RATE_LIMIT = 600;          // 10 minute-e sorbochcho request
const RATE_WINDOW_MS = 10 * 60 * 1000;
const rateHits = new Map();
app.use((req, res, next) => {
  const now = Date.now();
  const ip = req.ip || 'unknown';
  let hits = rateHits.get(ip);
  if (!hits || now - hits.start > RATE_WINDOW_MS) {
    hits = { start: now, count: 0 };
    rateHits.set(ip, hits);
  }
  hits.count++;
  if (rateHits.size > 1000) { // purano entry muche memory bound rakha
    for (const [k, v] of rateHits) if (now - v.start > RATE_WINDOW_MS) rateHits.delete(k);
  }
  if (hits.count > RATE_LIMIT) {
    res.set('Retry-After', '600');
    return res.status(429).type('text/plain').send('Too many requests');
  }
  next();
});

// Render সার্ভার সচল রাখার জন্য এক্সপ্রেস পোর্ট
const port = process.env.PORT || 8080;
const startedAt = Date.now();

// রেন্ডারের Environment থেকে ৭টি টোকেন নেওয়া হচ্ছে (খালি থাকলে এড়িয়ে যাবে)
const TOKENS = [
  process.env.DISCORD_TOKEN,   // ১ম আইডির টোকেন
  process.env.DISCORD_TOKEN_2, // ২য় আইডির টোকেন
  process.env.DISCORD_TOKEN_3, // ৩য় আইডির টোকেন
  process.env.DISCORD_TOKEN_4, // ৪র্থ আইডির টোকেন
  process.env.DISCORD_TOKEN_5, // ৫ম আইডির টোকেন
  process.env.DISCORD_TOKEN_6, // ৬ষ্ঠ আইডির টোকেন
  process.env.DISCORD_TOKEN_7  // ৭ম আইডির টোকেন
].filter(Boolean);

const VC_ID = process.env.VC_ID || '1126797582715326524'; // Render environment-এ VC_ID দিলে সেটাই ব্যবহার হবে, না দিলে আগের চ্যানেল (KING GHUMAI)

// Custom Rich Presence — সব আইডিতে একই (শুধু login/relogin-এর সময় একবার set হয়, তাই বাড়তি RAM প্রায় লাগে না)
const PRESENCE_NAME = 'চিঠি ঘর 💌';
const PRESENCE_IMAGE = 'https://cdn.discordapp.com/icons/1313863493358714951/b371703ba9602b64b6b9fb39097e4bc8.png?size=512';
const PRESENCE_BUTTON_LABEL = 'Join Now';
const PRESENCE_BUTTON_URL = 'https://discord.gg/Cy4UkmMp8x';
const PRESENCE_START_TIMESTAMP = 1733319867220; // ৪ ডিসেম্বর ২০২৪, সন্ধ্যা ৭:৪৪ (বাংলাদেশ সময়) — সার্ভার শুরুর সময়

// ড্যাশবোর্ডের জন্য প্রতিটি আইডির লাইভ অবস্থা (টোকেন কখনো এখানে থাকে না)
const states = TOKENS.map((_, i) => ({
  id: i + 1,
  tag: null,
  avatar: null,
  status: 'starting', // starting | online | in-vc | error | offline
  error: null,
  loginAt: null,
  vcSince: null,
  attempts: 0,       // debug: koybar join try hoyeche
  lastAttemptAt: null, // debug: shesh join try-er somoy
  connStatus: null,  // debug: voice connection-er state (signalling/connecting/ready/disconnected)
  wsStatus: null,    // debug: gateway shard status (0=READY)
  shardStatus: null, // debug: adapter je shard diye payload pathay tar status
  lastServerPacketAt: null, // debug: shesh VOICE_SERVER_UPDATE (endpoint shoho) ashar somoy
  lastStatePacketAt: null,  // debug: shesh VOICE_STATE_UPDATE (channel shoho) ashar somoy
  restarts: 0,       // debug: fresh-login restart koybar hoyeche
  nextRetryAt: null  // debug: porer join try kobe (slow backoff)
}));


app.get('/', (req, res) => {
  sendBody(req, res, `${TOKENS.length}টি অ্যাকাউন্ট ২৪ ঘণ্টা আনমিউট অবস্থায় ভিসি-তে সক্রিয় আছে!`, 'text/html; charset=utf-8');
});

// ড্যাশবোর্ডের ডেটা (JSON) — শুধু অবস্থা, কোনো টোকেন নয়
app.get('/status', (req, res) => {
  const inVc = states.filter(s => s.status === 'in-vc').length;
  res.set('Cache-Control', 'no-store');
  sendBody(req, res, JSON.stringify({
    service: 'Vc-active--3',
    vcId: VC_ID,
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    heapMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    heapTotalMB: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
    externalMB: Math.round(process.memoryUsage().external / 1024 / 1024),
    rssMB: Math.round(process.memoryUsage().rss / 1024 / 1024),
    startedAt: new Date(startedAt).toISOString(),
    totalAccounts: TOKENS.length,
    inVc: inVc,
    accounts: states
  }), 'application/json; charset=utf-8');
});

// সুন্দর ড্যাশবোর্ড পেজ — একই সার্ভিসেই চলে, আলাদা খরচ নেই
const dashboardHTML = `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>VC Dashboard — Vc-active--3</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #18191c; color: #f2f3f5; font-family: 'Segoe UI', system-ui, sans-serif; min-height: 100vh; padding: 24px 16px 40px; }
  .wrap { max-width: 860px; margin: 0 auto; }
  header { display: flex; align-items: center; gap: 14px; margin-bottom: 6px; }
  .logo { width: 52px; height: 52px; border-radius: 16px; background: linear-gradient(135deg, #5865f2, #8b5cf6); display: flex; align-items: center; justify-content: center; font-size: 26px; box-shadow: 0 4px 18px rgba(88,101,242,.45); }
  h1 { font-size: 24px; font-weight: 800; }
  .sub { color: #b5bac1; font-size: 14px; margin-top: 2px; }
  .live { margin-left: auto; display: flex; align-items: center; gap: 7px; background: #232428; border: 1px solid #2e2f33; padding: 8px 14px; border-radius: 999px; font-size: 13px; font-weight: 600; }
  .dot { width: 9px; height: 9px; border-radius: 50%; background: #3ba55d; box-shadow: 0 0 0 0 rgba(59,165,93,.6); animation: pulse 1.8s infinite; }
  @keyframes pulse { 70% { box-shadow: 0 0 0 8px rgba(59,165,93,0); } 100% { box-shadow: 0 0 0 0 rgba(59,165,93,0); } }
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 20px 0; }
  .stat { background: #232428; border: 1px solid #2e2f33; border-radius: 14px; padding: 16px 14px; text-align: center; }
  .stat .num { font-size: 28px; font-weight: 800; line-height: 1.1; }
  .stat .lbl { color: #b5bac1; font-size: 12.5px; margin-top: 5px; }
  .stat .num.green { color: #3ba55d; } .stat .num.blurple { color: #8b9dff; } .stat .num.red { color: #ed4245; }
  h2 { font-size: 16px; margin: 6px 0 12px; color: #dbdee1; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 12px; }
  .card { background: #232428; border: 1px solid #2e2f33; border-radius: 14px; padding: 16px; }
  .card.in-vc { border-color: rgba(59,165,93,.55); }
  .card.error { border-color: rgba(237,66,69,.55); }
  .top { display: flex; align-items: center; gap: 11px; }
  .avatar { width: 44px; height: 44px; border-radius: 50%; background: #5865f2; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 800; flex-shrink: 0; overflow: hidden; }
  .avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .avatar.green { background: #3ba55d; } .avatar.red { background: #ed4245; } .avatar.gray { background: #4e5058; }
  .name { font-weight: 700; font-size: 15px; word-break: break-all; }
  .idno { color: #b5bac1; font-size: 12px; margin-top: 2px; }
  .pill { display: inline-block; margin-top: 12px; padding: 5px 11px; border-radius: 999px; font-size: 12.5px; font-weight: 700; }
  .pill.in-vc { background: rgba(59,165,93,.16); color: #3ba55d; }
  .pill.online { background: rgba(250,166,26,.14); color: #faa61a; }
  .pill.starting { background: rgba(78,80,88,.4); color: #b5bac1; }
  .pill.error { background: rgba(237,66,69,.14); color: #ed4245; }
  .pill.offline { background: rgba(237,66,69,.14); color: #ed4245; }
  .meta { margin-top: 11px; font-size: 12.5px; color: #b5bac1; line-height: 1.7; }
  .meta b { color: #dbdee1; font-weight: 600; }
  .err { margin-top: 8px; font-size: 12px; color: #ed4245; word-break: break-word; }
  .empty { background: #232428; border: 1px dashed #4e5058; border-radius: 14px; padding: 28px; text-align: center; color: #b5bac1; }
  footer { margin-top: 22px; text-align: center; color: #80848e; font-size: 12.5px; line-height: 1.8; }
  @media (max-width: 560px) { .stats { grid-template-columns: repeat(2, 1fr); } h1 { font-size: 20px; } }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="logo">🎙️</div>
    <div>
      <h1>ভয়েস চ্যানেল ড্যাশবোর্ড</h1>
      <div class="sub">Vc-active--3 • ২৪ ঘণ্টা VC • <span id="uptime">—</span></div>
    </div>
    <div class="live"><span class="dot"></span> LIVE</div>
  </header>
  <div class="stats">
    <div class="stat"><div class="num blurple" id="stTotal">—</div><div class="lbl">মোট আইডি</div></div>
    <div class="stat"><div class="num green" id="stVc">—</div><div class="lbl">VC-তে আছে</div></div>
    <div class="stat"><div class="num" id="stOnline">—</div><div class="lbl">অনলাইন</div></div>
    <div class="stat"><div class="num red" id="stErr">—</div><div class="lbl">সমস্যা</div></div>
  </div>
  <h2>👥 অ্যাকাউন্টগুলো</h2>
  <div class="grid" id="grid"><div class="empty">লোড হচ্ছে…</div></div>
  <footer>
    <div id="updated">—</div>
    <div>Auto-refresh প্রতি ৩০ সেকেন্ডে • এই পেজে কোনো টোকেন দেখানো হয় না</div>
  </footer>
</div>
<script>
function fmtTime(iso) { if (!iso) return '—'; var d = new Date(iso); return d.toLocaleString('bn-BD', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
function fmtDur(sec) { if (sec == null) return '—'; var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60; if (h > 0) return h + 'h ' + m + 'm'; if (m > 0) return m + 'm ' + s + 's'; return s + 's'; }
function pillText(st) { if (st === 'in-vc') return '🟢 VC-তে আছে'; if (st === 'online') return '🟡 অনলাইন (VC-তে যাচ্ছে…)'; if (st === 'error') return '🔴 সমস্যা'; if (st === 'offline') return '🔴 অফলাইন'; return '⚪ চালু হচ্ছে…'; }
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function render(data) {
  document.getElementById('stTotal').textContent = data.totalAccounts;
  document.getElementById('stVc').textContent = data.inVc;
  document.getElementById('stOnline').textContent = data.accounts.filter(function (a) { return a.status === 'online' || a.status === 'in-vc'; }).length;
  document.getElementById('stErr').textContent = data.accounts.filter(function (a) { return a.status === 'error' || a.status === 'offline'; }).length;
  document.getElementById('uptime').textContent = 'চলছে ' + fmtDur(data.uptimeSeconds);
  var grid = document.getElementById('grid');
  if (!data.accounts.length) { grid.innerHTML = '<div class="empty">কোনো অ্যাকাউন্ট সেট করা নেই — Render এ DISCORD_TOKEN দিতে হবে।</div>'; return; }
  var html = '';
  data.accounts.forEach(function (a) {
    var avCls = a.status === 'in-vc' ? 'avatar green' : (a.status === 'error' || a.status === 'offline' ? 'avatar red' : (a.status === 'online' ? 'avatar' : 'avatar gray'));
    var initial = a.tag ? esc(a.tag.charAt(0).toUpperCase()) : ('#' + a.id);
    var avInner = a.avatar ? '<img src="' + esc(a.avatar) + '" alt="">' : initial;
    var vcFor = a.vcSince ? fmtDur(Math.floor((Date.now() - new Date(a.vcSince).getTime()) / 1000)) : '—';
    html += '<div class="card ' + a.status + '">'
      + '<div class="top"><div class="' + avCls + '">' + avInner + '</div>'
      + '<div><div class="name">' + esc(a.tag || 'ID ' + a.id) + '</div><div class="idno">অ্যাকাউন্ট #' + a.id + '</div></div></div>'
      + '<span class="pill ' + a.status + '">' + pillText(a.status) + '</span>'
      + '<div class="meta">লগইন: <b>' + (a.loginAt ? fmtTime(new Date(a.loginAt).toISOString()) : '—') + '</b><br>VC-তে আছে: <b>' + vcFor + '</b></div>'
      + (a.error ? '<div class="err">⚠️ ' + esc(a.error) + '</div>' : '')
      + '</div>';
  });
  grid.innerHTML = html;
  document.getElementById('updated').textContent = 'সর্বশেষ আপডেট: ' + new Date().toLocaleTimeString('bn-BD');
}
function load() { if (document.hidden) return; fetch('/status', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(render).catch(function () { document.getElementById('grid').innerHTML = '<div class="empty">ডেটা আনা যাচ্ছে না — সার্ভার কি চালু আছে?</div>'; }); }
load();
// Bandwidth bachate 5s-er bodle 30s refresh, ar tab lukano thakle fetch-i hobe na
setInterval(load, 30000);
document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
</script>
</body>
</html>`;

// Dashboard HTML static — ekbar gzip kore rakhi, ETag thakle browser
// porer bar 304 pabe (body pathatei hobe na, bandwidth pray zero).
const dashboardGzip = zlib.gzipSync(dashboardHTML);
const dashboardETag = '"' + crypto.createHash('sha1').update(dashboardHTML).digest('hex') + '"';
app.get('/dashboard', (req, res) => {
  res.set('ETag', dashboardETag);
  res.set('Cache-Control', 'no-cache');
  res.set('Vary', 'Accept-Encoding');
  if (req.headers['if-none-match'] === dashboardETag) return res.status(304).end();
  res.set('Content-Type', 'text/html; charset=utf-8');
  if (acceptsGzip(req)) {
    res.set('Content-Encoding', 'gzip');
    return res.send(dashboardGzip);
  }
  return res.send(dashboardHTML);
});

app.listen(port, () => console.log(`Server running on port ${port}`));

// মানুষের মতো আচরণ তৈরির জন্য ডিলের ফাংশন
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// একটা আইডির এররে পুরো সার্ভার যাতে না মরে (ক্র্যাশ আইসোলেশন)
process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err && err.message ? err.message : err));
process.on('uncaughtException', (err) => console.error('Uncaught exception:', err && err.message ? err.message : err));
// হিপ ওয়াচডগ: ৩০০MB ছাড়ালে আগে GC; GC-র পরও টানা ~২ মিনিট ৩৪০MB-এর উপরে থাকলে
// Render-এর 512MB OOM-kill-এর আগেই ক্লিন রিস্টার্ট (cache limit-এর পর এটা ঘন ঘন হওয়ার কথা না)।
const HEAP_GC_MB = 150;
const HEAP_LIMIT_MB = 210;
const RSS_GC_MB = 320;
const RSS_LIMIT_MB = 420; // native memory heap-e dekha jay na, RSS diye dhori.
let heapOverChecks = 0;
let rssOverChecks = 0;
let watchdogTicks = 0;
setInterval(() => {
  watchdogTicks++;
  let mem = process.memoryUsage();
  let heapMB = mem.heapUsed / 1024 / 1024;
  let rssMB = mem.rss / 1024 / 1024;
  // Proti 60s-e ekbar GC: gateway event churn-e heapTotal/RSS fule thake,
  // GC na hole V8 page ferot dey na, RSS aste aste 512 cross kore.
  if (typeof global.gc === 'function' &&
      (watchdogTicks % 4 === 0 || heapMB > HEAP_GC_MB || rssMB > RSS_GC_MB)) {
    try { global.gc(); } catch (e) {}
    mem = process.memoryUsage();
    heapMB = mem.heapUsed / 1024 / 1024;
    rssMB = mem.rss / 1024 / 1024;
  }
  if (heapMB > HEAP_LIMIT_MB) {
    heapOverChecks++;
    console.log(`Heap ${Math.round(heapMB)}MB (টানা ${heapOverChecks} বার সীমার উপরে)`);
    if (heapOverChecks >= 8) {
      console.log('Heap টানা সীমার উপরে — OOM এড়াতে ক্লিন রিস্টার্ট নিচ্ছি...');
      process.exit(0);
    }
  } else {
    heapOverChecks = 0;
  }
  if (rssMB > RSS_LIMIT_MB) {
    rssOverChecks++;
    console.log(`RSS ${Math.round(rssMB)}MB (tana ${rssOverChecks} bar simar upore)`);
    // 2 check = 30s. Age 440MB/2min chilo, growth ~19MB/min-e OOM age hoye jeto.
    if (rssOverChecks >= 2) {
      console.log('RSS tana simar upore — OOM erate clean restart nicchi...');
      process.exit(0);
    }
  } else {
    rssOverChecks = 0;
  }
}, 15000);

// Global sequential join queue: ek somoye matro ekta account VC join try korbe.
// 4 account ek guild-e ekshathe join korle gateway voice state conflict-e
// kichu ID bar bar disconnected (reason 1) hocchilo, baki gula dhuke jeto.
let joinQueue = Promise.resolve();
const enqueueJoin = (fn) => {
  const run = joinQueue.then(fn, fn);
  joinQueue = run.catch(() => {});
  return run;
};

// Custom Rich Presence set করার ফাংশন — ব্যর্থ হলেও VC-র কাজ থামবে না
const applyRichPresence = (client, index) => {
  try {
    const presence = new RichPresence(client)
      .setType('WATCHING')
      .setName(PRESENCE_NAME)
      .setStartTimestamp(PRESENCE_START_TIMESTAMP)
      .setAssetsLargeImage(PRESENCE_IMAGE)
      .setAssetsLargeText(PRESENCE_NAME)
      .addButton(PRESENCE_BUTTON_LABEL, PRESENCE_BUTTON_URL);
    const result = client.user.setActivity(presence);
    if (result && typeof result.catch === 'function') {
      result.catch((err) => console.error(`[ID ${index + 1}] Rich Presence এরর:`, err.message));
    }
    console.log(`[ID ${index + 1}] Rich Presence set হয়েছে: Watching ${PRESENCE_NAME}`);
  } catch (err) {
    console.error(`[ID ${index + 1}] Rich Presence এরর:`, err.message);
  }
};

// প্রতিটি টোকেনকে এক এক করে রান করানোর ফাংশন
TOKENS.forEach((token, index) => {
  // Generation guard: account restart hole purano client-er timer/event
  // jeno notun client-er state na bodlay. Ek account-er restart onno
  // account-ke disturb kore na (prottekta alada closure).
  let generation = 0;
  let loginFailCount = 0;
  // Restart cooldown generation-er baire thake, na hole fresh client
  // abar fail kore sathe sathe restart loop-e porto.
  let lastRestartAt = 0;
  let restartCount = 0;
  const startClient = async (loginDelayMs) => {
    generation++;
    const myGen = generation;
    const isCurrent = () => myGen === generation;
    try {
      const client = new Client({
        checkUpdate: false,
        syncStatus: false,
        patchVoice: true,
        // RAM fix: default cache unlimited chilo (member/presence/user) — 5 client-e
        // boro guild-er update jome heap 512MB cross korto. Bot-er egula lage na.
        makeCache: Options.cacheWithLimits({
          ...Options.defaultMakeCacheSettings,
          MessageManager: 0,
          PresenceManager: 0,
          ReactionManager: 0,
          ReactionUserManager: 0,
          GuildEmojiManager: 0,
          GuildStickerManager: 0,
          ThreadMemberManager: 0,
          GuildScheduledEventManager: 0,
          StageInstanceManager: 0,
          GuildBanManager: 0,
          GuildInviteManager: 0,
          ApplicationCommandManager: 0,
          AutoModerationRuleManager: 0,
          RoleManager: 0,
          PermissionOverwriteManager: 0,
          GuildMemberManager: {
            maxSize: 50,
            keepOverLimit: (member) => member.id === (client.user && client.user.id)
          },
          UserManager: {
            maxSize: 50,
            keepOverLimit: (user) => user.id === (client.user && client.user.id)
          },
          VoiceStateManager: {
            // Adapter routing cache-er upor nirbhor kore na (packet direct
            // jay), tobu boro guild-e nijer state jeno evict na hoy.
            maxSize: 200,
            keepOverLimit: (state) => state.id === (client.user && client.user.id)
          }
        }),
        ws: { properties: { os: 'Windows', browser: 'Discord Client', release_channel: 'stable' } }
      });

      client.on('error', (err) => {
        console.error(`[ID ${index + 1}] ক্লায়েন্ট এরর:`, err.message);
        if (states[index].status !== 'in-vc') { states[index].status = 'error'; states[index].error = err.message; }
      });

      // --- flap fix: একটাই join attempt, একটাই retry timer, একটাই keep-alive loop ---
      let vcFailCount = 0;
      let joining = null;
      let pendingRetry = false;
      let retryTimer = null;
      let retryAt = 0;
      let keepAliveTimer = null;
      let healthTimer = null;
      let rejoinTimer = null;
      let shardBadSince = null;
      let restarting = false;
      // Slow-retry (Discord voice-join throttle): ghono join/leave churn-e
      // Discord packet pathano bondho kore dey. Tai fail hole minute-er
      // hishebe opekkha, second-er hishebe na. minRetryAt holo floor —
      // health check/voiceStateUpdate jeno lomba backoff bypass na kore.
      let minRetryAt = 0;
      let lastFailPacketless = false;
      const retryWaitMs = () => {
        // Packet na ashle (throttle-er lokkhon) 5-10 minute, onno fail-e 2-10 minute
        const steps = lastFailPacketless
          ? [300000, 420000, 600000]
          : [120000, 180000, 300000, 420000, 600000];
        const base = steps[Math.min(Math.max(vcFailCount - 1, 0), steps.length - 1)];
        return base + index * 15000 + Math.floor(Math.random() * 30000);
      };

      let voiceConnection = null;
      // Per-connection adapter context: wrapper packet track kore (niche dekho)
      let voiceCtx = null;

      // Asol gateway shard (manager status na — shard morleo manager
      // status READY/0 theke jay, tai wsStatus diye bojha jay na).
      // Status: 0=READY, 5=DISCONNECTED.
      const getShard = () => {
        try { return client.ws.shards && client.ws.shards.first(); } catch (e) { return null; }
      };
      const shardReady = () => {
        const shard = getShard();
        return !!(shard && shard.status === 0);
      };

      const isActuallyInVC = () => {
        try {
          return !!(voiceConnection && voiceConnection.state.status === VoiceConnectionStatus.Ready);
        } catch (e) { return false; }
      };

      // Ekta-i retry timer, kintu age fire hobar timer thakle seta-i thakbe,
      // pore fire hobar timer thakle age-r ta diye replace hobe (stuck na howar jonno)
      const scheduleRetry = (waitMs) => {
        const at = Math.max(Date.now() + waitMs, minRetryAt);
        waitMs = at - Date.now();
        states[index].nextRetryAt = new Date(at).toISOString();
        if (retryTimer && retryAt <= at) return;
        if (retryTimer) clearTimeout(retryTimer);
        retryAt = at;
        retryTimer = setTimeout(() => { retryTimer = null; retryAt = 0; states[index].nextRetryAt = null; if (isCurrent()) connectToVC(); }, waitMs);
      };

      // Purano/aborted connection fele dao, jate porer join ekdom fresh hoy.
      // voiceConnection age null kori jate purano connection-er event status na bodlay.
      const destroyVoiceConnection = () => {
        const conn = voiceConnection;
        voiceConnection = null;
        voiceCtx = null;
        if (conn && conn.state.status !== VoiceConnectionStatus.Destroyed) {
          try { conn.destroy(); } catch (e) {}
        }
      };

      // ROOT CAUSE FIX: gateway shard DISCONNECTED (5) hoye gele library
      // majhe majhe nije reconnect kore na (manager status READY/0 theke
      // jay bole amader wait-o pass korto, kintu adapter sendPayload false
      // diye prottek join reason 1-e fail korto — account chirodin atke).
      // Shard beshikhon ready na thakle shudhu ei account-er client destroy
      // kore fresh login kori; onno account gula cholei thake.
      const restartAccount = (reason) => {
        if (!isCurrent() || restarting) return;
        restarting = true;
        lastRestartAt = Date.now();
        restartCount++;
        states[index].restarts = restartCount;
        generation++; // purano client-er shob timer/event ekhon stale
        console.log(`[ID ${index + 1}] account atke ache (${reason}) — client destroy kore fresh login korchi`);
        if (retryTimer) clearTimeout(retryTimer);
        if (keepAliveTimer) clearTimeout(keepAliveTimer);
        if (rejoinTimer) clearTimeout(rejoinTimer);
        if (healthTimer) clearInterval(healthTimer);
        destroyVoiceConnection();
        try { client.destroy(); } catch (e) {}
        states[index].status = 'starting';
        states[index].vcSince = null;
        states[index].connStatus = null;
        states[index].error = 'gateway shard disconnected — fresh login hocche';
        // Stagger: koyekta account ekshathe restart holeo identify ekshathe na pore
        setTimeout(() => startClient(0), 30000 + index * 15000);
      };

      // Keep-alive: speaking pulse + ekta Opus silence packet (DAVE encrypt @discordjs/voice nije kore)
      const startKeepAlive = () => {
        if (keepAliveTimer) return;
        const tick = () => {
          keepAliveTimer = null;
          if (!isCurrent()) return;
          if (shardReady() && isActuallyInVC()) {
            try {
              voiceConnection.setSpeaking(true);
              voiceConnection.playOpusPacket(SILENCE_FRAME);
              setTimeout(() => { try { voiceConnection.setSpeaking(false); } catch (e) {} }, 1000);
            } catch (e) {}
          }
          keepAliveTimer = setTimeout(tick, 45000 + Math.random() * 15000);
        };
        keepAliveTimer = setTimeout(tick, 45000 + Math.random() * 15000);
      };

      const markInVC = () => {
        vcFailCount = 0;
        minRetryAt = 0;
        lastFailPacketless = false;
        states[index].nextRetryAt = null;
        states[index].status = 'in-vc';
        if (!states[index].vcSince) states[index].vcSince = new Date().toISOString();
        states[index].error = null;
        startKeepAlive();
      };

      let guildCache = null;
      let joinStartedAt = 0;

      const connectToVC = () => enqueueJoin(() => connectToVCInner());
      const connectToVCInner = () => {
        if (!isCurrent()) return Promise.resolve(); // restart hoye geche, purano join batil
        if (joining) {
          // Join cholakalin retry fire hole timer consume hoye jeto, account stuck thakto.
          // Ekhon mone rakhi — attempt shesh hole abar retry schedule hobe.
          pendingRetry = true;
          return joining;
        }
        joinStartedAt = Date.now();
        const attempt = (async () => {
          try {
            if (isActuallyInVC()) { markInVC(); return; }
            states[index].attempts++;
            states[index].lastAttemptAt = new Date().toISOString();
            // reason 1 = AdapterUnavailable: shard READY (0) na thakle
            // sendPayload false dey. Manager status (wsStatus) shard morleo
            // 0 theke jay, tai asol shard status dekhe opekkha kori.
            // 30s-e ready na hole fail — health check 90s bad thakle
            // account restart kore fresh login korbe.
            states[index].wsStatus = client.ws.status;
            const wsWaitStart = Date.now();
            while (!shardReady() && Date.now() - wsWaitStart < 30000) {
              await delay(2000);
              states[index].wsStatus = client.ws.status;
              const s = getShard();
              states[index].shardStatus = s ? s.status : null;
            }
            if (!shardReady()) {
              const s = getShard();
              throw new Error('gateway shard READY na (shardStatus ' + (s ? s.status : 'null') + ')');
            }
            states[index].shardStatus = 0;
            // Guild object prottek attempt-e cache theke fresh nao. Age ekbar
            // channels.fetch diye cache kora guild-e shardId na thakle
            // guild.shard undefined hoto, adapter sendPayload shobshomoy false
            // dito (reason 1 / adapter unavailable) — kintu client.ws.status 0
            // (READY) dekhato. ID1/ID5 evabei loop-e atke chilo, ID3/ID4-r
            // guild-e shardId chilo bole dhuke gechilo.
            const cachedGuild = guildCache && client.guilds.cache.get(guildCache.id);
            if (cachedGuild) guildCache = cachedGuild;
            if (!guildCache) {
              // fetch hang hole joining atke thakto — 15s timeout
              const channel = await Promise.race([
                client.channels.fetch(VC_ID),
                delay(15000).then(() => { throw new Error('channel fetch timeout'); })
              ]);
              if (!channel || !channel.guild) throw new Error('VC channel/guild pawa jay nai');
              guildCache = client.guilds.cache.get(channel.guild.id) || channel.guild;
            }
            let conn = voiceConnection;
            if (conn && conn.state.status !== VoiceConnectionStatus.Destroyed) {
              // ROOT CAUSE (signalling-e chirodin atke, ID1/ID5 attempts 28/11):
              // gateway-te account already VC-te thakle duplicate join payload-e
              // Discord notun VOICE_SERVER_UPDATE pathay na. Tai shudhu rejoin()
              // korle connection signalling-ei theke jay, entersState timeout-e
              // "operation aborted", prottek retry eki cycle. ID3/ID4 prothom
              // try-te packet peye gechilo bole dhuke jeto.
              // Fix: retry-r age channel-null diye gateway voice state clear
              // kori, null packet gula wrapper kheye fele (niche), tarpor
              // rejoin — tokhon Discord fresh state+server packet pathate baddho.
              if (voiceCtx) { voiceCtx.serverPacket = null; voiceCtx.statePacket = null; }
              // Adapter registration verify: map theke sore gele packet
              // routing bondho hoye signalling-e atke thakto.
              if (voiceCtx && client.voice.adapters.get(guildCache.id) !== voiceCtx.wrapper) {
                client.voice.adapters.set(guildCache.id, voiceCtx.wrapper);
              }
              if (vcFailCount > 0 && vcFailCount % 3 === 0 && conn.state.adapter) { // channel-null reset prottek retry-te na, 3 fail por por ekbar
                try {
                  conn.state.adapter.sendPayload({
                    op: 4,
                    d: { guild_id: guildCache.id, channel_id: null, self_mute: false, self_deaf: false }
                  });
                } catch (e) {}
                await delay(10000); // null state/server packet eshe clear hok
                if (!isCurrent()) return;
                if (voiceCtx) { voiceCtx.serverPacket = null; voiceCtx.statePacket = null; }
              }
              const rejoined = conn.rejoin({ channelId: VC_ID, selfMute: false, selfDeaf: false });
              if (!rejoined) {
                // Adapter unavailable — purano connection fele (channel-null
                // payload na pathiye) porer attempt-e fresh adapter banabo
                voiceConnection = null;
                voiceCtx = null;
                try { conn.destroy(false); } catch (e) {}
                throw new Error('voice adapter unavailable (shard ready na), fresh try hobe');
              }
            } else {
              // group alada na dile 5 account ek guild-e ek connection-e collide korto
              conn = joinVoiceChannel({
                channelId: VC_ID,
                guildId: guildCache.id,
                group: 'account-' + (index + 1),
                adapterCreator: (methods) => {
                  // Adapter wrapper — duto library fank bondho kore:
                  // 1) Packet order race: @discordjs/voice-e addServerPacket
                  //    configureNetworking() dake, kintu addStatePacket dake na.
                  //    VOICE_SERVER_UPDATE age, VOICE_STATE_UPDATE pore ashle
                  //    prothom configure no-op hoy, pore ar trigger hoy na —
                  //    connection signalling-e chirodin atke thake. Tai state
                  //    packet pore ashle server packet abar deliver kori.
                  // 2) Null packet poison: nijer channel-null reset/destroy-er
                  //    endpoint-null server packet notun attempt-ke Disconnected
                  //    kore dito. Null endpoint/channel packet wrapper kheye
                  //    fele; lifecycle amrai manage kori (health check/retry).
                  const ctx = { conn: null, methods, wrapper: null, serverPacket: null, statePacket: null };
                  const wrapper = {
                    onVoiceServerUpdate: (packet) => {
                      if (!packet || !packet.endpoint) { ctx.serverPacket = null; return; }
                      states[index].lastServerPacketAt = new Date().toISOString();
                      ctx.serverPacket = packet;
                      methods.onVoiceServerUpdate(packet);
                    },
                    onVoiceStateUpdate: (packet) => {
                      if (!packet || !packet.channel_id) { ctx.statePacket = null; return; }
                      states[index].lastStatePacketAt = new Date().toISOString();
                      ctx.statePacket = packet;
                      methods.onVoiceStateUpdate(packet);
                      if (ctx.serverPacket && ctx.conn &&
                          ctx.conn.state.status === VoiceConnectionStatus.Signalling) {
                        methods.onVoiceServerUpdate(ctx.serverPacket);
                      }
                    },
                    destroy: () => { try { methods.destroy(); } catch (e) {} }
                  };
                  ctx.wrapper = wrapper;
                  voiceCtx = ctx;
                  client.voice.adapters.set(guildCache.id, wrapper);
                  return {
                    sendPayload: (data) => {
                      // Shard dynamically resolve: guild.shard na thakle
                      // (shardId chara cache kora guild) client-er ekmatro
                      // shard-i asol gateway shard. Stale guild object-er
                      // upor nirbhor kore adapter unavailable hobe na.
                      const freshGuild = client.guilds.cache.get(guildCache.id);
                      const shard = (freshGuild && freshGuild.shard) || guildCache.shard ||
                        (client.ws.shards && client.ws.shards.first());
                      states[index].shardStatus = shard ? shard.status : null;
                      if (!shard || shard.status !== 0) return false;
                      shard.send(data);
                      return true;
                    },
                    destroy: () => {
                      if (client.voice.adapters.get(guildCache.id) === wrapper) {
                        client.voice.adapters.delete(guildCache.id);
                      }
                    }
                  };
                },
                selfMute: false,
                selfDeaf: false,
                daveEncryption: true
              });
              voiceConnection = conn;
              if (voiceCtx) {
                voiceCtx.conn = conn;
                // Packet jodi conn assign howar agei eshe thake (race), ekhon trigger
                if (voiceCtx.serverPacket && voiceCtx.statePacket &&
                    conn.state.status === VoiceConnectionStatus.Signalling) {
                  try { voiceCtx.methods.onVoiceServerUpdate(voiceCtx.serverPacket); } catch (e) {}
                }
              }
              // Amra audio shuni na — receiver off. Na hole VC-te keu kotha/music
              // bajale proti UDP packet-e (50/s/speaker x 4 account) speaking timer
              // churn hoto, native/RSS memory fulto.
              try { conn.receiver.onUdpMessage = () => {}; } catch (e) {}
              conn.on('error', (err) => {
                console.error(`[ID ${index + 1}] voice connection error:`, err.message);
              });
              conn.on('stateChange', (oldState, newState) => {
                if (voiceConnection === conn) states[index].connStatus = newState.status;
              });
              conn.on(VoiceConnectionStatus.Ready, () => {
                if (voiceConnection === conn) markInVC();
              });
              conn.on(VoiceConnectionStatus.Disconnected, () => {
                if (voiceConnection !== conn) return; // purano connection-er event ignore
                if (states[index].status === 'in-vc') {
                  states[index].status = 'online';
                  states[index].vcSince = null;
                  minRetryAt = Date.now() + 60000 + index * 15000;
                  scheduleRetry(60000 + index * 15000);
                }
                // join cholakalin disconnect hole niche race-e attempt fail hobe,
                // sekhan thekei retry schedule hobe — double timer na
              });
            }
            states[index].connStatus = conn.state.status;
            // Ready mane voice gateway + UDP + DAVE handshake shesh — tokhoni in-vc.
            // Disconnected hole 45s opekkha na kore sathe sathe fail (fail-fast).
            await Promise.race([
              entersState(conn, VoiceConnectionStatus.Ready, 45000),
              entersState(conn, VoiceConnectionStatus.Disconnected, 45000)
                .then(() => { throw new Error('voice disconnected during join (reason ' + (conn.state.reason ?? '?') + ')'); })
            ]);
            console.log(`[ID ${index + 1}] ${client.user.tag} unmuted obosthai VC-te join koreche (DAVE).`);
            markInVC();
          } catch (err) {
            if (!isCurrent()) return; // account restart hoyeche, purano attempt-er fol batil
            // Connection destroy kori na (uporer root cause) — porer retry
            // eki connection-e rejoin() korbe. Shudhu destroyed hole fele di.
            console.error(`[ID ${index + 1}] VC join error:`, err.message);
            if (voiceConnection && voiceConnection.state.status === VoiceConnectionStatus.Destroyed) {
              voiceConnection = null;
              voiceCtx = null;
            }
            states[index].status = 'error';
            states[index].vcSince = null;
            states[index].error = err.message;
            states[index].connStatus = voiceConnection ? voiceConnection.state.status : null;
          states[index].wsStatus = client.ws.status;
            vcFailCount++;
            // Ei attempt-e kono voice packet esheche kina — na ashle
            // Discord throttle suspect, backoff aro lomba hobe.
            const attemptStart = states[index].lastAttemptAt ? new Date(states[index].lastAttemptAt).getTime() : 0;
            const lastPacket = Math.max(
              states[index].lastServerPacketAt ? new Date(states[index].lastServerPacketAt).getTime() : 0,
              states[index].lastStatePacketAt ? new Date(states[index].lastStatePacketAt).getTime() : 0);
            lastFailPacketless = lastPacket < attemptStart;
            // Escalation: channel-null reset shoho 6 bar fail mane ei
            // client/adapter/session diye hobe na (ghost voice session,
            // hariye jawa adapter, atke thaka signalling). Infinite rejoin
            // loop-er bodle shudhu ei account fresh login — shard-dead
            // restart-er motoi, onno account disturb hobe na. Cooldown
            // 20 minute — ghono fresh-login-o throttle bariye dey.
            if (vcFailCount >= 6 && Date.now() - lastRestartAt > 1200000) {
              restartAccount('voice join tana ' + vcFailCount + ' bar fail: ' + err.message);
              return;
            }
            // Slow backoff (upore retryWaitMs): packet na ashle 5-10 min,
            // onno fail-e 2-10 min. Throttle katte somoy lage.
            const waitMs = retryWaitMs();
            minRetryAt = Date.now() + waitMs;
            console.log(`[ID ${index + 1}] porer join try ${Math.round(waitMs / 60000)} minute por (fail ${vcFailCount}, packetless=${lastFailPacketless})`);
            scheduleRetry(waitMs);
          }
        })();
        joining = attempt;
        attempt.finally(() => {
          if (joining === attempt) joining = null;
          if (pendingRetry) {
            pendingRetry = false;
            if (!isActuallyInVC()) scheduleRetry(retryWaitMs());
          }
        });
        return attempt;
      };

      client.on('ready', async () => {
        if (!isCurrent()) return;
        loginFailCount = 0;
        shardBadSince = null;
        console.log(`[ID ${index + 1}] ${client.user.tag} লগইন সফল!`);
        states[index].tag = client.user.tag;
        states[index].avatar = client.user.displayAvatarURL({ format: 'png', size: 128 });
        if (!isActuallyInVC()) states[index].status = 'online';
        states[index].loginAt = new Date().toISOString();
        states[index].error = null;
        applyRichPresence(client, index);
        // Bandwidth fix: library prottek guild-e typing/threads/activities/
        // member_updates subscribe kore rakhe — bot-er egula lage na, kintu
        // shondhay guild active hole event traffic-e bandwidth khay
        // (Render-e Dec-e protidin ~200-250MB, peak shondhay). Target guild
        // bade baki shob guild-er subscription bondho kore dilam.
        try {
          const targetGuildId = (client.channels.cache.get(VC_ID) || {}).guildId;
          const guildIds = [...client.guilds.cache.keys()].filter(id => id !== targetGuildId);
          for (let i = 0; i < guildIds.length; i += 50) {
            const subscriptions = {};
            for (const id of guildIds.slice(i, i + 50)) {
              subscriptions[id] = {
                typing: false,
                threads: false,
                activities: false,
                member_updates: false,
                thread_member_lists: [],
                members: [],
                channels: {}
              };
            }
            client.ws.broadcast({ op: 37, d: { subscriptions } });
          }
          if (guildIds.length) console.log(`[ID ${index + 1}] ${guildIds.length} guild-er event subscription bondho (bandwidth)`);
        } catch (e) {}
        await delay(10000 + index * 5000);
        await connectToVC();
      });

      client.on('shardDisconnect', () => {
        if (!isCurrent()) return;
        console.log(`[ID ${index + 1}] shard disconnect — fresh login diye restart korchi`);
        // Age eki client-e login() try hoto; manager destroyed thakle seta
        // kokhonoi reconnect korto na. Ekhon puro client fresh banai.
        // Login-i na hole (token fail) restart loop kori na.
        if (client.user) restartAccount('shardDisconnect');
      });

      client.on('invalidated', () => {
        if (isCurrent() && client.user) restartAccount('session invalidated');
      });
      client.on('voiceStateUpdate', (oldState, newState) => {
        if (!isCurrent()) return;
        try {
          if (!client.user || newState.id !== client.user.id) return;
          if (newState.channelId === VC_ID) {
            if (isActuallyInVC()) {
              if (states[index].status !== 'in-vc') markInVC();
            } else if (!joining) {
              // Gateway bolche VC-te ache kintu voice connection Ready na (aborted/stuck)
              scheduleRetry(vcFailCount > 0 ? retryWaitMs() : 60000 + index * 15000);
            }
            return;
          }
          // Shudhu sotti VC-te thaka obosthai sorano holei ekhan theke rejoin.
          // Error/online obosthai channel-null event amader nijer disconnect/
          // fail-er fol — retry timer-i seta handle kore, extra attempt na.
          if (states[index].status !== 'in-vc') return;
          if (rejoinTimer) return;
          console.log(`[ID ${index + 1}] VC থেকে সরানো হয়েছে — ৩ সেকেন্ড পর আবার জয়েন করছে...`);
          states[index].status = 'online';
          states[index].vcSince = null;
          rejoinTimer = setTimeout(() => { rejoinTimer = null; if (isCurrent()) connectToVC(); }, 60000 + index * 15000);
        } catch (e) {}
      });

      // health check: status stale হলে ঠিক করা + নীরবে drop/error হলে rejoin.
      // Age shudhu in-vc status stale hole rejoin hoto — error state-e stuck account
      // keu rejoin try korto na. Ekhon login thaklei (error/online jai hok) VC-te
      // na thakle ar kono join/retry na cholle fresh rejoin schedule hoy.
      healthTimer = setInterval(() => {
        if (!isCurrent()) return;
        try {
          if (!client.user) return; // login-i hoy nai (token fail) — restart loop na
          states[index].connStatus = voiceConnection ? voiceConnection.state.status : null;
          states[index].wsStatus = client.ws.status;
          const shard = getShard();
          states[index].shardStatus = shard ? shard.status : null;
          // Shard watchdog: login thaka account-er shard tana 90s READY na
          // thakle library nije reconnect korche na dhore niye account
          // restart (client destroy + fresh login). Normal reconnect
          // koyek second-e hoy, tai 90s-e false restart hobe na.
          if (!shard || shard.status !== 0) {
            if (!shardBadSince) shardBadSince = Date.now();
            else if (Date.now() - shardBadSince > 90000) {
              restartAccount('shardStatus ' + (shard ? shard.status : 'null') + ' tana 90s');
            }
            return;
          }
          shardBadSince = null;
          // Join attempt 90s-er beshi atke thakle (fetch/handshake hang) jor kore
          // reset — na hole joining mutex-er jonno account chirodin stuck thakto
          if (joining && Date.now() - joinStartedAt > 90000) {
            console.log(`[ID ${index + 1}] join attempt atke chilo — reset kore fresh try`);
            joining = null;
            pendingRetry = false;
            destroyVoiceConnection();
            minRetryAt = Date.now() + retryWaitMs();
            scheduleRetry(retryWaitMs());
            return;
          }
          if (isActuallyInVC()) {
            if (states[index].status !== 'in-vc') markInVC();
          } else if (!joining && !retryTimer) {
            console.log(`[ID ${index + 1}] VC-te nai (${states[index].status}) — health check theke rejoin korchi`);
            if (states[index].status === 'in-vc') {
              states[index].status = 'online';
              states[index].vcSince = null;
            }
            scheduleRetry(vcFailCount > 0 ? retryWaitMs() : 60000 + index * 15000);
          }
        } catch (e) {}
      }, 60000);

      const doLogin = () => {
        if (!isCurrent()) return;
        client.login(token).catch(err => {
          if (!isCurrent()) return;
          console.error(`[ID ${index + 1}] লগইন ব্যর্থ!`);
          loginFailCount++;
          states[index].status = 'error';
          states[index].error = 'লগইন ব্যর্থ — টোকেন চেক করো';
          // Transient fail hole fresh client diye koyekbar try; token sotti
          // kharap hole (ID2) 3 bar-er por theme jabe, loop hobe na.
          if (loginFailCount <= 3) {
            setTimeout(() => { if (isCurrent()) restartAccount('login fail retry ' + loginFailCount); }, 300000);
          }
        });
      };
      setTimeout(doLogin, loginDelayMs != null ? loginDelayMs : index * 15000 + Math.floor(Math.random() * 5000));
    } catch (err) {
      console.error(`[ID ${index + 1}] সেটআপ এরর:`, err.message);
      states[index].status = 'error';
      states[index].error = err.message;
    }
  };

  startClient();
});
