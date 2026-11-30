const { Client } = require('discord.js-selfbot-v13');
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

const VC_ID = '1126797582715326524'; // ভয়েস চ্যানেলের আইডি

// ড্যাশবোর্ডের জন্য প্রতিটি আইডির লাইভ অবস্থা (টোকেন কখনো এখানে থাকে না)
const states = TOKENS.map((_, i) => ({
  id: i + 1,
  tag: null,
  status: 'starting', // starting | online | in-vc | error | offline
  error: null,
  loginAt: null,
  vcSince: null
}));

// ভোট দেওয়ার টোকেন (একবার Render env-এ VOTE_TOKEN_1..15 দিলেই হবে)
const VOTE_TOKENS = [
  process.env.VOTE_TOKEN_1,
  process.env.VOTE_TOKEN_2,
  process.env.VOTE_TOKEN_3,
  process.env.VOTE_TOKEN_4,
  process.env.VOTE_TOKEN_5,
  process.env.VOTE_TOKEN_6,
  process.env.VOTE_TOKEN_7,
  process.env.VOTE_TOKEN_8,
  process.env.VOTE_TOKEN_9,
  process.env.VOTE_TOKEN_10,
  process.env.VOTE_TOKEN_11,
  process.env.VOTE_TOKEN_12,
  process.env.VOTE_TOKEN_13,
  process.env.VOTE_TOKEN_14,
  process.env.VOTE_TOKEN_15
].filter(Boolean);

// ভোটের কাজের অবস্থা (ড্যাশবোর্ডে দেখানোর জন্য)
let voteJob = { active: false, link: null, startedAt: null, results: [] };

// সার্ভারে জয়েনের কাজের অবস্থা (ড্যাশবোর্ডে দেখানোর জন্য)
let joinJob = { active: false, invite: null, startedAt: null, results: [] };

// Discord মেসেজ লিংক থেকে guild/channel/message আইডি বের করা
function parseMessageLink(link) {
  const m = String(link || '').match(/discord\.com\/channels\/(\d+)\/(\d+)\/(\d+)/);
  if (!m) return null;
  return { guildId: m[1], channelId: m[2], messageId: m[3] };
}

// সার্ভার ইনভাইট লিংক থেকে কোড বের করা (discord.gg/xxx / discord.com/invite/xxx / শুধু কোড)
function parseInviteLink(link) {
  const s = String(link || '').trim();
  const m = s.match(/(?:discord\.gg\/|discord\.com\/invite\/|discordapp\.com\/invite\/)([A-Za-z0-9-]+)/);
  if (m) return m[1];
  if (/^[A-Za-z0-9-]{2,32}$/.test(s)) return s;
  return null;
}

// একটা টোকেন দিয়ে ভোট দেওয়া (বাটন থাকলে বাটন, না থাকলে রিঅ্যাকশন)
async function voteWithToken(token, idx, target, buttonLabel) {
  const result = { id: idx + 1, tag: null, status: 'failed', detail: '' };
  let client = null;
  try {
    client = new Client({
      checkUpdate: false,
      syncStatus: false,
      patchVoice: false,
      messageCacheMaxSize: 0,
      messageCacheLifetime: 0,
      messageSweepInterval: 0,
      ws: { properties: { "\$os": "Windows", "browser": "Discord Client", "release_channel": "stable" } }
    });
    await client.login(token);
    result.tag = client.user.tag;
    const channel = await client.channels.fetch(target.channelId);
    const msg = await channel.messages.fetch(target.messageId);
    const row = (msg.components || []).find(r => r.components && r.components.length);
    const btn = row ? row.components.find(c => c.type === 2 && (!buttonLabel || (c.label && c.label.toLowerCase().includes(buttonLabel.toLowerCase())))) : null;
    if (btn) {
      await msg.clickButton(btn.customId);
      result.status = 'voted';
      result.detail = 'বাটন: ' + (btn.label || btn.customId);
    } else if (msg.reactions && msg.reactions.cache.size) {
      const first = msg.reactions.cache.first();
      await msg.react(first.emoji);
      result.status = 'voted';
      result.detail = 'রিঅ্যাকশন: ' + first.emoji.name;
    } else {
      result.status = 'failed';
      result.detail = 'ভোটের বাটন/রিঅ্যাকশন পাওয়া যায়নি';
    }
  } catch (e) {
    result.status = 'failed';
    result.detail = e.message || 'অজানা এরর';
  } finally {
    try { if (client) client.destroy(); } catch (e) {}
  }
  return result;
}

