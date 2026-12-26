// Antigravity Sidecar 侧栏设置面板 HTTP 服务（127.0.0.1 + 令牌鉴权，纯 DOM API 零 innerHTML）

import { timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';

const MAX_BODY_BYTES = 4096;

function findPreloadJs(env = process.env) {
  const candidates = [
    env.ANTIGRAVITY_APP_DATA_DIR && join(env.ANTIGRAVITY_APP_DATA_DIR, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
    join(homedir(), '.gemini', 'antigravity', 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
  ].filter(Boolean);
  for (const p of candidates) {
    if (existsSync(p)) {
      try { return readFileSync(p, 'utf8'); } catch {}
    }
  }
  return '';
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > MAX_BODY_BYTES) { reject(new Error('请求体过大')); req.destroy(); }
    });
    req.on('end', () => {
      if (!raw.trim()) { resolve({}); return; }
      try { resolve(JSON.parse(raw)); } catch { reject(new Error('JSON 格式无效')); }
    });
    req.on('error', reject);
  });
}

export function isAuthorizedRequest(req, url, expectedToken) {
  const clean = typeof expectedToken === 'string' ? expectedToken.trim() : '';
  if (!clean) return false;
  const headerVal = req.headers['x-sidecar-token'];
  const provided = String((Array.isArray(headerVal) ? headerVal[0] : headerVal) || url.searchParams.get('token') || '');
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(clean, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

function renderPanelHtml(version) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Aura Sync</title>
<script src="/preload.js"></script>
<style>
  :root { color-scheme: light dark; font-family: "Segoe UI", system-ui, sans-serif; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 14px; font-size: 13px; color: var(--foreground, #f1f5f9); background: var(--background, #0d1016); }
  .hero { border-radius: 14px; padding: 14px; margin-bottom: 12px; border: 1px solid var(--border, #262c38); background: var(--card, #141923); }
  .ribbon { height: 5px; border-radius: 999px; margin-bottom: 11px; background-size: 200% 100%; background-image: linear-gradient(90deg,#4285f4,#9b72cb,#ea4335,#fa8c33,#fabd05,#33a854,#4285f4); }
  .ribbon[data-running="true"] { animation: auraFlow 2.6s linear infinite; }
  @keyframes auraFlow { 0% { background-position: 0% 50%; } 100% { background-position: 200% 50%; } }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .title { font-weight: 600; font-size: 14px; display: flex; align-items: center; gap: 7px; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #64748b; }
  .dot.ok { background: #10b981; box-shadow: 0 0 8px rgba(16,185,129,.55); }
  .dot.warn { background: #f59e0b; box-shadow: 0 0 8px rgba(245,158,11,.55); }
  .dot.err { background: #ef4444; }
  .pill { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(148,163,184,.14); color: var(--muted-foreground, #94a3b8); }
  .pill.on { background: rgba(16,185,129,.16); color: #10b981; }
  .sub { color: var(--muted-foreground, #94a3b8); font-size: 12px; margin-top: 6px; line-height: 1.5; }
  .warn-box { margin-top: 10px; padding: 9px 11px; border-radius: 10px; border: 1px solid rgba(245,158,11,.42); background: rgba(245,158,11,.12); font-size: 12px; line-height: 1.5; }
  .card { border-radius: 14px; padding: 4px 12px; margin-bottom: 12px; border: 1px solid var(--border, #262c38); background: var(--card, #141923); }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 0; border-top: 1px solid rgba(148,163,184,.12); }
  .row:first-child { border-top: none; }
  .row.col { flex-direction: column; align-items: stretch; gap: 8px; }
  .row-head { display: flex; align-items: center; justify-content: space-between; }
  .label { font-size: 12.5px; font-weight: 500; }
  .switch { position: relative; width: 36px; height: 20px; border-radius: 999px; border: none; padding: 2px; background: rgba(148,163,184,.28); cursor: pointer; transition: background-color .18s ease; }
  .switch[aria-checked="true"] { background: var(--primary, #3b82f6); }
  .switch i { display: block; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .18s ease; }
  .switch[aria-checked="true"] i { transform: translateX(16px); }
  .seg { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 4px; padding: 3px; border-radius: 9px; background: rgba(148,163,184,.1); }
  .seg button { border: none; border-radius: 7px; padding: 6px 8px; background: transparent; color: var(--muted-foreground, #94a3b8); font-size: 11.5px; font-weight: 500; cursor: pointer; }
  .seg button[aria-pressed="true"] { background: var(--background, #0d1016); color: var(--foreground, #fff); box-shadow: 0 1px 4px rgba(0,0,0,.22); }
  input[type="range"] { width: 100%; accent-color: var(--primary, #3b82f6); cursor: pointer; }
  .actions { display: flex; gap: 8px; margin-top: 10px; }
  .act { flex: 1; height: 34px; border-radius: 9px; border: 1px solid var(--border, #262c38); font-size: 12.5px; font-weight: 500; cursor: pointer; }
  .act.pri { border-color: transparent; background: linear-gradient(135deg,#3b82f6,#8b5cf6); color: #fff; }
  .act.sec { background: transparent; color: inherit; }
  .dev { display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-top: 1px dashed rgba(148,163,184,.15); font-size: 12px; }
  .dev:first-child { border-top: none; }
</style>
</head>
<body>
  <section class="hero">
    <div class="ribbon" id="ribbon"></div>
    <div class="head">
      <span class="title"><span class="dot" id="dot"></span><span>Aura Sync ${version}</span></span>
      <span class="pill" id="live-pill">检测中</span>
    </div>
    <div class="sub" id="status-line">正在连接 Aura SDK 与 Antigravity...</div>
    <div class="warn-box" id="warn-box" hidden></div>
    <div class="actions">
      <button type="button" class="act pri" id="test-btn">测试流光 5 秒</button>
      <button type="button" class="act sec" id="probe-btn">重新扫描设备</button>
    </div>
  </section>

  <section class="card">
    <div class="row"><span class="label">启用光效同步</span><button type="button" class="switch" id="sw-enabled" role="switch" aria-checked="true"><i></i></button></div>
    <div class="row col"><span class="label">同步方向</span><div class="seg" id="seg-dir"></div></div>
    <div class="row"><span class="label">侧栏后台会话也联动</span><button type="button" class="switch" id="sw-sidebar" role="switch" aria-checked="true"><i></i></button></div>
    <div class="row col"><span class="label">同步设备范围</span><div class="seg" id="seg-device"></div></div>
    <div class="row col"><span class="label">键盘流光形态</span><div class="seg" id="seg-style"></div></div>
    <div class="row col"><span class="label">空闲时行为</span><div class="seg" id="seg-idle"></div></div>
    <div class="row col">
      <div class="row-head"><span class="label">亮度上限</span><span class="pill" id="bri-val">100%</span></div>
      <input type="range" id="opt-brightness" min="10" max="100" step="5" value="100" />
    </div>
  </section>

  <section class="card">
    <div class="row"><span class="label">已检测华硕 Aura 设备</span></div>
    <div id="dev-list" class="sub" style="padding-bottom:8px">正在扫描...</div>
  </section>

<script>
(() => {
  const token = new URLSearchParams(location.search).get('token') || '';
  const $ = id => document.getElementById(id);
  const authUrl = p => p + (token ? '?token=' + encodeURIComponent(token) : '');
  const headers = json => {
    const h = {};
    if (json) h['Content-Type'] = 'application/json';
    if (token) h['x-sidecar-token'] = token;
    return h;
  };
  const GRADS = {
    gemini: 'linear-gradient(90deg,#4285f4,#9b72cb,#ea4335,#fa8c33,#fabd05,#33a854,#4285f4)',
    aurora: 'linear-gradient(90deg,#29e09e,#26bdf9,#7561f9,#db70f9,#29e09e)',
    colorful: 'linear-gradient(90deg,#33d170,#2e94f2,#ad57f2,#fa57a3,#fa9e38,#33d170)',
    neon: 'linear-gradient(90deg,#00d6fa,#4766ff,#d133fa,#fa3394,#00d6fa)',
    waiting: 'linear-gradient(90deg,#d97706,#f59e0b,#fbbf24,#f59e0b,#d97706)',
  };

  function initSeg(id, items, key) {
    const box = $(id);
    const btns = items.map(it => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = it.label;
      b.dataset.value = it.value;
      b.addEventListener('click', () => savePatch({ [key]: it.value }));
      box.appendChild(b);
      return b;
    });
    return val => btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === val)));
  }

  const setDir = initSeg('seg-dir', [{ value: 'ui-to-aura', label: '流光 → 键盘' }, { value: 'aura-to-ui', label: '奥创 → 输入框' }, { value: 'bidirectional', label: '智能双向' }], 'direction');
  const setDev = initSeg('seg-device', [{ value: 'keyboard', label: '仅键盘' }, { value: 'peripherals', label: '含外设' }, { value: 'all', label: '含 A 面矩阵' }], 'device');
  const setStyle = initSeg('seg-style', [{ value: 'perimeter', label: '四周流光' }, { value: 'wave', label: '横向扫光' }, { value: 'pulse', label: '循环呼吸' }], 'style');
  const setIdle = initSeg('seg-idle', [{ value: 'release', label: '恢复原灯效' }, { value: 'quota', label: '显示额度条' }], 'idle');

  function applyStatus(data) {
    const cfg = data.settings || {};
    const s = data.lastState || {};
    const theme = data.auraTheme || {};
    const dir = cfg.direction || 'ui-to-aura';
    const warn = data.auraError || (dir === 'aura-to-ui' ? '' : data.wdlWarning) || '';
    const useAuraGrad = dir === 'aura-to-ui' || (dir === 'bidirectional' && !s.active);
    const cols = Array.isArray(theme.colors) && theme.colors.length >= 2 ? theme.colors : null;
    $('dot').className = 'dot ' + (data.auraError ? 'err' : (warn ? 'warn' : (data.cdpConnected ? 'ok' : 'warn')));
    $('ribbon').style.backgroundImage = useAuraGrad && cols ? ('linear-gradient(90deg,' + cols.concat(cols[0]).join(',') + ')') : (GRADS[s.palette] || GRADS.gemini);
    $('ribbon').dataset.running = cfg.enabled && (s.active || useAuraGrad) ? 'true' : 'false';
    $('live-pill').textContent = !cfg.enabled ? '已暂停' : (dir === 'aura-to-ui' ? (theme.label || '奥创同步') : (s.active ? ('流光 · ' + (s.palette || 'gemini')) : ('额度 ' + (s.quotaPercent >= 0 ? s.quotaPercent + '%' : '--'))));
    $('status-line').textContent = data.auraError ? ('Aura 异常: ' + data.auraError) : ('方向: ' + dir + ' · 控制权: ' + (data.controlState || 'released'));
    $('warn-box').hidden = !warn;
    $('warn-box').textContent = warn;
    $('sw-enabled').setAttribute('aria-checked', String(cfg.enabled !== false));
    setDir(dir);
    $('sw-sidebar').setAttribute('aria-checked', String(Boolean(cfg.includeSidebar)));
    setDev(cfg.device || 'keyboard');
    setStyle(cfg.style || 'perimeter');
    setIdle(cfg.idle || 'release');
    $('opt-brightness').value = String(cfg.brightness || 100);
    $('bri-val').textContent = (cfg.brightness || 100) + '%';

    const list = $('dev-list');
    list.replaceChildren();
    const devs = Array.isArray(data.devices) ? data.devices : [];
    if (!devs.length) { list.textContent = '未检测到 Aura Sync 设备'; return; }
    for (const d of devs) {
      const row = document.createElement('div');
      row.className = 'dev';
      const l = document.createElement('span');
      l.textContent = d.name + ' (' + d.lights + '灯)';
      const r = document.createElement('span');
      r.className = 'pill' + (d.selected ? ' on' : '');
      r.textContent = d.selected ? '已同步' : '未启用';
      row.append(l, r);
      list.appendChild(row);
    }
  }

  async function poll() {
    if (document.hidden) return;
    try { const r = await fetch(authUrl('/api/status'), { headers: headers(false) }); if (r.ok) applyStatus(await r.json()); } catch {}
  }
  async function savePatch(patch) {
    try { const r = await fetch(authUrl('/api/settings'), { method: 'POST', headers: headers(true), body: JSON.stringify(patch) }); if (r.ok) applyStatus(await r.json()); } catch {}
  }

  $('sw-enabled').addEventListener('click', () => savePatch({ enabled: $('sw-enabled').getAttribute('aria-checked') !== 'true' }));
  $('sw-sidebar').addEventListener('click', () => savePatch({ includeSidebar: $('sw-sidebar').getAttribute('aria-checked') !== 'true' }));
  $('opt-brightness').addEventListener('input', e => { $('bri-val').textContent = e.target.value + '%'; });
  $('opt-brightness').addEventListener('change', e => savePatch({ brightness: Number(e.target.value) }));
  $('test-btn').addEventListener('click', async () => {
    const r = await fetch(authUrl('/api/test-beam'), { method: 'POST', headers: headers(true), body: '{}' });
    if (r.ok) applyStatus(await r.json());
  });
  $('probe-btn').addEventListener('click', async () => {
    const r = await fetch(authUrl('/api/probe'), { method: 'POST', headers: headers(true), body: '{}' });
    if (r.ok) applyStatus(await r.json());
  });

  void poll();
  setInterval(poll, 2000);
})();
</script>
</body>
</html>`;
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

export function startSidecarWebUi(options = {}) {
  const port = Number(options.port ?? process.env.ANTIGRAVITY_SIDECAR_WEB_PORT ?? 0);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return Promise.resolve({ close: async () => {}, port: 0 });
  }
  const token = String(options.token ?? process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN ?? '');
  const version = String(options.version || '1.0.0');
  const preloadJs = findPreloadJs(options.env || process.env);

  const server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    if (req.method === 'GET' && url.pathname === '/preload.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(preloadJs);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderPanelHtml(version));
      return;
    }
    if (!isAuthorizedRequest(req, url, token)) {
      sendJson(res, 401, { error: 'unauthorized' });
      return;
    }
    try {
      await routeApiRequest(req, res, url, options);
    } catch (err) {
      sendJson(res, 500, { error: err?.message || 'internal error' });
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      resolve({
        port: server.address().port,
        close: () => new Promise(done => server.close(() => done())),
      });
    });
  });
}

async function routeApiRequest(req, res, url, handlers) {
  if (req.method === 'GET' && url.pathname === '/api/status') {
    sendJson(res, 200, handlers.getStatus());
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/settings') {
    const body = await readJsonBody(req);
    sendJson(res, 200, await handlers.onUpdateSettings(body));
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/test-beam') {
    sendJson(res, 200, await handlers.onTestBeam());
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/probe') {
    sendJson(res, 200, await handlers.onProbe());
    return;
  }
  sendJson(res, 404, { error: 'not found' });
}
