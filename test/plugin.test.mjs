import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  hslToHex,
  parseAuraProfileXml,
  parseAuraScriptXml,
  parseWindowsLightingColor,
} from '../sidecars/aura_sync/aura-profile.mjs';
import {
  buildPayloadSignature,
  parseCssColorToRgb,
  parseLastProfileExclusiveMode,
  parseProbeOutput,
  resolveWorkerPayload,
} from '../sidecars/aura_sync/beam-state.mjs';
import {
  buildDisposeUiScript,
  buildInjectedUiScript,
  buildStatusUpdateScript,
} from '../sidecars/aura_sync/page-ui.mjs';
import { createSettingsStore, sanitizeSettings } from '../sidecars/aura_sync/settings.mjs';
import { startSidecarWebUi } from '../sidecars/aura_sync/sidecar-ui.mjs';

test('settingsStore 持久化并过滤非法配置项', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aura-sync-test-'));
  try {
    const store = createSettingsStore(join(dir, 'settings.json'));
    assert.equal(store.get().device, 'keyboard');
    assert.equal(store.get().includeSidebar, true);

    const updated = store.update({ direction: 'bidirectional', device: 'peripherals', style: 'pulse', brightness: 150, idle: 'invalid' });
    assert.equal(updated.direction, 'bidirectional');
    assert.equal(updated.device, 'peripherals');
    assert.equal(updated.style, 'pulse');
    assert.equal(updated.brightness, 100);
    assert.equal(updated.idle, 'release');

    const reloaded = createSettingsStore(join(dir, 'settings.json')).get();
    assert.equal(reloaded.direction, 'bidirectional');
    assert.equal(reloaded.device, 'peripherals');
    assert.equal(reloaded.style, 'pulse');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parseProbeOutput 解析多类华硕 Aura 设备', () => {
  const sample = [
    'AURA_PROBE_START count=3',
    'DEVICE name=WallPaper type=0x15000 category=wallpaper width=16 height=1 lights=16 selected=false',
    'DEVICE name=NotebookKeyboard type=0xF8900 category=matrix width=68 height=34 lights=2312 selected=false',
    'DEVICE name=WindowsLighting_LED type=0x81000 category=keyboard width=51 height=14 lights=714 selected=true',
    'AURA_PROBE_END',
  ].join('\n');
  const devices = parseProbeOutput(sample);
  assert.equal(devices.length, 3);
  assert.equal(devices[1].category, 'matrix');
  assert.equal(devices[2].category, 'keyboard');
  assert.equal(devices[2].selected, true);
});

test('resolveWorkerPayload 正确合并插件设置、waiting 优先与侧栏联动', () => {
  const snaps = [{
    beams: [{ active: 'false', palette: 'gemini', speed: '100', thickness: '200' }],
    halos: [{ tone: 'ok', percent: '87' }],
    primary: '#009FFF',
    sidebarRunning: true,
  }];
  const p = resolveWorkerPayload(snaps, {
    powertoolsSettings: { composerWorkingBeamPalette: 'gemini', sidebarRunningBeamPalette: 'aurora', sidebarRunningBeamSpeed: 160 },
    pluginSettings: sanitizeSettings({ includeSidebar: true, device: 'keyboard', style: 'wave', brightness: 80 }),
  });
  assert.equal(p.active, true);
  assert.equal(p.source, 'sidebar-beam');
  assert.equal(p.palette, 'aurora');
  assert.equal(p.speed, 160);
  assert.equal(p.style, 'wave');
  assert.equal(p.brightness, 80);
  assert.deepEqual(parseCssColorToRgb('#009FFF'), [0, 159, 255]);
  assert.notEqual(buildPayloadSignature(p), buildPayloadSignature({ ...p, active: false }));
});

test('parseLastProfileExclusiveMode 准确识别奥创游戏内光效开关状态', () => {
  assert.equal(parseLastProfileExclusiveMode('<root><exclusivemode>0</exclusivemode></root>'), 0);
  assert.equal(parseLastProfileExclusiveMode('<root><exclusivemode>1</exclusivemode></root>'), 1);
  assert.equal(parseLastProfileExclusiveMode('<root></root>'), null);
});

