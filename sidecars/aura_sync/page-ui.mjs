// 生成注入到 Antigravity 页面的左侧栏常驻 Aura Sync 按钮、双向设置弹窗与输入框反向流光边框
// 严格遵守安全规范：纯 DOM API 创建节点，零 innerHTML / outerHTML / eval

import { PAGE_STYLE_CSS } from './page-ui-css.mjs';

export const PAGE_BINDING_NAME = '__ptmodAuraSyncAction';
export const PAGE_GLOBAL_KEY = '__ptmodAuraSync';

function pageClientRuntime(config) {
  const GLOBAL_KEY = config.globalKey;
  const BINDING = config.bindingName;
  const STYLE_ID = 'ptmod-aura-sync-style';
  const BTN_WRAP_ID = 'ptmod-aura-sync-sidebar-wrap';
  const MODAL_ID = 'ptmod-aura-sync-modal';
  const RING_ATTR = 'data-ptmod-aura-ring';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const GRADIENTS = {
    gemini: 'linear-gradient(90deg,#4285f4,#9b72cb,#ea4335,#fa8c33,#fabd05,#33a854,#4285f4)',
    aurora: 'linear-gradient(90deg,#29e09e,#26bdf9,#7561f9,#db70f9,#29e09e)',
    colorful: 'linear-gradient(90deg,#33d170,#2e94f2,#ad57f2,#fa57a3,#fa9e38,#33d170)',
    neon: 'linear-gradient(90deg,#00d6fa,#4766ff,#d133fa,#fa3394,#00d6fa)',
    waiting: 'linear-gradient(90deg,#d97706,#f59e0b,#fbbf24,#f59e0b,#d97706)',
    quota: 'linear-gradient(90deg,#0d9488,#10b981,#34d399,#10b981,#0d9488)',
    accent: 'linear-gradient(90deg,var(--primary,#3b82f6),#60a5fa,var(--primary,#3b82f6))',
  };
  const CAT_LABELS = {
    keyboard: '键盘', matrix: '光显矩阵', mouse: '鼠标', motherboard: '主板',
    gpu: '显卡', dram: '内存', chassis: '灯带', headset: '耳机', wallpaper: '壁纸',
  };

  if (globalThis[GLOBAL_KEY]?.dispose) {
    try { globalThis[GLOBAL_KEY].dispose(); } catch {}
  }

  let currentStatus = config.initialStatus || {};
  let modalOpen = false;
  let mountObserver = null;
  const refs = {};

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function createSvgIcon(size, paths) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of paths) {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    }
    return svg;
  }

  const ICON_KB = ['M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z', 'M7 9h.01M11 9h.01M15 9h.01M17 9h.01M7 13h.01M11 13h.01M15 13h.01M8 16h8'];
  const ICON_SPARK = ['M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z', 'M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z'];
  const ICON_REFRESH = ['M21 12a9 9 0 1 1-2.6-6.4', 'M21 3v6h-6'];
  const ICON_CLOSE = ['M18 6L6 18', 'M6 6l12 12'];

  function sendAction(type, payload) {
    const fn = globalThis[BINDING];
    if (typeof fn !== 'function') return;
    try { fn(JSON.stringify({ type, payload: payload || {} })); } catch {}
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = config.css;
    (document.head || document.documentElement).appendChild(style);
  }

  function buildAuraGradient(theme) {
    const cols = Array.isArray(theme?.colors) && theme.colors.length >= 2
      ? theme.colors
      : ['#4285f4', '#9b72cb', '#fa8c33', '#33a854'];
    const loop = cols[0] === cols[cols.length - 1] ? cols : [...cols, cols[0]];
    return `linear-gradient(90deg,${loop.join(',')})`;
  }

  function createSwitch(onChange) {
    const btn = el('button', 'ptmod-aura-sync-switch');
    btn.type = 'button';
    btn.setAttribute('role', 'switch');
    btn.setAttribute('aria-checked', 'false');
    btn.appendChild(el('span', 'ptmod-aura-sync-switch-knob'));
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('aria-checked') !== 'true';
      btn.setAttribute('aria-checked', String(next));
      onChange(next);
    });
    return btn;
  }

  function createSegment(items, onSelect) {
    const wrap = el('div', 'ptmod-aura-sync-seg');
    const buttons = [];
    for (const item of items) {
      const b = el('button', 'ptmod-aura-sync-seg-btn', item.label);
      b.type = 'button';
      b.dataset.value = item.value;
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => {
        for (const other of buttons) other.setAttribute('aria-pressed', String(other === b));
        onSelect(item.value);
      });
      buttons.push(b);
      wrap.appendChild(b);
    }
    wrap._setValue = val => {
      for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.value === val));
    };
    return wrap;
  }

  function buildHeader() {
    const header = el('div', 'ptmod-aura-sync-header');
    const titleWrap = el('div', 'ptmod-aura-sync-title-wrap');
    const logo = el('div', 'ptmod-aura-sync-logo');
    logo.appendChild(createSvgIcon(18, ICON_KB));
    const titleBox = el('div');
    titleBox.append(
      el('div', 'ptmod-aura-sync-title', 'Aura Sync 双向光效'),
      el('div', 'ptmod-aura-sync-sub', '华硕 Aura 与 Powertools 实时联动')
    );
    titleWrap.append(logo, titleBox);
    const closeBtn = el('button', 'ptmod-aura-sync-close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', '关闭');
    closeBtn.appendChild(createSvgIcon(16, ICON_CLOSE));
    closeBtn.addEventListener('click', () => setModalOpen(false));
    header.append(titleWrap, closeBtn);
    return header;
  }

  function buildPreviewSection() {
    const preview = el('div', 'ptmod-aura-sync-preview');
    refs.ribbon = el('div', 'ptmod-aura-sync-ribbon');
    const pRow = el('div', 'ptmod-aura-sync-preview-row');
    refs.badge = el('span', 'ptmod-aura-sync-badge', '连接中...');
    refs.meta = el('span', 'ptmod-aura-sync-meta', '--');
    pRow.append(refs.badge, refs.meta);
    preview.append(refs.ribbon, pRow);
    return preview;
  }

  function buildToggleRow(title, hint, onChange) {
    const row = el('div', 'ptmod-aura-sync-row');
    const left = el('div');
    left.append(el('div', 'ptmod-aura-sync-label', title), el('div', 'ptmod-aura-sync-hint', hint));
    const sw = createSwitch(onChange);
    row.append(left, sw);
    return { row, sw };
  }

  function buildSegmentRow(title, items, onSelect) {
    const row = el('div', 'ptmod-aura-sync-row ptmod-aura-sync-row-col');
    row.appendChild(el('div', 'ptmod-aura-sync-label', title));
    const seg = createSegment(items, onSelect);
    row.appendChild(seg);
    return { row, seg };
  }

  function buildControlsGroup() {
    const grp = el('div', 'ptmod-aura-sync-group');
    const en = buildToggleRow('启用光效同步', '总开关，关闭后立即归还键盘灯控并清理边框', val => sendAction('settings', { enabled: val }));
    const dir = buildSegmentRow('同步方向', [
      { value: 'ui-to-aura', label: '流光 → 键盘' },
      { value: 'aura-to-ui', label: '奥创 → 输入框' },
      { value: 'bidirectional', label: '智能双向' },
    ], val => sendAction('settings', { direction: val }));
    const sb = buildToggleRow('侧栏后台会话也联动', '切换到其他会话查看时依然保持流光状态', val => sendAction('settings', { includeSidebar: val }));
    const dev = buildSegmentRow('同步设备范围', [
      { value: 'keyboard', label: '仅键盘' },
      { value: 'peripherals', label: '含外设' },
      { value: 'all', label: '含 A 面矩阵' },
    ], val => sendAction('settings', { device: val }));
    const sty = buildSegmentRow('键盘流光形态', [
      { value: 'perimeter', label: '四周流光' },
      { value: 'wave', label: '横向扫光' },
      { value: 'pulse', label: '循环呼吸' },
    ], val => sendAction('settings', { style: val }));
    const idle = buildSegmentRow('空闲时键盘状态', [
      { value: 'release', label: '自动恢复原灯效' },
      { value: 'quota', label: '显示剩余额度条' },
    ], val => sendAction('settings', { idle: val }));

    refs.swEnabled = en.sw;
    refs.segDir = dir.seg;
    refs.swSidebar = sb.sw;
    refs.segDevice = dev.seg;
    refs.segStyle = sty.seg;
    refs.segIdle = idle.seg;

    const rBri = el('div', 'ptmod-aura-sync-row ptmod-aura-sync-row-col');
    const briHead = el('div', 'ptmod-aura-sync-row-head');
    refs.briVal = el('span', 'ptmod-aura-sync-meta', '100%');
    briHead.append(el('span', 'ptmod-aura-sync-label', '键盘亮度上限'), refs.briVal);
    refs.rangeBri = el('input', 'ptmod-aura-sync-range');
    refs.rangeBri.type = 'range';
    refs.rangeBri.min = '10';
    refs.rangeBri.max = '100';
    refs.rangeBri.step = '5';
    refs.rangeBri.addEventListener('input', () => { refs.briVal.textContent = refs.rangeBri.value + '%'; });
    refs.rangeBri.addEventListener('change', () => sendAction('settings', { brightness: Number(refs.rangeBri.value) }));
    rBri.append(briHead, refs.rangeBri);
    grp.append(en.row, dir.row, sb.row, dev.row, sty.row, idle.row, rBri);
    return grp;
  }

  function buildActionsRow() {
    const actions = el('div', 'ptmod-aura-sync-actions');
    const testBtn = el('button', 'ptmod-aura-sync-act primary');
    testBtn.type = 'button';
    testBtn.append(createSvgIcon(14, ICON_SPARK), el('span', '', '测试流光 5 秒'));
    testBtn.addEventListener('click', () => {
      testBtn.disabled = true;
      sendAction('test-beam');
      setTimeout(() => { testBtn.disabled = false; }, 1200);
    });
    const probeBtn = el('button', 'ptmod-aura-sync-act sec');
    probeBtn.type = 'button';
    probeBtn.append(createSvgIcon(14, ICON_REFRESH), el('span', '', '重新扫描设备'));
    probeBtn.addEventListener('click', () => sendAction('probe'));
    actions.append(testBtn, probeBtn);
    return actions;
  }

  function buildModal() {
    if (document.getElementById(MODAL_ID)) return;
    const backdrop = el('div', 'ptmod-aura-sync-backdrop');
    backdrop.id = MODAL_ID;
    backdrop.hidden = true;
    const dialog = el('div', 'ptmod-aura-sync-dialog');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-label', 'Aura Sync 设置');

    refs.warn = el('div', 'ptmod-aura-sync-warn');
    refs.warn.hidden = true;
    const devGroup = el('div', 'ptmod-aura-sync-group');
    const devHead = el('div', 'ptmod-aura-sync-row');
    devHead.appendChild(el('span', 'ptmod-aura-sync-label', '已检测华硕 Aura 设备'));
    refs.devList = el('div', 'ptmod-aura-sync-devs');
    devGroup.append(devHead, refs.devList);

    dialog.append(buildHeader(), buildPreviewSection(), refs.warn, buildControlsGroup(), devGroup, buildActionsRow());
    backdrop.appendChild(dialog);
    backdrop.addEventListener('click', e => { if (e.target === backdrop) setModalOpen(false); });
    document.body.appendChild(backdrop);
    refs.backdrop = backdrop;
  }

  function syncComposerReverseRing(cfg, st, theme) {
    const dir = cfg.direction || 'ui-to-aura';
    const enabled = cfg.enabled !== false;
    const showReverse = enabled && (dir === 'aura-to-ui' || (dir === 'bidirectional' && !st.active));
    const replaceNative = enabled && dir === 'aura-to-ui';

    if (replaceNative) document.documentElement.setAttribute('data-ptmod-aura-reverse', 'replace');
    else document.documentElement.removeAttribute('data-ptmod-aura-reverse');

    const grad = buildAuraGradient(theme);
    const speed = String(theme?.speedScale || 1);
    const ringMode = !showReverse ? 'off' : (dir === 'aura-to-ui' && st.active ? 'active' : 'ambient');

    for (const card of document.querySelectorAll('.surface-composer-card')) {
      let ring = card.querySelector(`[${RING_ATTR}="ring"]`);
      let glow = card.querySelector(`[${RING_ATTR}="glow"]`);
      if (!showReverse) {
        if (ring) ring.dataset.mode = 'off';
        if (glow) glow.dataset.mode = 'off';
        continue;
      }
      if (!ring) {
        ring = el('div', 'ptmod-aura-sync-composer-ring');
        ring.setAttribute(RING_ATTR, 'ring');
        card.appendChild(ring);
      }
      if (!glow) {
        glow = el('div', 'ptmod-aura-sync-composer-glow');
        glow.setAttribute(RING_ATTR, 'glow');
        card.appendChild(glow);
      }
      ring.style.setProperty('--ptmod-aura-grad', grad);
      ring.style.setProperty('--ptmod-aura-speed', speed);
      ring.dataset.mode = ringMode;
      glow.style.setProperty('--ptmod-aura-grad', grad);
      glow.style.setProperty('--ptmod-aura-speed', speed);
      glow.dataset.mode = ringMode;
    }
  }

  function setModalOpen(open) {
    modalOpen = Boolean(open);
    if (refs.backdrop) refs.backdrop.hidden = !modalOpen;
    if (refs.sidebarBtn) refs.sidebarBtn.dataset.open = modalOpen ? 'true' : 'false';
    if (modalOpen) sendAction('refresh');
  }

  function renderStatus(data) {
    currentStatus = data || currentStatus || {};
    const cfg = currentStatus.settings || {};
    const st = currentStatus.lastState || {};
    const theme = currentStatus.auraTheme || {};
    const dir = cfg.direction || 'ui-to-aura';
    const hasWarn = Boolean((dir !== 'aura-to-ui' && currentStatus.wdlWarning) || currentStatus.auraError);
    const dotState = !cfg.enabled ? 'off' : hasWarn ? 'warn' : (dir === 'aura-to-ui' ? 'reverse' : (st.active ? 'active' : 'ready'));

    if (refs.dot) refs.dot.dataset.state = dotState;
    syncComposerReverseRing(cfg, st, theme);
    if (!refs.ribbon) return;

    const useAuraGrad = dir === 'aura-to-ui' || (dir === 'bidirectional' && !st.active);
    const pal = st.palette || 'gemini';
    refs.ribbon.style.backgroundImage = useAuraGrad ? buildAuraGradient(theme) : (GRADIENTS[pal] || GRADIENTS.gemini);
    refs.ribbon.dataset.running = cfg.enabled && (st.active || useAuraGrad) ? 'true' : 'false';
    refs.ribbon.style.opacity = cfg.enabled ? (st.active || dir === 'aura-to-ui' ? '1' : '0.48') : '0.18';

    refs.badge.textContent = !cfg.enabled
      ? '已暂停同步'
      : dir === 'aura-to-ui'
        ? ('反向同步 · ' + (theme.label || '奥创灯效'))
        : (currentStatus.controlState === 'denied'
          ? '控制权被奥创拦截'
          : (st.active ? ('正向流光 · ' + pal) : (dir === 'bidirectional' ? ('双向待机 · ' + (theme.label || '奥创微光')) : '待机中')));
    refs.meta.textContent = (st.quotaPercent >= 0 ? ('额度 ' + st.quotaPercent + '%') : 'Aura 就绪') + ' · ' + (currentStatus.controlState || 'released');

    const warnText = currentStatus.auraError || (dir === 'aura-to-ui' ? '' : currentStatus.wdlWarning) || '';
    refs.warn.hidden = !warnText;
    refs.warn.textContent = warnText;

    refs.swEnabled.setAttribute('aria-checked', String(cfg.enabled !== false));
    refs.segDir._setValue(dir);
    refs.swSidebar.setAttribute('aria-checked', String(Boolean(cfg.includeSidebar)));
    refs.segDevice._setValue(cfg.device || 'keyboard');
    refs.segStyle._setValue(cfg.style || 'perimeter');
    refs.segIdle._setValue(cfg.idle || 'release');
    refs.rangeBri.value = String(cfg.brightness || 100);
    refs.briVal.textContent = (cfg.brightness || 100) + '%';
    renderDevicesList(currentStatus.devices);
  }

  function renderDevicesList(devices) {
    refs.devList.replaceChildren();
    const devs = Array.isArray(devices) ? devices : [];
    if (devs.length === 0) {
      refs.devList.appendChild(el('div', 'ptmod-aura-sync-hint', '未检测到 Aura Sync 设备'));
      return;
    }
    for (const d of devs) {
      const row = el('div', 'ptmod-aura-sync-dev');
      const name = el('span', 'ptmod-aura-sync-dev-name');
      name.append(createSvgIcon(14, ICON_KB), el('span', '', d.name + ' · ' + (CAT_LABELS[d.category] || 'Aura') + ' (' + d.lights + '灯)'));
      const pill = el('span', 'ptmod-aura-sync-pill', d.selected ? '已同步' : '未启用');
      pill.dataset.on = d.selected ? 'true' : 'false';
      row.append(name, pill);
      refs.devList.appendChild(row);
    }
  }

  function mountSidebarButton() {
    const existing = document.getElementById(BTN_WRAP_ID);
    if (existing && existing.isConnected) return;
    const ptTrigger = document.querySelector('[data-testid="agy-management-trigger"]');
    const plgTrigger = document.querySelector('[data-testid="plugins-button"]');
    const anchor = ptTrigger?.closest('span.block') || ptTrigger || plgTrigger?.closest('div.group') || plgTrigger;
    if (!anchor || !anchor.parentElement) return;

    const wrap = el('span', 'ptmod-aura-sync-wrap');
    wrap.id = BTN_WRAP_ID;
    const btn = el('button', 'ptmod-aura-sync-btn');
    btn.type = 'button';
    btn.dataset.testid = 'ptmod-aura-sync-trigger';
    btn.title = 'Aura Sync 双向光效设置';
    const left = el('span', 'ptmod-aura-sync-btn-left');
    left.append(createSvgIcon(16, ICON_KB), el('span', 'ptmod-aura-sync-btn-label', 'Aura Sync'));
    const dot = el('span', 'ptmod-aura-sync-dot');
    btn.append(left, dot);
    btn.addEventListener('click', () => setModalOpen(!modalOpen));
    wrap.appendChild(btn);

    anchor.parentElement.insertBefore(wrap, anchor.nextSibling);
    refs.sidebarBtn = btn;
    refs.dot = dot;
    renderStatus(currentStatus);
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && modalOpen) setModalOpen(false);
  }

  ensureStyle();
  buildModal();
  mountSidebarButton();
  renderStatus(currentStatus);
  document.addEventListener('keydown', onKeyDown);

  mountObserver = new MutationObserver(() => {
    if (!document.getElementById(BTN_WRAP_ID)) mountSidebarButton();
    if (currentStatus?.settings?.direction && currentStatus.settings.direction !== 'ui-to-aura') {
      syncComposerReverseRing(currentStatus.settings || {}, currentStatus.lastState || {}, currentStatus.auraTheme || {});
    }
  });
  mountObserver.observe(document.body, { childList: true, subtree: true });

  globalThis[GLOBAL_KEY] = {
    updateStatus: renderStatus,
    dispose() {
      try { mountObserver?.disconnect(); } catch {}
      document.removeEventListener('keydown', onKeyDown);
      document.documentElement.removeAttribute('data-ptmod-aura-reverse');
      document.querySelectorAll(`[${RING_ATTR}]`).forEach(n => n.remove());
      document.getElementById(BTN_WRAP_ID)?.remove();
      document.getElementById(MODAL_ID)?.remove();
      document.getElementById(STYLE_ID)?.remove();
      delete globalThis[GLOBAL_KEY];
    },
  };
}

export function buildInjectedUiScript(initialStatus) {
  const payload = JSON.stringify({
    globalKey: PAGE_GLOBAL_KEY,
    bindingName: PAGE_BINDING_NAME,
    css: PAGE_STYLE_CSS,
    initialStatus: initialStatus || {},
  }).replaceAll('<', '\\u003c');
  return `(${pageClientRuntime.toString()})(${payload});`;
}

export function buildStatusUpdateScript(status) {
  const json = JSON.stringify(status || {}).replaceAll('<', '\\u003c');
  return `globalThis[${JSON.stringify(PAGE_GLOBAL_KEY)}]?.updateStatus?.(${json});`;
}

export function buildDisposeUiScript() {
  return `globalThis[${JSON.stringify(PAGE_GLOBAL_KEY)}]?.dispose?.();`;
}
