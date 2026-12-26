// 只读解析华硕 Aura / Armoury Crate 当前灯效（LastScript.xml + LastProfile.xml）与 Windows 动态光效色彩
// 用于「键盘/奥创 → Antigravity 输入框」反向光效同步

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const LAST_SCRIPT_PATH = 'C:\\Program Files (x86)\\LightingService\\script\\LastScript.xml';
const LAST_PROFILE_PATH = 'C:\\Program Files (x86)\\LightingService\\LastProfile.xml';
const FULL_RAINBOW = Object.freeze([
  '#ff2a2a', '#ff9900', '#ffea00', '#00e676', '#00b0ff', '#7c4dff', '#ff2a85',
]);

export function hslToHex(hDeg, sRaw, lRaw) {
  const h = ((Number(hDeg) || 0) % 360 + 360) % 360;
  const s = Math.max(0, Math.min(1, Number(sRaw) || 0));
  const l = Math.max(0, Math.min(1, Number(lRaw) || 0));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const rgb = hueSectorRgb(h, c, x);
  const toHex = v => Math.max(0, Math.min(255, Math.round((v + m) * 255))).toString(16).padStart(2, '0');
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
}

function hueSectorRgb(h, c, x) {
  if (h < 60) return [c, x, 0];
  if (h < 120) return [x, c, 0];
  if (h < 180) return [0, c, x];
  if (h < 240) return [0, x, c];
  if (h < 300) return [x, 0, c];
  return [c, 0, x];
}

function readTagNumber(xml, tag, fallback) {
  const m = new RegExp(`<${tag}>\\s*(-?[\\d.]+)\\s*</${tag}>`, 'i').exec(xml);
  if (!m) return fallback;
  const num = Number(m[1]);
  return Number.isFinite(num) ? num : fallback;
}

function readTagText(xml, tag) {
  const m = new RegExp(`<${tag}>\\s*([^<]+?)\\s*</${tag}>`, 'i').exec(xml);
  return m ? m[1].trim() : '';
}

function normalizeHueDeg(rawHue) {
  if (!Number.isFinite(rawHue)) return 0;
  // LastProfile / LastScript 中色相有时用 0..1 浮点，有时用 0..360 度
  return rawHue > 0 && rawHue <= 1 ? rawHue * 360 : rawHue;
}

function buildHueCyclePalette(startFrac, endFrac, count = 6) {
  const start = Number.isFinite(startFrac) ? startFrac : 0;
  const span = Number.isFinite(endFrac) && endFrac > start ? (endFrac - start) : 0.75;
  const colors = [];
  for (let i = 0; i < count; i++) {
    const h = ((start + (span * i) / (count - 1)) * 360) % 360;
    colors.push(hslToHex(h, 0.95, 0.56));
  }
  return colors;
}

export function parseAuraScriptXml(scriptXml, profileXml = '') {
  const script = String(scriptXml || '');
  const profile = String(profileXml || '');
  const effectMatch = /<effect\s+key="([^"]+)"/i.exec(script);
  const effectKey = effectMatch ? effectMatch[1] : '';
  const hasHueWave = /<slot\s+key="HUE"/i.test(script);
  const freq = readTagNumber(script, 'freq', 0.25);
  const speedScale = Math.max(0.4, Math.min(2.2, Number((freq * 4).toFixed(2))));

  if (/rainbow|colorcycle/i.test(effectKey) || hasHueWave) {
    const start = readTagNumber(profile, 'start_end_color_cycle_start', 0);
    const end = readTagNumber(profile, 'start_end_color_cycle_end', 1);
    const colors = profile ? buildHueCyclePalette(start, end, 6) : [...FULL_RAINBOW];
    return {
      source: 'aura-script',
      mode: 'rainbow',
      label: /colorcycle/i.test(effectKey) ? '奥创色彩循环' : '奥创彩虹流光',
      colors,
      speedScale,
    };
  }

  if (script) {
    const initBlock = /<initColor>([\s\S]*?)<\/initColor>/i.exec(script)?.[1] || script;
    const h = normalizeHueDeg(readTagNumber(initBlock, 'hue', 0));
    const s = readTagNumber(initBlock, 'saturation', 1);
    const l = readTagNumber(initBlock, 'lightness', 0.52);
    const main = hslToHex(h, s, Math.max(0.35, Math.min(0.68, l)));
    const accent = hslToHex((h + 28) % 360, s, Math.min(0.72, l + 0.12));
    const deep = hslToHex((h + 340) % 360, s, Math.max(0.28, l - 0.1));
    return {
      source: 'aura-script',
      mode: /breath/i.test(effectKey) ? 'breathing' : 'static',
      label: effectKey ? `奥创 · ${effectKey}` : '奥创自定义灯效',
      colors: [deep, main, accent, main],
      speedScale,
    };
  }

  return parseAuraProfileXml(profile);
}

