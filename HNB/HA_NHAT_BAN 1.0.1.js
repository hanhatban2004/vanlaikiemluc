// ==UserScript==
// @name         Hà Nhất Bản
// @namespace    hnb.hanhatban
// @version      1.0.1
// @description  Huy hiệu "Hà Nhất Bản" trang trí ở góc dưới bên trái, hiệu ứng phát sáng và nhấp nháy. Không bấm được, không mở bảng, không chặn chuột của game.
// @author       Lemon Code
// @match        https://volam2d.com/*
// @match        https://vanlai.dinkdinh.com/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

(function () {
  'use strict';
  if (window.__HNB_BADGE__) return;
  window.__HNB_BADGE__ = true;

  const VERSION = '1.0.1';

  const CSS = `
:host{all:initial}
*{box-sizing:border-box;margin:0;padding:0}
.wrap{
  position:fixed;left:8px;bottom:6px;z-index:2147483600;
  display:flex;align-items:flex-end;gap:10px;pointer-events:none;opacity:.82;
  font-family:"Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;
  animation:rise .7s cubic-bezier(.2,.9,.25,1.2) both;
}
@keyframes rise{from{opacity:0;transform:translateY(24px) scale(.9)}to{opacity:.8;transform:none}}

.badge{
  position:relative;pointer-events:none;cursor:default;user-select:none;
  display:flex;align-items:center;gap:10px;
  padding:6px 12px 6px 8px;border-radius:999px;
  background:linear-gradient(135deg,rgba(18,14,32,.92),rgba(38,20,64,.92) 45%,rgba(16,32,58,.92));
  box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 0 1px rgba(255,255,255,.10),0 0 24px rgba(160,92,255,.35);
  backdrop-filter:blur(12px) saturate(1.3);
  -webkit-backdrop-filter:blur(12px) saturate(1.3);
  transition:transform .25s cubic-bezier(.2,.9,.25,1.2),box-shadow .3s;
  animation:float 4.2s ease-in-out infinite;
  overflow:visible;isolation:isolate;
}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}

/* vòng sáng lan toả phía sau */
.ring{
  position:absolute;inset:-2px;border-radius:999px;pointer-events:none;z-index:-1;
  background:conic-gradient(from 0deg,#ffd76a,#ff7ad9,#7ab8ff,#8affd1,#ffd76a);
  filter:blur(9px);opacity:.55;
  animation:spin 6s linear infinite;
}
.ring2{
  position:absolute;inset:-2px;border-radius:999px;pointer-events:none;z-index:-2;
  border:1px solid rgba(180,130,255,.55);
  animation:ping 2.6s ease-out infinite;
}
.ring3{
  position:absolute;inset:-2px;border-radius:999px;pointer-events:none;z-index:-2;
  border:1px solid rgba(255,215,106,.5);
  animation:ping 2.6s ease-out 1.3s infinite;
}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes ping{0%{opacity:.85;transform:scale(1)}70%{opacity:0;transform:scale(1.22)}100%{opacity:0;transform:scale(1.22)}}

/* vệt sáng quét qua */
.shine{
  position:absolute;inset:0;border-radius:999px;overflow:hidden;pointer-events:none;
}
.shine::after{
  content:"";position:absolute;top:-60%;left:-70%;width:45%;height:220%;
  background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);
  transform:rotate(12deg);
  animation:sweep 3.8s ease-in-out infinite;
}
@keyframes sweep{0%{left:-70%}55%{left:130%}100%{left:130%}}

.mark{
  position:relative;width:24px;height:24px;border-radius:8px;flex:0 0 auto;
  display:grid;place-items:center;
  background:linear-gradient(150deg,#ffd76a,#ff7ad9 55%,#7ab8ff);
  box-shadow:0 0 14px rgba(255,150,220,.75),inset 0 0 8px rgba(255,255,255,.65);
  animation:markPulse 2.2s ease-in-out infinite;
}
@keyframes markPulse{0%,100%{box-shadow:0 0 12px rgba(255,150,220,.55),inset 0 0 8px rgba(255,255,255,.6)}50%{box-shadow:0 0 22px rgba(255,170,230,.95),inset 0 0 12px rgba(255,255,255,.9)}}
.mark svg{width:14px;height:14px;display:block;filter:drop-shadow(0 1px 1px rgba(0,0,0,.4))}

.txt{display:flex;flex-direction:column;line-height:1.12}
.name{
  font-size:12px;font-weight:800;letter-spacing:.3px;
  background:linear-gradient(92deg,#ffe9a8,#ffb0e6 38%,#a9d4ff 68%,#b9ffe4);
  background-size:220% 100%;
  -webkit-background-clip:text;background-clip:text;color:transparent;
  animation:flow 5s linear infinite;
  text-shadow:0 0 16px rgba(255,180,240,.35);
}
@keyframes flow{to{background-position:220% 0}}
.sub{
  font-size:8px;letter-spacing:1.2px;text-transform:uppercase;
  color:rgba(214,204,255,.75);margin-top:2px;
}

.dot{
  width:7px;height:7px;border-radius:50%;flex:0 0 auto;margin-left:2px;
  background:#7dffb0;box-shadow:0 0 10px #7dffb0;
  animation:blink 1.5s steps(1,end) infinite;
}
@keyframes blink{0%,45%{opacity:1;box-shadow:0 0 12px #7dffb0}50%,95%{opacity:.18;box-shadow:0 0 0 #7dffb0}100%{opacity:1}}

/* tia lấp lánh */
.spark{position:absolute;width:4px;height:4px;border-radius:50%;background:#fff;pointer-events:none;
  box-shadow:0 0 8px 2px rgba(255,240,180,.9);animation:twinkle 2.4s ease-in-out infinite}
.spark.s1{left:-4px;top:6px;animation-delay:.1s}
.spark.s2{right:-6px;top:14px;animation-delay:.7s}
.spark.s3{left:40%;bottom:-5px;animation-delay:1.3s}
.spark.s4{right:22%;top:-5px;animation-delay:1.9s}
@keyframes twinkle{0%,100%{opacity:0;transform:scale(.4)}45%{opacity:1;transform:scale(1.15)}60%{opacity:.25;transform:scale(.7)}}

@media (max-width:520px){
  .wrap{left:6px;bottom:4px}
  .txt{display:none}
  .badge{padding:4px}
}

@media (prefers-reduced-motion:reduce){
  .badge,.ring,.ring2,.ring3,.shine::after,.mark,.name,.dot,.spark{animation:none!important}
}
`;

  const SVG = '<svg viewBox="0 0 24 24" fill="none"><path d="M12 2.6l2.5 6.1 6.6.5-5 4.3 1.5 6.5L12 16.6 6.4 20l1.5-6.5-5-4.3 6.6-.5L12 2.6z" fill="#2a1436" opacity=".85"/></svg>';

  let root, sheet, host, wrap;

  function build() {
    host = document.createElement('div');
    host.id = 'hnb-badge';
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483600;pointer-events:none;';
    root = host.attachShadow({ mode: 'open' });
    sheet = document.createElement('style');
    sheet.textContent = CSS;

    wrap = document.createElement('div');
    wrap.className = 'wrap';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML =
      '<div class="badge">' +
        '<div class="ring"></div><div class="ring2"></div><div class="ring3"></div>' +
        '<div class="shine"></div>' +
        '<i class="spark s1"></i><i class="spark s2"></i><i class="spark s3"></i><i class="spark s4"></i>' +
        '<div class="mark">' + SVG + '</div>' +
        '<div class="txt"><div class="name">Hà Nhất Bản</div><div class="sub">HNB Tool</div></div>' +
        '<div class="dot"></div>' +
      '</div>';

    root.appendChild(sheet);
    root.appendChild(wrap);
    document.documentElement.appendChild(host);
  }

  function boot() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot, { once: true });
      return;
    }
    if (document.getElementById('hnb-badge')) return;
    build();
  }

  boot();
  window.HNBBadge = { version: VERSION, el: () => host };
})();
