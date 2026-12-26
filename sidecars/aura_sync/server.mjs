// agy-powertools-mods-aura-sync Sidecar 主入口（由 Antigravity 自动后台静默托管）

import { existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { get as httpGet } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readAuraThemeSafe } from './aura-profile.mjs';
import {
  buildPayloadSignature,
  parseLastProfileExclusiveMode,
  parseProbeOutput,
  resolveWorkerPayload,
} from './beam-state.mjs';
import { AntigravityCdpObserver, readPowertoolsSettingsSafe } from './cdp-client.mjs';
import { createSettingsStore } from './settings.mjs';
import { startSidecarWebUi } from './sidecar-ui.mjs';

const SIDECAR_DIR = dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = dirname(dirname(SIDECAR_DIR));
const WORKER_SRCS = [join(SIDECAR_DIR, 'aura-com.cs'), join(SIDECAR_DIR, 'aura-worker.cs')];
const WORKER_BIN_DIR = join(SIDECAR_DIR, 'bin');
const WORKER_EXE = join(WORKER_BIN_DIR, 'aura-worker.exe');
const CSC_PATH = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
const POLL_MS = 120;
const SETTINGS_POLL_MS = 2000;
const TEST_BEAM_MS = 5000;
const WORKER_RESTART_DELAY_MS = 3000;
const LS_WATCHDOG_MS = 5000;

function readPluginVersion() {
  try { return JSON.parse(readFileSync(join(PLUGIN_DIR, 'plugin.json'), 'utf8')).version || '1.0.0'; }
  catch { return '1.0.0'; }
}

function installEpipeGuard() {
  const isEpipe = err => err?.code === 'EPIPE';
  for (const s of [process.stdout, process.stderr]) {
    s?.on?.('error', err => { if (!isEpipe(err)) throw err; });
  }
  process.on('uncaughtException', err => { if (!isEpipe(err)) console.error('[aura-sync] uncaught:', err); });
  process.on('unhandledRejection', err => { if (!isEpipe(err)) console.error('[aura-sync] rejection:', err); });
}

