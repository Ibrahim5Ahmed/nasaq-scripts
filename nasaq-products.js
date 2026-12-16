/* NASAQ - علامة + على صور المنتجات + نص أوضح للزر + أسهم تنقل بين المنتجات.
   مستقل عن باقي السكربتات. للحذف: امسح السكربت ده بس. */
(function () {
  'use strict';
  var OLD_TEXT = 'متوفر بعدة خيارات';
  var NEW_TEXT = 'اختر اللون والمقاس'; // غيّر الجملة من هنا
  var PLUS_SIZE = 38;
  var ARROW_SIZE = 40;
  var ACCENT = '#8a5a3c'; // لون علامة +
  var scrollers = [];

  var ICON_PLUS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2.4" stroke-linecap="round" style="display:block"><path d="M12 5v14M5 12h14"/></svg>';
  var ICON_LEFT = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M15 5l-7 7 7 7"/></svg>';
  var ICON_RIGHT = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M9 5l7 7-7 7"/></svg>';

  function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  function optionLeaves() {
    var all = document.body.querySelectorAll('*'), out = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.children.length || el.closest('[data-nq-ui]')) continue;
      var t = norm(el.textContent);
      if (t === OLD_TEXT || t === NEW_TEXT) out.push(el);
    }
    return out;
  }

  function clickable(leaf) {
    return leaf.closest('button,a,[role="button"]') || leaf;
  }

  // أكبر صورة في الكارت (مش أول صورة، ممكن تبقى أيقونة صغيرة)
  function bigImg(root) {
    var imgs = root.querySelectorAll('img'), best = null, bw = 60;
    for (var k = 0; k < imgs.length; k++) {
      var w = imgs[k].getBoundingClientRect().width;
      if (w > bw) { bw = w; best = imgs[k]; }
    }
    return best;
  }

  // أصغر أب فيه صورة المنتج وزر الخيارات، من غير ما يضم منتج تاني
  function cardOf(leaf, leaves) {
    var cur = leaf.parentElement;
    for (var d = 0; cur && cur !== document.body && d < 8; d++) {
      var n = 0;
      for (var i = 0; i < leaves.length; i++) if (cur.contains(leaves[i])) n++;
      if (n > 1) return null;
      var img = bigImg(cur);
      if (img) return { card: cur, img: img };
      cur = cur.parentElement;
    }
    return null;
  }

  function addPlus(btn, img) {
    var box = img.parentElement;
    if (!box || box.querySelector('[data-nq-plus]')) return;
    if (window.getComputedStyle(box).position === 'static') box.style.position = 'relative';
    var plus = document.createElement('button');
    plus.type = 'button';
    plus.setAttribute('data-nq-ui', '1');
    plus.setAttribute('data-nq-plus', '1');
    plus.setAttribute('aria-label', NEW_TEXT);
    plus.innerHTML = ICON_PLUS;
    plus.style.cssText = 'position:absolute;bottom:10px;left:10px;right:auto;z-index:5;' +
      'width:' + PLUS_SIZE + 'px;height:' + PLUS_SIZE + 'px;min-width:0;min-height:0;margin:0;padding:0;' +
      'box-sizing:border-box;display:flex;align-items:center;justify-content:center;line-height:0;' +
      'border-radius:50%;border:1px solid rgba(138,90,60,.18);background:rgba(255,255,255,.96);color:' + ACCENT + ';' +
      'box-shadow:0 2px 10px rgba(60,40,25,.22);cursor:pointer;direction:ltr;' +
      '-webkit-tap-highlight-color:transparent;transition:transform .15s ease,box-shadow .15s ease;';
    plus.addEventListener('touchstart', function () { plus.style.transform = 'scale(.9)'; }, { passive: true });
    ['touchend', 'touchcancel', 'mouseup', 'mouseleave'].forEach(function (ev) {
      plus.addEventListener(ev, function () { plus.style.transform = ''; }, { passive: true });
    });
    plus.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      btn.click(); // نفس اللي بيعمله زر "اختر اللون والمقاس"
    });
    box.appendChild(plus);
  }

  function findScroller(card) {
    var cur = card.parentElement;
    for (var d = 0; cur && cur !== document.body && d < 8; d++) {
      var cs = window.getComputedStyle(cur);
      if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && cur.scrollWidth > cur.clientWidth + 5) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function makeArrow(sc, dir) {
    var b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('data-nq-ui', '1');
    b.setAttribute('data-nq-arrow', '1');
    b._sc = sc;
    b.setAttribute('aria-label', dir < 0 ? 'السابق' : 'التالي');
    b.innerHTML = dir < 0 ? ICON_LEFT : ICON_RIGHT; // السهم الأيسر يشاور شمال والأيمن يمين دايمًا
    b.style.cssText = 'position:absolute;top:0;left:0;z-index:6;width:' + ARROW_SIZE + 'px;height:' + ARROW_SIZE + 'px;' +
      'min-width:0;min-height:0;margin:0;padding:0;box-sizing:border-box;display:flex;align-items:center;' +
      'justify-content:center;line-height:0;border-radius:50%;border:1px solid rgba(138,90,60,.18);' +
      'background:rgba(255,255,255,.95);color:#3b2a20;box-shadow:0 2px 10px rgba(60,40,25,.22);cursor:pointer;' +
      'direction:ltr;-webkit-tap-highlight-color:transparent;transition:opacity .2s ease,transform .15s ease;';
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      sc.scrollBy({ left: dir * sc.clientWidth * 0.8, behavior: 'smooth' }); // اتجاه فعلي: شمال/يمين
    });
    return b;
  }

  function ensureArrows(sc) {
    var wrap = sc.parentElement;
    if (!wrap) return false;
    // أسهم قديمة فضلت من سلايدر اتشال واتعمل من جديد: نمسحها
    var stale = wrap.querySelectorAll('[data-nq-arrow]');
    for (var i = 0; i < stale.length; i++) {
      if (!stale[i]._sc || !stale[i]._sc.isConnected) stale[i].parentNode.removeChild(stale[i]);
    }
    if (!sc._nqPrev || !sc._nqPrev.isConnected) {
      if (window.getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
      sc._nqPrev = makeArrow(sc, -1);
      wrap.appendChild(sc._nqPrev);
    }
    if (!sc._nqNext || !sc._nqNext.isConnected) {
      sc._nqNext = makeArrow(sc, 1);
      wrap.appendChild(sc._nqNext);
    }
    if (!sc._nqBound) {
      sc._nqBound = true;
      sc.addEventListener('scroll', function () { place(sc); }, { passive: true });
    }
    return true;
  }

  // مكان الأسهم: في نص الصورة رأسيًا، وعلى حواف السلايدر أفقيًا
  function place(sc) {
    var wrap = sc.parentElement, prev = sc._nqPrev, next = sc._nqNext, img = sc._nqImg;
    if (!wrap || !prev || !next || !img || !img.isConnected) return;
    var sr = sc.getBoundingClientRect();
    if (sr.width < 50 || sr.height < 50) { prev.style.display = next.style.display = 'none'; return; }
    prev.style.display = next.style.display = 'flex';
    var box = img.parentElement || img;
    var br = box.getBoundingClientRect();
    var wr = wrap.getBoundingClientRect();
    var top = br.top + br.height / 2 - wr.top - ARROW_SIZE / 2;
    prev.style.top = next.style.top = top + 'px';
    prev.style.left = (sr.left - wr.left + 8) + 'px';
    next.style.left = (sr.right - wr.left - 8 - ARROW_SIZE) + 'px';
    // بهتان السهم لما توصل لآخر المنتجات في الاتجاه ده
    var max = sc.scrollWidth - sc.clientWidth;
    var rtl = window.getComputedStyle(sc).direction === 'rtl';
    var pos = rtl ? max + sc.scrollLeft : sc.scrollLeft; // المسافة من الحافة اليسرى
    prev.style.opacity = pos > 2 ? '1' : '.35';
    next.style.opacity = pos < max - 2 ? '1' : '.35';
  }

  function tick() {
    try {
      var leaves = optionLeaves();
      leaves.forEach(function (leaf) {
        // تغيير النص
        if (norm(leaf.textContent) === OLD_TEXT) {
          if (leaf.childNodes.length === 1 && leaf.firstChild.nodeType === 3) leaf.firstChild.nodeValue = NEW_TEXT;
          else leaf.textContent = NEW_TEXT;
        }
        var c = cardOf(leaf, leaves);
        if (!c) return;
        addPlus(clickable(leaf), c.img);
        var sc = findScroller(c.card);
        if (sc) {
          if (scrollers.indexOf(sc) === -1) scrollers.push(sc);
          if (!sc._nqImg || !sc._nqImg.isConnected) sc._nqImg = c.img;
        }
      });
      scrollers = scrollers.filter(function (s) { return s.isConnected; });
      scrollers.forEach(function (s) { if (ensureArrows(s)) place(s); });
    } catch (e) {}
  }

  window.addEventListener('resize', function () { setTimeout(tick, 100); });
  setInterval(tick, 700);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick);
  else tick();
})();
