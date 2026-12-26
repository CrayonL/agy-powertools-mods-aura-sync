// 连接 Antigravity 本地 CDP 调试端口：只读采集光效状态 + 托管常驻侧栏设置按钮

import { readFileSync } from 'node:fs';
import { get as httpGet } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  buildDisposeUiScript,
  buildInjectedUiScript,
  buildStatusUpdateScript,
  PAGE_BINDING_NAME,
} from './page-ui.mjs';

const HTTP_TIMEOUT_MS = 2500;
const EVAL_TIMEOUT_MS = 2000;
const TARGET_REFRESH_MS = 3000;

const DOM_SNAPSHOT_EXPRESSION = `(() => {
  const beams = [...document.querySelectorAll('[data-testid="agy-composer-working-beam"]')].map(el => ({
    active: el.dataset.active || 'false',
    palette: el.dataset.palette || '',
    speed: el.dataset.speed || '',
    thickness: el.dataset.thickness || ''
  }));
  const halos = [...document.querySelectorAll('[data-testid="agy-composer-quota-halo"]')].map(el => ({
    tone: el.dataset.tone || '',
    percent: el.dataset.percent ?? null,
    dimmed: el.dataset.dimmed || ''
  }));
  const sidebarRunning = Boolean(document.querySelector('[data-agy-sb-running="true"]'));
  const style = getComputedStyle(document.documentElement);
  const primary = (style.getPropertyValue('--primary') || '').trim();
  const uiMounted = Boolean(globalThis.__ptmodAuraSync);
  return { beams, halos, sidebarRunning, primary, uiMounted };
})()`;

export function getDevToolsPortFile() {
  if (process.env.ANTIGRAVITY_CDP_PORT_FILE) return process.env.ANTIGRAVITY_CDP_PORT_FILE;
  const userDataDir = process.env.ANTIGRAVITY_USER_DATA_DIR
    || join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'Antigravity');
  return join(userDataDir, 'DevToolsActivePort');
}

export function readPowertoolsSettingsSafe() {
  const path = join(homedir(), '.gemini', 'antigravity', 'plugin_data', 'agy-powertools', 'settings.json');
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8'));
    return {
      composerWorkingBeamPalette: parsed.composerWorkingBeamPalette,
      composerWorkingBeamSpeed: parsed.composerWorkingBeamSpeed,
      composerWorkingBeamThickness: parsed.composerWorkingBeamThickness,
      sidebarRunningBeamPalette: parsed.sidebarRunningBeamPalette,
      sidebarRunningBeamSpeed: parsed.sidebarRunningBeamSpeed,
    };
  } catch {
    return {};
  }
}

export function readActiveDebugPort() {
  const raw = readFileSync(getDevToolsPortFile(), 'utf8');
  const firstLine = raw.split(/\r?\n/)[0]?.trim();
  const port = Number(firstLine);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`DevToolsActivePort 端口无效: ${firstLine}`);
  }
  return port;
}

function fetchLoopbackJson(port, path) {
  return new Promise((resolve, reject) => {
    const req = httpGet({ host: '127.0.0.1', port, path, timeout: HTTP_TIMEOUT_MS }, res => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`CDP /json/list 返回 HTTP ${res.statusCode}`));
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (err) { reject(err); }
      });
    });
    req.on('timeout', () => { req.destroy(new Error('CDP /json/list 请求超时')); });
    req.on('error', reject);
  });
}

function isAntigravityUiTarget(target) {
  if (!target || target.type !== 'page' || !target.webSocketDebuggerUrl) return false;
  const url = String(target.url || '');
  if (url.startsWith('devtools://') || url.startsWith('data:') || url.startsWith('about:')) return false;
  const title = String(target.title || '');
  return title.includes('Antigravity') || /^https?:\/\/127\.0\.0\.1:\d+\//.test(url);
}

