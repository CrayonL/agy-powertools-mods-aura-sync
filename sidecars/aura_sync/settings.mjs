// 插件设置持久化：隔离存储于 ~/.gemini/antigravity/plugin_data/agy-powertools-mods-aura-sync/

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export const VALID_DIRECTIONS = Object.freeze(['ui-to-aura', 'aura-to-ui', 'bidirectional']);
export const VALID_DEVICES = Object.freeze(['keyboard', 'peripherals', 'all']);
export const VALID_STYLES = Object.freeze(['perimeter', 'wave', 'pulse']);
export const VALID_IDLE_MODES = Object.freeze(['release', 'quota']);

export const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  direction: 'ui-to-aura',
  device: 'keyboard',
  style: 'perimeter',
  idle: 'release',
  includeSidebar: true,
  brightness: 100,
  fps: 30,
});

const MIN_BRIGHTNESS = 10;
const MAX_BRIGHTNESS = 100;
const MIN_FPS = 10;
const MAX_FPS = 60;

export function getPluginDataDir(home = homedir()) {
  return join(home, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools-mods-aura-sync');
}

function clampInt(val, bounds, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(bounds.min, Math.min(bounds.max, Math.round(n)));
}

export function sanitizeSettings(raw, base = DEFAULT_SETTINGS) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : base.enabled,
    direction: VALID_DIRECTIONS.includes(src.direction) ? src.direction : base.direction,
    device: VALID_DEVICES.includes(src.device) ? src.device : base.device,
    style: VALID_STYLES.includes(src.style) ? src.style : base.style,
    idle: VALID_IDLE_MODES.includes(src.idle) ? src.idle : base.idle,
    includeSidebar: typeof src.includeSidebar === 'boolean' ? src.includeSidebar : base.includeSidebar,
    brightness: clampInt(src.brightness, { min: MIN_BRIGHTNESS, max: MAX_BRIGHTNESS }, base.brightness),
    fps: clampInt(src.fps, { min: MIN_FPS, max: MAX_FPS }, base.fps),
  };
}

export function createSettingsStore(filePath = join(getPluginDataDir(), 'settings.json')) {
  let cached = readFromDisk();

  function readFromDisk() {
    try {
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
      return sanitizeSettings(parsed, DEFAULT_SETTINGS);
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function writeToDisk(next) {
    mkdirSync(dirname(filePath), { recursive: true });
    const tmp = `${filePath}.${process.pid}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    renameSync(tmp, filePath);
  }

  return {
    get() {
      return { ...cached };
    },
    update(patch) {
      cached = sanitizeSettings(patch, cached);
      writeToDisk(cached);
      return { ...cached };
    },
    filePath,
  };
}
