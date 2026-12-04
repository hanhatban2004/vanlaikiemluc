// ==UserScript==
// @name         Vân Lai Trợ Thủ — HNB
// @namespace    hnbvanlai
// @version      1.1.9
// @description  Trợ thủ Vân Lai Kiếm Lục: tự chiến đấu, tự uống đan, tự làm nhiệm vụ, tự mặc đồ tốt hơn, tự dọn hành trang, tự cộng điểm, tự đi săn. Chạy bằng giao diện thật của game nên dùng được với tài khoản thật.
// @author       Lemon Code
// @match        https://vanlai.dinkdinh.com/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

(() => {
  'use strict';
  if (window.__HNB_VANLAI__) return;
  window.__HNB_VANLAI__ = true;

  const VERSION = '1.1.9';
  const K_CFG = 'hnb_vl_cfg';
  const K_UI = 'hnb_vl_ui';
  const TICK = 500;

  const DEF = {
    combat: false, autoAtk: true, potion: true, hpAt: 45, mpAt: 25, quickSkill: false,
    quest: false, questEvery: 20,
    gear: false, gearEvery: 180, equipForce: true, silentUI: true, brain: true, dao: true, daoMin: 3, dodge: true, dodgeMs: 2000, smartGear: true, sellMin: 0, rateLog: true, cleanAt: 3, sellOn: true, sellByPower: true, autoAssign: true, ensureSettings: true,
    train: false, roam: false, roamEvery: 8, speed: 1, tickMs: 500, logLen: 60,
  };

  const CFG = Object.assign({}, DEF, read(K_CFG, {}));
  const UI0 = Object.assign({ open: true, fx: 0, fy: 0, px: 0, py: 0, tab: 'fight', ball: true }, read(K_UI, {}));
  if (!UI0.fx && !UI0.fy) { UI0.fx = window.innerWidth - 76; UI0.fy = 120; }
  if (!UI0.px && !UI0.py) { UI0.px = Math.max(8, window.innerWidth - 420); UI0.py = 96; }

  const T = { lastPot: 0, lastMp: 0, lastQuest: 0, lastGear: 0, lastRoam: 0, lastTrain: 0, lastPoints: 0,
    lastSettings: 0, questIdx: 0, roamAng: Math.random() * 6.28, job: null, why: '', reg: {},
    autoTried: 0, autoTries: 0 };
  const LOG = [];

  // ---------- tốc độ game ----------
  // Game chặn dt ≤ 50 ms/khung, nên chỉ nhân timestamp là bị kẹp trần.
  // Cách làm: mỗi khung hình thật gọi lại callback của game nhiều lần (n bước), mỗi bước ≤ 45 ms.
  const SPEED = { f: clamp(+CFG.speed || 1, 1, 10), v: 0, pend: new Map(), last: new WeakMap(), vt: new WeakMap(),
    frames: 0, eff: 1, mT: 0, mV: 0, fps: 0, pri: null };
  (function timeWarp() {
    const raf = window.requestAnimationFrame, caf = window.cancelAnimationFrame;
    if (typeof raf !== 'function') return;
    const MAX_STEPS = 8, STEP_MS = 45;
    window.requestAnimationFrame = function (cb) {
      const dup = SPEED.pend.get(cb);
      if (dup) return dup;
      if (!SPEED.pri) SPEED.pri = cb;
      const id = raf.call(window, function (ts) {
        SPEED.pend.delete(cb);
        const prev = SPEED.last.get(cb) || 0;
        SPEED.last.set(cb, ts);
        const real = prev ? Math.max(0, ts - prev) : 0;
        SPEED.frames++;
        const f = SPEED.f;
        let n = Math.ceil((real * f) / STEP_MS);
        if (!(n >= 1)) n = 1;
        if (n > MAX_STEPS) n = MAX_STEPS;
        const step = (real * f) / n;
        let v = SPEED.vt.get(cb) || ts;
        for (let i = 0; i < n; i++) { v += step; cb(v); }
        SPEED.vt.set(cb, v);
        if (cb === SPEED.pri) SPEED.v = v;
      });
      SPEED.pend.set(cb, id);
      return id;
    };
    if (typeof caf === 'function') {
      window.cancelAnimationFrame = function (id) {
        SPEED.pend.forEach((v, k) => { if (v === id) SPEED.pend.delete(k); });
        return caf.call(window, id);
      };
    }
  })();

  function applySpeed() {
    SPEED.f = clamp(+CFG.speed || 1, 1, 10);
    const chip = $('#hvb-spd');
    if (chip) { chip.textContent = '×' + SPEED.f.toFixed(1); chip.classList.toggle('fast', SPEED.f > 1.05); }
  }

  function read(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function saveCfg() { try { localStorage.setItem(K_CFG, JSON.stringify(CFG)); } catch (e) {} }
  function saveUI() { try { localStorage.setItem(K_UI, JSON.stringify(UI0)); } catch (e) {} }
  function now() { return Date.now(); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [...(r || document).querySelectorAll(s)]; }
  function txt(el) { return el ? (el.textContent || '').trim() : ''; }
  function num(s) { const m = String(s == null ? '' : s).replace(/\./g, '').match(/-?\d+/); return m ? +m[0] : 0; }
  function log(msg, kind) {
    LOG.push({ t: new Date().toLocaleTimeString('vi-VN'), m: msg, k: kind || '' });
    while (LOG.length > CFG.logLen) LOG.shift();
    if (window.__hnbvlPaintLog) window.__hnbvlPaintLog();
  }

  // ---------- đọc trạng thái từ HUD ----------
  function bar(sel) {
    const root = $(sel);
    if (!root) return { cur: 0, max: 0, pct: 0 };
    const t = txt(root);
    const m = t.match(/(\d[\d\.]*)\s*\/\s*(\d[\d\.]*)/);
    let pct = 0;
    const fill = $('.fill', root);
    if (fill && fill.style && fill.style.width) pct = parseFloat(fill.style.width) || 0;
    if (m) {
      const cur = num(m[1]), max = num(m[2]);
      if (max > 0) pct = (cur / max) * 100;
      return { cur, max, pct: clamp(pct, 0, 100) };
    }
    return { cur: 0, max: 0, pct: clamp(pct, 0, 100) };
  }

  function state() {
    const st = {
      ready: !!$('#hud'), hp: { cur: 0, max: 0, pct: 0 }, mp: { cur: 0, max: 0, pct: 0 },
      level: 0, realm: '', name: '', gold: 0, power: 0, map: '', goal: '',
      autoOn: false, potHp: 0, potMp: 0, panelOpen: false, dead: false, bagPct: 0,
    };
    if (!st.ready) return st;
    st.hp = bar('.status .bar.hp');
    st.mp = bar('.status .bar.mp');
    st.level = num(txt($('.status .level')) ? txt($('.status .level')).replace(/[^\d]/g, '') : '');
    st.realm = txt($('.status .realm'));
    st.name = txt($('.status .name'));
    st.gold = num(txt($('.status .purse .gold')));
    st.power = num(txt($('.status .purse .power')));
    st.map = txt($('.minimap'));
    st.goal = txt($('.tracker .tk-main .tracker-text')) || txt($('.tracker-text'));
    st.autoOn = !!$('.tool.auto.on');
    st.potHp = num(txt($('.tool.potion.hp b')));
    st.potMp = num(txt($('.tool.potion.mp b')));
    st.panelOpen = !!$('.panels.open');
    st.dead = st.hp.max > 0 && st.hp.cur <= 0;
    return st;
  }

  // ---------- thao tác ----------
  function tapCanvas(rx, ry) {
    const c = $('canvas');
    if (!c) return false;
    const r = c.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const x = r.left + r.width * clamp(rx, 0.08, 0.92);
    const y = r.top + r.height * clamp(ry, 0.12, 0.88);
    const opt = { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, isPrimary: true };
    c.dispatchEvent(new PointerEvent('pointerdown', opt));
    window.setTimeout(() => {
      c.dispatchEvent(new PointerEvent('pointerup', Object.assign({}, opt, { buttons: 0 })));
    }, 60);
    return true;
  }

  // Game bind sự kiện 2 kiểu: nút <button> / phần tử trong .panels dùng `click`,
  // còn lại (ô kỹ năng, nút đan, tự đánh...) chỉ nhận `pointerdown` với pointerType rỗng.
  function clickEl(el) {
    if (!el) return false;
    try {
      const inPanel = !!el.closest('.panels');
      const isBtn = el.tagName === 'BUTTON' || el.getAttribute('role') === 'button';
      if (inPanel || isBtn) el.click();
      else el.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, button: 0, pointerType: '', isPrimary: true, pointerId: 1,
      }));
      return true;
    } catch (e) {
      try { el.click(); return true; } catch (_) { return false; }
    }
  }

  function closePanel() {
    const c = $('.panels .close');
    if (c) clickEl(c);
  }

  // nút trong bảng game đang mở — không lọc theo offsetParent (panel dùng transform/content-visibility làm nó null)
  function pickBtn(re) {
    const scope = $('.panels.open') || document;
    return $$('.btn, .button, .tap, button', scope).find(el => re.test(txt(el)) && !/\boff\b/.test(el.className));
  }

  function findBtn(root, re) {
    return $$('.btn, .button, .tap, button', root || document).find(el => re.test(txt(el)) && el.offsetParent !== null);
  }

  function openTab(name) {
    if ($('.panels.open')) return;
    if (name === 'bag') { const b = $('.menu-btn[aria-label="Hành trang"]'); if (b) clickEl(b); return; }
    if (name === 'char') { const b = $('.status'); if (b) clickEl(b); return; }
    if (name === 'quest') { const b = $('.menu-btn[aria-label="Nhiệm vụ"]'); if (b) clickEl(b); return; }
  }

  function panelTab(name) {
    const t = $$('.panels .tab').find(e => txt(e) === name);
    if (t) clickEl(t);
  }

  // ---------- hành động: chiến đấu ----------
  function actCombat(s) {
    let act = false;
    if (CFG.autoAtk) {
      if (s.autoOn) { T.autoTries = 0; T.autoTried = 0; }
      else if (T.autoTries < 3 && now() - T.autoTried > 45000) {
        clickEl($('.tool.auto'));
        T.autoTried = now();
        T.autoTries = (T.autoTries || 0) + 1;
        log('⚔️ Bật Tự đánh (lần ' + T.autoTries + ')');
        act = true;
      }
    }
    if (CFG.potion && s.hp.max > 0 && s.hp.pct <= CFG.hpAt && now() - T.lastPot > 1500) {
      if (s.potHp > 0) {
        clickEl($('.tool.potion.hp'));
        T.lastPot = now();
        log('🧪 Uống đan Khí Huyết (' + Math.round(s.hp.pct) + '%)');
        act = true;
      } else if (T.lastPot === 0) {
        log('⚠️ Hết đan Khí Huyết', 'warn');
        T.lastPot = now();
      }
    }
    if (CFG.mpAt > 0 && s.mp.max > 0 && s.mp.pct <= CFG.mpAt && now() - T.lastMp > 2000) {
      if (s.potMp > 0) {
        clickEl($('.tool.potion.mp'));
        T.lastMp = now();
        log('🧪 Uống đan Linh Lực (' + Math.round(s.mp.pct) + '%)');
        act = true;
      } else if (T.lastMp === 0) {
        T.lastMp = now();
      }
    }
    if (CFG.quickSkill) {
      const acts = $$('#hud .actions .act');
      for (let i = 1; i < acts.length; i++) {
        const a = acts[i];
        if (a.classList.contains('empty') || !a.classList.contains('ready')) continue;
        const k = a.className;
        if (T.reg['sk' + i] === k) continue;
        clickEl(a);
        T.reg['sk' + i] = k;
        log('✨ Dùng chiêu ' + (a.title || ('ô ' + (i + 1))));
        break;
      }
    }
    return act;
  }

  // ---------- hành động: nhiệm vụ ----------
  function actQuest(s) {
    if (!CFG.quest) return false;
    if (T.job) return false;
    const gap = clamp((CFG.questEvery || 20) * 250, 1500, 6000);

    // 1) hội thoại NPC / bảng nhiệm vụ đang mở: bấm Nhận thưởng hoặc Nhận nhiệm vụ
    const openBtns = $$('.panels.open .talk-btns .btn, .panels.open .quest-box .btn, .panels.open .quest-card .btn, .panels.open .quest-list .btn');
    if (openBtns.length) {
      if (now() - T.lastQuest < gap) return false;
      const live = el => !/\boff\b/.test(el.className);
      const label = el => txt(el).replace(/\s+/g, ' ').replace(/^[A-Z]\s+/, '').replace(/\s*[A-Z]$/, '');
      const pick = openBtns.find(el => live(el) && /^Nhận thưởng(?! việc nhà)/.test(label(el)))
        || openBtns.find(el => live(el) && /^Nhận nhiệm vụ/.test(label(el)));
      if (pick) {
        const name = label(pick);
        const c = T.claim || (T.claim = { name: '', n: 0, t: 0 });
        if (c.name !== name || now() - c.t > 10000) { c.name = name; c.n = 0; }
        if (c.n >= 2) return false;
        clickEl(pick);
        c.n++; c.t = now();
        T.lastQuest = now();
        log('📜 ' + name);
        return true;
      }
      return false;
    }

    // 2) chỉ BẬT "Tự làm" cho nhiệm vụ chính, không bao giờ bấm tắt
    if (now() - T.lastQuest < gap) return false;
    T.lastQuest = now();
    const main = $('.tracker .tk-main');
    if (main && main.classList.contains('following')) return false;
    const run = $$('.tracker .tk-run').find(el => {
      const al = el.getAttribute('aria-label') || '';
      return /^Tự làm/.test(al) && /Cốt truyện/.test(al) && el.offsetParent !== null;
    });
    if (!run) {
      const qt = T.questTry;
      if (qt && now() - qt.t > 8000) {
        T.questTry = null;
        const after = (main && txt(main)) || '';
        if (after === qt.goal) log('⚠️ Nút "Tự làm" chưa nhận — bấm tay một lần hoặc mở bảng Nhiệm vụ', 'warn');
      }
      return false;
    }
    clickEl(run);
    T.questTry = { t: now(), goal: (main && txt(main)) || '' };
    log('📜 Bật tự làm nhiệm vụ chính');
    return true;
  }

  // ---------- hành động: điểm tiềm năng / đột phá trên HUD ----------
  function actPoints() {
    if (now() - T.lastPoints < 6000) return false;
    if (CFG.autoAssign) {
      const row = $$('#hud .point').find(r => /điểm tiềm năng chưa cộng/.test(txt(r)) && num(txt(r).replace(/[^\d]/g, '')) > 0);
      const go = row && $('.point-go', row);
      if (go && /Tự cộng/.test(txt(go))) {
        clickEl(go);
        T.lastPoints = now();
        log('🎯 Tự cộng điểm tiềm năng');
        return true;
      }
    }
    if (CFG.train) {
      const row = $$('#hud .point').find(r => /Đột phá/.test(txt(r)));
      const go = row && $('.point-go', row);
      if (go) { clickEl(go); T.lastPoints = now(); log('🌙 Đột phá cảnh giới'); return true; }
    }
    const gearRow = $$('#hud .point').find(r => /món tốt hơn đồ đang mặc/.test(txt(r)));
    if (CFG.gear && gearRow) {
      const go = $('.point-go', gearRow);
      if (go && /Mặc ngay/.test(txt(go))) { clickEl(go); T.lastPoints = now(); log('👕 Mặc đồ tốt hơn'); return true; }
    }
    return false;
  }

  // ---------- đi săn: chạm màn hình theo vòng tròn ----------
  function actRoam(s) {
    if (!CFG.roam) return false;
    if (s.panelOpen || !s.ready) return false;
    if (now() - T.lastRoam < Math.max(3, CFG.roamEvery) * 1000) return false;
    T.roamAng += 0.9 + Math.random() * 0.5;
    const rad = 0.2 + Math.random() * 0.14;
    const ok = tapCanvas(0.5 + Math.cos(T.roamAng) * rad, 0.5 + Math.sin(T.roamAng) * rad * 0.8);
    T.lastRoam = now();
    if (ok) log('🚶 Đi tìm quái');
    return ok;
  }

  // ---------- lớp chạy ngầm: luôn có đường tắt để mở lại bảng ----------
  function mute(on) {
    const el = document.documentElement;
    if (on) {
      if (!CFG.silentUI) return;
      if (!el.classList.contains('hvb-mute')) { el.classList.add('hvb-mute'); T.muteT = now(); }
    } else if (el.classList.contains('hvb-mute')) {
      el.classList.remove('hvb-mute');
      T.muteT = 0;
    }
  }

  function dropJob(why) {
    T.job = null;
    mute(false);
    if (why) log(why, 'warn');
  }

  function unlockTap(e) {
    if (!e || e.isTrusted === false) return;
    if (!document.documentElement.classList.contains('hvb-mute')) return;
    const t = e && e.target;
    if (t && t.closest && t.closest('#hvb-panel, #hvb-fab')) return;
    mute(false);
    log('👀 Bạn chạm vào game — đã hiện lại bảng để thao tác');
  }

  // ---------- ngộ đạo: lấy lá phẩm chất cao nhất, kém hơn thì để sau ----------
  const DAO_RANK = ['Phàm', 'Huyền', 'Thiên', 'Thánh'];

  // bảng Ngộ Đạo của game chỉ nhận khi có đủ chuỗi pointerdown → pointerup → click
  function tapDao(el) {
    if (!el) return false;
    ['pointerdown', 'pointerup'].forEach(t => el.dispatchEvent(new MouseEvent(t, {
      bubbles: true, cancelable: true, button: 0, pointerId: 1,
    })));
    el.click();
    return true;
  }

  function daoRoot(box) {
    return box.closest('.panels') || box.parentElement || document;
  }

  function daoLater(box) {
    return $$('.dao-acts .btn', daoRoot(box)).filter(b => /^Để sau$/.test(txt(b))).pop();
  }

  function actDao(s) {
    if (!CFG.dao) return false;
    if (T.daoBusy && now() - T.daoBusy < 1200) return false;
    const box = $('.panels.open .dao-offer');
    if (!box) {
      T.daoTry = 0;
      if (now() - (T.daoT || 0) < 20000) return false;
      const chip = $$('.look-chip.dao-chip').find(el => /chờ chọn/.test(txt(el)));
      if (!chip) return false;
      T.daoT = now();
      T.daoBusy = now();
      clickEl(chip);
      log('🧘 Mở bảng Ngộ Đạo — có lá chờ chọn');
      return true;
    }
    const cards = $$('.dao-card', box).map(el => {
      const m = /(?:^|\s)rank-(\d+)/.exec(el.className) || [];
      const nEl = $('.dao-name', el);
      return { el, rank: Math.min(3, +(m[1] || 0)), name: (nEl ? txt(nEl) : txt(el)) || '?' };
    });
    if (!cards.length) return false;
    const best = cards.slice().sort((a, b) => b.rank - a.rank)[0];
    const min = clamp((+CFG.daoMin || 1) - 1, 0, 3);

    if (best.rank < min) {
      if (now() - (T.daoSkip || 0) < 60000) return false;
      T.daoSkip = now();
      T.daoBusy = now();
      T.daoTry = 0;
      const later = daoLater(box);
      if (!later) return false;
      tapDao(later);
      log('🧘 Ngộ Đạo: lá cao nhất là ' + (DAO_RANK[best.rank] || '?') + ' — để sau', 'warn');
      return true;
    }

    const on = $('.dao-card.on', box);
    if (!on) {
      T.daoPick = now();
      T.daoBusy = now();
      T.daoTry = 0;
      tapDao(best.el);
      log('🧘 Ngộ Đạo: chọn ' + best.name + ' (' + (DAO_RANK[best.rank] || '?') + ')');
      return true;
    }
    if (now() - (T.daoPick || 0) < 700) return false;

    const go = $$('.dao-acts .btn', daoRoot(box))
      .filter(b => /^Lĩnh ngộ/.test(txt(b)) && !/\boff\b/.test(b.className)).pop();
    if (!go) return false;

    if ((T.daoTry || 0) >= 2) {
      T.daoTry = 0;
      T.daoBusy = now();
      const later = daoLater(box);
      if (later) {
        tapDao(later);
        log('⚠️ Ngộ Đạo: game không nhận lựa chọn — để sau, thử lượt sau', 'warn');
        return true;
      }
      return false;
    }
    T.daoTry = (T.daoTry || 0) + 1;
    T.daoBusy = now();
    tapDao(go);
    const nm = $('.dao-card.on .dao-name', box);
    log('🧘 Lĩnh ngộ: ' + (nm ? txt(nm) : 'Đạo Tâm'));
    return true;
  }

  // ---------- né đòn: bước ngang liên tục + bật ra xa khi vừa ăn đòn ----------
  function actDodge(s) {
    if (!CFG.dodge || s.dead) return false;
    const t = now();
    const prev = T.dp || { pct: s.hp.pct, t: t };
    const drop = prev.pct - s.hp.pct;
    T.dp = { pct: s.hp.pct, t: t };
    if (drop >= 5 && t - (T.dashAt || 0) > 2500) {
      T.dashAt = t;
      T.dodgeSide = -(T.dodgeSide || 1);
      const ok = tapCanvas(0.5 + 0.3 * T.dodgeSide, 0.5 + (Math.random() - 0.5) * 0.2);
      if (ok) log('🌀 Né đòn (' + Math.round(drop) + '% máu)');
      return ok;
    }
    if (t - (T.strafeAt || 0) < Math.max(800, +CFG.dodgeMs || 2000)) return false;
    T.strafeAt = t;
    T.dodgeSide = -(T.dodgeSide || 1);
    return tapCanvas(0.5 + 0.17 * T.dodgeSide, 0.5 + (Math.random() - 0.5) * 0.24);
  }

  // ---------- việc mở bảng (mặc đồ / dọn đồ / bật tuỳ chọn) ----------
  function startJob(kind) {
    if (T.job) { T.jobNext = kind; return false; }
    T.job = { kind, step: 0, t: now(), t0: now() };
    mute(true);
    log(kind === 'bag' ? '🎒 Quét hành trang (chạy ngầm): mặc · dọn · bán' : '⚙️ Kiểm tra tuỳ chọn tự động');
    return true;
  }

  function finishJob(kind) {
    const sb = state();
    if (kind === 'bag' && T.job && T.job.pw0 && sb.power && sb.power !== T.job.pw0) log('📈 Lực chiến: ' + T.job.pw0 + ' → ' + sb.power);
    closePanel();
    if (kind === 'bag') T.lastGear = now(); else T.lastSettings = now();
    T.job = null;
    mute(false);
    log('✅ Xong việc bảng');
    if (T.jobNext) { const nx = T.jobNext; T.jobNext = null; startJob(nx); }
  }

  const GEAR_ICON = /icon_(weapon|robe|crown|boots|ring|pendant)/;
  function gearCells() {
    return $$('.panels.open .grid .cell').filter(c => {
      const im = $('img', c);
      return im && GEAR_ICON.test(im.src || '') && !$('.item-lock', c);
    });
  }

  function cmpLine(d) {
    const el = d && $('.transfer', d);
    return el ? txt(el) : '';
  }

  // Trọng số dòng phụ: dòng "mờ" (hút huyết / hồi linh / tốc độ) không tính vào lực chiến nhưng đánh rất khác
  const STAT_W = { 'Hút Huyết': 42, 'Hồi Linh': 26, 'Tốc Độ': 12, 'Sát thương chí mạng': 8, 'Phòng Thủ': 2, 'Công Kích': 3, 'Khí Huyết': 0.03, 'Linh Lực': 0.03 };

  function dec(v) {
    const m = String(v == null ? '' : v).match(/-?\d+(?:[.,]\d+)?/);
    return m ? parseFloat(m[0].replace(',', '.')) : 0;
  }

  function statDelta(row) {
    const up = $('i.up', row), down = $('i.down', row);
    if (up) return { v: dec(txt(up)), up: true };
    if (down) return { v: dec(txt(down)), up: false };
    const t = txt(row);
    const m = /[▲▼]\s*(-?\d+(?:[.,]\d+)?)/.exec(t);
    if (!m) return null;
    return { v: parseFloat(m[1].replace(',', '.')), up: t.indexOf('▲') >= 0 };
  }

  function detailScore(d) {
    let sc = 0;
    const notes = [];
    $$('.detail-stats .stat', d).forEach(row => {
      const label = txt(row).replace(/\s*[+▲▼].*$/, '').replace(/[\s—–-]+$/, '').trim();
      const w = STAT_W[label] || 0;
      if (!w) return;
      const dl = statDelta(row);
      if (!dl || !dl.v) return;
      sc += (dl.up ? dl.v : -dl.v) * w;
      if (dl.up && w >= 12) notes.push(label + ' +' + dl.v);
    });
    return { sc, notes };
  }

  function itemPrice(d) {
    const btn = $$('.detail-actions .btn', d).find(b => /^Bán \+/.test(txt(b)));
    return btn ? num(txt(btn).replace(/^Bán \+/, '')) : 0;
  }

  // Hành trang: mặc đồ mạnh hơn (kể cả món game không tự mặc) → dọn → bán từng món yếu hơn đồ đang mặc
  function bagJob(j, s) {
    if (j.step === 0) { j.step = 1; j.t = now(); openTab('bag'); return true; }

    if (j.step === 1) {
      if (!s.panelOpen) { if (now() - j.t > 1800) dropJob('⚠️ Không mở được hành trang'); return true; }
      const stuck = $$('.panels.open .sell-pick .btn').find(el => /^Xong$/.test(txt(el)));
      if (stuck) { clickEl(stuck); j.t = now(); return true; }
      j.pw0 = s.power || 0;
      j.step = 2; j.t = now();
      return true;
    }

    if (j.step === 2 || j.step === 4) {
      const eq = pickBtn(/^Mặc đồ tốt nhất/);
      const tries = j.step === 2 ? (j.eqTries || 0) : (j.eqTries2 || 0);
      if (eq && tries < 3) {
        clickEl(eq);
        if (j.step === 2) j.eqTries = tries + 1; else j.eqTries2 = tries + 1;
        log('👕 ' + txt(eq));
        j.t = now();
        return true;
      }
      if (!eq && tries === 0 && now() - j.t < 1400) return true;
      j.step = j.step === 2 ? 30 : 34; j.t = now();
      return true;
    }

    if (j.step === 30) {
      j.tried = new Set(); j.weak = []; j.scanned = 0;
      j.step = 31; j.t = now();
      return true;
    }

    if (j.step === 31) {
      if (!s.panelOpen) { j.step = 34; j.t = now(); return true; }
      if (j.scanned >= 16) { log('👕 Soát ' + j.scanned + ' món · ' + j.weak.length + ' món yếu hơn'); j.step = 34; j.t = now(); return true; }
      const cell = gearCells().find(c => !j.tried.has(c.getAttribute('title') || ''));
      if (!cell) { log('👕 Soát ' + j.scanned + ' món · ' + j.weak.length + ' món yếu hơn'); j.step = 34; j.t = now(); return true; }
      const title = cell.getAttribute('title') || '';
      j.tried.add(title);
      j.cell = title;
      j.scanned++;
      clickEl(cell);
      j.step = 32; j.t = now();
      return true;
    }

    if (j.step === 32) {
      const d = $('.panels.open .detail');
      const v = cmpLine(d);
      const strong = /mạnh hơn/.test(v);
      const diff = num((/~(\d+)/.exec(v) || [])[1] || '');
      const gain = strong ? diff : -diff;
      const sc = CFG.smartGear ? detailScore(d) : { sc: 0, notes: [] };
      const btn = d && $$('.detail-actions .btn', d).find(b => /^Trang bị$/.test(txt(b)) && !/\boff\b/.test(b.className));
      // đổi món mất chút lực chiến nhưng lời dòng phụ; chặn "đổi qua đổi lại" bằng vùng chết 15 phút
      const small = T.smartT && now() - T.smartT < 900000 && gain > 0 && gain <= 15;
      const worth = btn && !small && (gain > 0 || (CFG.smartGear && gain >= -10 && sc.sc >= 100));
      if (worth) {
        const name = ($('.detail-name', d) || {}).textContent || 'đồ';
        const extra = sc.notes.length ? ' · ' + sc.notes.join(', ') : '';
        clickEl(btn);
        log('⚡ Mặc ' + name + ' (' + (gain > 0 ? '+' : '') + gain + ' lực chiến' + extra + ')');
        if (/không tự mặc/.test(v)) log('ℹ️ Game không tự mặc món này — script mặc theo yêu cầu', 'warn');
        if (gain < 0) T.smartT = now();
        j.step = 33; j.t = now();
        return true;
      }
      if (CFG.sellByPower && /yếu hơn/.test(v) && j.cell && j.weak.indexOf(j.cell) < 0) {
        j.price = j.price || {};
        j.price[j.cell] = itemPrice(d);
        j.weak.push(j.cell);
      }
      j.step = 31; j.t = now();
      return true;
    }

    if (j.step === 33) {
      const acts = $$('.panels.open .cmp-actions .btn');
      const pay = acts.find(b => /^Chuyển \+/.test(txt(b)) && !/\boff\b/.test(b.className));
      const free = acts.find(b => /^Mặc không chuyển$/.test(txt(b)) && !/\boff\b/.test(b.className));
      if (pay) { clickEl(pay); log('💠 Chuyển cường hoá'); }
      else if (free) { clickEl(free); log('💠 Mặc không chuyển cường hoá'); }
      j.step = 31; j.t = now();
      return true;
    }

    if (j.step === 34) {
      const clean = pickBtn(/^Dọn đồ thừa/);
      if (clean && num(txt(clean)) >= Math.max(1, CFG.cleanAt)) {
        clickEl(clean);
        log('🧹 ' + txt(clean));
        j.step = 4; j.t = now();
        return true;
      }
      j.step = 35; j.t = now();
      return true;
    }

    if (j.step === 35) {
      if (!CFG.sellOn || !j.weak || !j.weak.length) { log('👕 Không có món nào yếu hơn để bán'); j.step = 39; j.t = now(); return true; }
      const minP = +CFG.sellMin || 0;
      if (minP) {
        const keep = j.weak.filter(t => (j.price && (j.price[t] || 0)) >= minP);
        if (keep.length !== j.weak.length) log('🛒 Bỏ qua ' + (j.weak.length - keep.length) + ' món giá < ' + minP);
        j.weak = keep;
      }
      if (!j.weak.length) { log('🛒 Không món nào đủ giá để bán'); j.step = 39; j.t = now(); return true; }
      const entry = pickBtn(/^Bán nhiều món/);
      if (!entry) { log('🛒 Không thấy nút bán trong hành trang'); j.step = 39; j.t = now(); return true; }
      clickEl(entry);
      log('🛒 Bán ' + j.weak.length + ' món yếu hơn đồ đang mặc');
      j.step = 36; j.t = now();
      return true;
    }

    if (j.step === 36) {
      let marked = 0;
      j.weak.forEach(title => {
        const cell = gearCells().find(c => (c.getAttribute('title') || '') === title && !c.classList.contains('mark'));
        if (cell) { clickEl(cell); marked++; }
      });
      j.marked = marked;
      if (!marked) { log('🛒 Không còn món yếu hơn để bán'); j.step = 38; j.t = now(); return true; }
      j.step = 37; j.t = now();
      return true;
    }

    if (j.step === 37) {
      const box = $('.panels.open .sell-box');
      const lock = box && $('.lock', box);
      const sellBtn = $$('.panels.open .sell-box .btn').find(el => /^Bán \d+ món/.test(txt(el)) && !/\boff\b/.test(el.className));
      if (lock) {
        const cancel = $$('.panels.open .sell-box .btn').find(el => /^Bỏ chọn$/.test(txt(el)));
        if (cancel) clickEl(cancel);
        log('⚠️ Dừng bán — ' + txt(lock), 'warn');
        j.step = 38; j.t = now();
        return true;
      }
      if (!sellBtn) { log('🛒 Không còn món nào để bán'); j.step = 38; j.t = now(); return true; }
      clickEl(sellBtn);
      log('🛒 ' + txt(sellBtn));
      j.step = 38; j.t = now();
      return true;
    }

    if (j.step === 38) {
      const done = $$('.panels.open .sell-pick .btn').find(el => /^Xong$/.test(txt(el)));
      if (done) clickEl(done);
      j.step = 39; j.t = now();
      return true;
    }

    finishJob('bag');
    return true;
  }

  function settingsJob(j, s) {
    if (j.step === 0) { j.step = 1; j.t = now(); openTab('char'); return true; }
    if (j.step === 1) {
      if (!s.panelOpen) { if (now() - j.t > 1800) dropJob(); return true; }
      const link = $('.panels .settings-link');
      if (link) clickEl(link);
      j.step = 2; j.t = now();
      return true;
    }
    if (j.step === 2) {
      const rows = $$('.panels .btn').filter(el => /^(Tự uống đan|Tự dọn hành trang)/.test(txt(el)) && /TẮT/.test(txt(el)));
      rows.forEach((el, i) => { window.setTimeout(() => { clickEl(el); log('⚙️ Bật: ' + txt(el).split(':')[0].trim()); }, i * 260); });
      j.step = 3; j.t = now();
      return true;
    }
    if (j.step === 3) {
      if (now() - j.t < 700) return true;
      finishJob('settings');
      return true;
    }
    T.job = null;
    return true;
  }

  function jobTick(s) {
    const j = T.job;
    if (!j) return false;
    const limit = j.kind === 'bag' ? 75000 : 9000;
    if (now() - j.t0 > limit) {
      if (s.panelOpen) closePanel();
      dropJob('⌛ Việc bảng quá lâu — bỏ qua');
      return true;
    }
    try { return j.kind === 'bag' ? bagJob(j, s) : settingsJob(j, s); }
    catch (err) { dropJob('⚠️ Việc bảng lỗi: ' + ((err && err.message) || err)); return true; }
  }

  // ---------- nhịp chính ----------
  let LAST_STATUS = '';
  // ---------- bộ não: đọc tình huống rồi quyết định việc gì chạy trước ----------
  function brain(s) {
    const out = { job: null, why: '', jobWhy: '' };
    if (s.dead) { out.why = 'trọng thương — chờ hồi phục'; return out; }
    const hpPct = s.hp.max > 0 ? s.hp.pct : 100;
    const lowHp = CFG.potion && s.potHp > 0 && s.hp.max > 0 && hpPct <= CFG.hpAt;
    const lowMp = CFG.combat && s.potMp > 0 && s.mp.max > 0 && CFG.mpAt > 0 && s.mp.pct <= CFG.mpAt;
    const need = Math.max(40, CFG.hpAt + 10);
    const safe = !lowHp && hpPct >= need;
    if (lowHp) out.why = 'cứu máu · Khí Huyết ' + Math.round(hpPct) + '% · đan ' + s.potHp;
    else if (lowMp) out.why = 'nạp Linh Lực · ' + Math.round(s.mp.pct) + '%';
    else out.why = CFG.combat ? (s.autoOn ? 'chiến đấu' : 'bật tự đánh') : (CFG.roam ? 'đi săn' : 'theo dõi');
    const gearDue = now() - T.lastGear > Math.max(30, CFG.gearEvery) * 1000;
    const setDue = CFG.ensureSettings && now() - T.lastSettings > 300000;
    if (CFG.gear && safe && gearDue) { out.job = 'bag'; out.jobWhy = 'quét hành trang · ' + Math.round(hpPct) + '% máu'; }
    else if (setDue && safe) { out.job = 'settings'; out.jobWhy = 'kiểm tra tuỳ chọn game'; }
    return out;
  }

  // ---------- đo hiệu quả farm: cấp/giờ theo map ----------
  function rateTick(s) {
    if (!CFG.rateLog || !s.ready || !s.map) return;
    const t = now();
    const rec = T.rate || (T.rate = {});
    const cur = rec[s.map];
    if (!cur) { rec[s.map] = { lvl: s.level, t0: t, best: 0 }; return; }
    if (t - cur.t0 < 120000) return;
    const mins = (t - cur.t0) / 60000;
    const d = s.level - cur.lvl;
    cur.lvl = s.level; cur.t0 = t;
    if (d <= 0) return;
    const per = (d / mins) * 60;
    if (per > (cur.best || 0)) cur.best = per;
    log('📈 ' + s.map + ': ' + per.toFixed(1) + ' cấp/giờ');
    const best = Object.entries(rec).sort((a, b) => (b[1].best || 0) - (a[1].best || 0))[0];
    if (best && best[0] !== s.map && (best[1].best || 0) > per * 1.5) {
      log('🧭 Nên farm ở ' + best[0] + ' (' + best[1].best.toFixed(1) + ' cấp/giờ)', 'warn');
    }
  }

  function setStatus(t) {
    LAST_STATUS = t;
    const el = $('#hvb-live');
    if (el && el.dataset.st !== t) { el.dataset.st = t; el.textContent = t; }
  }

  function tick() {
    try { tickBody(); } catch (err) { dropJob('⚠️ Lỗi nhịp: ' + ((err && err.message) || err)); }
  }
  function tickBody() {
    const ts = performance.now();
    if (!SPEED.mT) { SPEED.mT = ts; SPEED.mV = SPEED.v; }
    else if (ts - SPEED.mT >= 1000) {
      SPEED.eff = Math.max(0.1, (SPEED.v - SPEED.mV) / (ts - SPEED.mT));
      SPEED.fps = Math.round(SPEED.frames * 1000 / (ts - SPEED.mT));
      SPEED.frames = 0;
      SPEED.mT = ts; SPEED.mV = SPEED.v;
    }
    const s = state();
    const el = document.documentElement;
    if (el.classList.contains('hvb-mute') && (!T.job || now() - (T.muteT || 0) > 60000)) mute(false);
    if (!s.ready) { setStatus('⏳ chưa vào game'); return; }
    const daoBox = $('.panels.open .dao-offer');
    if (T.job && daoBox && T.job.kind !== 'dao') dropJob('bảng Ngộ Đạo đang mở');
    if (CFG.dao && actDao(s)) { setStatus('🧘 ngộ đạo'); return; }
    if (T.job) { jobTick(s); setStatus('🛠️ đang xử lý bảng'); return; }
    const any = CFG.combat || CFG.quest || CFG.gear || CFG.train || CFG.roam || CFG.autoAssign || CFG.dao;
    if (!any) { setStatus('chưa bật chức năng nào'); return; }
    if (s.panelOpen) {
      if (CFG.quest) actQuest(s);
      setStatus('📋 bảng game đang mở — tạm dừng');
      return;
    }
    if (s.dead) { setStatus('💀 trọng thương — chờ hồi phục'); return; }

    const daoOpen = !!daoBox;
    const plan = CFG.brain ? brain(s) : null;
    if (CFG.combat) actCombat(s);
    if (CFG.combat && s.autoOn && !s.panelOpen && !T.job) actDodge(s);
    actPoints();
    if (CFG.quest) actQuest(s);
    if (plan) {
      if (plan.job && !daoOpen) startJob(plan.job);
      const key = plan.job ? 'job:' + plan.job : 'act:' + plan.why;
      if (T.brainKey !== key) { T.brainKey = key; log('🧠 ' + (plan.job ? plan.jobWhy : plan.why)); }
    } else {
      if (CFG.gear && !daoOpen && now() - T.lastGear > Math.max(30, CFG.gearEvery) * 1000) startJob('bag');
      else if (CFG.ensureSettings && now() - T.lastSettings > 300000) startJob('settings');
    }
    actRoam(s);
    rateTick(s);

    setStatus(plan ? '🧠 ' + (plan.job ? plan.jobWhy : plan.why) : (CFG.combat ? (s.autoOn ? '⚔️ đang chiến đấu' : '⚔️ đang bật tự đánh') : '👀 đang theo dõi'));
    paintLive(s);
  }

  function paintLive(s) {
    if (!PANEL) return;
    const name = $('#hvb-name');
    if (!name) return;
    name.textContent = s.name || '?';
    const sub = $('#hvb-sub'); if (sub) sub.textContent = 'cấp ' + s.level + (s.realm ? ' · ' + s.realm : '');
    const hp = $('#hvb-hp-i'), mp = $('#hvb-mp-i');
    if (hp) hp.style.width = clamp(s.hp.pct, 0, 100) + '%';
    if (mp) mp.style.width = clamp(s.mp.pct, 0, 100) + '%';
    const ht = $('#hvb-hp-t');
    if (ht) ht.textContent = 'Khí Huyết ' + Math.round(s.hp.cur) + '/' + Math.round(s.hp.max) + ' · ' + Math.round(s.hp.pct) + '%';
    const mt = $('#hvb-mp-t');
    if (mt) mt.textContent = 'Linh Lực ' + Math.round(s.mp.cur) + '/' + Math.round(s.mp.max) + ' · ' + Math.round(s.mp.pct) + '%';
    const chips = $('#hvb-chips');
    if (chips) {
      chips.innerHTML = '<span>💎 ' + esc(s.gold) + '</span><span>⚡ ' + esc(s.power) + '</span>' +
        '<span>🧪 ' + s.potHp + '/' + s.potMp + '</span><span>🗺️ ' + esc(s.map || '?') + '</span>' +
        (SPEED.f > 1.001 ? '<span>⏩ ×' + SPEED.f.toFixed(1) + '</span>' : '');
    }
    const goal = s.goal || '—';
    const g = $('#hvb-goal'); if (g) g.textContent = goal;
    const g2 = $('#hvb-goal2'); if (g2) g2.textContent = goal;
    const fEl = $('#hvb-fps');
    if (fEl) fEl.textContent = 'FPS ~' + (SPEED.fps || '?') + ' · tốc độ thực tế ≈ ×' + SPEED.eff.toFixed(2) + ' (đặt ×' + SPEED.f.toFixed(1) + ')';
    const dot = $('#hvb-dot');
    if (dot) dot.classList.toggle('on', !!(CFG.combat || CFG.quest || CFG.gear || CFG.train || CFG.roam));
    if (!PANEL.classList.contains('hidden')) {
      place(PANEL, PANEL.style.left ? parseFloat(PANEL.style.left) : UI0.px, PANEL.style.top ? parseFloat(PANEL.style.top) : UI0.py);
    }
  }
  function card(title, inner) { return '<div class="hvb-card"><h4>' + title + '</h4>' + inner + '</div>'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  // ---------- giao diện ----------
  const CSS = `
  #hvb-fab{position:fixed;z-index:2147483100;width:54px;height:54px;border-radius:50%;display:grid;place-items:center;
    background:linear-gradient(145deg,#1d7a51,#0d3a28 58%,#071a12);border:1px solid rgba(110,231,183,.45);color:#e8fff4;
    font:700 20px/1 ui-sans-serif,system-ui;cursor:grab;user-select:none;touch-action:none;
    box-shadow:0 12px 28px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.18);
    transition:transform .18s ease,box-shadow .18s ease}
  #hvb-fab::after{content:'';position:absolute;inset:-3px;border-radius:50%;pointer-events:none}
  #hvb-fab.on::after{animation:hvb-pulse 2.6s ease-in-out infinite}
  #hvb-fab:hover{transform:translateY(-1px) scale(1.03)}
  #hvb-fab:active{cursor:grabbing;transform:scale(.97)}
  @keyframes hvb-pulse{0%,100%{box-shadow:0 0 0 0 rgba(110,231,183,.42)}55%{box-shadow:0 0 0 9px rgba(110,231,183,0)}}
  @keyframes hvb-in{from{opacity:0;transform:translateY(6px) scale(.985)}to{opacity:1;transform:none}}
  #hvb-panel{position:fixed;z-index:2147483101;width:344px;max-width:calc(100vw - 16px);max-height:calc(100vh - 24px);display:flex;flex-direction:column;
    border-radius:18px;overflow:hidden;color:#e6f6ee;font:12.5px/1.45 ui-sans-serif,system-ui,"Segoe UI",Roboto,sans-serif;
    background:linear-gradient(165deg,rgba(13,26,20,.97),rgba(5,12,9,.985));
    -webkit-backdrop-filter:blur(16px) saturate(140%);backdrop-filter:blur(16px) saturate(140%);
    border:1px solid rgba(110,231,183,.16);
    box-shadow:0 24px 60px rgba(0,0,0,.62),0 0 0 1px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.05)}
  #hvb-panel::before{content:'';position:absolute;inset:0;pointer-events:none;
    background:radial-gradient(120% 62% at 12% -12%,rgba(52,211,153,.16),transparent 62%)}
  html.hvb-mute .panels{opacity:0!important;visibility:hidden!important;pointer-events:none!important}
  #hvb-panel.hidden{display:none}
  #hvb-panel:not(.hidden){animation:hvb-in .16s ease-out}
  .hvb-head{position:relative;display:flex;align-items:center;gap:9px;padding:11px 12px;
    border-bottom:1px solid rgba(110,231,183,.12);background:linear-gradient(180deg,rgba(30,58,44,.5),rgba(10,20,15,.15))}
  .hvb-logo{width:26px;height:26px;border-radius:9px;display:grid;place-items:center;font-size:13px;
    background:linear-gradient(145deg,#34d399,#0f766e);box-shadow:0 4px 12px rgba(52,211,153,.32),inset 0 1px 0 rgba(255,255,255,.35)}
  .hvb-title{display:flex;flex-direction:column;line-height:1.15;min-width:0}
  .hvb-title b{font-size:13px;font-weight:700;color:#f1fff8;letter-spacing:.01em}
  .hvb-title small{font-size:9.5px;color:#7fae97;letter-spacing:.05em}
  .hvb-spd{margin-left:auto;font-size:9.5px;font-weight:700;padding:2px 7px;border-radius:999px;color:#a5e8ff;
    background:rgba(56,189,248,.13);border:1px solid rgba(56,189,248,.26);white-space:nowrap}
  .hvb-spd.fast{color:#ffe9a8;background:rgba(250,204,21,.14);border-color:rgba(250,204,21,.32)}
  .hvb-dot{width:7px;height:7px;border-radius:50%;background:#5b7285;box-shadow:0 0 0 3px rgba(91,114,133,.14);flex:0 0 auto}
  .hvb-dot.on{background:#34d399;box-shadow:0 0 0 3px rgba(52,211,153,.18),0 0 10px rgba(52,211,153,.8)}
  .hvb-x{width:24px;height:24px;display:grid;place-items:center;border-radius:8px;color:#9dc9b3;cursor:pointer;font-size:12px;flex:0 0 auto}
  .hvb-x:hover{background:rgba(255,255,255,.08);color:#fff}
  .hvb-tabs{display:grid;grid-template-columns:repeat(5,1fr);gap:3px;padding:9px 10px 8px;background:rgba(255,255,255,.02)}
  .hvb-tabs button{display:flex;flex-direction:column;align-items:center;gap:3px;padding:7px 2px 6px;border-radius:11px;
    border:1px solid transparent;background:transparent;color:#8fb4a2;cursor:pointer;font-size:9.5px;line-height:1.1;transition:.16s}
  .hvb-tabs button i{font-size:14px;font-style:normal;line-height:1}
  .hvb-tabs button:hover{background:rgba(255,255,255,.05);color:#d6ffee}
  .hvb-tabs button.on{color:#eafff4;border-color:rgba(52,211,153,.38);
    background:linear-gradient(180deg,rgba(52,211,153,.22),rgba(16,185,129,.07));
    box-shadow:0 4px 14px rgba(16,185,129,.16),inset 0 1px 0 rgba(255,255,255,.1)}
  .hvb-body{padding:10px 11px 12px;overflow:auto;flex:1 1 auto;min-height:0;scrollbar-width:thin;position:relative}
  .hvb-body::-webkit-scrollbar{width:6px}
  .hvb-body::-webkit-scrollbar-thumb{background:rgba(110,231,183,.25);border-radius:6px}
  .hvb-hero{border:1px solid rgba(110,231,183,.16);border-radius:14px;padding:9px 10px 8px;margin-bottom:9px;
    background:linear-gradient(160deg,rgba(20,45,33,.92),rgba(8,18,13,.92))}
  .hvb-hero-top{display:flex;align-items:baseline;gap:7px;margin-bottom:6px}
  .hvb-hero-top b{font-size:12.5px;color:#f2fff9;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60%}
  .hvb-hero-top span{font-size:10px;color:#83b49c;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .hvb-bar{position:relative;height:14px;border-radius:7px;overflow:hidden;background:rgba(0,0,0,.45);margin:3px 0}
  .hvb-bar i{display:block;height:100%;border-radius:7px;transition:width .35s ease}
  .hvb-bar em{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-style:normal;
    font:600 9.5px/1 ui-sans-serif,system-ui;color:#f0fff8;letter-spacing:.02em;text-shadow:0 1px 2px rgba(0,0,0,.75)}
  .hvb-bar.hp i{background:linear-gradient(90deg,#f87171,#fb7185)}
  .hvb-bar.mp i{background:linear-gradient(90deg,#38bdf8,#22d3ee)}
  .hvb-chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
  .hvb-chips span{font-size:9.5px;padding:2px 7px;border-radius:999px;color:#cfe9dc;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.06)}
  .hvb-goal{font-size:10.5px;color:#9fd8bd;margin-top:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .hvb-card{border:1px solid rgba(110,231,183,.12);border-radius:14px;padding:9px 10px;margin:0 0 9px;background:rgba(255,255,255,.028)}
  .hvb-card h4{display:flex;align-items:center;gap:6px;margin:0 0 6px;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#7fae97;font-weight:700}
  .hvb-card h4::before{content:'';width:3px;height:10px;border-radius:2px;background:linear-gradient(180deg,#34d399,#0f766e)}
  .hvb-sw{display:flex;align-items:center;gap:10px;padding:6px 0;cursor:pointer}
  .hvb-sw-t{flex:1;display:flex;flex-direction:column;min-width:0}
  .hvb-sw-t b{font-weight:600;font-size:12px;color:#dff3e7}
  .hvb-sw-t i{font-style:normal;font-size:10px;color:#759c88}
  .hvb-sw input{position:absolute;opacity:0;width:0;height:0;pointer-events:none}
  .hvb-track{position:relative;width:36px;height:20px;border-radius:999px;background:rgba(255,255,255,.12);flex:0 0 auto;transition:background .18s}
  .hvb-track::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#cfd8d3;transition:transform .18s,background .18s}
  .hvb-sw input:checked + .hvb-track{background:linear-gradient(90deg,#10b981,#34d399)}
  .hvb-sw input:checked + .hvb-track::after{transform:translateX(16px);background:#fff}
  .hvb-sw input:focus-visible + .hvb-track{outline:2px solid #34d399;outline-offset:2px}
  .hvb-slide{padding:5px 0 2px}
  .hvb-slide-top{display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:#cfe9dc;margin-bottom:1px}
  .hvb-slide-top b{font-size:10.5px;font-weight:700;color:#a7f3d0;background:rgba(52,211,153,.14);border:1px solid rgba(52,211,153,.2);padding:1px 7px;border-radius:999px}
  .hvb-slide input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:18px;background:transparent;cursor:pointer;display:block}
  .hvb-slide input[type=range]::-webkit-slider-runnable-track{height:5px;border-radius:999px;background:linear-gradient(90deg,rgba(52,211,153,.8),rgba(52,211,153,.16))}
  .hvb-slide input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;margin-top:-4.5px;border-radius:50%;
    background:#fff;border:2px solid #10b981;box-shadow:0 2px 6px rgba(0,0,0,.5)}
  .hvb-slide input[type=range]::-moz-range-track{height:5px;border-radius:999px;background:rgba(52,211,153,.3)}
  .hvb-slide input[type=range]::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:#fff;border:2px solid #10b981}
  .hvb-btn{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;margin:6px 0 0;padding:8px 10px;border-radius:11px;
    border:1px solid rgba(110,231,183,.28);background:linear-gradient(180deg,rgba(52,211,153,.18),rgba(16,185,129,.06));color:#e9fff5;
    cursor:pointer;font:600 11.5px/1.2 ui-sans-serif,system-ui;transition:.16s}
  .hvb-btn:hover{border-color:rgba(110,231,183,.55);transform:translateY(-1px)}
  .hvb-btn:active{transform:none}
  .hvb-btn.warn{border-color:rgba(248,113,113,.35);background:linear-gradient(180deg,rgba(248,113,113,.2),rgba(127,29,29,.12));color:#ffe4e4}
  .hvb-btn.ghost{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.1);color:#cfe9dc}
  .hvb-log{height:118px;overflow:auto;border-radius:11px;padding:7px 8px;background:rgba(0,0,0,.35);
    border:1px solid rgba(255,255,255,.06);font:11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
  .hvb-log div{color:#a9d6c1;word-break:break-word}
  .hvb-log div .t{color:#5f8f78;margin-right:6px}
  .hvb-log div.warn{color:#ffcf8a}
  .hvb-status{margin-top:5px;font-size:10px;color:#8fd0ae;padding:3px 8px;border-radius:8px;background:rgba(52,211,153,.08);
    border:1px solid rgba(52,211,153,.14);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .hvb-hint{font-size:10px;color:#6f9583;margin:6px 0 0;line-height:1.5}
  `;

  function h(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  let PANEL = null, BALL = null;

  function place(el, x, y, w, hh) {
    const vw = window.innerWidth, vh = window.innerHeight;
    const ew = w || el.offsetWidth || 52, eh = hh || el.offsetHeight || 52;
    el.style.left = clamp(x, 4, Math.max(4, vw - ew - 4)) + 'px';
    el.style.top = clamp(y, 4, Math.max(4, vh - eh - 4)) + 'px';
  }

  function build() {
    if ($('#hvb-fab')) return;
    const style = h('style', '', CSS);
    document.head.appendChild(style);

    BALL = h('div', '', '⚔');
    BALL.id = 'hvb-fab';
    BALL.title = 'Vân Lai Trợ Thủ — bấm để mở, kéo để di chuyển';
    place(BALL, UI0.fx, UI0.fy, 52, 52);
    BALL.addEventListener('pointerdown', e => {
      const sx = e.clientX, sy = e.clientY, ox = BALL.offsetLeft, oy = BALL.offsetTop;
      let moved = false;
      try { BALL.setPointerCapture(e.pointerId); } catch (_) {}
      const mv = ev => {
        if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 4) moved = true;
        if (moved) place(BALL, ox + ev.clientX - sx, oy + ev.clientY - sy, 52, 52);
      };
      const up = () => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
        if (moved) { UI0.fx = parseFloat(BALL.style.left) || 0; UI0.fy = parseFloat(BALL.style.top) || 0; saveUI(); }
        else togglePanel();
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    });
    document.body.appendChild(BALL);

    PANEL = h('div', 'hidden');
    PANEL.id = 'hvb-panel';
    PANEL.innerHTML = '<div class="hvb-head"><span class="hvb-logo">⚔</span>' +
      '<div class="hvb-title"><b>Vân Lai Trợ Thủ</b><small>HNB · v' + VERSION + '</small></div>' +
      '<span class="hvb-spd" id="hvb-spd">×1.0</span><span class="hvb-dot" id="hvb-dot"></span>' +
      '<span class="hvb-x" title="Ẩn bảng">✕</span></div>' +
      '<div class="hvb-tabs"></div><div class="hvb-body"></div>';
    place(PANEL, UI0.px, UI0.py);
    document.body.appendChild(PANEL);
    $('.hvb-x', PANEL).onclick = () => togglePanel(false);

    const tabs = [['fight', '⚔️', 'Chiến'], ['quest', '📜', 'Nhiệm vụ'], ['gear', '🎒', 'Trang bị'], ['train', '🧘', 'Tu luyện'], ['set', '⚙️', 'Cài đặt']];
    const bar = $('.hvb-tabs', PANEL);
    tabs.forEach(([k, ic, label]) => {
      const b = h('button', '', '<i>' + ic + '</i>' + label);
      b.dataset.tab = k;
      b.onclick = () => { UI0.tab = k; saveUI(); render(); };
      bar.appendChild(b);
    });
    PANEL.addEventListener('pointerdown', e => {
      if (e.target.closest('.hvb-head') && !e.target.closest('.hvb-x')) dragPanel(e);
    });
    PANEL.addEventListener('change', onCfgChange);
    PANEL.addEventListener('input', onCfgInput);
    PANEL.addEventListener('click', onAct);

    if (UI0.open) togglePanel(true);
  }

  function dragPanel(e) {
    const sx = e.clientX, sy = e.clientY, ox = PANEL.offsetLeft, oy = PANEL.offsetTop;
    const mv = ev => place(PANEL, ox + ev.clientX - sx, oy + ev.clientY - sy);
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      UI0.px = parseFloat(PANEL.style.left) || 0; UI0.py = parseFloat(PANEL.style.top) || 0; saveUI();
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }

  function togglePanel(v) {
    if (!PANEL) return;
    const open = typeof v === 'boolean' ? v : PANEL.classList.contains('hidden');
    PANEL.classList.toggle('hidden', !open);
    UI0.open = open;
    if (BALL) BALL.classList.toggle('on', open);
    if (open) { place(PANEL, PANEL.style.left ? parseFloat(PANEL.style.left) : UI0.px, PANEL.style.top ? parseFloat(PANEL.style.top) : UI0.py); render(); }
    saveUI();
  }

  function onCfgInput(e) {
    const el = e.target, key = el.dataset.cfg;
    if (!key || el.type !== 'range') return;
    CFG[key] = clamp(+el.value, +el.min || 0, +el.max || 9999);
    const chip = el.parentElement && el.parentElement.querySelector('.hvb-val');
    if (chip) chip.textContent = valText(key, CFG[key]);
    if (key === 'speed') applySpeed();
  }

  function onCfgChange(e) {
    const el = e.target;
    const key = el.dataset.cfg;
    if (!key) return;
    if (el.type === 'range') {
      saveCfg();
      log('💾 ' + key + ' = ' + valText(key, CFG[key]));
      return;
    }
    if (el.type === 'checkbox') CFG[key] = el.checked;
    else CFG[key] = clamp(num(el.value), +el.min || 0, +el.max || 9999);
    saveCfg();
    log('💾 ' + key + ' = ' + (typeof CFG[key] === 'boolean' ? (CFG[key] ? 'BẬT' : 'TẮT') : CFG[key]));
    render();
  }

  function onAct(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;
    if (a === 'equipNow') { startJob('bag'); }
    else if (a === 'openBag') { openTab('bag'); }
    else if (a === 'openChar') { openTab('char'); }
    else if (a === 'openQuest') { openTab('quest'); }
    else if (a === 'settingsNow') { startJob('settings'); }
    else if (a === 'stop') { CFG.combat = CFG.quest = CFG.gear = CFG.train = CFG.roam = false; saveCfg(); dropJob(); log('⏹ Đã dừng toàn bộ'); render(); }
    else if (a === 'clearLog') { LOG.length = 0; render(); }
  }

  function valText(key, v) {
    const n = +v;
    if (key === 'speed') return '×' + n.toFixed(1);
    if (key === 'tickMs') return Math.round(n) + ' ms';
    if (key === 'hpAt' || key === 'mpAt') return Math.round(n) + '%';
    if (key === 'cleanAt') return '≥ ' + Math.round(n) + ' món';
    if (key === 'sellTier') return ['Phàm', '≤ Linh', '≤ Bảo', '≤ Tiên'][clamp(n | 0, 0, 3)];
    if (key === 'daoMin') return ['Phàm ★', 'Huyền ★★', 'Thiên ★★★', 'Thánh ★★★★'][clamp(n | 0, 1, 4) - 1];
    if (key === 'gearEvery' && n >= 60) return Math.round(n / 60) + ' phút';
    if (key === 'roamEvery' || key === 'questEvery' || key === 'gearEvery') return Math.round(n) + ' s';
    return String(v);
  }
  function chk(key, label, hint) {
    return '<label class="hvb-sw"><span class="hvb-sw-t"><b>' + label + '</b>' + (hint ? '<i>' + hint + '</i>' : '') + '</span>' +
      '<input type="checkbox" data-cfg="' + key + '"' + (CFG[key] ? ' checked' : '') + '><span class="hvb-track"></span></label>';
  }
  function slide(key, label, min, max, step) {
    return '<div class="hvb-slide"><div class="hvb-slide-top"><span>' + label + '</span><b class="hvb-val">' +
      valText(key, CFG[key]) + '</b></div><input type="range" data-cfg="' + key + '" min="' + min + '" max="' +
      max + '" step="' + step + '" value="' + CFG[key] + '"></div>';
  }

  function render() {
    if (!PANEL) return;
    $$('.hvb-tabs button', PANEL).forEach(b => b.classList.toggle('on', b.dataset.tab === UI0.tab));
    const body = $('.hvb-body', PANEL);
    const scroll = body.scrollTop;
    let html = '<div class="hvb-hero"><div class="hvb-hero-top"><b id="hvb-name">…</b><span id="hvb-sub"></span></div>' +
      '<div class="hvb-bar hp"><i id="hvb-hp-i"></i><em id="hvb-hp-t"></em></div>' +
      '<div class="hvb-bar mp"><i id="hvb-mp-i"></i><em id="hvb-mp-t"></em></div>' +
      '<div class="hvb-chips" id="hvb-chips"></div>' +
      '<div class="hvb-goal" id="hvb-goal">—</div><div class="hvb-status" id="hvb-live">…</div></div>';

    if (UI0.tab === 'fight') {
      html += card('Chiến đấu',
        chk('combat', 'Tự chiến đấu', 'bật vòng điều khiển tự động') +
        chk('autoAtk', 'Giữ "Tự đánh" luôn bật') +
        chk('quickSkill', 'Bấm chiêu khi hồi xong') +
        chk('dodge', 'Né đòn — bước ngang khi quái/boss/người đánh') +
        chk('dao', 'Tự ngộ Đạo Tâm (chọn lá cao nhất)') +
        slide('daoMin', 'Ngộ Đạo: chỉ lấy phẩm chất từ', 1, 4, 1) +
        slide('dodgeMs', 'Nhịp né', 800, 4000, 100)) +
      card('Đan dược',
        chk('potion', 'Tự uống đan theo ngưỡng') +
        slide('hpAt', 'Khí Huyết dưới', 5, 95, 5) +
        slide('mpAt', 'Linh Lực dưới', 0, 95, 5)) +
      card('Đi săn',
        chk('roam', 'Tự đi tìm quái', 'chạm màn hình theo vòng tròn') +
        slide('roamEvery', 'Mỗi', 3, 60, 1));
    } else if (UI0.tab === 'quest') {
      html += card('Nhiệm vụ',
        chk('quest', 'Tự bấm "Tự làm" theo nhịp') +
        slide('questEvery', 'Mỗi', 5, 300, 5) +
        '<button class="hvb-btn" data-act="openQuest">Mở bảng nhiệm vụ</button>' +
        '<p class="hvb-hint">Xoay vòng các nút "Tự làm" đang hiện trên HUD: cốt truyện, treo thưởng, việc trong ngày, bang lệnh.</p>') +
      card('Đang theo', '<div class="hvb-goal" id="hvb-goal2">—</div>');
    } else if (UI0.tab === 'gear') {
      html += card('Trang bị',
        chk('gear', 'Tự mặc đồ tốt hơn / dọn đồ thừa') +
        slide('gearEvery', 'Mỗi', 30, 1800, 30) +
        slide('cleanAt', 'Chỉ dọn khi có', 1, 20, 1) +
        chk('sellOn', 'Tự bán đồ', 'so từng món rồi bấm Bán (chạy ngầm)') +
        chk('brain', 'Bộ não ưu tiên (tự quyết định việc trước sau)', 'đọc máu/đan/đến giờ rồi chọn') +
        chk('silentUI', 'Chạy ngầm — không hiện bảng của game') +
        chk('smartGear', 'Chấm điểm đồ thông minh (hút huyết · hồi linh · tốc độ)') +
        chk('equipForce', 'Ép mặc cả đồ mạnh hơn') +
        chk('sellByPower', 'Bán món yếu hơn đồ đang mặc (so từng món)') +
        chk('rateLog', 'Đo cấp/giờ theo map để biết farm ở đâu tốt') +
        slide('sellMin', 'Chỉ bán món giá ≥', 0, 3000, 50) +
        chk('autoAssign', 'Tự cộng điểm tiềm năng', 'bấm "Tự cộng" khi có điểm') +
        chk('ensureSettings', 'Giữ tuỳ chọn tự động của game', '"Tự uống đan" + "Tự dọn hành trang"')) +
      card('Thao tác nhanh',
        '<button class="hvb-btn" data-act="equipNow">Mặc đồ tốt nhất + dọn + bán</button>' +
        '<button class="hvb-btn ghost" data-act="openBag">Mở hành trang</button>' +
        '<button class="hvb-btn ghost" data-act="settingsNow">Kiểm tra tuỳ chọn ngay</button>');
    } else if (UI0.tab === 'train') {
      html += card('Tu luyện',
        chk('train', 'Tự bấm "Đột phá" khi hiện') +
        '<button class="hvb-btn ghost" data-act="openChar">Mở bảng nhân vật</button>' +
        '<p class="hvb-hint">Điểm tiềm năng cộng tự động ở tab Trang bị. Đột phá chỉ bấm khi game hiện gợi ý trên HUD.</p>') +
      card('Nhật ký', '<div class="hvb-log" id="hvb-log2"></div>');
    } else {
      html += card('Tốc độ',
        slide('speed', 'Tốc độ game', 1, 10, 0.5) +
        slide('tickMs', 'Nhịp xử lý', 200, 2000, 100) +
        '<p class="hvb-hint" id="hvb-fps">…</p>' +
        '<p class="hvb-hint">Script chia mỗi khung hình thành nhiều bước (≤ 45 ms/bước, tối đa 8 bước) nên tua được tới ×10. '
          + 'Trên ×3 tốn CPU/GPU rất nhiều — máy yếu sẽ giật, hạ lại nếu thấy lag. Dùng cao dễ lệch nhịp với máy chủ.</p>') +
      card('Điều khiển',
        '<button class="hvb-btn warn" data-act="stop">Dừng toàn bộ</button>' +
        '<p class="hvb-hint">Script chỉ bấm đúng nút có sẵn trong giao diện game, không gửi dữ liệu ra ngoài.</p>') +
      card('Nhật ký', '<div class="hvb-log" id="hvb-log"></div>' +
        '<button class="hvb-btn ghost" data-act="clearLog">Xoá nhật ký</button>');
    }
    body.innerHTML = html;
    body.scrollTop = scroll;
    place(PANEL, PANEL.style.left ? parseFloat(PANEL.style.left) : UI0.px, PANEL.style.top ? parseFloat(PANEL.style.top) : UI0.py);
    paintLog();
    paintLive(state());
  }

  function paintLog() {
    const boxes = ['#hvb-log', '#hvb-log2'].map(s => $(s)).filter(Boolean);
    boxes.forEach(box => {
      box.innerHTML = LOG.slice(-40).map(l => '<div class="' + l.k + '"><span class="t">' + esc(l.t) + '</span>' + esc(l.m) + '</div>').join('') || '<div>chưa có gì</div>';
      box.scrollTop = box.scrollHeight;
    });

  }
  window.__hnbvlPaintLog = paintLog;

  // ---------- khởi động ----------
  function boot() {
    window.addEventListener('pointerdown', unlockTap, true);
    if ($('#hvb-fab')) return;
    build();
    (function loop() {
      try { tick(); } catch (e) {
        if (!T.errShown) { T.errShown = 1; log('⚠️ Lỗi vòng lặp: ' + (e && e.message), 'warn'); }
      }
      window.setTimeout(loop, clamp(+CFG.tickMs || TICK, 150, 3000));
    })();
    window.addEventListener('resize', () => {
      if (BALL) place(BALL, parseFloat(BALL.style.left) || 0, parseFloat(BALL.style.top) || 0, 52, 52);
      if (PANEL && !PANEL.classList.contains('hidden')) place(PANEL, parseFloat(PANEL.style.left) || 0, parseFloat(PANEL.style.top) || 0);
    });
    window.setInterval(() => {
      if (!PANEL || PANEL.classList.contains('hidden')) return;
      if (PANEL.contains(document.activeElement)) return;
      render();
    }, 2500);
    applySpeed();
    T.lastGear = now();
    T.lastSettings = now();
    log('✅ Vân Lai Trợ Thủ ' + VERSION + ' đã tải');
  }

  function start() {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
  }

  window.HNBVL = {
    version: VERSION,
    get jobStep() { return T.job ? T.job.step : -1; },
    cfg: CFG,
    state: () => state(),
    log: LOG,
    state,
    tick,
    start: () => { CFG.combat = true; saveCfg(); render(); log('▶️ Bắt đầu tự chiến đấu'); },
    stop: () => { CFG.combat = CFG.quest = CFG.gear = CFG.train = CFG.roam = false; dropJob(); saveCfg(); render(); log('⏹ Đã dừng'); },
    bag: () => startJob('bag'),
    speed: v => { CFG.speed = clamp(+v || 1, 1, 10); applySpeed(); saveCfg(); return SPEED.f; },
    get speedNow() { return SPEED.f; },
    get speedEff() { return +SPEED.eff.toFixed(2); },
    get fpsNow() { return SPEED.fps; },
    get paused() { return SPEED.pend.size; },
    job: k => startJob(k),
    open: () => togglePanel(true),
    close: () => togglePanel(false),
    get status() { return LAST_STATUS; },
  };

  start();
})();
