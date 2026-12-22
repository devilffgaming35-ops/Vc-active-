const { Client, RichPresence, Options } = require('discord.js-selfbot-v13');
const express = require('express');
const app = express();
app.use(express.json());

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
  vcSince: null
}));


app.get('/', (req, res) => {
  res.send(`${TOKENS.length}টি অ্যাকাউন্ট ২৪ ঘণ্টা আনমিউট অবস্থায় ভিসি-তে সক্রিয় আছে!`);
});

// ড্যাশবোর্ডের ডেটা (JSON) — শুধু অবস্থা, কোনো টোকেন নয়
app.get('/status', (req, res) => {
  const inVc = states.filter(s => s.status === 'in-vc').length;
  res.json({
    service: 'Vc-active--3',
    vcId: VC_ID,
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    heapMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    startedAt: new Date(startedAt).toISOString(),
    totalAccounts: TOKENS.length,
    inVc: inVc,
    accounts: states
  });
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
    <div>Auto-refresh প্রতি ৫ সেকেন্ডে • এই পেজে কোনো টোকেন দেখানো হয় না</div>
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
function load() { fetch('/status', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(render).catch(function () { document.getElementById('grid').innerHTML = '<div class="empty">ডেটা আনা যাচ্ছে না — সার্ভার কি চালু আছে?</div>'; }); }
load();
setInterval(load, 5000);
</script>
</body>
</html>`;

app.get('/dashboard', (req, res) => {
  res.send(dashboardHTML);
});

app.listen(port, () => console.log(`Server running on port ${port}`));

// মানুষের মতো আচরণ তৈরির জন্য ডিলের ফাংশন
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// একটা আইডির এররে পুরো সার্ভার যাতে না মরে (ক্র্যাশ আইসোলেশন)
process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err && err.message ? err.message : err));
process.on('uncaughtException', (err) => console.error('Uncaught exception:', err && err.message ? err.message : err));
// হিপ ওয়াচডগ — আগের ৩০০MB-তে সঙ্গে সঙ্গে exit করায় সব ID একসাথে অফ হয়ে যেত।
// এখন: ৩৪০MB ছাড়ালে আগে GC চালানো হয়; GC-র পরও টানা ~২ মিনিট ৩৬০MB-এর উপরে থাকলেই ক্লিন রিস্টার্ট।
const HEAP_GC_MB = 340;
const HEAP_LIMIT_MB = 360;
let heapOverChecks = 0;
setInterval(() => {
  let heapMB = process.memoryUsage().heapUsed / 1024 / 1024;
  if (heapMB > HEAP_GC_MB && typeof global.gc === 'function') {
    try { global.gc(); } catch (e) {}
    heapMB = process.memoryUsage().heapUsed / 1024 / 1024;
  }
  if (heapMB > HEAP_LIMIT_MB) {
    heapOverChecks++;
    console.log(`Heap ${Math.round(heapMB)}MB (টানা ${heapOverChecks} বার সীমার উপরে)`);
    if (heapOverChecks >= 4) {
      console.log('Heap টানা সীমার উপরে — OOM এড়াতে ক্লিন রিস্টার্ট নিচ্ছি...');
      process.exit(0);
    }
  } else {
    heapOverChecks = 0;
  }
}, 30000);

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
  const label = `[ID ${index + 1}]`;
  const state = states[index];
  // এই ID-গুলো একসাথে ধাক্কা না খায়, তাই প্রতিটির rejoin-এ আলাদা stagger
  const staggerMs = index * 2500;

  let client;
  try {
    client = new Client({
      checkUpdate: false,
      syncStatus: false,
      patchVoice: true, // ভয়েস প্রোটোকল স্ট্যাবল রাখার জন্য
      // র‍্যাম বাঁচাতে অপ্রয়োজনীয় ক্যাশ বন্ধ/সীমিত (Render free 512MB)
      makeCache: Options.cacheWithLimits({
        ...Options.defaultMakeCacheSettings,
        MessageManager: 0,
        ReactionManager: 0,
        ReactionUserManager: 0,
        GuildScheduledEventManager: 0,
        ThreadMemberManager: 0
      }),
      messageCacheLifetime: 0,
      messageSweepInterval: 0,
      // 🛡️ Anti-detection: আসল Discord Desktop Client-এর মতো পরিচয়
      ws: { properties: { os: 'Windows', browser: 'Discord Client', release_channel: 'stable' } }
    });
  } catch (err) {
    console.error(`${label} সেটআপ এরর:`, err.message);
    state.status = 'error';
    state.error = err.message;
    return;
  }

  // --- প্রতি ID-র জন্য একটাই করে loop/timer (আগে duplicate loop জমে flap হতো) ---
  let joining = null;       // চলমান join attempt (mutex)
  let retryTimer = null;    // একটাই rejoin/retry timer
  let keepAliveTimer = null;
  let loginTimer = null;
  let loggingIn = false;
  let authDead = false;     // টোকেন invalid হলে আর retry নয়
  let vcFailCount = 0;
  let loginFailCount = 0;
  let lastReadyAt = 0;

  const wsReady = () => client.ws && client.ws.status === 0 && !!client.user;

  // আসলেই VC-তে আছে কিনা যাচাই: voice connection CONNECTED (status 0) + ঠিক চ্যানেল +
  // নিজের voiceState-ও ওই চ্যানেলেই (থাকলে)। শুধু joinChannel resolve হলেই in-vc নয় —
  // লাইব্রেরি পুরনো/stuck connection থাকলে সঙ্গে সঙ্গে resolve করে দেয়, সেটাই stale status-এর কারণ ছিল।
  const isActuallyInVC = () => {
    try {
      const conn = client.voice && client.voice.connection;
      if (!conn || conn.status !== 0 || !conn.channel || conn.channel.id !== VC_ID) return false;
      const guild = conn.channel.guild;
      const vs = guild && client.user ? guild.voiceStates.cache.get(client.user.id) : null;
      if (vs && vs.channelId !== VC_ID) return false;
      return true;
    } catch (e) { return false; }
  };

  const markInVC = () => {
    if (state.status !== 'in-vc' || !state.vcSince) state.vcSince = new Date().toISOString();
    state.status = 'in-vc';
    state.error = null;
  };
  const markNotInVC = (status, error) => {
    state.status = status;
    state.vcSince = null;
    if (error !== undefined) state.error = error;
  };

  const stopKeepAlive = () => {
    if (keepAliveTimer) { clearTimeout(keepAliveTimer); keepAliveTimer = null; }
  };
  const startKeepAlive = () => {
    if (keepAliveTimer) return; // একটাই keep-alive loop
    const tick = () => {
      keepAliveTimer = null;
      if (!isActuallyInVC()) return; // VC-তে না থাকলে loop থেমে যাবে, health check rejoin করবে
      const conn = client.voice.connection;
      try {
        conn.setSpeaking(true);
        setTimeout(() => { try { conn.setSpeaking(false); } catch (e) {} }, 1000);
      } catch (e) {}
      keepAliveTimer = setTimeout(tick, 20000 + Math.random() * 10000);
    };
    keepAliveTimer = setTimeout(tick, 20000 + Math.random() * 10000);
  };

  // connection-এর disconnect/error শুনে সঙ্গে সঙ্গে status ঠিক করা + rejoin
  const hookConnection = (conn) => {
    if (!conn || conn._vcFixHooked) return;
    conn._vcFixHooked = true;
    conn.on('disconnect', () => {
      stopKeepAlive();
      if (state.status === 'in-vc') {
        console.log(`${label} voice connection disconnect হয়েছে — status ঠিক করে rejoin schedule করছি`);
        markNotInVC('online', null);
      }
      scheduleRejoin(4000 + staggerMs);
    });
    conn.on('error', (err) => {
      console.error(`${label} voice connection এরর:`, err && err.message ? err.message : err);
    });
  };

  const scheduleRejoin = (waitMs) => {
    if (authDead || retryTimer || joining) return;
    retryTimer = setTimeout(() => { retryTimer = null; connectToVC(); }, waitMs);
  };

  const waitVerified = async (timeoutMs) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (isActuallyInVC()) return true;
      const conn = client.voice && client.voice.connection;
      if (conn && conn.status === 4) return false; // DISCONNECTED
      await delay(500);
    }
    return isActuallyInVC();
  };

  const destroyStaleConnection = async () => {
    const conn = client.voice && client.voice.connection;
    if (!conn) return;
    // leave packet পাঠানো যাবে না (disconnect() পাঠায়) — তাতে পরের join-এর সঙ্গে race/rate-limit হতে পারে।
    // শুধু local cleanup করে fresh join করা হয়।
    try { if (typeof conn._disconnect === 'function') conn._disconnect(); } catch (e) {}
    try { client.voice.connection = null; } catch (e) {}
    await delay(2000);
  };

  const connectToVC = () => {
    if (joining) return joining; // concurrent call একটাই attempt-এ মিশে যাবে
    if (authDead) return Promise.resolve();
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
    const attempt = (async () => {
      if (!wsReady()) return; // health check পরে আবার চেষ্টা করবে
      if (isActuallyInVC()) { markInVC(); startKeepAlive(); return; }
      try {
        // আগের connection stuck (authenticating/connecting/reconnecting) থাকলে একটু অপেক্ষা,
        // না হলে সেটা ফেলে fresh join — নইলে লাইব্রেরি ওই stuck connection-ই resolve করে দেয়
        let conn = client.voice && client.voice.connection;
        if (conn && conn.channel && conn.channel.id === VC_ID && conn.status !== 0) {
          hookConnection(conn);
          if (await waitVerified(15000)) { vcFailCount = 0; markInVC(); startKeepAlive(); return; }
          console.log(`${label} stuck voice connection ফেলে fresh join করছি`);
          await destroyStaleConnection();
        } else if (conn) {
          await destroyStaleConnection();
        }

        const channel = client.channels.cache.get(VC_ID) || await client.channels.fetch(VC_ID);
        if (!channel) throw new Error('VC চ্যানেল পাওয়া যায়নি');

        conn = await Promise.race([
          client.voice.joinChannel(channel, {
            selfMute: false, // আনমিউট (Voice XP-র জন্য)
            selfDeaf: false, // undeaf (Voice XP-র জন্য)
            selfVideo: false // ক্যামেরা অফ, র‍্যাম বাঁচাতে
          }),
          delay(25000).then(() => { throw new Error('ভিসি জয়েন timeout (25s)'); })
        ]);
        hookConnection(conn);

        // join resolve মানেই VC-তে আছে নয় — আসল voice state যাচাই করে তবেই in-vc
        if (!(await waitVerified(12000))) {
          await destroyStaleConnection();
          throw new Error('ভিসি জয়েন যাচাই হয়নি (voice state মেলেনি)');
        }
        console.log(`${label} ${client.user.tag} আনমিউট অবস্থায় ভিসি-তে জয়েন করেছে (যাচাইসহ)।`);
        vcFailCount = 0;
        markInVC();
        startKeepAlive();
      } catch (err) {
        console.error(`${label} ভিসি জয়েন এরর:`, err.message);
        stopKeepAlive();
        markNotInVC('error', err.message);
        vcFailCount++;
        // ধীরে ধীরে backoff: 15s → 30s → 60s → 120s (সর্বোচ্চ), সঙ্গে jitter + stagger
        const backoff = Math.min(120000, 15000 * Math.pow(2, vcFailCount - 1));
        scheduleRejoin(backoff + staggerMs + Math.floor(Math.random() * 5000));
      }
    })();
    joining = attempt;
    attempt.finally(() => { if (joining === attempt) joining = null; });
    return attempt;
  };

  const loginOnce = () => {
    if (loggingIn || authDead || wsReady()) return;
    loggingIn = true;
    client.login(token).then(() => {
      loggingIn = false;
      loginFailCount = 0;
    }).catch((err) => {
      loggingIn = false;
      const msg = err && err.message ? err.message : String(err);
      console.error(`${label} লগইন ব্যর্থ:`, msg);
      if (/invalid token/i.test(msg)) {
        // টোকেনই ভুল — বারবার retry করে লাভ নেই, fresh token লাগবে
        authDead = true;
        markNotInVC('offline', 'লগইন ব্যর্থ — টোকেন চেক করো');
        return;
      }
      markNotInVC('error', 'লগইন ব্যর্থ — আবার চেষ্টা হবে');
      loginFailCount++;
      const wait = Math.min(300000, 30000 * Math.pow(2, loginFailCount - 1)) + staggerMs;
      if (loginTimer) clearTimeout(loginTimer);
      loginTimer = setTimeout(() => { loginTimer = null; loginOnce(); }, wait);
    });
  };

  client.on('error', (err) => {
    console.error(`${label} ক্লায়েন্ট এরর:`, err.message);
    if (!isActuallyInVC()) markNotInVC('error', err.message);
  });

  client.on('ready', () => {
    lastReadyAt = Date.now();
    loginFailCount = 0;
    console.log(`${label} ${client.user.tag} লগইন সফল!`);
    state.tag = client.user.tag;
    state.avatar = client.user.displayAvatarURL({ format: 'png', size: 128 });
    state.loginAt = new Date().toISOString();
    if (isActuallyInVC()) { markInVC(); startKeepAlive(); }
    else markNotInVC('online', null);
    applyRichPresence(client, index);
    // ready বারবার fire হলেও scheduleRejoin/connectToVC-র mutex duplicate join আটকাবে
    scheduleRejoin(3000 + staggerMs);
  });

  client.on('shardResume', () => { scheduleRejoin(3000 + staggerMs); });

  client.on('shardDisconnect', (event) => {
    stopKeepAlive();
    const code = event && event.code;
    console.log(`${label} shard disconnect (code ${code})`);
    if (code === 4004) { // authentication failed — টোকেন invalid
      authDead = true;
      markNotInVC('offline', 'লগইন ব্যর্থ — টোকেন চেক করো');
      return;
    }
    markNotInVC('offline', null);
    // নিজে থেকে সঙ্গে সঙ্গে login নয়: লাইব্রেরি নিজেই shard reconnect করে।
    // আগে manual login overlap হয়ে duplicate ready/join storm হতো।
    // ৯০ সেকেন্ডেও ready না হলে health check loginOnce চালাবে।
  });

  // কেউ VC থেকে ডিসকানেক্ট করলে বা অন্য VC-তে মুভ করলে আবার জয়েন করবে
  client.on('voiceStateUpdate', (oldState, newState) => {
    try {
      if (!client.user || newState.id !== client.user.id) return;
      if (newState.channelId === VC_ID) {
        if (isActuallyInVC()) { markInVC(); startKeepAlive(); }
        else scheduleRejoin(3000 + staggerMs);
        return;
      }
      if (state.status === 'in-vc') console.log(`${label} VC থেকে সরানো হয়েছে — আবার জয়েন schedule করছি`);
      stopKeepAlive();
      markNotInVC(wsReady() ? 'online' : 'offline', null);
      scheduleRejoin(4000 + staggerMs);
    } catch (e) {}
  });

  // পর্যায়ক্রমিক health check: status যেন আসল অবস্থাই দেখায়, আর নীরবে drop হলে নিজে থেকে ফিরে আসে
  const healthCheck = () => {
    try {
      if (authDead) return;
      if (!wsReady()) {
        if (Date.now() - lastReadyAt > 90000) loginOnce();
        return;
      }
      if (isActuallyInVC()) {
        if (state.status !== 'in-vc') { markInVC(); }
        startKeepAlive();
      } else {
        if (state.status === 'in-vc') {
          console.log(`${label} status stale ছিল (in-vc দেখাচ্ছিল, আসলে নেই) — ঠিক করে rejoin করছি`);
          markNotInVC('online', null);
          stopKeepAlive();
        }
        scheduleRejoin(3000 + staggerMs);
      }
    } catch (e) {}
  };
  setTimeout(() => { healthCheck(); setInterval(healthCheck, 45000); }, 30000 + index * 7000);

  // আইডিগুলো একসাথে লগইন হয়ে রেট-লিমিটে পড়া এড়াতে গ্যাপ
  setTimeout(loginOnce, index * 6000 + Math.floor(Math.random() * 4000));
});