// একটা টোকেন দিয়ে সার্ভারে জয়েন (rules form + onboarding অটো, captcha হলে pending থাকবে)
async function joinWithToken(token, idx, inviteCode) {
  const result = { id: idx + 1, tag: null, status: 'failed', detail: '' };
  let client = null;
  try {
    client = new Client({
      checkUpdate: false,
      syncStatus: false,
      patchVoice: false,
      messageCacheMaxSize: 0,
      messageCacheLifetime: 0,
      messageSweepInterval: 0,
      ws: { properties: { "$os": "Windows", "browser": "Discord Client", "release_channel": "stable" } }
    });
    await client.login(token);
    result.tag = client.user.tag;
    let guild = null;
    try {
      guild = await client.acceptInvite(inviteCode, { bypassOnboarding: true, bypassVerify: true });
    } catch (e) {
      // আগেই সার্ভারে থাকলে acceptInvite এরর দিতে পারে — সেটা জয়েন হিসেবেই ধরো
      if (/already/i.test(e.message || '')) {
        result.status = 'joined';
        result.detail = 'আগেই সার্ভারে ছিল';
        return result;
      }
      throw e;
    }
    if (!guild || !guild.id) {
      result.status = 'failed';
      result.detail = 'ইনভাইটটা সার্ভারের না (DM/গ্রুপ হতে পারে)';
      return result;
    }
    await delay(3000);
    let pending = false;
    try {
      const member = await guild.members.fetch(client.user.id);
      pending = !!member.pending;
    } catch (e) {}
    if (pending) {
      result.status = 'captcha-pending';
      result.detail = 'Captcha বাকি আছে — phone-এ login করে solve করো';
    } else {
      result.status = 'joined';
      result.detail = 'সার্ভারে জয়েন হয়েছে' + (guild.name ? ' (' + guild.name + ')' : '');
    }
  } catch (e) {
    result.status = 'failed';
    result.detail = e.message || 'অজানা এরর';
  } finally {
    try { if (client) client.destroy(); } catch (e) {}
  }
  return result;
}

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
  .avatar { width: 44px; height: 44px; border-radius: 50%; background: #5865f2; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 800; flex-shrink: 0; }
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
  .votebox { background: #232428; border: 1px solid #2e2f33; border-radius: 14px; padding: 16px; margin-bottom: 18px; }
  .votebox input { width: 100%; background: #18191c; border: 1px solid #3a3b40; color: #f2f3f5; border-radius: 9px; padding: 11px 13px; font-size: 14px; margin-bottom: 10px; outline: none; }
  .votebox input:focus { border-color: #5865f2; }
  .votebox button { width: 100%; background: #5865f2; color: #fff; border: none; border-radius: 9px; padding: 12px; font-size: 15px; font-weight: 700; cursor: pointer; }
  .votebox button:disabled { background: #4e5058; cursor: wait; }
  .votemsg { margin-top: 11px; font-size: 13.5px; color: #b5bac1; min-height: 18px; }
  .vrow { margin-top: 7px; font-size: 13px; padding: 8px 11px; border-radius: 8px; background: #18191c; word-break: break-word; }
  .vrow.voted { color: #3ba55d; } .vrow.failed { color: #ed4245; } .vrow.captcha-pending { color: #faa81a; }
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
  <h2>🚪 সার্ভারে জয়েন</h2>
  <div class="votebox">
    <input id="joinLink" type="text" placeholder="সার্ভারের ইনভাইট লিংক দাও (discord.gg/xxx)">
    <button id="joinGo" onclick="submitJoin()">সব আইডি দিয়ে সার্ভারে জয়েন করাও</button>
    <div id="joinMsg" class="votemsg"></div>
    <div id="joinResults"></div>
    <div style="margin-top:10px;font-size:12.5px;color:#b5bac1;line-height:1.7;">⚠️ Rules form আর onboarding bot নিজেই করে দেবে। <b style="color:#dbdee1;">Captcha</b> থাকলে bot কিছু করবে না — শুধু ওই ID এর নাম দেখাবে "Captcha বাকি আছে" বলে। তুমি phone-এ login করে captcha solve করবা, তারপর ওই ID ভোট দিতে পারবে।</div>
  </div>
  <h2>🗳️ ভোট</h2>
  <div class="votebox">
    <input id="voteLink" type="text" placeholder="Voting মেসেজের লিংক দাও (discord.com/channels/...)">
    <input id="voteBtn" type="text" placeholder="বাটনের নাম (যদি থাকে — না থাকলে খালি রাখো)">
    <button id="voteGo" onclick="submitVote()">সব আইডি দিয়ে ভোট দাও</button>
    <button id="joinVoteGo" onclick="submitJoinVote()" style="margin-top:10px;background:#3ba55d;">🚪+🗳️ Join + Vote (দুটোই একসাথে)</button>
    <div id="voteMsg" class="votemsg"></div>
    <div id="voteResults"></div>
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
    var vcFor = a.vcSince ? fmtDur(Math.floor((Date.now() - new Date(a.vcSince).getTime()) / 1000)) : '—';
    html += '<div class="card ' + a.status + '">'
      + '<div class="top"><div class="' + avCls + '">' + initial + '</div>'
      + '<div><div class="name">' + esc(a.tag || 'ID ' + a.id) + '</div><div class="idno">অ্যাকাউন্ট #' + a.id + '</div></div></div>'
      + '<span class="pill ' + a.status + '">' + pillText(a.status) + '</span>'
      + '<div class="meta">লগইন: <b>' + (a.loginAt ? fmtTime(new Date(a.loginAt).toISOString()) : '—') + '</b><br>VC-তে আছে: <b>' + vcFor + '</b></div>'
      + (a.error ? '<div class="err">⚠️ ' + esc(a.error) + '</div>' : '')
      + '</div>';
  });
  grid.innerHTML = html;
  document.getElementById('updated').textContent = 'সর্বশেষ আপডেট: ' + new Date().toLocaleTimeString('bn-BD');
}
function submitJoin() {
  var link = document.getElementById('joinLink').value.trim();
  var msg = document.getElementById('joinMsg');
  if (!link) { msg.textContent = 'আগে সার্ভারের ইনভাইট লিংক দাও'; return; }
  msg.textContent = 'জয়েন শুরু হচ্ছে…';
  document.getElementById('joinGo').disabled = true;
  fetch('/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ invite: link }) })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      msg.textContent = d.ok ? ('জয়েন চলছে — মোট ' + d.total + 'টি আইডি') : ('⚠️ ' + d.error);
      if (d.ok) { pollJoin(); } else { document.getElementById('joinGo').disabled = false; }
    })
    .catch(function () { msg.textContent = 'জয়েন পাঠানো যায়নি'; document.getElementById('joinGo').disabled = false; });
}
function pollJoin() {
  fetch('/join-status', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
    var el = document.getElementById('joinResults');
    var html = '';
    j.results.forEach(function (r) {
      var cls = r.status === 'joined' ? 'voted' : (r.status === 'captcha-pending' ? 'captcha-pending' : 'failed');
      var icon = r.status === 'joined' ? '✅' : (r.status === 'captcha-pending' ? '⚠️' : '❌');
      html += '<div class="vrow ' + cls + '">' + icon + ' #' + r.id + ' ' + esc(r.tag || '') + ' — ' + esc(r.detail || r.status) + '</div>';
    });
    el.innerHTML = html;
    if (j.active) { setTimeout(pollJoin, 3000); }
    else { document.getElementById('joinGo').disabled = false; document.getElementById('joinMsg').textContent = 'জয়েন শেষ — ' + j.results.filter(function (r) { return r.status === 'joined'; }).length + 'টি জয়েন, ' + j.results.filter(function (r) { return r.status === 'captcha-pending'; }).length + 'টি captcha বাকি'; }
  });
}
function submitJoinVote() {
  var invite = document.getElementById('joinLink').value.trim();
  var link = document.getElementById('voteLink').value.trim();
  var label = document.getElementById('voteBtn').value.trim();
  var msg = document.getElementById('voteMsg');
  if (!invite) { msg.textContent = 'আগে সার্ভারের ইনভাইট লিংক দাও (উপরের বক্সে)'; return; }
  if (!link) { msg.textContent = 'আগে voting লিংক দাও'; return; }
  msg.textContent = 'Join + Vote শুরু হচ্ছে…';
  document.getElementById('joinVoteGo').disabled = true;
  document.getElementById('voteGo').disabled = true;
  fetch('/join-vote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ invite: invite, link: link, buttonLabel: label }) })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      msg.textContent = d.ok ? ('Join + Vote চলছে — মোট ' + d.total + 'টি আইডি') : ('⚠️ ' + d.error);
      if (d.ok) { pollJoin(); pollVote(); } else { document.getElementById('joinVoteGo').disabled = false; document.getElementById('voteGo').disabled = false; }
    })
    .catch(function () { msg.textContent = 'পাঠানো যায়নি'; document.getElementById('joinVoteGo').disabled = false; document.getElementById('voteGo').disabled = false; });
}
function submitVote() {
  var link = document.getElementById('voteLink').value.trim();
  var label = document.getElementById('voteBtn').value.trim();
  var msg = document.getElementById('voteMsg');
  if (!link) { msg.textContent = 'আগে voting লিংক দাও'; return; }
  msg.textContent = 'ভোট শুরু হচ্ছে…';
  document.getElementById('voteGo').disabled = true;
  fetch('/vote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ link: link, buttonLabel: label }) })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      msg.textContent = d.ok ? ('ভোট চলছে — মোট ' + d.total + 'টি আইডি') : ('⚠️ ' + d.error);
      if (d.ok) { pollVote(); } else { document.getElementById('voteGo').disabled = false; }
    })
    .catch(function () { msg.textContent = 'ভোট পাঠানো যায়নি'; document.getElementById('voteGo').disabled = false; });
}
function pollVote() {
  fetch('/vote-status', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
    var el = document.getElementById('voteResults');
    var html = '';
    j.results.forEach(function (r) { html += '<div class="vrow ' + r.status + '">' + (r.status === 'voted' ? '✅' : (r.status === 'captcha-pending' ? '⚠️' : '❌')) + ' #' + r.id + ' ' + esc(r.tag || '') + ' — ' + esc(r.detail || r.status) + '</div>'; });
    el.innerHTML = html;
    if (j.active) { setTimeout(pollVote, 3000); }
    else { document.getElementById('voteGo').disabled = false; document.getElementById('joinVoteGo').disabled = false; document.getElementById('voteMsg').textContent = 'ভোট শেষ — ' + j.results.filter(function (r) { return r.status === 'voted'; }).length + '/' + j.results.length + 'টি সফল'; }
  });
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

// ভোট শুরু করা — লিংক দিলেই সব টোকেন একটা একটা করে ভোট দেবে
app.post('/vote', async (req, res) => {
  const { link, buttonLabel } = req.body || {};
  const target = parseMessageLink(link);
  if (!target) return res.status(400).json({ ok: false, error: 'সঠিক Discord মেসেজ লিংক দাও' });
  if (!VOTE_TOKENS.length) return res.status(400).json({ ok: false, error: 'কোনো ভোট টোকেন সেট করা নেই — Render এ VOTE_TOKEN_1.. দাও' });
  if (voteJob.active) return res.status(409).json({ ok: false, error: 'একটা ভোট চলছে, শেষ হলে আবার দাও' });
  voteJob = { active: true, link, startedAt: new Date().toISOString(), results: [] };
  res.json({ ok: true, message: 'ভোট শুরু হয়েছে', total: VOTE_TOKENS.length });
  for (let i = 0; i < VOTE_TOKENS.length; i++) {
    const r = await voteWithToken(VOTE_TOKENS[i], i, target, buttonLabel);
    voteJob.results.push(r);
    console.log(`[Vote ${i + 1}/${VOTE_TOKENS.length}] ${r.tag || ('ID ' + r.id)}: ${r.status} — ${r.detail}`);
    await delay(8000); // একটা একটা করে, ৮ সেকেন্ড গ্যাপ (রেট-লিমিট এড়াতে)
  }
  voteJob.active = false;
  console.log('[Vote] শেষ — সফল: ' + voteJob.results.filter(r => r.status === 'voted').length + '/' + voteJob.results.length);
});

// ভোটের লাইভ অবস্থা (ড্যাশবোর্ড দেখায়)
app.get('/vote-status', (req, res) => {
  res.json(voteJob);
});

// সার্ভারে জয়েন শুরু করা — ইনভাইট লিংক দিলেই সব ভোট টোকেন একটা একটা করে জয়েন দেবে
app.post('/join', async (req, res) => {
  const { invite } = req.body || {};
  const code = parseInviteLink(invite);
  if (!code) return res.status(400).json({ ok: false, error: 'সঠিক Discord সার্ভার ইনভাইট লিংক দাও (discord.gg/xxx)' });
  if (!VOTE_TOKENS.length) return res.status(400).json({ ok: false, error: 'কোনো ভোট টোকেন সেট করা নেই — Render এ VOTE_TOKEN_1.. দাও' });
  if (joinJob.active || voteJob.active) return res.status(409).json({ ok: false, error: 'একটা কাজ চলছে, শেষ হলে আবার দাও' });
  joinJob = { active: true, invite, startedAt: new Date().toISOString(), results: [] };
  res.json({ ok: true, message: 'জয়েন শুরু হয়েছে', total: VOTE_TOKENS.length });
  for (let i = 0; i < VOTE_TOKENS.length; i++) {
    const r = await joinWithToken(VOTE_TOKENS[i], i, code);
    joinJob.results.push(r);
    console.log(`[Join ${i + 1}/${VOTE_TOKENS.length}] ${r.tag || ('ID ' + r.id)}: ${r.status} — ${r.detail}`);
    await delay(12000); // একটা একটা করে, ১২ সেকেন্ড গ্যাপ (জয়েন ভারী কাজ, ফ্ল্যাগ এড়াতে)
  }
  joinJob.active = false;
  console.log('[Join] শেষ — জয়েন: ' + joinJob.results.filter(r => r.status === 'joined').length + ', captcha বাকি: ' + joinJob.results.filter(r => r.status === 'captcha-pending').length + '/' + joinJob.results.length);
});

// জয়েনের লাইভ অবস্থা (ড্যাশবোর্ড দেখায়)
app.get('/join-status', (req, res) => {
  res.json(joinJob);
});

// Join + Vote একসাথে — আগে সার্ভারে জয়েন, তারপর শুধু জয়েন-হওয়া আইডি দিয়ে ভোট
app.post('/join-vote', async (req, res) => {
  const { invite, link, buttonLabel } = req.body || {};
  const code = parseInviteLink(invite);
  const target = parseMessageLink(link);
  if (!code) return res.status(400).json({ ok: false, error: 'সঠিক Discord সার্ভার ইনভাইট লিংক দাও' });
  if (!target) return res.status(400).json({ ok: false, error: 'সঠিক Discord মেসেজ লিংক দাও' });
  if (!VOTE_TOKENS.length) return res.status(400).json({ ok: false, error: 'কোনো ভোট টোকেন সেট করা নেই — Render এ VOTE_TOKEN_1.. দাও' });
  if (joinJob.active || voteJob.active) return res.status(409).json({ ok: false, error: 'একটা কাজ চলছে, শেষ হলে আবার দাও' });
  joinJob = { active: true, invite, startedAt: new Date().toISOString(), results: [] };
  voteJob = { active: true, link, startedAt: new Date().toISOString(), results: [] };
  res.json({ ok: true, message: 'Join + Vote শুরু হয়েছে', total: VOTE_TOKENS.length });
  for (let i = 0; i < VOTE_TOKENS.length; i++) {
    const r = await joinWithToken(VOTE_TOKENS[i], i, code);
    joinJob.results.push(r);
    console.log(`[Join ${i + 1}/${VOTE_TOKENS.length}] ${r.tag || ('ID ' + r.id)}: ${r.status} — ${r.detail}`);
    await delay(12000);
  }
  joinJob.active = false;
  const joinedIdx = joinJob.results.map((r, i) => (r.status === 'joined' ? i : -1)).filter(i => i >= 0);
  if (!joinedIdx.length) {
    voteJob.results.push({ id: 0, tag: null, status: 'failed', detail: 'কোনো আইডি জয়েন হয়নি, তাই ভোট দেওয়া হয়নি' });
    voteJob.active = false;
    return;
  }
  // জয়েন হয়নি এমন আইডি — bot কিছু করবে না, শুধু নাম দেখাবে
  joinJob.results.forEach((r) => {
    if (r.status === 'joined') return;
    if (r.status === 'captcha-pending') voteJob.results.push({ id: r.id, tag: r.tag, status: 'captcha-pending', detail: 'Captcha বাকি আছে — vote দেওয়া হয়নি' });
    else voteJob.results.push({ id: r.id, tag: r.tag, status: 'failed', detail: 'Join হয়নি — vote দেওয়া হয়নি' });
  });
  await delay(5000); // জয়েনের পর একটু বিরতি, তারপর ভোট
  for (const i of joinedIdx) {
    const r = await voteWithToken(VOTE_TOKENS[i], i, target, buttonLabel);
    voteJob.results.push(r);
    console.log(`[Vote ${i + 1}/${VOTE_TOKENS.length}] ${r.tag || ('ID ' + r.id)}: ${r.status} — ${r.detail}`);
    await delay(8000);
  }
  voteJob.active = false;
  console.log('[Join+Vote] শেষ — ভোট সফল: ' + voteJob.results.filter(r => r.status === 'voted').length + '/' + voteJob.results.length);
});

app.listen(port, () => console.log(`Server running on port ${port}`));

// মানুষের মতো আচরণ তৈরির জন্য ডিলের ফাংশন
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// একটা আইডির এররে পুরো সার্ভার যাতে না মরে (ক্র্যাশ আইসোলেশন)
process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err && err.message ? err.message : err));
process.on('uncaughtException', (err) => console.error('Uncaught exception:', err && err.message ? err.message : err));

