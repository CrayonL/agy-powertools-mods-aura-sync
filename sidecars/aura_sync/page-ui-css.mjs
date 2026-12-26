// 注入 Antigravity 页面的独立样式表（.ptmod-aura-sync-* 命名空间，跟随深浅主题）

export const PAGE_STYLE_CSS = `
.ptmod-aura-sync-wrap{display:block;width:100%}
.ptmod-aura-sync-btn{display:flex;align-items:center;justify-content:space-between;width:100%;height:32px;min-width:0;padding:4px 8px 4px 10px;border:none;border-radius:8px;background:transparent;color:var(--secondary-foreground,inherit);font-size:14px;font-weight:350;line-height:20px;cursor:pointer;text-align:left;transition:background-color 150ms ease,color 150ms ease}
.ptmod-aura-sync-btn:hover,.ptmod-aura-sync-btn[data-open="true"]{background:var(--sidebar-muted,rgba(148,163,184,.14));color:var(--foreground,inherit)}
.ptmod-aura-sync-btn-left{display:flex;align-items:center;gap:8px;min-width:0;overflow:hidden}
.ptmod-aura-sync-btn-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ptmod-aura-sync-dot{width:7px;height:7px;border-radius:999px;flex-shrink:0;background:#64748b;transition:transform 200ms ease,box-shadow 200ms ease,background 200ms ease}
.ptmod-aura-sync-dot[data-state="active"]{background:linear-gradient(135deg,#4285f4,#9b72cb,#fa8c33,#33a854);box-shadow:0 0 8px rgba(66,133,244,.75);animation:ptmodAuraPulse 1.8s ease-in-out infinite}
.ptmod-aura-sync-dot[data-state="reverse"]{background:linear-gradient(135deg,#ff2a85,#00b0ff,#00e676);box-shadow:0 0 8px rgba(0,176,255,.65);animation:ptmodAuraPulse 2.2s ease-in-out infinite}
.ptmod-aura-sync-dot[data-state="ready"]{background:#10b981;box-shadow:0 0 6px rgba(16,185,129,.45)}
.ptmod-aura-sync-dot[data-state="warn"]{background:#f59e0b;box-shadow:0 0 6px rgba(245,158,11,.55)}
.ptmod-aura-sync-dot[data-state="off"]{background:#64748b;opacity:.6}
@keyframes ptmodAuraPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.22);opacity:.78}}
@keyframes ptmodAuraFlow{0%{background-position:0% 50%}100%{background-position:200% 50%}}
@keyframes ptmodModalIn{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}
html[data-ptmod-aura-reverse="replace"] .agy-beam-canvas,html[data-ptmod-aura-reverse="replace"] .agy-beam-fallback-svg{opacity:0!important;transition:opacity 240ms ease}
.ptmod-aura-sync-composer-ring{position:absolute;inset:-2px;border-radius:inherit;pointer-events:none;z-index:4;padding:2px;background-size:240% 240%;background-image:var(--ptmod-aura-grad);opacity:0;transition:opacity 360ms ease,filter 360ms ease;-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);mask-composite:exclude}
.ptmod-aura-sync-composer-ring[data-mode="active"]{opacity:.95;animation:ptmodAuraFlow calc(2.8s / var(--ptmod-aura-speed,1)) linear infinite}
.ptmod-aura-sync-composer-ring[data-mode="ambient"]{opacity:.48;animation:ptmodAuraFlow calc(4.8s / var(--ptmod-aura-speed,1)) linear infinite}
.ptmod-aura-sync-composer-glow{position:absolute;inset:-4px;border-radius:inherit;pointer-events:none;z-index:2;background-size:240% 240%;background-image:var(--ptmod-aura-grad);filter:blur(10px);opacity:0;transition:opacity 380ms ease}
.ptmod-aura-sync-composer-glow[data-mode="active"]{opacity:.26;animation:ptmodAuraFlow calc(2.8s / var(--ptmod-aura-speed,1)) linear infinite}
.ptmod-aura-sync-composer-glow[data-mode="ambient"]{opacity:.12;animation:ptmodAuraFlow calc(4.8s / var(--ptmod-aura-speed,1)) linear infinite}
.ptmod-aura-sync-backdrop{position:fixed;inset:0;z-index:99970;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.46);backdrop-filter:blur(6px)}
.ptmod-aura-sync-backdrop[hidden]{display:none}
.ptmod-aura-sync-dialog{width:428px;max-width:calc(100vw - 28px);max-height:calc(100vh - 36px);overflow-y:auto;border-radius:16px;border:1px solid color-mix(in srgb,var(--border,#334155) 85%,transparent);background:color-mix(in srgb,var(--card,#141821) 95%,var(--background,#0b0d12));color:var(--foreground,#f1f5f9);box-shadow:0 24px 60px rgba(0,0,0,.48),0 0 0 1px rgba(255,255,255,.04) inset;padding:16px;animation:ptmodModalIn 180ms cubic-bezier(.22,1,.36,1)}
.ptmod-aura-sync-header{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.ptmod-aura-sync-title-wrap{display:flex;align-items:center;gap:10px;min-width:0}
.ptmod-aura-sync-logo{width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--primary,#3b82f6) 14%,transparent);border:1px solid color-mix(in srgb,var(--primary,#3b82f6) 28%,transparent);flex-shrink:0}
.ptmod-aura-sync-title{font-size:15px;font-weight:600;letter-spacing:-.01em}
.ptmod-aura-sync-sub{font-size:11.5px;color:var(--muted-foreground,#94a3b8);margin-top:1px}
.ptmod-aura-sync-close{width:28px;height:28px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--muted-foreground,#94a3b8);display:flex;align-items:center;justify-content:center;cursor:pointer;transition:background-color 140ms ease,color 140ms ease}
.ptmod-aura-sync-close:hover{background:color-mix(in srgb,var(--foreground,#fff) 9%,transparent);color:var(--foreground,#fff)}
.ptmod-aura-sync-preview{position:relative;border-radius:12px;padding:12px 14px;margin-bottom:12px;border:1px solid color-mix(in srgb,var(--border,#334155) 70%,transparent);background:color-mix(in srgb,var(--background,#0b0d12) 72%,transparent);overflow:hidden}
.ptmod-aura-sync-ribbon{height:5px;border-radius:999px;margin-bottom:10px;background-size:200% 100%;transition:opacity 240ms ease}
.ptmod-aura-sync-ribbon[data-running="true"]{animation:ptmodAuraFlow 2.6s linear infinite}
.ptmod-aura-sync-preview-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ptmod-aura-sync-badge{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:500;background:color-mix(in srgb,var(--foreground,#fff) 7%,transparent);color:var(--foreground,#f8fafc)}
.ptmod-aura-sync-meta{font-size:11.5px;color:var(--muted-foreground,#94a3b8);font-variant-numeric:tabular-nums}
.ptmod-aura-sync-warn{margin-bottom:12px;padding:9px 11px;border-radius:10px;border:1px solid rgba(245,158,11,.42);background:rgba(245,158,11,.12);color:var(--foreground,#fde68a);font-size:12px;line-height:1.5}
.ptmod-aura-sync-warn[hidden]{display:none}
.ptmod-aura-sync-group{border-radius:12px;border:1px solid color-mix(in srgb,var(--border,#334155) 68%,transparent);background:color-mix(in srgb,var(--background,#0b0d12) 45%,transparent);padding:4px 12px;margin-bottom:12px}
.ptmod-aura-sync-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid color-mix(in srgb,var(--border,#334155) 42%,transparent)}
.ptmod-aura-sync-row:first-child{border-top:none}
.ptmod-aura-sync-row-col{flex-direction:column;align-items:stretch;gap:8px}
.ptmod-aura-sync-row-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ptmod-aura-sync-label{font-size:12.5px;font-weight:500;color:var(--foreground,#f1f5f9)}
.ptmod-aura-sync-hint{font-size:11px;color:var(--muted-foreground,#94a3b8);margin-top:2px}
.ptmod-aura-sync-switch{position:relative;width:36px;height:20px;border-radius:999px;border:none;padding:2px;background:color-mix(in srgb,var(--foreground,#94a3b8) 22%,transparent);cursor:pointer;flex-shrink:0;transition:background-color 180ms ease}
.ptmod-aura-sync-switch[aria-checked="true"]{background:var(--primary,#3b82f6)}
.ptmod-aura-sync-switch-knob{display:block;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.32);transition:transform 180ms cubic-bezier(.22,1,.36,1)}
.ptmod-aura-sync-switch[aria-checked="true"] .ptmod-aura-sync-switch-knob{transform:translateX(16px)}
.ptmod-aura-sync-seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;padding:3px;border-radius:9px;background:color-mix(in srgb,var(--foreground,#fff) 6%,transparent)}
.ptmod-aura-sync-seg-btn{border:none;border-radius:7px;padding:5px 8px;background:transparent;color:var(--muted-foreground,#94a3b8);font-size:11.5px;font-weight:500;cursor:pointer;transition:background-color 150ms ease,color 150ms ease,box-shadow 150ms ease;white-space:nowrap}
.ptmod-aura-sync-seg-btn:hover{color:var(--foreground,#fff)}
.ptmod-aura-sync-seg-btn[aria-pressed="true"]{background:var(--card,#1e2432);color:var(--foreground,#fff);box-shadow:0 1px 4px rgba(0,0,0,.22)}
.ptmod-aura-sync-range{width:100%;accent-color:var(--primary,#3b82f6);cursor:pointer;height:5px}
.ptmod-aura-sync-devs{display:flex;flex-direction:column;gap:6px;padding:8px 0}
.ptmod-aura-sync-dev{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:8px;background:color-mix(in srgb,var(--foreground,#fff) 4%,transparent);font-size:12px}
.ptmod-aura-sync-dev-name{display:flex;align-items:center;gap:6px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ptmod-aura-sync-pill{font-size:10.5px;padding:2px 7px;border-radius:999px;flex-shrink:0;background:color-mix(in srgb,var(--foreground,#fff) 8%,transparent);color:var(--muted-foreground,#94a3b8)}
.ptmod-aura-sync-pill[data-on="true"]{background:rgba(16,185,129,.16);color:#10b981}
.ptmod-aura-sync-actions{display:flex;gap:8px;margin-top:4px}
.ptmod-aura-sync-act{flex:1;height:34px;border-radius:9px;border:1px solid color-mix(in srgb,var(--border,#334155) 85%,transparent);font-size:12.5px;font-weight:500;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:filter 140ms ease,background-color 140ms ease}
.ptmod-aura-sync-act.primary{border-color:transparent;background:linear-gradient(135deg,#3b82f6,#8b5cf6);color:#fff}
.ptmod-aura-sync-act.primary:hover{filter:brightness(1.08)}
.ptmod-aura-sync-act.sec{background:transparent;color:var(--foreground,#e2e8f0)}
.ptmod-aura-sync-act.sec:hover{background:color-mix(in srgb,var(--foreground,#fff) 7%,transparent)}
.ptmod-aura-sync-act:disabled{opacity:.55;cursor:not-allowed}
@media(prefers-reduced-motion:reduce){.ptmod-aura-sync-dot,.ptmod-aura-sync-ribbon,.ptmod-aura-sync-dialog,.ptmod-aura-sync-composer-ring,.ptmod-aura-sync-composer-glow{animation:none!important}}
`;