export function parseAuraProfileXml(profileXml) {
  const profile = String(profileXml || '');
  if (!profile) return null;
  const colorType = readTagText(profile, 'color_type').toLowerCase();
  const modeMatch = /<mode\s+key="(\d+)"/i.exec(profile);
  const modeId = modeMatch ? Number(modeMatch[1]) : -1;

  if (colorType === 'rainbow' || modeId === 100) {
    const start = readTagNumber(profile, 'start_end_color_cycle_start', 0);
    const end = readTagNumber(profile, 'start_end_color_cycle_end', 0.75);
    return {
      source: 'aura-profile',
      mode: 'rainbow',
      label: '奥创 Aura 彩虹',
      colors: buildHueCyclePalette(start, end, 6),
      speedScale: 1,
    };
  }

  const h1 = normalizeHueDeg(readTagNumber(profile, 'hue', 0));
  const s1 = readTagNumber(profile, 'saturation', 1);
  const l1 = readTagNumber(profile, 'lightness', 0.5);
  const hasHue2 = readTagNumber(profile, 'hashue2', 0) > 0;
  const h2 = hasHue2 ? normalizeHueDeg(readTagNumber(profile, 'hue2', (h1 + 40) % 360)) : (h1 + 26) % 360;
  const c1 = hslToHex(h1, s1, Math.max(0.35, Math.min(0.65, l1)));
  const c2 = hslToHex(h2, s1, Math.max(0.4, Math.min(0.7, l1 + 0.08)));
  return {
    source: 'aura-profile',
    mode: hasHue2 || colorType === 'gradient' ? 'gradient' : 'static',
    label: hasHue2 ? '奥创双色渐变' : '奥创单色光效',
    colors: [c1, c2, c1],
    speedScale: 0.9,
  };
}

export function parseWindowsLightingColor(argbInt) {
  const num = Number(argbInt);
  if (!Number.isFinite(num)) return null;
  const u = num >>> 0;
  const r = ((u >>> 16) & 0xff).toString(16).padStart(2, '0');
  const g = ((u >>> 8) & 0xff).toString(16).padStart(2, '0');
  const b = (u & 0xff).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

function readWindowsDynamicLightingFallback() {
  if (process.platform !== 'win32') return null;
  const res = spawnSync('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Lighting'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (res.status !== 0) return null;
  const out = String(res.stdout || '');
  const c1Match = /\bColor\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(out);
  const c2Match = /\bColor2\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(out);
  const typeMatch = /\bEffectType\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(out);
  const effType = typeMatch ? parseInt(typeMatch[1], 16) : 0;
  if (effType === 2 || effType === 3 || effType === 4) {
    return {
      source: 'windows-lighting',
      mode: 'rainbow',
      label: 'Windows 动态光效彩虹',
      colors: [...FULL_RAINBOW],
      speedScale: 1,
    };
  }
  const c1 = c1Match ? parseWindowsLightingColor(parseInt(c1Match[1], 16)) : null;
  const c2 = c2Match ? parseWindowsLightingColor(parseInt(c2Match[1], 16)) : c1;
  if (!c1) return null;
  return {
    source: 'windows-lighting',
    mode: 'static',
    label: 'Windows 动态光效',
    colors: [c1, c2 || c1, c1],
    speedScale: 0.85,
  };
}

export function readAuraThemeSafe() {
  let scriptXml = '';
  let profileXml = '';
  try { scriptXml = readFileSync(LAST_SCRIPT_PATH, 'utf8'); } catch {}
  try { profileXml = readFileSync(LAST_PROFILE_PATH, 'utf8'); } catch {}
  const fromAura = parseAuraScriptXml(scriptXml, profileXml);
  if (fromAura) return fromAura;
  return readWindowsDynamicLightingFallback() || {
    source: 'fallback',
    mode: 'rainbow',
    label: '默认 Aura 彩虹',
    colors: [...FULL_RAINBOW],
    speedScale: 1,
  };
}