test('aura-profile 正确解析奥创彩虹/静态 XML 与 Windows 动态光效颜色', () => {
  assert.equal(hslToHex(0, 1, 0.5), '#ff0000');
  assert.equal(hslToHex(240, 1, 0.5), '#0000ff');
  assert.equal(parseWindowsLightingColor(0xff009fff), '#009fff');

  const rainbowXml = '<root><effect key="RainbowSingleEff0"><freq>0.25</freq><slot key="HUE"/></effect></root>';
  const profileXml = '<root><mode key="100"><start_end_color_cycle_start>0</start_end_color_cycle_start><start_end_color_cycle_end>0.75</start_end_color_cycle_end></mode></root>';
  const rainbow = parseAuraScriptXml(rainbowXml, profileXml);
  assert.equal(rainbow.mode, 'rainbow');
  assert.equal(rainbow.colors.length, 6);

  const staticXml = '<root><effect key="StaticEff"><initColor><hue>210</hue><saturation>1</saturation><lightness>0.5</lightness></initColor></effect></root>';
  const solid = parseAuraScriptXml(staticXml, '');
  assert.equal(solid.mode, 'static');
  assert.equal(solid.colors[1], '#0080ff');

  const dual = parseAuraProfileXml('<root><mode key="101"><hue>0</hue><saturation>1</saturation><lightness>0.5</lightness><hashue2>1</hashue2><hue2>180</hue2></mode></root>');
  assert.equal(dual.mode, 'gradient');
  assert.equal(dual.colors[0], '#ff0000');
});

test('resolveWorkerPayload 在 aura-to-ui 下归还键盘控制权并在 bidirectional 下保持兼容', () => {
  const snaps = [{
    beams: [{ active: 'true', palette: 'gemini', speed: '100', thickness: '200' }],
    halos: [{ tone: 'ok', percent: '85' }],
    primary: '#009FFF',
  }];
  const reverse = resolveWorkerPayload(snaps, {
    pluginSettings: sanitizeSettings({ enabled: true, direction: 'aura-to-ui' }),
  });
  assert.equal(reverse.enabled, false);
  assert.equal(reverse.direction, 'aura-to-ui');

  const reverseTest = resolveWorkerPayload(snaps, {
    pluginSettings: sanitizeSettings({ enabled: true, direction: 'aura-to-ui' }),
    testBeamActive: true,
  });
  assert.equal(reverseTest.enabled, true);

  const bi = resolveWorkerPayload(snaps, {
    pluginSettings: sanitizeSettings({ enabled: true, direction: 'bidirectional', idle: 'quota' }),
  });
  assert.equal(bi.enabled, true);
  assert.equal(bi.idle, 'release');
});

test('page-ui 注入脚本语法合法且不含 innerHTML/eval 等不安全调用', () => {
  const script = buildInjectedUiScript({ version: '1.0.0', settings: sanitizeSettings({}) });
  assert.doesNotMatch(script, /innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(/);
  assert.doesNotThrow(() => new Function(script));
  const updateJs = buildStatusUpdateScript({ controlState: 'acquired' });
  assert.doesNotThrow(() => new Function(updateJs));
  assert.doesNotThrow(() => new Function(buildDisposeUiScript()));
});

test('Sidecar HTTP 服务严格校验令牌并响应状态与设置更新', async () => {
  let current = sanitizeSettings({});
  let testTriggered = false;
  const ui = await startSidecarWebUi({
    port: 0,
    token: 'secret-test-token',
    version: '1.0.0',
    getStatus: () => ({ settings: current, devices: [], cdpConnected: true }),
    onUpdateSettings: patch => { current = sanitizeSettings(patch, current); return { settings: current }; },
    onTestBeam: () => { testTriggered = true; return { ok: true }; },
    onProbe: () => ({ devices: [] }),
  });
  // 注意：port=0 在 startSidecarWebUi 中被视为未启用，这里改用随机可用端口测试
  assert.equal(ui.port, 0);
  await ui.close();

  const port = 43210 + Math.floor(Math.random() * 5000);
  const live = await startSidecarWebUi({
    port,
    token: 'secret-test-token',
    version: '1.0.0',
    getStatus: () => ({ settings: current, devices: [], cdpConnected: true }),
    onUpdateSettings: patch => { current = sanitizeSettings(patch, current); return { settings: current }; },
    onTestBeam: () => { testTriggered = true; return { ok: true }; },
    onProbe: () => ({ devices: [] }),
  });
  try {
    const unauth = await fetch(`http://127.0.0.1:${port}/api/status`);
    assert.equal(unauth.status, 401);

    const okRes = await fetch(`http://127.0.0.1:${port}/api/status`, {
      headers: { 'x-sidecar-token': 'secret-test-token' },
    });
    assert.equal(okRes.status, 200);
    const body = await okRes.json();
    assert.equal(body.cdpConnected, true);

    const postRes = await fetch(`http://127.0.0.1:${port}/api/settings?token=secret-test-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device: 'all', brightness: 75 }),
    });
    assert.equal(postRes.status, 200);
    assert.equal(current.device, 'all');
    assert.equal(current.brightness, 75);

    const testRes = await fetch(`http://127.0.0.1:${port}/api/test-beam`, {
      method: 'POST',
      headers: { 'x-sidecar-token': 'secret-test-token' },
      body: '{}',
    });
    assert.equal(testRes.status, 200);
    assert.equal(testTriggered, true);
  } finally {
    await live.close();
  }
});