class CdpPageConnection {
  constructor(wsUrl, onBindingAction) {
    this.wsUrl = wsUrl;
    this.onBindingAction = onBindingAction;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.closed = false;
    this.uiInjected = false;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      const timer = setTimeout(() => { ws.close(); reject(new Error('CDP WebSocket 超时')); }, HTTP_TIMEOUT_MS);
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(); });
      ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('CDP WebSocket 连接失败')); });
      ws.addEventListener('close', () => { this.closed = true; this.rejectAll(new Error('CDP 已关闭')); });
      ws.addEventListener('message', ev => this.handleMessage(ev.data));
    });
  }

  handleMessage(raw) {
    let msg;
    try { msg = JSON.parse(String(raw)); } catch { return; }
    if (msg.method === 'Runtime.bindingCalled' && msg.params?.name === PAGE_BINDING_NAME) {
      this.dispatchBinding(msg.params.payload);
      return;
    }
    if (!msg.id || !this.pending.has(msg.id)) return;
    const entry = this.pending.get(msg.id);
    this.pending.delete(msg.id);
    clearTimeout(entry.timer);
    if (msg.error) { entry.reject(new Error(msg.error.message || 'CDP 调用失败')); return; }
    entry.resolve(msg.result);
  }

  dispatchBinding(payload) {
    if (typeof this.onBindingAction !== 'function') return;
    try {
      const parsed = JSON.parse(String(payload || '{}'));
      void this.onBindingAction(parsed);
    } catch {}
  }

  rejectAll(err) {
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    this.pending.clear();
  }

  send(method, params = {}) {
    if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('CDP 未就绪'));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP ${method} 超时`)); }, EVAL_TIMEOUT_MS);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async ensureUiInjected(initialStatus) {
    await this.send('Runtime.enable');
    await this.send('Runtime.addBinding', { name: PAGE_BINDING_NAME });
    await this.send('Runtime.evaluate', { expression: buildInjectedUiScript(initialStatus) });
    this.uiInjected = true;
  }

  pushUiStatus(status) {
    if (!this.uiInjected || this.closed) return Promise.resolve();
    return this.send('Runtime.evaluate', { expression: buildStatusUpdateScript(status) }).catch(() => {});
  }

  disposeUi() {
    if (!this.uiInjected || this.closed) return Promise.resolve();
    return this.send('Runtime.evaluate', { expression: buildDisposeUiScript() }).catch(() => {});
  }

  evaluateSnapshot() {
    return this.send('Runtime.evaluate', { expression: DOM_SNAPSHOT_EXPRESSION, returnByValue: true })
      .then(res => res?.result?.value || null);
  }

  close() {
    this.closed = true;
    this.rejectAll(new Error('CDP 连接关闭'));
    if (this.ws) { try { this.ws.close(); } catch {} this.ws = null; }
  }
}

export class AntigravityCdpObserver {
  constructor(options = {}) {
    this.onPageAction = options.onPageAction || null;
    this.getInitialStatus = options.getInitialStatus || (() => ({}));
    this.connections = new Map();
    this.lastRefreshAt = 0;
    this.lastPort = 0;
  }

  async syncTargets(force = false) {
    const now = Date.now();
    if (!force && this.connections.size > 0 && now - this.lastRefreshAt < TARGET_REFRESH_MS) return;
    this.lastRefreshAt = now;
    const port = readActiveDebugPort();
    if (port !== this.lastPort) {
      await this.closeAll();
      this.lastPort = port;
    }
    const targets = await fetchLoopbackJson(port, '/json/list');
    const validUrls = new Set(targets.filter(isAntigravityUiTarget).map(t => t.webSocketDebuggerUrl));

    for (const [url, conn] of this.connections) {
      if (!validUrls.has(url) || conn.closed) { conn.close(); this.connections.delete(url); }
    }
    for (const url of validUrls) {
      if (this.connections.has(url)) continue;
      const conn = new CdpPageConnection(url, this.onPageAction);
      try {
        await conn.connect();
        await conn.ensureUiInjected(this.getInitialStatus());
        this.connections.set(url, conn);
      } catch {
        conn.close();
      }
    }
  }

  async pollSnapshots() {
    await this.syncTargets(this.connections.size === 0);
    if (this.connections.size === 0) return [];
    const entries = [...this.connections.entries()];
    const results = await Promise.all(entries.map(async ([url, conn]) => {
      try {
        const snap = await conn.evaluateSnapshot();
        // 页面刷新或重绘后自动补挂载常驻按钮
        if (snap && snap.uiMounted === false) {
          await conn.ensureUiInjected(this.getInitialStatus());
        }
        return snap;
      } catch {
        conn.close();
        this.connections.delete(url);
        return null;
      }
    }));
    return results.filter(Boolean);
  }

  broadcastStatus(status) {
    for (const conn of this.connections.values()) {
      void conn.pushUiStatus(status);
    }
  }

  async closeAll() {
    const conns = [...this.connections.values()];
    this.connections.clear();
    await Promise.all(conns.map(async conn => {
      await conn.disposeUi();
      conn.close();
    }));
  }
}
