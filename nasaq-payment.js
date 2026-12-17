/* NASAQ - الدفع بالمحفظة (فودافون كاش / إنستا باي) + سياسة الشحن والاستبدال في السلة (v2)
   مستقل عن باقي السكربتات. للحذف: امسح السكربت ده بس.
   1) السلة: سطر صغير بسياسة الشحن والاستبدال تحت زر إتمام الطلب (والتفاصيل بضغطة).
   2) صفحة إتمام الطلب وفورم صفحة المنتج: اختيار الدفع عند الاستلام أو المحفظة.
      لو اختار المحفظة والطلب بعد الخصم 750 ج.م أو أكتر: الشحن يظهر 0 والإجمالي من غير الشحن.
   3) صفحة "تم الطلب": لو الطلب بالمحفظة بتظهر رسالة التجهيز والأسعار بعد التعديل،
      وبيانات التحويل في قسم مطوي (للي لسه ماحولش) وزر الواتساب ظاهر للكل.
   ملحوظة: التعديل في العرض بس، الطلب نفسه بيتسجل في Easy Orders بالشحن. وبيتسجل في العنوان علامة [دفع محفظة] عشان تعرفه. */
(function () {
  'use strict';
  if (window.__nqPay) return;
  window.__nqPay = true;

  /* ===== إعدادات (غيّر من هنا) ===== */
  var WALLET_NUMBER = '01043483713';
  var WALLET_NAME = 'Ibrahim Ahmed';
  var WA_NUMBER = '201043483713';      // رقم الواتساب بالصيغة الدولية
  var FREE_SHIP_MIN = 750;             // الحد الأدنى للشحن المجاني (بعد الخصم وقبل الشحن)
  var SHIP_GUESS = [70];               // سعر الشحن المعتاد: بيُستخدم بس لو مفيش سعر شحن اتشاف قبل كده، وبشرط يطابق الإجمالي
  var PRICE_STEP = 25;                 // كل أسعار منتجاتك مضاعفات الرقم ده (بيساعد في التأكد من سعر الشحن)
  var SHIP_FREE_LABEL = 'مجاني';       // الكلمة اللي بتظهر جنب سعر الشحن المشطوب
  var TAG = '[دفع محفظة]';             // بتتكتب في أول العنوان عشان تعرف الطلب
  var CURRENCY = 'ج.م';
  var THANKS_TEXT = 'سيتم تجهيز طلبك وشحنه.';
  var POLICY = [
    ['🚚 الشحن:', 'خلال 3–5 أيام عمل كحد أقصى بعد تأكيد الطلب.'],
    ['↩️ الاستبدال والاسترجاع:', 'خلال 14 يومًا من الاستلام، بشرط عدم استخدام المنتج وبقائه بحالته الأصلية. الشحن علينا في حالات الاستبدال والاسترجاع المستحقة.']
  ];
  var POLICY_SHORT = ['🚚 شحن 3–5 أيام عمل', '↩️ استرجاع واستبدال 14 يوم'];
  var SHIP_KEY = 'nqp_ship';
  var SHIP_TTL = 14 * 24 * 60 * 60 * 1000;
  var FLAG_KEY = 'nqp_last';
  var SEL_KEY = 'nqp_sel';
  var FLAG_TTL = 60 * 60 * 1000;

  /* ---------- أدوات ---------- */
  function digits(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
      .replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); })
      .replace(/٫/g, '.').replace(/[٬،,]/g, '');
  }
  function normAr(s) {
    return String(s == null ? '' : s).replace(/[\u200e\u200f\u202a-\u202e]/g, '')
      .replace(/\s+/g, ' ').trim().toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/\s*[:：]\s*$/, '').trim();
  }
  var CUR_SRC = '(?:ج\\.?\\s?م\\.?|جنيه(?:\\s*مصري)?|egp|l\\.?e\\.?|e£|£)';
  var NUM_SRC = '\\d+(?:\\.\\d+)?';
  var SIGN_SRC = '[-\u2212\u2013]?';
  var PRICE_RE = new RegExp('^(?:' + SIGN_SRC + '\\s*' + NUM_SRC + '\\s*' + SIGN_SRC + '\\s*' + CUR_SRC +
    '|' + CUR_SRC + '\\s*' + SIGN_SRC + '\\s*' + NUM_SRC + ')$', 'i');
  function isPriceText(t) { return !!t && t.length <= 30 && PRICE_RE.test(digits(t).replace(/\s+/g, ' ').trim()); }
  function parsePrice(t) { var m = digits(t).match(/\d+(?:\.\d+)?/); return m ? parseFloat(m[0]) : null; }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  // نفس شكل الرقم الأصلي (فواصل / أرقام عربية) مع تغيير القيمة بس
  function withNumber(raw, n) {
    raw = String(raw).replace(/\s+/g, ' ').trim();
    var m = /[0-9٠-٩][0-9٠-٩,٬.٫]*/.exec(raw);
    if (!m) return null;
    var s = /[,٬]/.test(m[0]) ? fmt(n) : String(Math.round(n));
    if (/[٠-٩]/.test(m[0])) s = s.replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.charAt(+d); });
    return raw.slice(0, m.index) + s + raw.slice(m.index + m[0].length);
  }
  function isLeaf(el) {
    var c = el.children;
    for (var i = 0; i < c.length; i++) if (c[i].tagName !== 'BR') return false;
    return true;
  }
  function vis(el) {
    if (!el.getClientRects().length) return false;
    return window.getComputedStyle(el).visibility !== 'hidden';
  }
  function mine(el) { return !!(el && el.closest && el.closest('[data-nqp]')); }

  var N_CART = normAr('سلة التسوق');
  var N_ORDER1 = normAr('إتمام الطلب');
  var N_ORDER2 = normAr('اضغط هنا للشراء');
  var N_ADDR = normAr('العنوان بالتفصيل');
  var N_NAME = normAr('اسمك بالكامل');
  var N_PHONE = normAr('رقم الهاتف');
  var N_THANKS = normAr('شكرا لاتمامك الطلب');
  var N_CONFIRM = normAr('لقد استلمنا طلبك');
  var N_PLEASE = normAr('يرجى الانتظار لمكالمتنا');
  var N_PAYSTATE = normAr('في انتظار الدفع');
  var N_PAYLABEL = normAr('بيانات الدفع');
  var N_GOV = normAr('المحافظة');
  var N_DISC = normAr('كود الخصم');
  var FIELD_LABELS = [N_NAME, N_PHONE, normAr('رقم هاتف بديل'), normAr('المحافظة'), N_ADDR];

  var GROUPS = {};
  [['sub', ['اجمالي المنتجات', 'مجموع المنتجات', 'المجموع الفرعي', 'اجمالي السلة']],
   ['ship', ['الشحن', 'مصاريف الشحن', 'سعر الشحن', 'تكلفة الشحن', 'التوصيل', 'مصاريف التوصيل']],
   ['total', ['الاجمالي', 'الاجمالي الكلي', 'الاجمالي النهائي', 'المجموع', 'المجموع الكلي', 'اجمالي الطلب', 'اجمالي السعر']],
   ['compact', ['ملخص طلبك']]
  ].forEach(function (g) { g[1].forEach(function (x) { GROUPS[normAr(x)] = g[0]; }); });

  function groupOf(t) {
    if (GROUPS[t]) return GROUPS[t];
    if (t === N_DISC || t.indexOf(N_DISC) === 0 || t === normAr('الخصم') || t === normAr('خصم')) return 'disc';
    return null;
  }

  /* ---------- حالة الاختيار ---------- */
  var sel = 'cod';
  try { sel = sessionStorage.getItem(SEL_KEY) === 'wallet' ? 'wallet' : 'cod'; } catch (e) { /* ignore */ }
  function setSel(v) { sel = v; try { sessionStorage.setItem(SEL_KEY, v); } catch (e) { /* ignore */ } }

  /* ---------- الشكل ---------- */
  function ensureStyle() {
    if (document.getElementById('nqp-style')) return;
    var st = document.createElement('style');
    st.id = 'nqp-style';
    st.setAttribute('data-nqp', '1');
    st.textContent =
      '[data-nqp-swap]{font-size:0!important}' +
      '[data-nqp-swap] *{display:none!important}' +
      '[data-nqp-swap]::after{content:"\\200C" attr(data-nqp-swap);font-size:var(--nqp-fs,16px);line-height:var(--nqp-lh,normal)}' +
      '[data-nqp-free]::after{color:#15803d;font-weight:700}' +
      '[data-nqp-was]::before{content:attr(data-nqp-was);font-size:var(--nqp-fs,16px);line-height:var(--nqp-lh,normal);' +
        'text-decoration:line-through;color:#8d8279;font-weight:400;margin-inline-end:8px}' +
      '[data-nqp-hide]{display:none!important}' +
      '[data-nqp]{direction:rtl;text-align:right;box-sizing:border-box;font-family:inherit}' +
      '[data-nqp] *{box-sizing:border-box}' +
      '[data-nqp] [hidden]{display:none!important}' +
      '[data-nqp="pay"]{display:block;width:100%;margin:18px 0 14px}' +
      '.nqp-h{font-size:15px;font-weight:700;margin:0 0 8px;color:#2f2a26}' +
      '.nqp-opt{display:flex;align-items:center;gap:10px;width:100%;margin:0 0 8px;padding:13px 14px;background:#fff;' +
        'border:1.5px solid #e3d6c9;border-radius:10px;font:inherit;font-size:14.5px;color:#2f2a26;cursor:pointer;' +
        'text-align:right;-webkit-tap-highlight-color:transparent;min-height:0}' +
      '.nqp-opt[aria-checked="true"]{border-color:#8a5a3c;background:#fbf7f2}' +
      '.nqp-dot{flex:0 0 18px;width:18px;height:18px;border:2px solid #b9a595;border-radius:50%;position:relative}' +
      '.nqp-opt[aria-checked="true"] .nqp-dot{border-color:#8a5a3c}' +
      '.nqp-opt[aria-checked="true"] .nqp-dot::after{content:"";position:absolute;top:3px;left:3px;right:3px;bottom:3px;background:#8a5a3c;border-radius:50%}' +
      '.nqp-t{flex:1 1 auto;display:flex;flex-direction:column;gap:3px}' +
      '.nqp-sm{font-size:12px;line-height:1.5;font-weight:600;color:#7a6a5d}' +
      '.nqp-sm.nqp-ok{color:#15803d}' +
      '.nqp-panel{display:block;margin:0 0 4px;padding:14px;background:#fbf7f2;border:1.5px solid #e3d6c9;border-radius:10px}' +
      '.nqp-line{font-size:14px;color:#2f2a26;margin:0 0 8px;line-height:1.7}' +
      '.nqp-line b{font-size:18px;color:#8a5a3c}' +
      '.nqp-sub{font-size:12.5px;line-height:1.6;margin:0 0 10px;color:#6f5f53}' +
      '.nqp-sub.nqp-ok{color:#15803d;font-weight:600}' +
      '.nqp-lab{font-size:13px;color:#6f5f53;margin:0 0 6px}' +
      '.nqp-num{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fff;border:1px dashed #c9b6a5;border-radius:8px;padding:10px 12px;margin:0 0 8px}' +
      '.nqp-numtxt{font-size:19px;font-weight:700;letter-spacing:.5px;direction:ltr;color:#2f2a26}' +
      '.nqp-copy{flex:0 0 auto;padding:6px 14px;border:1px solid #8a5a3c;border-radius:8px;background:#fff;color:#8a5a3c;font:inherit;font-size:13px;cursor:pointer;min-height:0}' +
      '.nqp-meta{font-size:13px;color:#6f5f53;margin:0 0 12px}' +
      '.nqp-wa{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:12px;border:0;border-radius:10px;background:#1f9d55;color:#fff;font:inherit;font-size:15px;font-weight:700;cursor:pointer;min-height:0}' +
      '.nqp-note{font-size:12.5px;color:#7a6a5d;margin-top:8px;text-align:center}' +
      '[data-nqp="policy"]{display:block;margin:8px 0 0;padding:0 2px;font-size:11.5px;line-height:1.6;color:#5f5046}' +
      '.nqp-ps{display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px}' +
      '.nqp-pt{background:none;border:0;padding:0;margin:0;font:inherit;color:#8a5a3c;text-decoration:underline;cursor:pointer;min-height:0}' +
      '.nqp-pfull{margin-top:6px}' +
      '.nqp-pl{margin:0 0 6px}' +
      '.nqp-pl b{font-weight:700;color:#3b2a20}' +
      '.nqp-panel.nqp-soft{background:#fff;border-color:#eadfd3}' +
      '.nqp-txt{font-size:14px;line-height:1.7;color:#2f2a26;margin:0 0 10px}' +
      '.nqp-tg{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;margin:10px 0 0;padding:10px 4px 2px;' +
        'background:none;border:0;border-top:1px solid #efe5da;font:inherit;font-size:13px;color:#6f5f53;cursor:pointer;min-height:0;text-align:right}' +
      '.nqp-tg i{font-style:normal;font-size:15px;line-height:1}' +
      '.nqp-det{display:block;margin-top:10px}' +
      '[data-nqp="thanks"]{display:block;max-width:420px;margin:16px auto 14px;padding:0 16px}';
    (document.head || document.documentElement).appendChild(st);
  }

  /* ---------- مسح الصفحة ---------- */
  var SKIP_TAG = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|OPTION|TITLE)$/;
  function snapshot() {
    var all = document.body.getElementsByTagName('*'), out = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml' || SKIP_TAG.test(el.tagName)) continue;
      if (!isLeaf(el)) continue;
      var raw = el.textContent;
      if (!raw || raw.length > 140 || !/\S/.test(raw)) continue;
      if (mine(el)) continue;
      out.push({ el: el, raw: raw, t: normAr(raw) });
    }
    return out;
  }
  function find(snap, test, needVisible) {
    for (var i = 0; i < snap.length; i++) {
      if (test(snap[i].t) && (!needVisible || vis(snap[i].el))) return snap[i];
    }
    return null;
  }

  // الحقل اللي بعد العنوان (label) في الصفحة + أكبر غلاف بيضمه هو بس
  function fieldOf(snap, labelNorm) {
    var lb = find(snap, function (t) { return t === labelNorm; }, true);
    if (!lb) return null;
    var fields = document.body.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]),textarea,select');
    var f = null;
    for (var i = 0; i < fields.length; i++) {
      if (mine(fields[i])) continue;
      var pos = lb.el.compareDocumentPosition(fields[i]);
      if ((pos & 4) || lb.el.contains(fields[i])) { f = fields[i]; break; }
    }
    if (!f) return null;
    var labels = snap.filter(function (s) { return FIELD_LABELS.indexOf(s.t) > -1 && s.el !== lb.el; });
    var wrap = f;
    while (wrap.parentElement && wrap.parentElement !== document.body) {
      var p = wrap.parentElement, bad = false;
      for (var k = 0; k < labels.length; k++) if (p.contains(labels[k].el)) { bad = true; break; }
      if (bad) break;
      wrap = p;
    }
    return { label: lb.el, field: f, wrap: wrap };
  }

  function shownPrices(root) {
    var out = [], els = root.querySelectorAll('*');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var t = el.textContent;
      if (!t || t.length > 30 || !isPriceText(t)) continue;
      if (mine(el)) continue;
      var dup = false;
      for (var c = 0; c < el.children.length; c++) if (isPriceText(el.children[c].textContent)) { dup = true; break; }
      if (dup || !vis(el)) continue;
      var strike = false;
      try {
        var cs = window.getComputedStyle(el);
        strike = (cs.textDecorationLine || '').indexOf('line-through') > -1 ||
          !!(el.closest && el.closest('del,s,strike'));
      } catch (e) { /* ignore */ }
      out.push({ el: el, val: parsePrice(t), strike: strike, neg: /[-\u2212\u2013]/.test(t) });
    }
    return out;
  }

  // لو الصف ما اتلقاش بالطلوع في الـ DOM (الصفوف جوه غلاف واحد، أو في صورة جنبهم): بنربط السعر بأقرب عنوان في نفس الصف بالمقاس على الشاشة
  function geoFill(rows, labels) {
    var claimed = [];
    ['sub', 'ship', 'total', 'compact', 'disc'].forEach(function (g) { rows[g].forEach(function (p) { claimed.push(p.el); }); });
    var all = shownPrices(document.body).filter(function (p) { return claimed.indexOf(p.el) === -1; });
    if (!all.length) return;
    var geo = labels.map(function (l) {
      var r = l.el.getBoundingClientRect();
      return { lb: l, cy: (r.top + r.bottom) / 2 };
    });
    all.forEach(function (p) {
      var r = p.el.getBoundingClientRect(), cy = (r.top + r.bottom) / 2, best = null, bd = 1e9;
      geo.forEach(function (g) { var d = Math.abs(cy - g.cy); if (d < bd) { bd = d; best = g; } });
      if (!best || best.lb.hit || bd > 60) return;
      if (best.lb.g !== 'disc' && p.neg) return;
      rows[best.lb.g].push(p);
    });
  }

  // صفوف الأسعار: الشحن / الإجمالي / ملخص طلبك (فوق) / الخصم
  function findRows(snap) {
    var rows = { sub: [], ship: [], total: [], compact: [], disc: [] }, labels = [];
    snap.forEach(function (s) {
      var g = groupOf(s.t);
      if (g && vis(s.el)) labels.push({ el: s.el, g: g, hit: false });
    });
    labels.forEach(function (lb) {
      var cur = lb.el.parentElement;
      for (var d = 0; cur && cur !== document.body && d < 5; d++, cur = cur.parentElement) {
        var n = 0;
        for (var k = 0; k < labels.length; k++) if (cur.contains(labels[k].el)) n++;
        if (n > 1 || cur.querySelector('img')) break;
        var ps = shownPrices(cur).filter(function (p) { return lb.g === 'disc' || !p.neg; });
        if (ps.length) { ps.forEach(function (p) { rows[lb.g].push(p); }); lb.hit = true; break; }
      }
    });
    for (var i = 0; i < labels.length; i++) if (!labels[i].hit) { geoFill(rows, labels); break; }
    return rows;
  }
  function finalOf(list) {
    for (var i = list.length - 1; i >= 0; i--) if (!list[i].strike && list[i].val !== null) return list[i];
    return null;
  }
  /* ---------- سعر الشحن: بنفتكره عشان يشتغل حتى والملخص مقفول ---------- */
  function loadShipMem() {
    try {
      var s = JSON.parse(localStorage.getItem(SHIP_KEY) || 'null');
      if (s && s.m && Date.now() - s.ts < SHIP_TTL) return s;
    } catch (e) { /* ignore */ }
    return { m: {}, last: null, ts: 0 };
  }
  function saveShipMem(gov, v) {
    if (!(v > 0 && v <= 500)) return;
    try {
      var s = loadShipMem(), key = gov || '_';
      if (s.m[key] === v && s.last === v) return;
      s.m[key] = v; s.last = v; s.ts = Date.now();
      localStorage.setItem(SHIP_KEY, JSON.stringify(s));
    } catch (e) { /* ignore */ }
  }
  function stepOk(total, ship) { return ship > 0 && ship <= 500 && ((total - ship) % PRICE_STEP === 0); }
  // ملخص الطلب مقفول ومفيش صف شحن ظاهر: نرجّع لآخر سعر شحن اتشاف (لنفس المحافظة أولًا)
  function guessShip(gov, total) {
    var s = loadShipMem();
    if (gov && s.m[gov] > 0) return s.m[gov];
    var c = [];
    if (s.last > 0) c.push(s.last);
    try {
      var o = JSON.parse(localStorage.getItem('nasaq_ship_v6') || 'null');   // نفس اللي سكربت العرض بيتعلمه
      if (o && typeof o.v === 'number' && Date.now() - o.ts < SHIP_TTL) c.push(o.v);
    } catch (e) { /* ignore */ }
    for (var i = 0; i < SHIP_GUESS.length; i++) c.push(SHIP_GUESS[i]);
    for (var j = 0; j < c.length; j++) if (stepOk(total, c[j])) return c[j];
    return null;
  }
  function lastVal(list) {
    for (var i = list.length - 1; i >= 0; i--) if (!list[i].strike && list[i].val !== null) return list[i].val;
    return null;
  }
  function govOf(snap) {
    var f = fieldOf(snap, N_GOV);
    if (!f) return '';
    var fl = f.field, o = fl.options && fl.options[fl.selectedIndex];
    return normAr(o ? o.text : fl.value);
  }
  // hint: سعر شحن معروف من قبل (محفوظ مع الطلب) لو الصف مش ظاهر
  function readNumbers(rows, gov, hint) {
    var tot = finalOf(rows.total) || finalOf(rows.compact);
    var o = { total: tot ? tot.val : null, ship: null, eligible: false, amount: null };
    if (o.total === null) return o;
    var sr = finalOf(rows.ship);
    if (sr) {
      o.ship = sr.val;
      saveShipMem(gov, sr.val);
    } else {
      // الشحن = الإجمالي - (اجمالي المنتجات - الخصم)
      var sb = finalOf(rows.sub), dc = lastVal(rows.disc);
      if (sb) {
        var d = o.total - sb.val + (dc ? Math.abs(dc) : 0);
        if (stepOk(o.total, d)) { o.ship = d; saveShipMem(gov, d); }
      }
      if (o.ship === null && hint > 0 && stepOk(o.total, hint)) o.ship = hint;
      if (o.ship === null) o.ship = guessShip(gov, o.total);
    }
    var s = o.ship || 0;
    o.eligible = s > 0 && (o.total - s) >= FREE_SHIP_MIN;
    o.amount = o.eligible ? o.total - s : o.total;
    return o;
  }

  /* ---------- تبديل النص المعروض (من غير ما نلمس نص الصفحة) ---------- */
  function swap(el, text, kind, free, was) {
    var wasT = was || '';
    if (el.getAttribute('data-nqp-swap') === text && el.getAttribute('data-nqp-kind') === kind &&
        (el.getAttribute('data-nqp-was') || '') === wasT) return;
    if (!el.hasAttribute('data-nqp-swap')) {
      var cs = window.getComputedStyle(el);
      el.style.setProperty('--nqp-fs', cs.fontSize);
      el.style.setProperty('--nqp-lh', cs.lineHeight);
    }
    el.setAttribute('data-nqp-kind', kind);
    el.setAttribute('data-nqp-swap', text);
    if (free) el.setAttribute('data-nqp-free', '1'); else el.removeAttribute('data-nqp-free');
    if (wasT) el.setAttribute('data-nqp-was', wasT); else el.removeAttribute('data-nqp-was');
  }
  function unswap(el) {
    el.removeAttribute('data-nqp-swap');
    el.removeAttribute('data-nqp-kind');
    el.removeAttribute('data-nqp-free');
    el.removeAttribute('data-nqp-was');
    el.style.removeProperty('--nqp-fs');
    el.style.removeProperty('--nqp-lh');
  }
  function syncSwaps(kind, want) {
    var cur = document.querySelectorAll('[data-nqp-swap][data-nqp-kind="' + kind + '"]');
    for (var i = 0; i < cur.length; i++) {
      var keep = false;
      for (var j = 0; j < want.length; j++) if (want[j].el === cur[i]) { keep = true; break; }
      if (!keep) unswap(cur[i]);
    }
    want.forEach(function (w) { if (w.text !== null) swap(w.el, w.text, kind, w.free, w.was); });
  }
  function priceSwaps(rows, nums, active) {
    var want = [];
    if (active && nums.eligible) {
      // الشحن: السعر القديم مشطوب وجنبه كلمة "مجاني" بالأخضر
      rows.ship.forEach(function (p) {
        want.push({ el: p.el, text: SHIP_FREE_LABEL, free: true, was: String(p.el.textContent).replace(/\s+/g, ' ').trim().replace(/(\d)\s*(?=ج)/, '$1 ') });
      });
      ['total', 'compact'].forEach(function (g) {
        rows[g].forEach(function (p) {
          if (p.val !== null && p.val - nums.ship >= 0) want.push({ el: p.el, text: withNumber(p.el.textContent, p.val - nums.ship) });
        });
      });
    }
    return want;
  }

  /* ---------- بيانات العميل + الواتساب ---------- */
  function formVal(snap, labelNorm) {
    var f = fieldOf(snap, labelNorm);
    return f ? String(f.field.value || '').trim() : '';
  }
  function loadFlag() {
    try {
      var s = JSON.parse(localStorage.getItem(FLAG_KEY) || 'null');
      if (s && s.w && Date.now() - s.ts < FLAG_TTL) return s;
    } catch (e) { /* ignore */ }
    return null;
  }
  function saveFlag(o) { try { localStorage.setItem(FLAG_KEY, JSON.stringify(o)); } catch (e) { /* ignore */ } }
  function clearFlag() { try { localStorage.removeItem(FLAG_KEY); } catch (e) { /* ignore */ } }

  function waUrl(info) {
    var l = ['مرحبًا، دي سكرين تحويل طلبي ✅'];
    if (info.name) l.push('الاسم: ' + info.name);
    if (info.phone) l.push('الموبايل: ' + info.phone);
    if (info.amount) l.push('المبلغ: ' + fmt(info.amount) + ' ' + CURRENCY);
    return 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(l.join('\n'));
  }
  function copyText(t, btn) {
    function done() { btn.textContent = 'تم النسخ'; setTimeout(function () { btn.textContent = 'نسخ'; }, 1600); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', ''); ta.setAttribute('data-nqp', '1');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, fallback);
    else fallback();
  }

  /* ---------- علامة [دفع محفظة] في العنوان ---------- */
  function setNative(el, v) {
    var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    var d = Object.getOwnPropertyDescriptor(proto, 'value');
    if (d && d.set) d.set.call(el, v); else el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function stripTag(v) { return String(v || '').split(TAG).join('').replace(/^\s+/, ''); }
  function syncTag(field, want) {
    var v = String(field.value || ''), has = v.indexOf(TAG) > -1;
    if (want && !(v.indexOf(TAG) === 0)) setNative(field, TAG + ' ' + stripTag(v));
    else if (!want && has) setNative(field, stripTag(v));
  }

  /* ---------- 1) السلة: سياسة الشحن والاستبدال ---------- */
  function fullRowAfter(host, block) {
    if (host.nextElementSibling !== block) host.insertAdjacentElement('afterend', block);
    var par = host.parentElement;
    if (par) {
      var cs = window.getComputedStyle(par);
      if (cs.display.indexOf('flex') > -1 && cs.flexDirection.indexOf('column') === -1) {
        if (par.style.flexWrap !== 'wrap') par.style.flexWrap = 'wrap';
        if (block.style.flex !== '0 0 100%') block.style.flex = '0 0 100%';
      }
    }
  }
  function ensurePolicy(snap) {
    var title = find(snap, function (t) { return t === N_CART; }, true);
    var olds = document.querySelectorAll('[data-nqp="policy"]');
    if (!title) { for (var i = 0; i < olds.length; i++) olds[i].parentNode.removeChild(olds[i]); return; }
    var btnLeaf = null, cur = title.el.parentElement;
    for (var d = 0; cur && cur !== document.body && d < 8 && !btnLeaf; d++, cur = cur.parentElement) {
      for (var j = 0; j < snap.length; j++) {
        if (snap[j].t === N_ORDER1 && cur.contains(snap[j].el) && vis(snap[j].el)) { btnLeaf = snap[j].el; break; }
      }
    }
    if (!btnLeaf) return;
    var host = btnLeaf.closest('button,a,[role="button"]') || btnLeaf;
    var block = olds[0];
    for (var k = 1; k < olds.length; k++) olds[k].parentNode.removeChild(olds[k]);
    if (!block) {
      block = document.createElement('div');
      block.setAttribute('data-nqp', 'policy');
      block.innerHTML =
        '<div class="nqp-ps">' + POLICY_SHORT.map(function (s) { return '<span>' + s + '</span>'; }).join('') +
        '<button type="button" class="nqp-pt" data-nqp-ptoggle aria-expanded="false">التفاصيل</button></div>' +
        '<div class="nqp-pfull" hidden>' + POLICY.map(function (p) {
          return '<div class="nqp-pl"><b>' + p[0] + '</b> ' + p[1] + '</div>';
        }).join('') + '</div>';
    }
    fullRowAfter(host, block);
  }

  /* ---------- لوحة التحويل (بتتكرر في إتمام الطلب وتم الطلب) ---------- */
  var ICON_UP = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" ' +
    'stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg>';
  function detailsHTML() {
    return '<div class="nqp-line">المبلغ المطلوب تحويله: <b data-nqp-amt></b> ' + CURRENCY + '</div>' +
      '<div class="nqp-sub" data-nqp-subline></div>' +
      '<div class="nqp-lab">حوّله على الرقم:</div>' +
      '<div class="nqp-num"><span class="nqp-numtxt">' + WALLET_NUMBER + '</span>' +
      '<button type="button" class="nqp-copy" data-nqp-copy>نسخ</button></div>' +
      '<div class="nqp-meta">اسم صاحب المحفظة: <b>' + WALLET_NAME + '</b></div>';
  }
  function waBtnHTML() {
    return '<button type="button" class="nqp-wa" data-nqp-wa>' + ICON_UP + '<span>ارفع سكرين الدفع على واتساب</span></button>';
  }
  // صفحة إتمام الطلب: كل البيانات ظاهرة
  function panelHTML() {
    return '<div class="nqp-panel" data-nqp-panel>' + detailsHTML() + waBtnHTML() +
      '<div class="nqp-note">بعد التحويل ارفع السكرين، وبعدها أكمل الطلب.</div></div>';
  }
  // صفحة تم الطلب: زر الواتساب ظاهر للكل، وبيانات التحويل مطوية (للي لسه ماحولش)
  function thanksHTML() {
    return '<div class="nqp-panel nqp-soft" data-nqp-panel>' +
      '<div class="nqp-txt">لتأكيد طلبك بسرعة، ابعت سكرين التحويل على واتساب.</div>' + waBtnHTML() +
      '<button type="button" class="nqp-tg" data-nqp-toggle aria-expanded="false"><span>بيانات التحويل (لو لسه ماحولتش)</span><i>⌄</i></button>' +
      '<div class="nqp-det" hidden>' + detailsHTML() + '</div></div>';
  }
  function setText(el, t) { if (el && el.textContent !== t) el.textContent = t; }
  function setHidden(el, h) {
    if (!el) return;
    if (h && !el.hasAttribute('hidden')) el.setAttribute('hidden', '');
    else if (!h && el.hasAttribute('hidden')) el.removeAttribute('hidden');
  }
  function fillPanel(root, nums) {
    var amt = root.querySelector('[data-nqp-amt]'), subl = root.querySelector('[data-nqp-subline]');
    var line = root.querySelector('.nqp-line');
    if (nums.amount === null) { setHidden(line, true); setHidden(subl, true); return; }
    setHidden(line, false); setHidden(subl, false);
    setText(amt, fmt(nums.amount));
    // توضيح: المبلغ ده قبل ولا بعد الشحن
    var txt, ok = nums.eligible;
    if (ok) txt = '✓ الشحن مجاني، فالمبلغ ده من غير مصاريف الشحن';
    else if (nums.ship > 0) txt = 'المبلغ شامل مصاريف الشحن (' + fmt(nums.ship) + ' ' + CURRENCY + ')';
    else txt = 'المبلغ شامل مصاريف الشحن';
    setText(subl, txt);
    var cls = ok ? 'nqp-sub nqp-ok' : 'nqp-sub';
    if (subl && subl.className !== cls) subl.className = cls;
  }

  /* ---------- 2) صفحة إتمام الطلب / فورم المنتج ---------- */
  function ensurePayBlock(f) {
    var olds = document.querySelectorAll('[data-nqp="pay"]');
    var block = olds[0];
    for (var i = 1; i < olds.length; i++) olds[i].parentNode.removeChild(olds[i]);
    if (!block) {
      block = document.createElement('div');
      block.setAttribute('data-nqp', 'pay');
      block.innerHTML =
        '<div class="nqp-h">طريقة الدفع</div>' +
        '<button type="button" class="nqp-opt" role="radio" data-nqp-opt="cod"><span class="nqp-dot"></span><span class="nqp-t">الدفع عند الاستلام</span></button>' +
        '<button type="button" class="nqp-opt" role="radio" data-nqp-opt="wallet"><span class="nqp-dot"></span><span class="nqp-t">فودافون كاش / إنستا باي<span class="nqp-sm" data-nqp-badge></span></span></button>' +
        panelHTML();
    }
    if (f.wrap.nextElementSibling !== block) f.wrap.insertAdjacentElement('afterend', block);
    return block;
  }
  function removePayBlock() {
    var olds = document.querySelectorAll('[data-nqp="pay"]');
    for (var i = 0; i < olds.length; i++) olds[i].parentNode.removeChild(olds[i]);
  }
  function handleForm(snap, want) {
    var f = fieldOf(snap, N_ADDR);
    if (!f) { removePayBlock(); return false; }
    var rows = findRows(snap), nums = readNumbers(rows, govOf(snap));
    var block = ensurePayBlock(f);
    var opts = block.querySelectorAll('[data-nqp-opt]');
    for (var i = 0; i < opts.length; i++) {
      var on = opts[i].getAttribute('data-nqp-opt') === sel ? 'true' : 'false';
      if (opts[i].getAttribute('aria-checked') !== on) opts[i].setAttribute('aria-checked', on);
    }
    var badge = block.querySelector('[data-nqp-badge]');
    setText(badge, nums.eligible ? '✓ الشحن مجاني' : 'الشحن مجاني لو طلبك بعد الخصم ' + FREE_SHIP_MIN + ' ' + CURRENCY + ' أو أكتر');
    var cls = nums.eligible ? 'nqp-sm nqp-ok' : 'nqp-sm';
    if (badge && badge.className !== cls) badge.className = cls;
    var panel = block.querySelector('[data-nqp-panel]');
    setHidden(panel, sel !== 'wallet');
    fillPanel(block, nums);
    priceSwaps(rows, nums, sel === 'wallet').forEach(function (w) { want.push(w); });
    return true;
  }

  // لما العميل يضغط إتمام الطلب: نكتب العلامة في العنوان ونحفظ بيانات الطلب
  function onOrderClick() {
    try {
      var snap = snapshot(), f = fieldOf(snap, N_ADDR);
      if (!f) return;
      var nums = readNumbers(findRows(snap), govOf(snap));
      if (sel === 'wallet') {
        syncTag(f.field, true);
        saveFlag({ w: 1, ts: Date.now(), name: formVal(snap, N_NAME), phone: formVal(snap, N_PHONE), amount: nums.amount, ship: nums.ship });
      } else {
        syncTag(f.field, false);
        clearFlag();
      }
    } catch (e) { /* ignore */ }
  }

  /* ---------- 3) صفحة تم الطلب ---------- */
  function tagNodes() {
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentElement;
        if (!p || SKIP_TAG.test(p.tagName) || mine(p)) return NodeFilter.FILTER_REJECT;
        return n.nodeValue.indexOf(TAG) > -1 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var out = [], n;
    while ((n = w.nextNode())) out.push(n);
    return out;
  }
  function cleanThanks() {
    syncSwaps('thanks', []);
    var hid = document.querySelectorAll('[data-nqp-hide]');
    for (var i = 0; i < hid.length; i++) hid[i].removeAttribute('data-nqp-hide');
    var b = document.querySelectorAll('[data-nqp="thanks"]');
    for (var j = 0; j < b.length; j++) b[j].parentNode.removeChild(b[j]);
  }
  // قيمة الحقل اللي جنب عنوان زي "الاسم:" في صفحة تم الطلب
  function pageValue(snap, label, ok) {
    var ln = normAr(label);
    for (var i = 0; i < snap.length - 1; i++) {
      if (snap[i].t !== ln) continue;
      var v = snap[i + 1].raw.replace(/\s+/g, ' ').trim();
      if (v && !/[:：]$/.test(v) && ok(v)) return v;
    }
    return '';
  }
  var walletSeen = '';
  function handleThanks(snap, want) {
    var th = find(snap, function (t) { return t.indexOf(N_THANKS) === 0; }, true);
    if (!th) { cleanThanks(); return false; }
    setSel('cod');
    var tags = tagNodes(), flag = loadFlag();
    if (flag && !flag.url) { flag.url = location.href; saveFlag(flag); }
    var mineFlag = !!(flag && flag.url === location.href);
    // بنفتكر إن الصفحة دي طلب محفظة (لأن العلامة بتتشال من العرض بعد أول مرة)
    if (tags.length > 0 || mineFlag) walletSeen = location.href;
    var wallet = walletSeen === location.href;
    if (!wallet) { cleanThanks(); return true; }

    tags.forEach(function (n) { n.nodeValue = stripTag(n.nodeValue); });

    var rows = findRows(snap), nums = readNumbers(rows, '', mineFlag ? flag.ship : null);
    var textWant = [];
    var confirm = find(snap, function (t) { return t.indexOf(N_CONFIRM) === 0; }, true);
    var please = find(snap, function (t) { return t.indexOf(N_PLEASE) === 0; }, true);
    if (confirm) textWant.push({ el: confirm.el, text: THANKS_TEXT });
    if (please && (!confirm || please.el !== confirm.el)) please.el.setAttribute('data-nqp-hide', '1');
    var pay = find(snap, function (t) { return t === 'cod'; }, true);
    var lab = find(snap, function (t) { return t === N_PAYLABEL; }, true);
    if (pay && lab) textWant.push({ el: pay.el, text: 'محفظة إلكترونية' });
    var st = find(snap, function (t) { return t === N_PAYSTATE; }, true);
    if (st) textWant.push({ el: st.el, text: 'بانتظار تأكيد التحويل' });
    syncSwaps('thanks', textWant);
    priceSwaps(rows, nums, true).forEach(function (w) { want.push(w); });

    // زر الواتساب + بيانات التحويل (مطوية)
    if (confirm) {
      var anchor = (please && please.el.parentElement === confirm.el.parentElement) ? please.el : confirm.el;
      var box = document.querySelector('[data-nqp="thanks"]');
      if (!box) {
        box = document.createElement('div');
        box.setAttribute('data-nqp', 'thanks');
        box.innerHTML = thanksHTML();
      }
      if (anchor.nextElementSibling !== box) anchor.insertAdjacentElement('afterend', box);
      fillPanel(box, nums);
      var nm = mineFlag ? flag.name : '', ph = mineFlag ? flag.phone : '';
      if (!nm) nm = pageValue(snap, 'الاسم', function (v) { return v.length <= 60 && !/\d/.test(v); });
      if (!ph) ph = pageValue(snap, 'الهاتف', function (v) { return /^[0-9٠-٩+\s-]{8,}$/.test(v); });
      box._info = { name: nm, phone: ph, amount: nums.amount };
    }
    return true;
  }

  /* ---------- التشغيل ---------- */
  var busy = false;
  function tick() {
    if (busy || !document.body) return;
    busy = true;
    try {
      ensureStyle();
      var snap = snapshot();
      ensurePolicy(snap);
      var want = [];
      var onForm = handleForm(snap, want);
      if (!onForm) handleThanks(snap, want); else cleanThanks();
      syncSwaps('price', want);
    } catch (e) { window.__nqPayErr = String(e && e.stack || e); }
    busy = false;
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var opt = t.closest('[data-nqp-opt]');
    if (opt) {
      e.preventDefault(); e.stopPropagation();
      setSel(opt.getAttribute('data-nqp-opt'));
      if (sel === 'cod') { try { var f = fieldOf(snapshot(), N_ADDR); if (f) syncTag(f.field, false); } catch (x) { /* ignore */ } clearFlag(); }
      tick();
      return;
    }
    var pt = t.closest('[data-nqp-ptoggle]');
    if (pt) {
      e.preventDefault(); e.stopPropagation();
      var pf = pt.closest('[data-nqp="policy"]').querySelector('.nqp-pfull'), po = pf.hasAttribute('hidden');
      setHidden(pf, !po);
      pt.textContent = po ? 'إخفاء' : 'التفاصيل';
      pt.setAttribute('aria-expanded', po ? 'true' : 'false');
      return;
    }
    var tg = t.closest('[data-nqp-toggle]');
    if (tg) {
      e.preventDefault(); e.stopPropagation();
      var det = tg.parentElement.querySelector('.nqp-det'), op = det.hasAttribute('hidden');
      setHidden(det, !op);
      tg.setAttribute('aria-expanded', op ? 'true' : 'false');
      tg.querySelector('span').textContent = op ? 'إخفاء بيانات التحويل' : 'بيانات التحويل (لو لسه ماحولتش)';
      tg.querySelector('i').textContent = op ? '⌃' : '⌄';
      return;
    }
    var cp = t.closest('[data-nqp-copy]');
    if (cp) { e.preventDefault(); e.stopPropagation(); copyText(WALLET_NUMBER, cp); return; }
    var wa = t.closest('[data-nqp-wa]');
    if (wa) {
      e.preventDefault(); e.stopPropagation();
      var info = { name: '', phone: '', amount: null };
      var thanks = wa.closest('[data-nqp="thanks"]');
      if (thanks && thanks._info) info = thanks._info;
      else {
        var snap = snapshot(), nums = readNumbers(findRows(snap), govOf(snap));
        info = { name: formVal(snap, N_NAME), phone: formVal(snap, N_PHONE), amount: nums.amount };
      }
      var url = waUrl(info);
      if (!window.open(url, '_blank')) window.location.href = url;
      return;
    }
    var btn = t.closest('button,a,[role="button"]');
    if (btn && !mine(btn)) {
      var tx = normAr(btn.textContent);
      if (tx === N_ORDER1 || tx === N_ORDER2) onOrderClick();
    }
  }, true);
  document.addEventListener('submit', function () { onOrderClick(); }, true);

  var timer = null;
  function schedule(ms) {
    if (timer) return;
    timer = setTimeout(function () { timer = null; tick(); }, ms || 80);
  }
  function ownMutation(m) {
    if (mine(m.target)) return true;
    var l = [].slice.call(m.addedNodes).concat([].slice.call(m.removedNodes));
    return l.length > 0 && l.every(function (n) { return n.nodeType === 1 && n.hasAttribute('data-nqp'); });
  }
  new MutationObserver(function (muts) {
    for (var i = 0; i < muts.length; i++) if (!ownMutation(muts[i])) { schedule(); return; }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  ['click', 'change'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (mine(e.target)) return;
      schedule(120); setTimeout(tick, 700); setTimeout(tick, 1600);
    }, true);
  });
  window.addEventListener('resize', function () { schedule(120); });
  setInterval(function () { if (!document.hidden) tick(); }, 1000);
  window.__nqPayTick = tick;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick);
  else tick();
})();