export function ensureWorkerBuilt() {
  const exeMtime = existsSync(WORKER_EXE) ? statSync(WORKER_EXE).mtimeMs : 0;
  const needBuild = !exeMtime || WORKER_SRCS.some(src => existsSync(src) && statSync(src).mtimeMs > exeMtime);
  if (!needBuild) return WORKER_EXE;
  if (!existsSync(CSC_PATH)) {
    throw new Error(`未找到预编译引擎且缺少 .NET 64 位编译器 (${CSC_PATH})`);
  }
  mkdirSync(WORKER_BIN_DIR, { recursive: true });
  const res = spawnSync(CSC_PATH, ['/nologo', '/platform:x64', '/optimize+', `/out:${WORKER_EXE}`, ...WORKER_SRCS], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (res.status !== 0) {
    throw new Error(`编译 aura-worker.exe 失败: ${(res.stderr || res.stdout || '').trim()}`);
  }
  return WORKER_EXE;
}

function checkSystemWarnings() {
  if (process.platform !== 'win32') return '当前仅支持 Windows 平台的华硕 Aura Sync 设备。';
  const warnings = [];
  const profilePath = 'C:\\Program Files (x86)\\LightingService\\LastProfile.xml';
  try {
    const exclusive = parseLastProfileExclusiveMode(readFileSync(profilePath, 'utf8'));
    if (exclusive === 0) {
      warnings.push('奥创「游戏内光效」开关当前已关闭（exclusivemode=0），Aura SDK 无法接管键盘：请打开 Armoury Crate -> 灯效 & Aura Sync -> Aura 灯效 -> 打开「游戏内光效」开关。');
    }
  } catch {}
  const res = spawnSync('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Lighting\\Providers', '/v', '1'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (res.status === 0 && String(res.stdout || '').includes('WindowsLighting')) {
    warnings.push('检测到 Windows 动态光效优先级排在华硕前面：请在「Windows 设置 -> 个性化 -> 动态光效 -> 背景光控制」中把 ASUS / Armoury Crate 拖到最上方。');
  }
  return warnings.join('\n');
}

function probeAuraDevices(exePath, deviceFilter) {
  const res = spawnSync(exePath, ['--probe', `--device=${deviceFilter}`], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 8000,
  });
  if (res.status !== 0) {
    const err = (res.stderr || res.stdout || 'Aura SDK 探测失败').trim();
    return { devices: [], error: err };
  }
  return { devices: parseProbeOutput(res.stdout), error: '' };
}

function startLsWatchdog(lsAddress, onLost) {
  if (!lsAddress) return () => {};
  let failures = 0;
  const timer = setInterval(() => {
    const [host, portStr] = lsAddress.split(':');
    const req = httpGet({ host: host || '127.0.0.1', port: Number(portStr), path: '/healthz', timeout: 2000 }, res => {
      res.resume();
      failures = 0;
    });
    req.on('error', () => {
      if (++failures >= 3) onLost('language-server-exited');
    });
    req.on('timeout', () => { req.destroy(); });
  }, LS_WATCHDOG_MS);
  timer.unref();
  return () => clearInterval(timer);
}

class AuraSyncRuntime {
  constructor() {
    this.version = readPluginVersion();
    this.settings = createSettingsStore();
    this.observer = new AntigravityCdpObserver({
      getInitialStatus: () => this.getStatus(),
      onPageAction: action => this.handlePageAction(action),
    });
    this.exePath = '';
    this.worker = null;
    this.stopped = false;
    this.devices = [];
    this.auraError = '';
    this.controlState = 'released';
    this.cdpConnected = false;
    this.lastState = null;
    this.lastSig = '';
    this.lastUiSig = '';
    this.testBeamUntil = 0;
    this.restartTimer = null;
    this.wdlWarning = checkSystemWarnings();
    this.auraTheme = readAuraThemeSafe();
  }

  initEngine() {
    if (process.platform !== 'win32') {
      this.auraError = '仅支持 Windows + ASUS Aura Sync';
      return;
    }
    try {
      this.exePath = ensureWorkerBuilt();
      this.runProbe();
      this.spawnWorker();
    } catch (err) {
      this.auraError = err?.message || String(err);
    }
  }

  runProbe() {
    if (!this.exePath) return this.getStatus();
    const res = probeAuraDevices(this.exePath, this.settings.get().device);
    this.devices = res.devices;
    this.auraError = res.error;
    this.wdlWarning = checkSystemWarnings();
    return this.getStatus();
  }

  spawnWorker() {
    if (this.stopped || !this.exePath || this.auraError) return;
    const proc = spawn(this.exePath, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    this.worker = proc;
    this.lastSig = '';

    proc.stdout.setEncoding('utf8').on('data', chunk => {
      for (const line of chunk.trim().split(/\r?\n/)) {
        if (line.includes('control=acquired')) {
          this.controlState = 'acquired';
          this.wdlWarning = checkSystemWarnings();
          this.broadcastUiStatus(true);
        } else if (line.includes('control=released') || line.includes('control=revoked')) {
          this.controlState = 'released';
          this.broadcastUiStatus(true);
        } else if (line.includes('control=denied')) {
          this.controlState = 'denied';
          this.wdlWarning = checkSystemWarnings() || 'Aura SDK 控制权被奥创拒绝：请在 Armoury Crate -> Aura 灯效 中打开「游戏内光效」开关。';
          this.broadcastUiStatus(true);
        }
      }
    });
    proc.stderr.setEncoding('utf8').on('data', chunk => {
      const msg = chunk.trim();
      if (msg) this.auraError = msg;
    });
    proc.on('exit', () => {
      if (this.worker === proc) this.worker = null;
      this.controlState = 'released';
      if (!this.stopped) {
        this.restartTimer = setTimeout(() => this.spawnWorker(), WORKER_RESTART_DELAY_MS);
      }
    });
  }

  broadcastUiStatus(force = false) {
    const status = this.getStatus();
    const themeSig = `${this.auraTheme?.label || ''}:${(this.auraTheme?.colors || []).join(',')}`;
    const uiSig = `${this.lastSig}|${this.controlState}|${this.cdpConnected ? 1 : 0}|${this.wdlWarning}|${this.auraError}|${this.devices.length}|${themeSig}`;
    if (!force && uiSig === this.lastUiSig) return;
    this.lastUiSig = uiSig;
    this.observer.broadcastStatus(status);
  }

  handlePageAction(action) {
    if (!action || typeof action !== 'object') return;
    if (action.type === 'settings') {
      this.updateSettings(action.payload);
      return;
    }
    if (action.type === 'test-beam') {
      this.triggerTestBeam();
      return;
    }
    if (action.type === 'probe') {
      this.runProbe();
      this.broadcastUiStatus(true);
      return;
    }
    if (action.type === 'refresh') {
      this.wdlWarning = checkSystemWarnings();
      this.auraTheme = readAuraThemeSafe();
      this.broadcastUiStatus(true);
    }
  }

  pushState(state) {
    this.lastState = state;
    const sig = buildPayloadSignature(state);
    if (sig === this.lastSig || !this.worker?.stdin?.writable) return;
    this.lastSig = sig;
    try { this.worker.stdin.write(`${JSON.stringify(state)}\n`); } catch {}
    this.broadcastUiStatus();
  }

  async runLoop() {
    let ptSettings = {};
    let lastPtAt = 0;
    while (!this.stopped) {
      const now = Date.now();
      if (now - lastPtAt >= SETTINGS_POLL_MS) {
        ptSettings = readPowertoolsSettingsSafe();
        this.wdlWarning = checkSystemWarnings();
        this.auraTheme = readAuraThemeSafe();
        lastPtAt = now;
        this.broadcastUiStatus();
      }
      let snapshots = [];
      try {
        snapshots = await this.observer.pollSnapshots();
        this.cdpConnected = snapshots.length > 0;
      } catch {
        this.cdpConnected = false;
      }
      const payload = resolveWorkerPayload(snapshots, {
        powertoolsSettings: ptSettings,
        pluginSettings: this.settings.get(),
        testBeamActive: now < this.testBeamUntil,
      });
      this.pushState(payload);
      await new Promise(resolve => setTimeout(resolve, POLL_MS));
    }
  }

  getStatus() {
    return {
      version: this.version,
      settings: this.settings.get(),
      devices: this.devices,
      auraError: this.auraError,
      controlState: this.controlState,
      cdpConnected: this.cdpConnected,
      lastState: this.lastState,
      wdlWarning: this.wdlWarning,
      auraTheme: this.auraTheme,
    };
  }

  triggerTestBeam() {
    this.testBeamUntil = Date.now() + TEST_BEAM_MS;
    if (this.lastState) this.pushState({ ...this.lastState, active: true, source: 'test-beam' });
    this.broadcastUiStatus(true);
    return this.getStatus();
  }

  updateSettings(patch) {
    const prevDevice = this.settings.get().device;
    const next = this.settings.update(patch);
    if (next.device !== prevDevice) this.runProbe();
    this.broadcastUiStatus(true);
    return this.getStatus();
  }

  async stop() {
    if (this.stopped) return;
    this.stopped = true;
    if (this.restartTimer) clearTimeout(this.restartTimer);
    await this.observer.closeAll();
    if (this.worker) {
      try { this.worker.stdin.end(); } catch {}
      const ref = this.worker;
      setTimeout(() => { if (!ref.killed) ref.kill(); }, 500);
    }
  }
}

const isMain = (() => {
  try {
    return Boolean(process.argv[1]) && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (isMain) {
  installEpipeGuard();
  if (process.argv.includes('--build-only')) {
    const exe = ensureWorkerBuilt();
    const res = probeAuraDevices(exe, 'keyboard');
    console.log(JSON.stringify({ exe, devices: res.devices, error: res.error }, null, 2));
    process.exit(res.error ? 1 : 0);
  }

  const runtime = new AuraSyncRuntime();
  runtime.initEngine();
  const webUi = await startSidecarWebUi({
    version: runtime.version,
    getStatus: () => runtime.getStatus(),
    onUpdateSettings: patch => runtime.updateSettings(patch),
    onTestBeam: () => runtime.triggerTestBeam(),
    onProbe: () => runtime.runProbe(),
  });

  const stopWatchdog = startLsWatchdog(process.env.ANTIGRAVITY_LS_ADDRESS, () => shutdown());
  let shuttingDown = false;
  async function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    stopWatchdog();
    await runtime.stop();
    try { await webUi.close(); } catch {}
    process.exit(0);
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  await runtime.runLoop();
}
