/* NASAQ - شريط العرض ثابت فوق + الهيدر يختفي مع النزول ويرجع مع الطلوع + ملاحظة صفحة المنتج.
   مستقل عن سكربت العرض. للحذف: امسح السكربت ده بس. */
(function () {
  'use strict';
  var TEXT = 'buy 2 get 1 free';
  var NOTE_TEXT = 'الطلب من هنا خاص بالمنتج ده فقط، ومش هيتم إضافة أي منتجات موجودة في السلة. لو عايز تطلب كل المنتجات، افتح السلة وأكمل الطلب من هناك.';
  var PROPS = ['position', 'top', 'left', 'right', 'width', 'z-index', 'transition', 'margin-top'];
  var bar = null, spacer = null, head = null, hSpacer = null, note = null;
  var lastBarH = 0, lastHeadH = 0, hidden = false, lastY = 0, overlay = false, raf = 0;
  var KEEP = 10;      // المسافة (px) المطلوبة بين الشريط وأول أيقونة/لوجو في الهيدر
  var adj = 0;        // الفراغ الزايد اللي بنشيله (بيتقاس تلقائيًا ويتصحح كل شوية)
  var lastMove = 0;
 
  function normAr(s) { return String(s || '').replace(/\s+/g, ' ').trim().replace(/[أإآ]/g, 'ا'); }
  function vw() { return document.documentElement.clientWidth || window.innerWidth; }
  function clearProps(el) { for (var i = 0; i < PROPS.length; i++) el.style.removeProperty(PROPS[i]); }
 
  function leaves(test) {
    var all = document.body.querySelectorAll('*'), out = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.children.length || el === note) continue;
      if (test(normAr(el.textContent))) out.push(el);
    }
    return out;
  }
 
  function findBar() {
    if ((document.body.textContent || '').toLowerCase().indexOf(TEXT) === -1) return null;
    var hit = leaves(function (t) { return t.toLowerCase() === TEXT; })[0];
    if (!hit) return null;
    var cur = hit;
    while (cur.parentElement && cur.parentElement !== document.body) {
      var p = cur.parentElement;
      if (p.getBoundingClientRect().height > cur.getBoundingClientRect().height + 2) break;
      cur = p;
    }
    return cur;
  }
 
  // الهيدر (اللوجو والبحث): أول عنصر ثابت/لاصق عريض فوق الصفحة
  function findHead(bh) {
    var all = document.body.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el === bar || el === spacer || el === hSpacer || el === note) continue;
      if (bar.contains(el) || el.contains(bar)) continue;
      var cs = window.getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
      var r = el.getBoundingClientRect();
      if (r.width < vw() * 0.9 || r.height < 40 || r.height > 300) continue;
      if (r.top > bh + 6) continue;
      if (!el.querySelector('svg,img')) continue;
      return el;
    }
    return null;
  }
 
  function applyHead() {
    if (!head) return;
    var top = hidden
      ? (lastBarH - lastHeadH - 2 - adj)
      : (lastBarH - adj);
    lastMove = Date.now();
    head.style.setProperty('position', 'fixed', 'important');
    head.style.setProperty('margin-top', '0', 'important');
    head.style.setProperty('top', top + 'px', 'important');
    head.style.setProperty('left', '0', 'important');
    head.style.setProperty('right', '0', 'important');
    head.style.setProperty('width', '100%', 'important');
    head.style.setProperty('z-index', String(head._nqZ), 'important');
    head.style.setProperty('transition', 'top .25s ease', 'important');
    if (bar) bar.style.setProperty('z-index', String(overlay ? head._nqZ : head._nqZ + 1), 'important');
    applySpacer();
  }
 
  // السبيسر بيرفع محتوى الصفحة بنفس قدر ما اترفع الهيدر، عشان ما يظهرش فراغ تحت الهيدر
  function applySpacer() {
    if (spacer && spacer.isConnected && lastBarH) spacer.style.height = Math.max(0, lastBarH - adj) + 'px';
  }
 
  // أعلى نقطة فيها محتوى مرسوم فعلًا في الهيدر (لوجو/أيقونات)، من غير العناصر الشفافة أو العريضة
  function paintedTop() {
    var top = Infinity, W = vw();
    var parts = head.querySelectorAll('svg,img,button,a,input,[role="button"]');
    for (var i = 0; i < parts.length; i++) {
      var el = parts[i], r = el.getBoundingClientRect();
      if (r.width < 10 || r.height < 10 || r.width > W * 0.9) continue;
      if (r.right < 0 || r.left > W) continue;
      var cs = window.getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.1) continue;
      var tag = el.tagName;
      if (tag !== 'SVG' && tag !== 'svg' && tag !== 'IMG' && tag !== 'INPUT' &&
          !el.querySelector('svg,img') && !(el.textContent || '').trim()) continue;
      if (r.top < top) top = r.top;
    }
    return top;
  }
 
  // تصحيح تلقائي: يخلّي أول محتوى في الهيدر على بعد KEEP تحت الشريط بالظبط
  function fit() {
    if (!head || !head.isConnected || !bar || !bar.isConnected) return;
    if (hidden || overlay || !lastBarH) return;
    if (Date.now() - lastMove < 450) return; // استنى الأنيميشن يخلص
    var hr = head.getBoundingClientRect();
    if (Math.abs(hr.top - (lastBarH - adj)) > 3) return; // الهيدر لسه بيتحرك
    var ct = paintedTop();
    if (!isFinite(ct)) return;
    var delta = ct - (bar.getBoundingClientRect().bottom + KEEP);
    if (Math.abs(delta) < 2) return;
    var next = Math.max(0, Math.min(200, adj + delta));
    if (next === adj) return;
    adj = next;
    applyHead();
  }
 
  function removeNote() {
    if (note && note.parentNode) note.parentNode.removeChild(note);
    note = null;
  }
 
  function unhead() {
    if (head && head.isConnected) { clearProps(head); head.removeAttribute('data-nq-head'); }
    if (hSpacer && hSpacer.parentNode) hSpacer.parentNode.removeChild(hSpacer);
    head = null; hSpacer = null; hidden = false; lastHeadH = 0;
  }
 
  function setupHead(bh) {
    lastBarH = bh;
    if (!head || !head.isConnected) {
      unhead();
      head = findHead(bh);
      if (!head) return;
      var cs = window.getComputedStyle(head);
      var z = parseInt(cs.zIndex, 10);
      head._nqZ = isNaN(z) ? 30 : z;
      lastHeadH = head.offsetHeight;
 
      head.setAttribute('data-nq-head', '1');
      if (cs.position === 'sticky') {
        hSpacer = document.createElement('div');
        hSpacer.setAttribute('data-nq-spacer', '1');
        hSpacer.style.cssText = 'width:100%;pointer-events:none;height:' + lastHeadH + 'px;';
        head.parentNode.insertBefore(hSpacer, head);
      }
      setTimeout(fit, 500); setTimeout(fit, 1300); setTimeout(fit, 2600);
    }
    applyHead();
  }
 
  function release() {
    unhead();
    if (bar && bar.isConnected) { clearProps(bar); bar.removeAttribute('data-nq-bar'); }
    if (spacer && spacer.parentNode) spacer.parentNode.removeChild(spacer);
    removeNote();
    spacer = null; bar = null; lastBarH = 0; adj = 0;
  }
 
  function setup() {
    if (!bar || !bar.isConnected) { release(); bar = findBar(); }
    if (!bar) return;
    var h = bar.offsetHeight;
    if (!h) return;
    if (!spacer || !spacer.isConnected) {
      spacer = document.createElement('div');
      spacer.setAttribute('data-nq-spacer', '1');
      spacer.style.cssText = 'width:100%;pointer-events:none;';
      bar.parentNode.insertBefore(spacer, bar);
    }
    lastBarH = h;
    applySpacer();
    if (bar.style.position !== 'fixed') {
      bar.style.position = 'fixed';
      bar.style.top = '0';
      bar.style.left = '0';
      bar.style.right = '0';
      bar.style.width = '100%';
      bar.style.zIndex = '999';
      bar.setAttribute('data-nq-bar', '1');
    }
    lastBarH = h;
    setupHead(h);
  }
 
  // في سلة/قايمة مفتوحة فوق الصفحة؟
  function overlayOpen() {
    var W = vw(), H = window.innerHeight;
    var all = document.body.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el === bar || el === head || el === spacer || el === hSpacer || el === note) continue;
      if ((bar && (bar.contains(el) || el.contains(bar))) || (head && (head.contains(el) || el.contains(head)))) continue;
      var cs = window.getComputedStyle(el);
      if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden' ||
          cs.opacity === '0' || cs.pointerEvents === 'none') continue;
      var r = el.getBoundingClientRect();
      if (r.height < H * 0.9 || r.width < W * 0.4) continue;
      if (r.right <= 1 || r.left >= W - 1) continue;
      return true;
    }
    return false;
  }
 
  function show() { if (head && hidden) { hidden = false; applyHead(); } }
  function hide() { if (head && !hidden) { hidden = true; applyHead(); } }
 
  function onScroll() {
    if (raf) return;
    raf = requestAnimationFrame(function () {
      raf = 0;
      if (!head || !head.isConnected) return;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      var dy = y - lastY;
      lastY = y;
      if (overlay || y <= 5 || dy < -3) show();
      else if (dy > 3 && y > lastHeadH) hide();
    });
  }
 
  // ---- ملاحظة صفحة المنتج ----
  function cartCount() {
    if (!head) return 0;
    var els = head.querySelectorAll('*'), max = 0;
    for (var i = 0; i < els.length; i++) {
      if (els[i].children.length) continue;
      var t = (els[i].textContent || '').trim().replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); });
      if (/^\d{1,3}$/.test(t)) max = Math.max(max, parseInt(t, 10));
    }
    return max;
  }
 
  function formButton(h) {
    var cur = h.parentElement;
    for (var d = 0; cur && cur !== document.body && d < 8; d++, cur = cur.parentElement) {
      var all = cur.querySelectorAll('*'), found = null;
      for (var i = 0; i < all.length; i++) {
        var e = all[i];
        if (e.children.length || e === note) continue;
        if (normAr(e.textContent) === 'اضغط هنا للشراء') found = e;
      }
      if (found) return found.closest('button,a,[role="button"]') || found;
    }
    return null;
  }
 
  function noteTick() {
    var btn = null;
    if (cartCount() > 0) {
      var h = leaves(function (t) { return t.indexOf('يرجى ادخال معلوماتك') === 0; })[0];
      if (h && leaves(function (t) { return t === 'اضف للسلة'; }).length) btn = formButton(h);
    }
    if (!btn) { removeNote(); return; }
    if (!note || !note.isConnected) {
      note = document.createElement('div');
      note.setAttribute('data-nq-note', '1');
      note.textContent = NOTE_TEXT;
      // نفس حجم الخط تقريبًا، مع وزن أوضح وتباين أعلى وخلفية هادئة.
      note.style.cssText = 'display:block;box-sizing:border-box;margin:0 0 10px;padding:8px 10px;' +
        'font-size:13px;line-height:1.6;font-weight:600;color:#49372b;' +
        'background:#f3eae1;border:1px solid #e4d5c7;border-radius:8px;text-align:center;';
    }
    if (btn.previousElementSibling !== note) btn.insertAdjacentElement('beforebegin', note);
  }
 
  function tick() {
    try {
      if (bar && !bar.isConnected) release();
      if (!bar) { setup(); return; }
      var h = bar.offsetHeight;
      if (bar.style.position !== 'fixed' || !spacer || !spacer.isConnected || (h && h !== lastBarH)) {
        setup();
      } else if (!head || !head.isConnected) {
        setupHead(lastBarH);
      } else {
        var hh = head.offsetHeight;
        if (hh && hh !== lastHeadH) { lastHeadH = hh; if (hSpacer) hSpacer.style.height = hh + 'px'; }
        var o = overlayOpen();
        var want = (hidden
          ? (lastBarH - lastHeadH - 2 - adj)
          : (lastBarH - adj)) + 'px';
        if (o !== overlay) { overlay = o; if (o) hidden = false; applyHead(); }
        else if (head.style.position !== 'fixed' || head.style.getPropertyValue('top') !== want) applyHead();
        else fit();
      }
      noteTick();
    } catch (e) {}
  }
 
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () { setTimeout(setup, 100); });
  window.addEventListener('load', setup);
  setInterval(tick, 800);
  lastY = window.pageYOffset || 0;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
})();
