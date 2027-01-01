/* =========================================================================
 * TOKO TUTUP (ROLLING DOOR) + JARAH TOKO - Marketplace Mantan
 * Tutup : 22.00 - 07.59 WITA   |   Buka : 08.00 - 21.59 WITA
 *
 * FITUR JARAH TOKO (hiburan):
 *   Saat toko tutup, pengunjung bisa klik tombol "JARAH TOKO". Rolling door
 *   bergetar, retak, lalu hancur. Setelah itu SEMUA halaman Marketplace Mantan
 *   terbuka selama LOOT_SECONDS detik (tersimpan di localStorage, jadi tetap
 *   berlaku saat pindah halaman). Waktu habis -> rolling door turun lagi.
 *
 * Dipasang sebagai <script> biasa (BUKAN type="module") di <head> semua halaman.
 * CATATAN: ini murni efek tampilan di browser (hiburan). Bukan pengaman server.
 * ========================================================================= */
(function () {
  'use strict';

  /* ---------- PENGATURAN (ubah di sini) ---------- */
  var CFG = {
    openHour: 8,          // jam buka  (08.00)
    closeHour: 22,        // jam tutup (22.00)
    utcOffsetHours: 8,    // WITA = UTC+8
    zoneLabel: 'WITA',

    lootEnabled: true,    // false = matikan fitur jarah toko
    lootSeconds: 60,      // lama toko terbuka setelah dijarah
    lootCooldownSeconds: 30, // jeda sebelum boleh jarah lagi (0 = tanpa jeda)
    lootWarnSeconds: 10   // banner berkedip di N detik terakhir
  };

  var HOUR = 3600000;
  var DAY = 24 * HOUR;
  var LOOT_MS = CFG.lootSeconds * 1000;
  var COOLDOWN_MS = CFG.lootCooldownSeconds * 1000;
  var KEY_UNTIL = 'mm_loot_until';
  var KEY_NEXT = 'mm_loot_next';

  // Hanya untuk uji coba: tambahkan ?tutup=1 di URL untuk memaksa tampilan tutup.
  var forceClosed = /[?&]tutup=1(&|$)/.test(window.location.search);
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Selisih jam server dengan jam perangkat (diisi setelah sinkron ke server).
  var clockOffset = 0;
  function nowMs() { return Date.now() + clockOffset; }

  /* ---------- PENYIMPANAN (aman bila localStorage diblokir) ---------- */
  function store(key, val) { try { localStorage.setItem(key, String(val)); } catch (e) {} }
  function load(key) { try { return Number(localStorage.getItem(key)) || 0; } catch (e) { return 0; } }
  function unstore(key) { try { localStorage.removeItem(key); } catch (e) {} }

  /* ---------- HITUNG WAKTU WITA (tidak tergantung zona waktu perangkat) ---------- */
  function msIntoDay(ms) {
    var d = new Date(ms + CFG.utcOffsetHours * HOUR);
    return ((d.getUTCHours() * 60 + d.getUTCMinutes()) * 60 + d.getUTCSeconds()) * 1000 + d.getUTCMilliseconds();
  }
  function isClosed(ms) {
    if (forceClosed) return true;
    var t = msIntoDay(ms);
    return t >= CFG.closeHour * HOUR || t < CFG.openHour * HOUR;
  }
  function msUntilOpen(ms) {
    var t = msIntoDay(ms);
    var openAt = CFG.openHour * HOUR;
    return t < openAt ? openAt - t : DAY + openAt - t;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function formatCountdown(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    return pad(Math.floor(total / 3600)) + ':' + pad(Math.floor((total % 3600) / 60)) + ':' + pad(total % 60);
  }
  function formatShort(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    return pad(Math.floor(total / 60)) + ':' + pad(total % 60);
  }
  function hourLabel(h) { return pad(h) + '.00'; }

  /* ---------- STATUS JARAH (tahan banting terhadap data localStorage yang dioprek) ---------- */
  function lootRemaining(ms) {
    var r = load(KEY_UNTIL) - ms;
    if (r > LOOT_MS + 15000) { unstore(KEY_UNTIL); return 0; }
    return r > 0 ? r : 0;
  }
  function cooldownRemaining(ms) {
    var r = load(KEY_NEXT) - ms;
    if (r > LOOT_MS + COOLDOWN_MS + 15000) { unstore(KEY_NEXT); return 0; }
    return r > 0 ? r : 0;
  }

  /* ---------- CSS ---------- */
  var STRIPES = 'repeating-linear-gradient(180deg,var(--card,#fdf8f3) 0,var(--card,#fdf8f3) 11px,var(--soft,#DDAEAD) 12px,var(--line,#DDAEAD) 14px,var(--card,#fdf8f3) 16px)';

  var CSS = `
#mm-shop-closed{position:fixed;inset:0;z-index:2147483647;overflow:hidden;background:transparent;font-family:"Raleway",system-ui,sans-serif;color:var(--ink,#4a2531)}
#mm-shop-closed *{box-sizing:border-box}
#mm-shop-closed .mm-sc-door{position:absolute;inset:0;transform:translateY(-101%);will-change:transform;
  transition:transform 1.8s cubic-bezier(.45,.05,.25,1);
  background:${STRIPES};
  box-shadow:inset 12px 0 18px -12px rgba(0,0,0,.22),inset -12px 0 18px -12px rgba(0,0,0,.22)}
#mm-shop-closed .mm-sc-door.is-down{transform:translateY(0)}
#mm-shop-closed .mm-sc-door::before{content:"";position:absolute;left:0;right:0;top:0;height:12px;background:var(--ink,#4a2531);border-bottom:1px solid var(--line,#DDAEAD)}
#mm-shop-closed .mm-sc-bar{position:absolute;left:0;right:0;bottom:0;height:38px;background:var(--card,#fdf8f3);border-top:1px solid var(--line,#DDAEAD);box-shadow:0 -6px 18px rgba(0,0,0,.12)}
#mm-shop-closed .mm-sc-bar::after{content:"";position:absolute;left:50%;top:50%;width:46px;height:10px;transform:translate(-50%,-50%);background:var(--fill,#713B4B);border-radius:999px;border:1px solid var(--line,#DDAEAD)}
#mm-shop-closed .mm-sc-handle{position:absolute;left:50%;top:62%;width:70px;height:13px;transform:translateX(-50%);background:var(--fill,#713B4B);border:1px solid var(--line,#DDAEAD);border-radius:999px}
#mm-shop-closed .mm-sc-sign{position:absolute;left:50%;top:22%;width:min(440px,calc(100% - 32px));transform:translateX(-50%);transform-origin:50% -34px;text-align:center;
  padding:22px 20px 20px;background:var(--card,#fdf8f3);color:var(--ink,#4a2531);border:1px solid var(--line,#DDAEAD);border-radius:20px;box-shadow:0 16px 42px rgba(0,0,0,.2);z-index:3}
#mm-shop-closed .mm-sc-door.is-down .mm-sc-sign{animation:mm-sc-swing 2.6s ease-out 1.6s 1 both}
#mm-shop-closed .mm-sc-sign::before,#mm-shop-closed .mm-sc-sign::after{content:"";position:absolute;top:-36px;width:1px;height:36px;background:var(--line,#DDAEAD)}
#mm-shop-closed .mm-sc-sign::before{left:22%}
#mm-shop-closed .mm-sc-sign::after{right:22%}
#mm-shop-closed .mm-sc-brand{font:700 .8rem "Raleway",system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--mute,#713B4B);margin:0 0 6px}
#mm-shop-closed h2{margin:0;font-weight:800;font-size:clamp(2rem,9vw,3.1rem);line-height:1;letter-spacing:-.03em}
#mm-shop-closed h2 span{display:inline-block;margin-top:6px;padding:0 .18em;background:var(--soft,#DDAEAD);border:1px solid var(--line,#DDAEAD);border-radius:999px;color:var(--ink,#4a2531)}
#mm-shop-closed .mm-sc-open{margin:16px 0 0;font:600 1.05rem "Raleway",system-ui,sans-serif}
#mm-shop-closed .mm-sc-hours{margin:4px 0 0;font:500 .86rem "Raleway",system-ui,sans-serif;color:var(--mute,#713B4B)}
#mm-shop-closed .mm-sc-count{display:inline-block;margin-top:14px;padding:8px 16px;background:var(--soft,#DDAEAD);border:1px solid var(--line,#DDAEAD);border-radius:999px;font:700 .95rem "Raleway",system-ui,sans-serif}
#mm-shop-closed .mm-sc-count b{font-variant-numeric:tabular-nums;letter-spacing:.04em}
#mm-shop-closed .mm-sc-tag{margin:14px 0 0;font:600 .82rem "Raleway",system-ui,sans-serif;color:var(--mute,#713B4B)}

/* Tombol jarah */
#mm-shop-closed .mm-sc-loot-wrap{margin-top:16px;padding-top:14px;border-top:1px solid var(--line,#DDAEAD)}
#mm-shop-closed .mm-sc-loot{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:44px;padding:11px 18px;border:1px solid var(--fill,#713B4B);border-radius:999px;background:var(--fill,#713B4B);color:var(--on-fill,#F7EEE5);
  font:700 1rem "Raleway",system-ui,sans-serif;letter-spacing:0;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.12);transition:transform .12s,box-shadow .12s}
#mm-shop-closed .mm-sc-loot:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 8px 22px rgba(0,0,0,.16)}
#mm-shop-closed .mm-sc-loot:active:not(:disabled){transform:translateY(0);box-shadow:0 3px 10px rgba(0,0,0,.12)}
#mm-shop-closed .mm-sc-loot:disabled{border-color:var(--line,#DDAEAD);background:var(--soft,#DDAEAD);color:var(--mute,#713B4B);cursor:not-allowed;box-shadow:none}
#mm-shop-closed .mm-sc-loot:focus-visible{outline:2px solid var(--accent,#8f4a5c);outline-offset:3px}
#mm-shop-closed .mm-sc-loot-note{margin:8px 0 0;font:500 .78rem "Raleway",system-ui,sans-serif;color:var(--mute,#713B4B)}

/* Retakan */
#mm-shop-closed .mm-sc-cracks{position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;opacity:0}
#mm-shop-closed .mm-sc-cracks path{fill:none;stroke:var(--accent,#8f4a5c);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke;stroke-dasharray:1;stroke-dashoffset:1}
#mm-shop-closed .mm-sc-door.is-hit .mm-sc-cracks{opacity:1}
#mm-shop-closed .mm-sc-door.is-hit .mm-sc-cracks path{animation:mm-sc-crack .9s ease-out forwards}
#mm-shop-closed .mm-sc-door.is-hit .mm-sc-cracks path:nth-child(2){animation-delay:.25s}
#mm-shop-closed .mm-sc-door.is-hit .mm-sc-cracks path:nth-child(3){animation-delay:.5s}
#mm-shop-closed .mm-sc-door.is-hit .mm-sc-cracks path:nth-child(4){animation-delay:.75s}
#mm-shop-closed .mm-sc-door.is-hit .mm-sc-cracks path:nth-child(5){animation-delay:1s}
#mm-shop-closed .mm-sc-door.is-hit .mm-sc-cracks path:nth-child(6){animation-delay:1.15s}
@keyframes mm-sc-crack{to{stroke-dashoffset:0}}

/* Getar */
#mm-shop-closed .mm-sc-door.is-hit{animation:mm-sc-shake 1.6s linear both;transition:none}
@keyframes mm-sc-shake{
  0%{transform:translate(0,0)}
  8%{transform:translate(-3px,1px)} 16%{transform:translate(4px,-1px)} 24%{transform:translate(-4px,2px)}
  32%{transform:translate(5px,-2px)} 40%{transform:translate(-6px,2px)} 48%{transform:translate(6px,-3px)}
  56%{transform:translate(-8px,3px)} 64%{transform:translate(8px,-3px)} 72%{transform:translate(-10px,4px)}
  80%{transform:translate(10px,-4px)} 88%{transform:translate(-12px,4px)} 94%{transform:translate(12px,-5px)}
  100%{transform:translate(0,0)}}

/* Hancur */
#mm-shop-closed .mm-sc-door.is-broken{background:transparent;box-shadow:none;animation:none;transform:translateY(0);transition:none}
#mm-shop-closed .mm-sc-door.is-broken::before,
#mm-shop-closed .mm-sc-door.is-broken .mm-sc-bar,
#mm-shop-closed .mm-sc-door.is-broken .mm-sc-handle,
#mm-shop-closed .mm-sc-door.is-broken .mm-sc-cracks{display:none}
#mm-shop-closed .mm-sc-door.is-broken .mm-sc-sign{animation:mm-sc-signfall 1.2s cubic-bezier(.5,0,.9,.6) both;pointer-events:none}
#mm-shop-closed .mm-sc-slat{position:absolute;left:0;right:0;z-index:2;background:${STRIPES};border-bottom:1px solid var(--line,#DDAEAD);
  box-shadow:inset 12px 0 18px -12px rgba(0,0,0,.22),inset -12px 0 18px -12px rgba(0,0,0,.22);
  animation:mm-sc-fall 1.1s cubic-bezier(.5,0,.9,.6) var(--delay,0s) both;will-change:transform}
@keyframes mm-sc-fall{
  0%{transform:translate(0,0) rotate(0)}
  15%{transform:translate(calc(var(--dx) * .2),-14px) rotate(calc(var(--rot) * .3))}
  100%{transform:translate(var(--dx),125vh) rotate(var(--rot))}}
@keyframes mm-sc-signfall{
  0%{transform:translateX(-50%) rotate(0)}
  20%{transform:translateX(-50%) rotate(-6deg)}
  100%{transform:translate(-30%,120vh) rotate(28deg)}}
@keyframes mm-sc-swing{0%{transform:translateX(-50%) rotate(0)}12%{transform:translateX(-50%) rotate(5deg)}30%{transform:translateX(-50%) rotate(-3.5deg)}50%{transform:translateX(-50%) rotate(2deg)}70%{transform:translateX(-50%) rotate(-1deg)}100%{transform:translateX(-50%) rotate(0)}}
@media (max-height:640px){#mm-shop-closed .mm-sc-sign{top:6%;padding:14px}#mm-shop-closed .mm-sc-loot-wrap{margin-top:10px;padding-top:10px}}

/* Banner mode jarah (responsif: kartu rounded, bukan pil, supaya teks tidak jadi lingkaran) */
#mm-loot-banner{position:fixed;left:12px;right:calc(76px + env(safe-area-inset-right,0px));bottom:max(12px,env(safe-area-inset-bottom,0px));margin:0 auto;
  width:max-content;max-width:min(460px,calc(100vw - 100px));z-index:2147483000;box-sizing:border-box;
  display:flex;align-items:center;gap:10px;padding:10px 12px 10px 14px;
  background:var(--card,#fdf8f3);color:var(--ink,#4a2531);border:1px solid var(--line,#DDAEAD);border-radius:16px;
  box-shadow:0 8px 24px rgba(0,0,0,.16);font-family:"Raleway",system-ui,sans-serif;
  pointer-events:none;animation:mm-lb-in .5s cubic-bezier(.2,1.4,.4,1) both}
#mm-loot-banner *{box-sizing:border-box}
#mm-loot-banner .mm-lb-icon{flex:0 0 auto;font-size:1.4rem;line-height:1}
#mm-loot-banner .mm-lb-text{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px;line-height:1.25}
#mm-loot-banner .mm-lb-text strong{font-size:.95rem;font-weight:800}
#mm-loot-banner .mm-lb-text span{font-size:.78rem;font-weight:600;color:var(--mute,#713B4B)}
#mm-loot-banner .mm-lb-time{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:2px;line-height:1}
#mm-loot-banner .mm-lb-time small{font-size:.62rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;opacity:.8;white-space:nowrap}
#mm-loot-banner .mm-lb-time b{display:block;padding:4px 12px;background:var(--soft,#DDAEAD);border:1px solid var(--line,#DDAEAD);border-radius:999px;
  font-size:.95rem;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:.04em;white-space:nowrap}
#mm-loot-banner.is-warn{background:var(--accent,#8f4a5c);color:var(--on-fill,#F7EEE5);animation:mm-lb-blink .6s steps(2,jump-none) infinite}
#mm-loot-banner.is-warn .mm-lb-text span{color:inherit}
@keyframes mm-lb-in{from{transform:translateY(160%);opacity:0}to{transform:translateY(0);opacity:1}}
@keyframes mm-lb-blink{50%{background:var(--soft,#DDAEAD)}}
@media (max-width:360px){
  #mm-loot-banner{gap:8px;padding:8px 10px}
  #mm-loot-banner .mm-lb-icon{font-size:1.15rem}
  #mm-loot-banner .mm-lb-text strong{font-size:.86rem}
  #mm-loot-banner .mm-lb-text span{font-size:.7rem}
  #mm-loot-banner .mm-lb-time b{padding:3px 9px;font-size:.85rem}
}

@media (prefers-reduced-motion:reduce){
  #mm-shop-closed .mm-sc-door{transition-duration:.3s}
  #mm-shop-closed .mm-sc-door.is-down .mm-sc-sign{animation:none}
  #mm-shop-closed .mm-sc-door.is-hit{animation:none}
  #mm-loot-banner,#mm-loot-banner.is-warn{animation:none}
}`;

  /* ---------- OVERLAY ---------- */
  var root = null;
  var door = null;
  var countEl = null;
  var lootBtn = null;
  var removeTimer = null;
  var lootTimers = [];
  var banner = null;
  var bannerEl = null;
  var state = null;      // null = belum diketahui, true = pintu tertutup, false = terbuka
  var lootBusy = false;  // animasi jarah sedang berjalan

  function injectStyle() {
    if (document.getElementById('mm-shop-closed-style')) return;
    var style = document.createElement('style');
    style.id = 'mm-shop-closed-style';
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  function setPageLocked(locked) {
    document.documentElement.style.overflow = locked ? 'hidden' : '';
    if (document.body) {
      document.body.style.overflow = locked ? 'hidden' : '';
      // inert: isi halaman di belakang tidak bisa diklik / difokus lewat keyboard
      document.body.inert = locked;
      if (locked) document.body.setAttribute('aria-hidden', 'true');
      else document.body.removeAttribute('aria-hidden');
    }
  }

  function crackSvg() {
    return '<svg class="mm-sc-cracks" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
      '<path pathLength="1" d="M50 0 L47 14 L53 26 L46 40 L52 55 L48 70 L54 84 L50 100"/>' +
      '<path pathLength="1" d="M47 14 L30 22 L22 38 L8 44"/>' +
      '<path pathLength="1" d="M53 26 L70 30 L80 46 L96 50"/>' +
      '<path pathLength="1" d="M46 40 L34 56 L24 74 L12 86"/>' +
      '<path pathLength="1" d="M52 55 L68 66 L76 82 L90 94"/>' +
      '<path pathLength="1" d="M48 70 L58 78 L64 92"/>' +
      '</svg>';
  }

  function buildOverlay() {
    root = document.createElement('div');
    root.id = 'mm-shop-closed';
    root.setAttribute('role', 'alertdialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Toko tutup, buka kembali pukul ' + hourLabel(CFG.openHour) + ' ' + CFG.zoneLabel);

    var lootHtml = CFG.lootEnabled
      ? '<div class="mm-sc-loot-wrap">' +
          '<button type="button" class="mm-sc-loot" data-sc-loot>&#128296; JARAH MARKETPLACE</button>' +
          '<p class="mm-sc-loot-note">Cuma hiburan! Marketplace terbuka ' + CFG.lootSeconds + ' detik, lalu tutup lagi.</p>' +
        '</div>'
      : '';

    root.innerHTML =
      '<div class="mm-sc-door">' +
        crackSvg() +
        '<div class="mm-sc-handle"></div>' +
        '<div class="mm-sc-sign">' +
          '<p class="mm-sc-brand">Marketplace Mantan</p>' +
          '<h2>MARKETPLACE <span>TUTUP</span></h2>' +
          '<p class="mm-sc-open">Buka kembali pukul <b>' + hourLabel(CFG.openHour) + ' ' + CFG.zoneLabel + '</b></p>' +
          '<p class="mm-sc-hours">Jam buka: ' + hourLabel(CFG.openHour) + ' &ndash; ' + pad(CFG.closeHour - 1) + '.59 ' + CFG.zoneLabel + '</p>' +
          '<div class="mm-sc-count" role="timer">Buka dalam <b data-sc-count>--:--:--</b></div>' +
          '<p class="mm-sc-tag">Pian himung, kami untung.</p>' +
          lootHtml +
        '</div>' +
        '<div class="mm-sc-bar"></div>' +
      '</div>';
    door = root.querySelector('.mm-sc-door');
    countEl = root.querySelector('[data-sc-count]');
    lootBtn = root.querySelector('[data-sc-loot]');
    if (lootBtn) lootBtn.addEventListener('click', startLoot);
    (document.body || document.documentElement).appendChild(root);
    // Pindahkan ke <html> supaya tidak ikut terkena inert pada <body>.
    if (root.parentNode !== document.documentElement) document.documentElement.appendChild(root);
  }

  function showDoor() {
    injectStyle();
    clearTimeout(removeTimer);
    removeBanner();
    if (!root || !root.isConnected) buildOverlay();
    setPageLocked(true);
    // dua frame agar transisi dari atas ke bawah benar-benar berjalan
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { if (door) door.classList.add('is-down'); });
    });
    updateCountdown();
  }

  function hideDoor() {
    if (!root || !root.isConnected) { setPageLocked(false); return; }
    door.classList.remove('is-down'); // pintu naik ke atas
    var finish = function () {
      if (root && root.isConnected && door && !door.classList.contains('is-down')) {
        root.remove();
        root = door = countEl = lootBtn = null;
        setPageLocked(false);
      }
    };
    clearTimeout(removeTimer);
    removeTimer = setTimeout(finish, 1900);
  }

  function updateCountdown() {
    var ms = nowMs();
    if (countEl) countEl.textContent = formatCountdown(msUntilOpen(ms));
    if (lootBtn && !lootBusy) {
      var cd = cooldownRemaining(ms);
      if (cd > 0) {
        lootBtn.disabled = true;
        lootBtn.textContent = 'Tunggu ' + formatShort(cd);
      } else {
        lootBtn.disabled = false;
        lootBtn.innerHTML = '&#128296; JARAH MARKETPLACE';
      }
    }
  }

  /* ---------- ANIMASI JARAH TOKO ---------- */
  function later(fn, ms) { lootTimers.push(setTimeout(fn, ms)); }
  function clearLootTimers() { while (lootTimers.length) clearTimeout(lootTimers.pop()); }

  function startLoot() {
    if (lootBusy || !root || !door) return;
    if (cooldownRemaining(nowMs()) > 0) return;
    lootBusy = true;
    if (lootBtn) { lootBtn.disabled = true; lootBtn.textContent = 'DOBRAK...!'; }

    door.classList.add('is-hit');                // getar + retak
    later(breakDoor, reduceMotion ? 400 : 1650); // lalu hancur
  }

  function breakDoor() {
    if (!root || !door) { lootBusy = false; return; }
    var N = 10;
    for (var i = 0; i < N; i++) {
      var slat = document.createElement('div');
      slat.className = 'mm-sc-slat';
      slat.style.top = (i * 100 / N) + '%';
      slat.style.height = (100 / N + 0.4) + '%';
      slat.style.setProperty('--dx', Math.round((Math.random() * 2 - 1) * 90) + 'px');
      slat.style.setProperty('--rot', Math.round((Math.random() * 2 - 1) * 28) + 'deg');
      slat.style.setProperty('--delay', (Math.random() * 0.4).toFixed(2) + 's');
      root.appendChild(slat);
    }
    door.classList.remove('is-hit');
    door.classList.add('is-broken');
    later(finishLoot, reduceMotion ? 300 : 1800);
  }

  function finishLoot() {
    var ms = nowMs();
    store(KEY_UNTIL, ms + LOOT_MS);
    store(KEY_NEXT, ms + LOOT_MS + COOLDOWN_MS);
    if (root) { root.remove(); }
    root = door = countEl = lootBtn = null;
    clearTimeout(removeTimer);
    clearLootTimers();
    setPageLocked(false);
    lootBusy = false;
    state = false;
    showBanner();
    updateBanner();
  }

  /* ---------- BANNER MODE JARAH ---------- */
  function showBanner() {
    if (banner && banner.isConnected) return;
    injectStyle();
    banner = document.createElement('div');
    banner.id = 'mm-loot-banner';
    banner.setAttribute('role', 'timer');
    banner.innerHTML =
      '<div class="mm-lb-icon" aria-hidden="true">&#128296;</div>' +
      '<div class="mm-lb-text">' +
        '<strong>Marketplace dijarah!</strong>' +
        '<span>Cuma lihat-lihat, checkout tetap tutup.</span>' +
      '</div>' +
      '<div class="mm-lb-time">' +
        '<small>Tutup lagi</small>' +
        '<b data-lb-count>00:00</b>' +
      '</div>';
    bannerEl = banner.querySelector('[data-lb-count]');
    document.documentElement.appendChild(banner);
  }
  function removeBanner() {
    if (banner && banner.isConnected) banner.remove();
    banner = bannerEl = null;
  }
  function updateBanner() {
    var ms = nowMs();
    var r = lootRemaining(ms);
    if (!(isClosed(ms) && r > 0)) { removeBanner(); return; }
    showBanner();
    if (bannerEl) bannerEl.textContent = formatShort(r);
    banner.classList.toggle('is-warn', r <= CFG.lootWarnSeconds * 1000);
  }

  /* ---------- LOOP PEMERIKSA ---------- */
  function tick() {
    if (lootBusy) return; // jangan ganggu animasi jarah yang sedang jalan
    var ms = nowMs();
    var closed = isClosed(ms);
    var looted = closed && CFG.lootEnabled && lootRemaining(ms) > 0;
    var doorDown = closed && !looted;

    if (doorDown !== state) {
      state = doorDown;
      if (doorDown) showDoor(); else hideDoor();
    }
    if (doorDown) updateCountdown();
    updateBanner();
  }

  /* ---------- SINKRON JAM SERVER (agar jam HP yang salah tidak bisa mengakali) ---------- */
  function syncServerTime() {
    if (!window.fetch) return;
    var controller = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, 5000);
    fetch(window.location.pathname || '/', { method: 'HEAD', cache: 'no-store', signal: controller ? controller.signal : undefined })
      .then(function (res) {
        var header = res.headers.get('Date');
        var serverMs = header ? Date.parse(header) : NaN;
        if (isFinite(serverMs)) clockOffset = serverMs - Date.now();
        tick();
      })
      .catch(function () { /* gagal? pakai jam perangkat saja */ })
      .then(function () { clearTimeout(timer); });
  }

  /* ---------- START ---------- */
  injectStyle();
  tick();                                    // langsung periksa saat script dimuat
  setInterval(tick, 1000);                   // cek tiap detik (pasti pas jam 22.00 / 08.00 / akhir waktu jarah)
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('pageshow', tick); // tombol Back / bfcache
  window.addEventListener('storage', tick);  // tab lain menjarah toko -> tab ini ikut terbuka
  document.addEventListener('DOMContentLoaded', function () {
    if (state === true) setPageLocked(true); // body baru ada setelah DOM siap
    updateBanner();
  });
  syncServerTime();
})();