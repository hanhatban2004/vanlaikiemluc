// ==UserScript==
// @name         HNB 3 - Fix Lag
// @namespace    hnb-vanlai
// @version      1.2.1
// @description  Giảm lag: ẩn hiệu ứng chiêu thức của mọi nhân vật/quái/boss, ẩn sát thương, tắt rung màn hình, ẩn bóng đổ và hiệu ứng map (bụi, đom đóm...), không đụng vào độ phân giải/đồ hoạ.
// @author       HNB
// @match        https://vanlai.dinkdinh.com/*
// @match        http://vanlai.dinkdinh.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window.__hnbLag) return;
  window.__hnbLag = true;

  /* ------------------------------------------------------------------ *
   * 0. Mở khoá dữ liệu game (bundle chỉ gắn __world khi host là localhost).
   * ------------------------------------------------------------------ */
  // Dấu dùng chung với các script khác của HNB để không chồng nhau.
  const SHIM_NATIVE = '__hnbIncludesNative';
  const nativeIncludes = Array.prototype.includes[SHIM_NATIVE] || Array.prototype.includes;
  const shim = function (value, ...rest) {
    if (
      this && this.length === 3 &&
      this[0] === 'localhost' && this[1] === '127.0.0.1' &&
      value === location.hostname
    ) return true;
    return nativeIncludes.call(this, value, ...rest);
  };
  shim[SHIM_NATIVE] = nativeIncludes;
  Array.prototype.includes = shim;
  const unpatch = () => {
    if (Array.prototype.includes !== shim) return;
    Array.prototype.includes = nativeIncludes;
  };

  /* ------------------------------------------------------------------ *
   * 1. Cài đặt
   * ------------------------------------------------------------------ */
  const KEY = 'hnb.vanlai.lagfix.v1';
  const DEFAULTS = {
    on: true,
    fx: true,        // hiệu ứng chiêu thức của mọi nhân vật / quái / boss
    dmg: true,       // số sát thương, chữ nổi
    shake: true,     // rung màn hình, khựng hình, slow-mo
    shadow: true,    // bóng đổ dưới nhân vật
    mapfx: true,     // hiệu ứng map: bụi, dấu chân, đốm sáng, đom đóm, đồ trang trí
    open: true,
    left: null,
    top: null,
    fabLeft: null,
    fabTop: null
  };
  const S = Object.assign({}, DEFAULTS);

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const o = JSON.parse(raw);
      for (const k of Object.keys(DEFAULTS)) if (k in o) S[k] = o[k];
    } catch (e) { }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
  }
  load();

  const RT = {
    fx: null,            // world.fx đang được vá
    orig: Object.create(null),
    shadowOn: null,      // trạng thái visible gốc của world.shadows
    shadowRef: null,
    auras: new Set(),
    nets: 0,
    err: '',
    logs: [],
    lastStatus: ''
  };

  /* ------------------------------------------------------------------ *
   * 2. Tiện ích
   * ------------------------------------------------------------------ */
  const cur = () => window.__world || null;
  const app = () => window.__app || null;
  const noop = function () { };

  function log(msg) {
    RT.logs.push({ t: Date.now(), msg: String(msg) });
    if (RT.logs.length > 40) RT.logs.shift();
    try { console.log('[HNB Lag]', msg); } catch (e) { }
  }

  /* ------------------------------------------------------------------ *
   * 3. Vá hiệu ứng
   * ------------------------------------------------------------------ */
  // Nhóm hiệu ứng hình ảnh thuần (không trả về giá trị mà game cần).
  const FX_LIST = [
    'burst', 'spray', 'trail', 'shock', 'impact', 'slash', 'lightning', 'ring',
    'spark', 'dust', 'glow', 'partyAura', 'castFlash', 'charge',
    'levelUp', 'ghost', 'afterimage'
  ];
  const TEXT_LIST = ['number', 'popup', 'float', 'pop'];
  const SHAKE_LIST = ['shake', 'hitStop', 'slowmo'];
  const MAPFX_LIST = ['stamp', 'drop', 'fall'];
  // Không vá fx.shadow / fx.glowSprite: chúng trả về object mà game dùng tiếp.
  // Bóng đổ ẩn bằng lớp chứa world.shadows, hào quang ẩn bằng wrapper bên dưới.
  const ALL_LIST = FX_LIST.concat(TEXT_LIST, SHAKE_LIST, MAPFX_LIST);

  function blocked(name) {
    if (TEXT_LIST.indexOf(name) >= 0) return !!S.on && !!S.dmg;
    if (SHAKE_LIST.indexOf(name) >= 0) return !!S.on && !!S.shake;
    if (MAPFX_LIST.indexOf(name) >= 0) return !!S.on && !!S.mapfx;
    return !!S.on && !!S.fx;
  }

  function patchFx() {
    const w = cur();
    const fx = w && w.fx;
    if (!fx) return;
    // Chùm hạt tóe ra khi đánh trúng: game gọi thẳng fx.sparks.emit().
    const em = fx.sparks;
    if (em && typeof em.emit === 'function') {
      if (!em.__hnbEmitOrig) em.__hnbEmitOrig = em.emit;
      const orig = em.__hnbEmitOrig;
      if (!em.__hnbEmitNoop) em.__hnbEmitNoop = function () { };
      const want = !!S.on && !!S.fx;
      const next = want ? em.__hnbEmitNoop : orig;
      if (em.emit !== next) em.emit = next;
    }
    if (RT.fx !== fx) { RT.fx = fx; RT.orig = Object.create(null); }
    for (const name of ALL_LIST) {
      if (typeof fx[name] !== 'function') continue;
      if (!(name in RT.orig)) {
        RT.orig[name] = {
          own: Object.prototype.hasOwnProperty.call(fx, name),
          val: fx[name]
        };
      }
      const o = RT.orig[name];
      if (blocked(name)) {
        if (fx[name] !== noop) fx[name] = noop;
      } else if (fx[name] !== o.val) {
        fx[name] = o.val;
      }
    }
  }

  // Hào quang / quầng sáng gắn trực tiếp vào nhân vật, quái, boss:
  // vẫn để game tạo sprite (nó dùng lại object đó) nhưng ẩn đi.
  function applyAura() {
    const w = cur();
    const fx = w && w.fx;
    if (!fx || typeof fx.glowSprite !== 'function') return;
    if (!fx.__hnbGlowOrig) fx.__hnbGlowOrig = fx.glowSprite;
    const orig = fx.__hnbGlowOrig;
    const want = !!S.on && !!S.fx;
    if (!fx.__hnbGlowWrap) {
      fx.__hnbGlowWrap = function () {
        const sp = orig.apply(this, arguments);
        if (RT.auras.size > 400) RT.auras.clear();
        try {
          if (sp && sp.visible !== undefined) { if (!RT.auras.has(sp)) RT.auras.add(sp); sp.visible = !RT.auraOn(); }
        } catch (e) { }
        return sp;
      };
    }
    if (want) {
      if (fx.glowSprite !== fx.__hnbGlowWrap) fx.glowSprite = fx.__hnbGlowWrap;
    } else {
      if (fx.glowSprite !== orig) fx.glowSprite = orig;
      for (const sp of RT.auras) {
        try { if (sp && !sp.destroyed && sp.visible === false) sp.visible = true; } catch (e) { }
      }
      RT.auras.clear();
    }
  }
  RT.auraOn = () => !!S.on && !!S.fx;

  function applyShadow() {
    const w = cur();
    const sh = w && w.shadows;
    if (!sh) return;
    if (RT.shadowRef !== sh) { RT.shadowRef = sh; RT.shadowOn = sh.visible; }
    const hide = !!S.on && !!S.shadow;
    if (hide) {
      if (sh.visible) sh.visible = false;
    } else if (RT.shadowOn !== false) {
      if (!sh.visible) sh.visible = true;
    }
  }

  const decorOrig = new WeakMap();
  const mapHide = () => !!S.on && !!S.mapfx;

  function hideNode(t) {
    if (!t || t.visible === undefined) return;
    if (!decorOrig.has(t)) decorOrig.set(t, t.visible);
    if (mapHide()) { if (t.visible) t.visible = false; }
    else { const o = decorOrig.get(t); if (t.visible !== o) t.visible = o; }
  }

  // Vật trang trí được thêm dần vào mảng (đom đóm, đốm sáng): bắt luôn phần tử mới.
  function watchArray(arr) {
    if (!Array.isArray(arr) || arr.__hnbPush) return;
    const op = arr.push;
    arr.push = function () {
      const res = op.apply(this, arguments);
      if (mapHide()) for (let i = 0; i < arguments.length; i++) hideNode(arguments[i]);
      return res;
    };
    arr.__hnbPush = true;
  }

  function applyDecor() {
    const w = cur();
    if (!w) return;
    if (w.decor && w.decor.visible !== undefined) hideNode(w.decor);
    for (const key of ['motes', 'clearings']) {
      const arr = w[key];
      if (!Array.isArray(arr)) continue;
      watchArray(arr);
      for (const it of arr) hideNode(it && (it.spr || it.gfx || it.sprite || it));
    }
  }

  function applyAll() {
    try { patchFx(); } catch (e) { RT.err = e.message; }
    try { applyAura(); } catch (e) { RT.err = e.message; }
    try { applyShadow(); } catch (e) { RT.err = e.message; }
    try { applyDecor(); } catch (e) { RT.err = e.message; }
  }

  /* ------------------------------------------------------------------ *
   * 4. Đo FPS thật của trình duyệt (không phụ thuộc game)
   * ------------------------------------------------------------------ */
  // Đếm số lần renderer thật sự vẽ (đúng cả khi bị giới hạn FPS),
  // không có renderer thì lấy nhịp requestAnimationFrame.
  let renders = 0, rafFrames = 0, fpsT0 = performance.now();
  function wrapRender() {
    const r = app() && app().renderer;
    if (!r || typeof r.render !== 'function' || r.__hnbWrapped) return;
    const orig = r.render.bind(r);
    r.render = function () { renders++; return orig.apply(null, arguments); };
    r.__hnbWrapped = true;
  }
  function fpsMeter() {
    wrapRender();
    const loop = () => {
      rafFrames++;
      const now = performance.now();
      if (now - fpsT0 >= 500) {
        const secs = (now - fpsT0) / 1000;
        RT.fpsNow = Math.round((renders || rafFrames) / secs);
        renders = 0; rafFrames = 0; fpsT0 = now;
        wrapRender();
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------ *
   * 5. Giao diện gaming HUD
   * ------------------------------------------------------------------ */
  const CSS = `
    :host{all:initial}
    *{box-sizing:border-box;font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif}
    .panel{
      position:fixed;left:14px;right:auto;top:64px;width:300px;max-height:calc(100vh - 84px);
      display:flex;flex-direction:column;
      color:#dbe7ff;background:
        radial-gradient(120% 90% at 100% 0%,rgba(56,248,200,.10),transparent 55%),
        radial-gradient(120% 90% at 0% 100%,rgba(124,92,255,.12),transparent 55%),
        linear-gradient(160deg,rgba(9,14,26,.975),rgba(6,10,20,.985));
      border:1px solid rgba(56,248,200,.26);
      border-radius:14px;
      box-shadow:0 0 0 1px rgba(8,12,22,.9),0 18px 50px rgba(0,0,0,.6),0 0 26px rgba(56,248,200,.10);
      clip-path:polygon(14px 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%,0 14px);
      pointer-events:auto;overflow:hidden;
      animation:hudIn .2s cubic-bezier(.2,1.1,.3,1);
    }
    @keyframes hudIn{from{opacity:0;transform:translateY(-8px) scale(.98)}to{opacity:1;transform:none}}
    .panel::before{
      content:"";position:absolute;inset:0;pointer-events:none;
      background:repeating-linear-gradient(0deg,rgba(255,255,255,.028) 0 1px,transparent 1px 3px);
      mix-blend-mode:overlay;opacity:.7;
    }
    .head{
      position:relative;display:flex;align-items:center;gap:8px;padding:10px 10px 9px;
      border-bottom:1px solid rgba(56,248,200,.16);
      background:linear-gradient(90deg,rgba(56,248,200,.12),rgba(124,92,255,.10));
      cursor:grab;user-select:none;
    }
    .head:active{cursor:grabbing}
    .logo{
      width:26px;height:26px;flex:0 0 26px;display:grid;place-items:center;
      border-radius:9px;background:linear-gradient(145deg,#38f8c8,#0ea5a5 55%,#7c5cff);
      box-shadow:0 0 14px rgba(56,248,200,.45),inset 0 0 8px rgba(255,255,255,.35);
    }
    .logo svg{width:15px;height:15px;display:block}
    .brand{display:flex;flex-direction:column;line-height:1.12;min-width:0}
    .brand b{font-size:11.5px;letter-spacing:.14em;color:#eafff9;text-transform:uppercase}
    .brand span{font-size:8.5px;letter-spacing:.14em;color:#6f8fae;text-transform:uppercase}
    .grow{flex:1}
    .fps{
      display:flex;align-items:baseline;gap:3px;padding:4px 8px;border-radius:8px;
      background:rgba(4,8,14,.7);border:1px solid rgba(56,248,200,.28);
      font-variant-numeric:tabular-nums;
    }
    .fps b{font-size:14px;font-weight:800;color:#38f8c8;text-shadow:0 0 10px rgba(56,248,200,.6)}
    .fps i{font-style:normal;font-size:8.5px;letter-spacing:.12em;color:#6f8fae}
    .ib{width:24px;height:24px;flex:0 0 24px;border:1px solid rgba(120,160,200,.25);background:rgba(10,18,30,.8);
      color:#9fb6d4;border-radius:7px;cursor:pointer;font-size:14px;line-height:1;transition:.15s}
    .ib:hover{color:#38f8c8;border-color:rgba(56,248,200,.55);box-shadow:0 0 10px rgba(56,248,200,.25)}
    .body{padding:9px 10px 10px;overflow:auto;display:flex;flex-direction:column;gap:9px;
      scrollbar-width:thin;scrollbar-color:rgba(56,248,200,.35) transparent}
    .body::-webkit-scrollbar{width:6px}
    .body::-webkit-scrollbar-thumb{background:rgba(56,248,200,.35);border-radius:4px}
    .sect{font-size:9px;letter-spacing:.2em;color:#5d7f9e;text-transform:uppercase;display:flex;align-items:center;gap:7px}
    .sect::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,rgba(56,248,200,.3),transparent)}
    .master{
      position:relative;display:flex;align-items:center;gap:9px;padding:9px 10px;border-radius:10px;
      background:linear-gradient(100deg,rgba(56,248,200,.14),rgba(124,92,255,.12));
      border:1px solid rgba(56,248,200,.30);cursor:pointer;transition:.18s;
    }
    .master:hover{border-color:rgba(56,248,200,.6);box-shadow:0 0 18px rgba(56,248,200,.16)}
    .master.off{opacity:.72}
    .master.off .rings::before,.master.off .rings::after{animation-play-state:paused;opacity:.3}
    .master.off .rings b{color:#7f94a8}
    .master .txt{flex:1;display:flex;flex-direction:column;gap:2px}
    .master .txt b{font-size:12px;letter-spacing:.06em;color:#eafff9}
    .master .txt span{font-size:9.5px;color:#7fa0bd}
    .rings{position:relative;width:34px;height:34px;flex:0 0 34px;display:grid;place-items:center}
    .rings::before{content:"";position:absolute;inset:0;border-radius:50%;border:1px dashed rgba(56,248,200,.5);animation:spin 9s linear infinite}
    .rings::after{content:"";position:absolute;inset:6px;border-radius:50%;border:1px solid rgba(124,92,255,.5);animation:spin 6s linear infinite reverse}
    @keyframes spin{to{transform:rotate(360deg)}}
    .rings b{position:relative;font-size:10px;letter-spacing:.06em;color:#38f8c8}
    .rows{display:flex;flex-direction:column;gap:2px}
    .row{display:flex;align-items:center;gap:9px;padding:6px 8px;border-radius:8px;transition:.15s}
    .row:hover{background:rgba(56,248,200,.05)}
    .row .lab{flex:1;display:flex;flex-direction:column;gap:1px;min-width:0}
    .row .lab b{font-size:11px;font-weight:600;color:#d7e6f8}
    .row .lab span{font-size:9px;color:#6d8aa6;line-height:1.25}
    .row.off .lab b{color:#8fa6bd}
    .sw{position:relative;width:38px;height:20px;flex:0 0 38px;border-radius:999px;cursor:pointer;
      background:rgba(120,150,180,.18);border:1px solid rgba(130,165,200,.25);transition:.2s}
    .sw::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;
      background:linear-gradient(145deg,#e6f3ff,#9db4cc);transition:.2s}
    .sw.on{background:linear-gradient(90deg,rgba(56,248,200,.9),rgba(14,165,165,.9));
      border-color:rgba(56,248,200,.9);box-shadow:0 0 12px rgba(56,248,200,.45)}
    .sw.on::after{left:20px;background:#04121a;box-shadow:0 0 8px rgba(56,248,200,.9)}
    .chips{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}
    .chip{padding:6px 3px;border-radius:7px;font-size:9.5px;letter-spacing:.05em;cursor:pointer;text-align:center;
      color:#9fbad2;background:rgba(12,20,34,.9);border:1px solid rgba(120,160,200,.22);transition:.15s}
    .chip:hover{color:#eafff9;border-color:rgba(56,248,200,.55)}
    .chip.hot{color:#04121a;font-weight:700;background:linear-gradient(100deg,#38f8c8,#0ea5a5);border-color:transparent;
      box-shadow:0 0 14px rgba(56,248,200,.35)}
        .stats{display:grid;grid-template-columns:repeat(2,1fr);gap:5px}
    .stat{padding:6px 4px;border-radius:8px;text-align:center;background:rgba(8,14,24,.9);border:1px solid rgba(120,160,200,.16)}
    .stat b{display:block;font-size:13px;color:#38f8c8;font-variant-numeric:tabular-nums}
    .stat span{font-size:8.5px;letter-spacing:.12em;color:#5d7f9e;text-transform:uppercase}
    .foot{display:flex;justify-content:space-between;align-items:center;padding:6px 10px;
      border-top:1px solid rgba(56,248,200,.14);background:rgba(4,8,14,.65);font-size:9px;color:#5d7f9e;letter-spacing:.08em}
    .foot b{color:#38f8c8}
    .fab{
      position:fixed;left:0;top:calc(50% + 34px);transform:translateY(-50%);z-index:2147482500;
      width:20px;height:52px;border:1px solid rgba(56,248,200,.5);border-left:0;border-radius:0 13px 13px 0;
      pointer-events:auto;cursor:pointer;touch-action:manipulation;display:grid;place-items:center;
      background:linear-gradient(160deg,#0f3d38,#07121c 60%,#171239);
      box-shadow:0 0 18px rgba(56,248,200,.3),8px 0 22px rgba(0,0,0,.5);
      transition:transform .16s,box-shadow .16s,background .16s;
    }
    .fab:hover{transform:translateY(-50%) translateX(3px);box-shadow:0 0 26px rgba(56,248,200,.5)}
    .fab.on{background:linear-gradient(160deg,#16695f,#0a1b26)}
    .fab .arrow{width:0;height:0;border-top:6px solid transparent;border-bottom:6px solid transparent;
      border-left:8px solid #38f8c8;transition:transform .2s;filter:drop-shadow(0 0 5px rgba(56,248,200,.9))}
    .fab.on .arrow{transform:rotate(180deg)}
    .fab .dot{position:absolute;top:5px;right:4px;width:6px;height:6px;border-radius:50%;background:#38f8c8;
      box-shadow:0 0 8px #38f8c8;animation:pulse 1.6s ease-in-out infinite}
    @keyframes pulse{0%,100%{opacity:1}50%{opacity:.35}}
    .hide{display:none!important}
    @media (max-width:520px){
      .panel{left:6px!important;right:6px!important;width:auto;top:52px;max-height:calc(100vh - 76px)}
    }
  `;

  const BOLT = '<svg viewBox="0 0 24 24" fill="none"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" fill="#04121a" stroke="#38f8c8" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  const LOGO = '<svg viewBox="0 0 24 24" fill="none"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" fill="#04121a" stroke="#0b2f2c" stroke-width="1.2" stroke-linejoin="round"/></svg>';

  let host = null, root = null, panel = null, fab = null;
  let elFps = null, elState = null, elKilled = null, elMap = null, elMaster = null;
  const binders = [];

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  // Trusted Types pages reject innerHTML with plain strings; go through a policy when present.
  let ttPolicy, ttReady = false;
  const trustedHTML = markup => {
    if (!ttReady) {
      ttReady = true;
      try { ttPolicy = window.trustedTypes ? trustedTypes.createPolicy('hnb-html', { createHTML: s => s }) : null; } catch (e) { ttPolicy = null; }
    }
    return ttPolicy ? ttPolicy.createHTML(markup) : markup;
  };
  const setHTML = (node, markup) => {
    try { node.innerHTML = trustedHTML(markup); return; } catch (e) {
      try {
        const doc = new DOMParser().parseFromString('<!doctype html><body>' + markup, 'text/html');
        node.replaceChildren(...[...doc.body.childNodes].map(n => document.importNode(n, true)));
      } catch (e2) { node.textContent = ''; }
    }
  };

  function refresh() {
    for (const fn of binders) { try { fn(); } catch (e) { } }
    if (elFps) elFps.textContent = (RT.fpsNow || 0);
    if (elState) elState.textContent = S.on ? 'ON' : 'OFF';
    if (elMaster) elMaster.classList.toggle('off', !S.on);
    if (elMap) elMap.textContent = (S.on && S.mapfx) ? 'Ẩn' : 'Hiện';
    if (elKilled) {
      let n = 0;
      if (S.on && S.fx) n += FX_LIST.length + 1;
      if (S.on && S.dmg) n += TEXT_LIST.length;
      if (S.on && S.shake) n += SHAKE_LIST.length;
      if (S.on && S.mapfx) n += MAPFX_LIST.length;
      elKilled.textContent = String(n);
    }
  }

  function mkSwitch(label, hint, get, set) {
    const row = el('div', 'row');
    const lab = el('div', 'lab');
    lab.appendChild(el('b', '', label));
    if (hint) lab.appendChild(el('span', '', hint));
    const sw = el('div', 'sw');
    const paint = () => {
      const v = !!get();
      sw.classList.toggle('on', v);
      row.classList.toggle('off', !v);
    };
    sw.addEventListener('click', () => { set(!get()); save(); applyAll(); paint(); refresh(); });
    row.appendChild(lab); row.appendChild(sw);
    binders.push(paint);
    setTimeout(paint, 0);
    return row;
  }

  function dragify(node, handle, onEnd) {
    let on = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
    handle.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      on = true; moved = false;
      sx = e.clientX; sy = e.clientY;
      const r = node.getBoundingClientRect();
      ox = r.left; oy = r.top;
      try { handle.setPointerCapture && handle.setPointerCapture(e.pointerId); } catch (err) { }
    });
    handle.addEventListener('pointermove', e => {
      if (!on) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      moved = true;
      node.classList.add('drag');
      const x = Math.max(4, Math.min(window.innerWidth - node.offsetWidth - 4, ox + dx));
      const y = Math.max(4, Math.min(window.innerHeight - node.offsetHeight - 4, oy + dy));
      node.style.left = x + 'px'; node.style.top = y + 'px';
      node.style.right = 'auto'; node.style.bottom = 'auto';
    });
    const end = () => {
      if (!on) return;
      on = false;
      node.classList.remove('drag');
      if (moved && onEnd) { const r = node.getBoundingClientRect(); onEnd(r.left, r.top); }
      else if (!moved && node === fab) toggleOpen(true);
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  function toggleOpen(v) {
    S.open = v == null ? !S.open : !!v;
    save();
    if (panel) panel.classList.toggle('hide', !S.open);
    if (fab) fab.classList.toggle('on', !!S.open);
    refresh();
  }

  function preset(name) {
    if (name === 'max') {
      Object.assign(S, { on: true, fx: true, dmg: true, shake: true, shadow: true, mapfx: true });
    } else if (name === 'balanced') {
      Object.assign(S, { on: true, fx: true, dmg: true, shake: true, shadow: false, mapfx: true });
    } else {
      S.on = false;
    }
    save(); applyAll(); refresh(); markPresets();
    log('Chế độ: ' + (name === 'max' ? 'Ẩn tất cả' : name === 'balanced' ? 'Vừa phải' : 'Tắt'));
  }

  let chipMax = null, chipBal = null;
  function markPresets() {
    if (!chipMax || !chipBal) return;
    const isMax = S.on && S.fx && S.dmg && S.shake && S.shadow && S.mapfx;
    const isBal = S.on && S.fx && S.dmg && S.shake && !S.shadow && S.mapfx;
    chipMax.classList.toggle('hot', isMax);
    chipBal.classList.toggle('hot', isBal);
  }

  function mkPanel() {
    host = document.createElement('div');
    host.id = 'hnb-lagfix-host';
    host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483600';
    root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = CSS;
    root.appendChild(style);

    panel = el('div', 'panel');
    if (!S.open) panel.classList.add('hide');
    if (S.left == null) {
      panel.style.left = '26px';
      panel.style.top = '56px';
      panel.style.right = 'auto';
    }
    if (S.left != null && S.top != null) {
      panel.style.left = Math.max(4, Math.min(S.left, window.innerWidth - 120)) + 'px';
      panel.style.top = Math.max(4, Math.min(S.top, window.innerHeight - 80)) + 'px';
      panel.style.right = 'auto';
    }

    /* --- đầu bảng --- */
    const head = el('div', 'head');
    const logo = el('div', 'logo'); setHTML(logo, LOGO);
    const brand = el('div', 'brand');
    brand.appendChild(el('b', '', 'HNB 3 - Fix Lag'));
    brand.appendChild(el('span', '', 'Tối ưu hiệu năng'));
    const fps = el('div', 'fps');
    elFps = el('b', '', '0');
    fps.appendChild(elFps); fps.appendChild(el('i', '', 'FPS'));
    const min = el('button', 'ib', '–');
    min.title = 'Ẩn bảng';
    min.addEventListener('click', () => toggleOpen(false));
    head.appendChild(logo); head.appendChild(brand); head.appendChild(el('div', 'grow'));
    head.appendChild(fps); head.appendChild(min);

    const body = el('div', 'body');

    /* --- công tắc tổng --- */
    const master = el('div', 'master'); elMaster = master;
    const rings = el('div', 'rings');
    elState = el('b', '', 'ON');
    rings.appendChild(elState);
    const mtext = el('div', 'txt');
    mtext.appendChild(el('b', '', 'TỐI ƯU HIỆU NĂNG'));
    mtext.appendChild(el('span', '', 'Bật/tắt toàn bộ thiết lập bên dưới'));
    master.appendChild(mtext); master.appendChild(rings);
    master.addEventListener('click', () => { S.on = !S.on; save(); applyAll(); refresh(); markPresets(); log(S.on ? 'Bật tối ưu' : 'Tắt tối ưu'); });
    body.appendChild(master);

    /* --- preset --- */
    body.appendChild(el('div', 'sect', 'Chế độ nhanh'));
    const chips = el('div', 'chips');
    chipMax = el('div', 'chip', 'ẨN TẤT CẢ');
    chipBal = el('div', 'chip', 'VỪA PHẢI');
    const chipOff = el('div', 'chip', 'TẮT');
    chipMax.title = 'Ẩn hết hiệu ứng, bóng, hiệu ứng map + hạ render 75%';
    chipBal.title = 'Ẩn hiệu ứng và sát thương, giữ bóng đổ, render 100%';
    chipMax.addEventListener('click', () => preset('max'));
    chipBal.addEventListener('click', () => preset('balanced'));
    chipOff.addEventListener('click', () => preset('off'));
    chips.appendChild(chipMax); chips.appendChild(chipBal); chips.appendChild(chipOff);
    body.appendChild(chips);
    markPresets();

    /* --- hiệu ứng --- */
    body.appendChild(el('div', 'sect', 'Hiệu ứng'));
    const rows = el('div', 'rows');
    rows.appendChild(mkSwitch('Chiêu thức & kỹ năng', 'Của bạn, người chơi khác, quái và boss',
      () => S.on && S.fx, v => { S.fx = v; }));
    rows.appendChild(mkSwitch('Sát thương & chữ nổi', 'Số damage, chữ bay, thông báo nhỏ',
      () => S.on && S.dmg, v => { S.dmg = v; }));
    rows.appendChild(mkSwitch('Rung & khựng hình', 'Rung màn hình, hit-stop, slow-mo',
      () => S.on && S.shake, v => { S.shake = v; }));
    rows.appendChild(mkSwitch('Bóng đổ', 'Bóng dưới chân nhân vật, quái, boss',
      () => S.on && S.shadow, v => { S.shadow = v; }));
    rows.appendChild(mkSwitch('Hiệu ứng map', 'Bụi, dấu chân, đốm sáng, đom đóm, đồ trang trí',
      () => S.on && S.mapfx, v => { S.mapfx = v; }));
    body.appendChild(rows);

    /* --- thống kê --- */
    const stats = el('div', 'stats');
    const s1 = el('div', 'stat'); elKilled = el('b', '', '0'); s1.appendChild(elKilled); s1.appendChild(el('span', '', 'đã ẩn'));
    const s2 = el('div', 'stat'); elMap = el('b', '', 'Ẩn'); s2.appendChild(elMap); s2.appendChild(el('span', '', 'bụi map'));
    stats.appendChild(s1); stats.appendChild(s2);
    body.appendChild(stats);

    const foot = el('footer', 'foot');
    setHTML(foot, '<span>HNB · <b>1.2.1</b></span><span>Ẩn hiệu ứng toàn map</span>');

    panel.appendChild(head);
    panel.appendChild(body);
    panel.appendChild(foot);
    root.appendChild(panel);

    /* --- bóng nổi --- */
    fab = el('div', 'fab');
    fab.title = 'HNB 3 - Fix Lag';
    setHTML(fab, '<span class="arrow"></span><span class="dot"></span>');
    fab.style.pointerEvents = 'auto';
    fab.classList.toggle('on', !!S.open);
    /* pointerdown first: the game swallows some clicks over the canvas; the flag stops the
       click that follows a handled press from toggling a second time */
    let pressHandled = false;
    fab.addEventListener('pointerdown', e => {
      e.stopPropagation();
      if (e.cancelable) e.preventDefault();
      pressHandled = true;
      setTimeout(() => { pressHandled = false; }, 600);
      toggleOpen(!S.open);
    });
    fab.addEventListener('click', e => {
      e.stopPropagation();
      if (pressHandled) { pressHandled = false; return; }
      toggleOpen(!S.open);
    });
    root.appendChild(fab);

    dragify(panel, head, (x, y) => { S.left = Math.round(x); S.top = Math.round(y); save(); });

    document.documentElement.appendChild(host);
  }

  /* ------------------------------------------------------------------ *
   * 6. Khởi động
   * ------------------------------------------------------------------ */
  function mount() {
    if (!document.body) return false;
    try { mkPanel(); return true; } catch (e) {
      RT.err = e.message;
      try { console.error('[HNB Lag] Không tạo được bảng:', e); } catch (x) { }
      return false;
    }
  }

  function boot() {
    if (!document.body) { setTimeout(boot, 200); return; }
    mount();
    fpsMeter();
    setInterval(() => {
      if (!host || !host.isConnected || !root) mount();
      applyAll();
      markPresets();
    }, 1200);
    setInterval(() => {
      refresh();
      if (fab) {
        const f = fab.querySelector('.f');
        if (f) f.textContent = (RT.fpsNow || 0) + ' FPS';
        fab.style.borderColor = S.on ? 'rgba(56,248,200,.55)' : 'rgba(120,150,180,.35)';
      }
    }, 500);
    const wait = setInterval(() => {
      if (window.__world) { clearInterval(wait); applyAll(); }
    }, 300);
    setTimeout(() => { clearInterval(wait); unpatch(); }, 20000);
    log('Fix Lag sẵn sàng');
  }

  // Trạng thái để kiểm tra nhanh trong console.
  window.__hnbLagState = () => {
    const w = cur(), fx = RT.fx;
    return {
      on: S.on, fx: S.fx, dmg: S.dmg, shake: S.shake, shadow: S.shadow, mapfx: S.mapfx,
      fxBlocked: !!fx && fx.burst === noop,
      dmgBlocked: !!fx && fx.number === noop,
      mapBlocked: !!fx && fx.stamp === noop,
      auraBlocked: !!fx && !!fx.__hnbGlowWrap && fx.glowSprite === fx.__hnbGlowWrap,
      aurasHidden: RT.auras.size,
      shadowHidden: !!(w && w.shadows && w.shadows.visible === false),
      decorHidden: !!(w && w.decor && w.decor.visible === false),
      err: RT.err
    };
  };

  boot();
})();


