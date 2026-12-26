// agy-powertools 光效状态解析、Aura 设备探测解析与推送签名（纯逻辑模块）

export const VALID_PALETTES = Object.freeze([
  'gemini',
  'aurora',
  'colorful',
  'neon',
  'accent',
  'quota',
  'waiting',
]);

export const VALID_QUOTA_TONES = Object.freeze(['ok', 'warning', 'critical']);

const SPEED_BOUNDS = Object.freeze({ min: 25, max: 200 });
const THICKNESS_BOUNDS = Object.freeze({ min: 25, max: 200 });
const DEFAULT_ACCENT_RGB = Object.freeze([66, 133, 244]);

function clampInt(val, bounds, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(bounds.min, Math.min(bounds.max, Math.round(num)));
}

export function parseCssColorToRgb(cssColor) {
  if (typeof cssColor !== 'string') return [...DEFAULT_ACCENT_RGB];
  const raw = cssColor.trim();
  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw);
  if (hexMatch) {
    const hex = hexMatch[1];
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
      ];
    }
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }
  const rgbMatch = /^rgba?\(\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)/i.exec(raw);
  if (rgbMatch) {
    const byteBounds = { min: 0, max: 255 };
    return [
      clampInt(rgbMatch[1], byteBounds, DEFAULT_ACCENT_RGB[0]),
      clampInt(rgbMatch[2], byteBounds, DEFAULT_ACCENT_RGB[1]),
      clampInt(rgbMatch[3], byteBounds, DEFAULT_ACCENT_RGB[2]),
    ];
  }
  return [...DEFAULT_ACCENT_RGB];
}

function normalizePalette(raw, fallback = 'gemini') {
  const val = String(raw || '').trim().toLowerCase();
  return VALID_PALETTES.includes(val) ? val : fallback;
}

function normalizeTone(raw) {
  const val = String(raw || '').trim().toLowerCase();
  return VALID_QUOTA_TONES.includes(val) ? val : '';
}

function pickBestBeam(beams) {
  if (!Array.isArray(beams) || beams.length === 0) return null;
  const activeWaiting = beams.find(b => b?.active === 'true' && b?.palette === 'waiting');
  if (activeWaiting) return activeWaiting;
  const activeAny = beams.find(b => b?.active === 'true');
  if (activeAny) return activeAny;
  return beams[0];
}

export function resolveWorkerPayload(snapshots, options = {}) {
  const list = Array.isArray(snapshots) ? snapshots.filter(Boolean) : [];
  const allBeams = list.flatMap(s => (Array.isArray(s.beams) ? s.beams : []));
  const allHalos = list.flatMap(s => (Array.isArray(s.halos) ? s.halos : []));
  const sidebarRunning = list.some(s => Boolean(s.sidebarRunning));
  const bestBeam = pickBestBeam(allBeams);
  const bestHalo = allHalos.find(h => h && h.percent != null) || allHalos[0] || null;
  const accentSource = list.find(s => typeof s.primary === 'string' && s.primary.trim());
  const [accentR, accentG, accentB] = parseCssColorToRgb(accentSource?.primary);

  const pt = options.powertoolsSettings || {};
  const prefs = options.pluginSettings || {};
  const fallbackPalette = normalizePalette(pt.composerWorkingBeamPalette, 'gemini');
  const fallbackSpeed = clampInt(pt.composerWorkingBeamSpeed, SPEED_BOUNDS, 100);
  const fallbackThickness = clampInt(pt.composerWorkingBeamThickness, THICKNESS_BOUNDS, 100);

  const beamActive = bestBeam?.active === 'true';
  const activeBySidebar = Boolean(prefs.includeSidebar && !beamActive && sidebarRunning);
  const testActive = Boolean(options.testBeamActive);
  const active = Boolean(testActive || beamActive || activeBySidebar);

  const sbPalette = pt.sidebarRunningBeamPalette && pt.sidebarRunningBeamPalette !== 'sync'
    ? normalizePalette(pt.sidebarRunningBeamPalette, fallbackPalette)
    : fallbackPalette;

  const palette = beamActive
    ? normalizePalette(bestBeam.palette, fallbackPalette)
    : activeBySidebar
      ? sbPalette
      : normalizePalette(bestBeam?.palette, fallbackPalette);

  const speed = clampInt(
    activeBySidebar ? pt.sidebarRunningBeamSpeed : bestBeam?.speed,
    SPEED_BOUNDS,
    fallbackSpeed
  );
  const thickness = clampInt(bestBeam?.thickness, THICKNESS_BOUNDS, fallbackThickness);
  const quotaPercent = bestHalo?.percent != null ? clampInt(bestHalo.percent, { min: 0, max: 100 }, -1) : -1;
  const direction = prefs.direction || 'ui-to-aura';
  // aura-to-ui 模式将键盘交还奥创自由发光（仅点击「测试流光」时短时接管）；bidirectional 空闲时自动交还键盘
  const driveHardware = prefs.enabled !== false && (direction !== 'aura-to-ui' || testActive);
  const effectiveIdle = direction === 'bidirectional' ? 'release' : (prefs.idle || 'release');

  return {
    enabled: driveHardware,
    active,
    direction,
    palette,
    style: prefs.style || 'perimeter',
    idle: effectiveIdle,
    device: prefs.device || 'keyboard',
    speed,
    thickness,
    brightness: prefs.brightness ?? 100,
    fps: prefs.fps ?? 30,
    quotaPercent,
    quotaTone: normalizeTone(bestHalo?.tone),
    accentR,
    accentG,
    accentB,
    source: testActive
      ? 'test-beam'
      : beamActive
        ? 'composer-beam'
        : activeBySidebar
          ? 'sidebar-beam'
          : 'idle',
  };
}

export function buildPayloadSignature(p) {
  return [
    p.enabled ? 1 : 0,
    p.active ? 1 : 0,
    p.palette,
    p.style,
    p.idle,
    p.device,
    p.speed,
    p.thickness,
    p.brightness,
    p.fps,
    p.quotaPercent,
    p.quotaTone,
    p.accentR,
    p.accentG,
    p.accentB,
  ].join('|');
}

export function parseLastProfileExclusiveMode(xmlText) {
  const match = /<exclusivemode>\s*(\d+)\s*<\/exclusivemode>/i.exec(String(xmlText || ''));
  if (!match) return null;
  return Number(match[1]);
}

export function parseProbeOutput(stdout) {
  const devices = [];
  for (const rawLine of String(stdout || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith('DEVICE ')) continue;
    const fields = {};
    for (const token of line.slice(7).split(/\s+/)) {
      const idx = token.indexOf('=');
      if (idx > 0) fields[token.slice(0, idx)] = token.slice(idx + 1);
    }
    devices.push({
      name: fields.name || 'Unknown',
      type: fields.type || '0x0',
      category: fields.category || 'aura-device',
      width: Number(fields.width) || 1,
      height: Number(fields.height) || 1,
      lights: Number(fields.lights) || 0,
      selected: fields.selected === 'true',
    });
  }
  return devices;
}