// প্রতিটি টোকেনকে এক এক করে রান করানোর ফাংশন
TOKENS.forEach((token, index) => {
  const startClient = async () => {
    try {
      const client = new Client({
        checkUpdate: false,
        syncStatus: false,
        patchVoice: true, // ভয়েস প্রোটোকল স্ট্যাবল রাখার জন্য
        messageCacheMaxSize: 0, // র‍্যাম বাঁচাতে মেসেজ ক্যাশ বন্ধ
        messageCacheLifetime: 0,
        messageSweepInterval: 0,
        // 🚨 ফিক্সড: \$os সরিয়ে জাস্ট '\$os' স্ট্রিং ফরম্যাটে দেওয়া হয়েছে যাতে কোনো সিনট্যাক্স এরর না আসে
        ws: { properties: { "\$os": "Windows", "browser": "Discord Client", "release_channel": "stable" } }
      });

      client.on('error', (err) => {
        console.error(`[ID ${index + 1}] ক্লায়েন্ট এরর:`, err.message);
        if (states[index].status !== 'in-vc') { states[index].status = 'error'; states[index].error = err.message; }
      });

      // ভিসি-তে জয়েন করার ফাংশন
      const connectToVC = async () => {
        try {
          const channel = await client.channels.fetch(VC_ID);
          if (channel) {
            const connection = await client.voice.joinChannel(channel, {
              selfMute: false, // আনমিউট রাখার জন্য false (Voice XP এর জন্য)
              selfDeaf: false, // Undeaf রাখার জন্য false (Voice XP এর জন্য)
              selfVideo: false // ক্যামেরা অফ থাকবে র‍্যাম বাঁচাতে
            });
            console.log(`[ID ${index + 1}] ${client.user.tag} আনমিউট অবস্থায় ভিসি-তে জয়েন করেছে।`);
            states[index].status = 'in-vc';
            states[index].vcSince = new Date().toISOString();
            states[index].error = null;

            // ডিসকর্ডের ভয়েস গেটওয়ে ড্রপ প্রোটেকশন (Keep-Alive Clicks)
            if (connection) {
              const keepVoiceAlive = () => {
                if (client.ws.status !== 0) return;
                try {
                  connection.setSpeaking(true);
                  setTimeout(() => { try { connection.setSpeaking(false); } catch(e){} }, 1000);
                } catch (e) {}
                setTimeout(keepVoiceAlive, 25000); // প্রতি ২৫ সেকেন্ড পর পর ফেক সিগন্যাল
              };
              keepVoiceAlive();
            }
          }
        } catch (err) {
          console.error(`[ID ${index + 1}] ভিসি জয়েন এরর:`, err.message);
          if (states[index].status !== 'in-vc') { states[index].status = 'error'; states[index].error = err.message; }
          setTimeout(connectToVC, 15000); // এরর আসলে ১৫ সেকেন্ড পর আবার ট্রাই করবে
        }
      };

      client.on('ready', async () => {
        console.log(`[ID ${index + 1}] ${client.user.tag} লগইন সফল!`);
        states[index].tag = client.user.tag;
        states[index].status = 'online';
        states[index].loginAt = new Date().toISOString();
        states[index].error = null;
        await delay(3000); // লগইন হওয়ার ৩ সেকেন্ড পর ভিসি-তে হিট করবে
        await connectToVC();
      });

      // যদি ডিসকর্ড বা রেন্ডার থেকে সেশন ড্রপ করে তবে অটো-রিলগইন পলিসি
      client.on('shardDisconnect', () => {
        console.log(`[ID ${index + 1}] ডিসকানেক্টেড! ৭ সেকেন্ড পর আবার চেষ্টা করা হচ্ছে...`);
        states[index].status = 'offline';
        states[index].vcSince = null;
        setTimeout(() => client.login(token).catch(e => {}), 7000);
      });

      // আইডিগুলো একসাথে লগইন হয়ে ডিসকর্ডের রেট-লিমিটে পড়া এড়াতে ৬ সেকেন্ডের গ্যাপ
      setTimeout(() => {
        client.login(token).catch(err => {
          console.error(`[ID ${index + 1}] লগইন ব্যর্থ!`);
          states[index].status = 'error';
          states[index].error = 'লগইন ব্যর্থ — টোকেন চেক করো';
        });
      }, index * 6000);
    } catch (err) {
      console.error(`[ID ${index + 1}] সেটআপ এরর:`, err.message);
      states[index].status = 'error';
      states[index].error = err.message;
    }
  };

  startClient();
});
