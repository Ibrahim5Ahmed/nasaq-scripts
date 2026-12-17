/* NASAQ - الدفع بالمحفظة (فودافون كاش / إنستا باي) + سياسة الشحن والاستبدال في السلة (v1)
   مستقل عن باقي السكربتات. للحذف: امسح السكربت ده بس.
   1) السلة: سياسة الشحن والاستبدال والاسترجاع تحت زر إتمام الطلب.
   2) صفحة إتمام الطلب وفورم صفحة المنتج: اختيار الدفع عند الاستلام أو المحفظة.
      لو اختار المحفظة والطلب بعد الخصم 750 ج.م أو أكتر: الشحن يظهر 0 والإجمالي من غير الشحن.
   3) صفحة "تم الطلب": لو الطلب بالمحفظة بتظهر رسالة التجهيز والأسعار بعد التعديل.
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
  var TAG = '[دفع محفظة]';             // بتتكتب في أول العنوان عشان تعرف الطلب
  var CURRENCY = 'ج.م';
  var THANKS_TEXT = 'سيتم تجهيز طلبك وشحنه.';
  var POLICY = [
    ['🚚 الشحن:', 'خلال 3–5 أيام عمل كحد أقصى بعد تأكيد الطلب.'],
    ['↩️ الاستبدال والاسترجاع:', 'خلال 14 يومًا من الاستلام، بشرط عدم استخدام المنتج وبقائه بحالته الأصلية. الشحن علينا في حالات الاستبدال والاسترجاع المستحقة.']
  ];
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
  var PRICE_RE = new RegExp('^(?:' + NUM_SRC + '\\s*' + CUR_SRC + '|' + CUR_SRC + '\\s*' + NUM_SRC + ')$', 'i');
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
  var FIELD_LABELS = [N_NAME, N_PHONE, normAr('رقم هاتف بديل'), normAr('المحافظة'), N_ADDR];

  var GROUPS = {};
  [['sub', ['اجمالي المنتجات', 'مجموع المنتجات', 'المجموع الفرعي', 'اجمالي السلة']],
   ['ship', ['الشحن', 'مصاريف الشحن', 'سعر الشحن', 'تكلفة الشحن', 'التوصيل', 'مصاريف التوصيل']],
   ['total', ['الاجمالي', 'الاجمالي الكلي', 'الاجمالي النهائي', 'المجموع', 'المجموع الكلي', 'اجمالي الطلب', 'اجمالي السعر']],
   ['compact', ['ملخص طلبك']]
  ].forEach(function (g) { g[1].forEach(function (x) { GROUPS[normAr(x)] = g[0]; }); });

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
      '.nqp-t{flex:1 1 auto}' +
      '.nqp-badge{flex:0 0 auto;padding:3px 9px;border-radius:999px;background:#e8f7ee;color:#14532d;font-size:12px;font-weight:700;white-space:nowrap}' +
      '.nqp-badge.nqp-off{background:#f1ebe4;color:#7a6a5d;font-weight:600}' +
      '.nqp-panel{display:block;margin:0 0 4px;padding:14px;background:#fbf7f2;border:1.5px solid #e3d6c9;border-radius:10px}' +
      '.nqp-line{font-size:14px;color:#2f2a26;margin:0 0 8px;line-height:1.7}' +
      '.nqp-line b{font-size:18px;color:#8a5a3c}' +
      '.nqp-num{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fff;border:1px dashed #c9b6a5;border-radius:8px;padding:10px 12px;margin:0 0 8px}' +
      '.nqp-numtxt{font-size:19px;font-weight:700;letter-spacing:.5px;direction:ltr;color:#2f2a26}' +
      '.nqp-copy{flex:0 0 auto;padding:6px 14px;border:1px solid #8a5a3c;border-radius:8px;background:#fff;color:#8a5a3c;font:inherit;font-size:13px;cursor:pointer;min-height:0}' +
      '.nqp-meta{font-size:13px;color:#6f5f53;margin:0 0 12px}' +
      '.nqp-wa{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:12px;border:0;border-radius:10px;background:#1f9d55;color:#fff;font:inherit;font-size:15px;font-weight:700;cursor:pointer;min-height:0}' +
      '.nqp-note{font-size:12.5px;color:#7a6a5d;margin-top:8px;text-align:center}' +
      '[data-nqp="policy"]{display:block;margin:10px 0 0;padding:0 2px;font-size:12px;line-height:1.75;color:#5f5046}' +
      '.nqp-pl{margin:0 0 6px}' +
      '.nqp-pl b{font-weight:700;color:#3b2a20}' +
      '[data-nqp="thanks"]{display:block;max-width:420px;margin:16px auto 0;padding:0 16px}';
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
      out.push({ el: el, val: parsePrice(t), strike: strike });
    }
    return out;
  }

  // صفوف الأسعار: الشحن / الإجمالي / ملخص طلبك (فوق)
  function findRows(snap) {
    var rows = { sub: [], ship: [], total: [], compact: [] }, labels = [];
    snap.forEach(function (s) {
      var g = GROUPS[s.t];
      if (g && vis(s.el)) labels.push({ el: s.el, g: g });
    });
    labels.forEach(function (lb) {
      var cur = lb.el.parentElement;
      for (var d = 0; cur && cur !== document.body && d < 5; d++, cur = cur.parentElement) {
        var n = 0;
        for (var k = 0; k < labels.length; k++) if (cur.contains(labels[k].el)) n++;
        if (n > 1 || cur.querySelector('img')) break;
        var ps = shownPrices(cur);
        if (ps.length) { ps.forEach(function (p) { rows[lb.g].push(p); }); break; }
      }
    });
    return rows;
  }
  function finalOf(list) {
    for (var i = list.length - 1; i >= 0; i--) if (!list[i].strike && list[i].val !== null) return list[i];
    return null;
  }
  function readNumbers(rows) {
    var tot = finalOf(rows.total) || finalOf(rows.compact);
    var ship = finalOf(rows.ship);
    var o = { total: tot ? tot.val : null, ship: ship ? ship.val : null, eligible: false, amount: null };
    if (o.total !== null) {
      var s = o.ship || 0;
      o.eligible = s > 0 && (o.total - s) >= FREE_SHIP_MIN;
      o.amount = o.eligible ? o.total - s : o.total;
    }
    return o;
  }

  /* ---------- تبديل النص المعروض (من غير ما نلمس نص الصفحة) ---------- */
  function swap(el, text, kind, free) {
    if (el.getAttribute('data-nqp-swap') === text && el.getAttribute('data-nqp-kind') === kind) return;
    if (!el.hasAttribute('data-nqp-swap')) {
      var cs = window.getComputedStyle(el);
      el.style.setProperty('--nqp-fs', cs.fontSize);
      el.style.setProperty('--nqp-lh', cs.lineHeight);
    }
    el.setAttribute('data-nqp-kind', kind);
    el.setAttribute('data-nqp-swap', text);
    if (free) el.setAttribute('data-nqp-free', '1'); else el.removeAttribute('data-nqp-free');
  }
  function unswap(el) {
    el.removeAttribute('data-nqp-swap');
    el.removeAttribute('data-nqp-kind');
    el.removeAttribute('data-nqp-free');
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
    want.forEach(function (w) { if (w.text !== null) swap(w.el, w.text, kind, w.free); });
  }
  function priceSwaps(rows, nums, active) {
    var want = [];
    if (active && nums.eligible) {
      rows.ship.forEach(function (p) {
        want.push({ el: p.el, text: withNumber(p.el.textContent, 0), free: true });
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
      block.innerHTML = POLICY.map(function (p) {
        return '<div class="nqp-pl"><b>' + p[0] + '</b> ' + p[1] + '</div>';
      }).join('');
    }
    fullRowAfter(host, block);
  }

  /* ---------- لوحة التحويل (بتتكرر في إتمام الطلب وتم الطلب) ---------- */
  var ICON_UP = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" ' +
    'stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg>';
  function panelHTML(withNote) {
    return '<div class="nqp-panel" data-nqp-panel>' +
      '<div class="nqp-line">حوّل <b data-nqp-amt></b> ' + CURRENCY + ' <span data-nqp-incl hidden>(شامل الشحن)</span> على الرقم</div>' +
      '<div class="nqp-num"><span class="nqp-numtxt">' + WALLET_NUMBER + '</span>' +
      '<button type="button" class="nqp-copy" data-nqp-copy>نسخ</button></div>' +
      '<div class="nqp-meta">الاسم: <b>' + WALLET_NAME + '</b></div>' +
      '<button type="button" class="nqp-wa" data-nqp-wa>' + ICON_UP + '<span>ارفع سكرين الدفع على واتساب</span></button>' +
      (withNote ? '<div class="nqp-note">بعد التحويل ارفع السكرين، وبعدها أكمل الطلب.</div>' : '') +
      '</div>';
  }
  function setText(el, t) { if (el && el.textContent !== t) el.textContent = t; }
  function setHidden(el, h) {
    if (!el) return;
    if (h && !el.hasAttribute('hidden')) el.setAttribute('hidden', '');
    else if (!h && el.hasAttribute('hidden')) el.removeAttribute('hidden');
  }
  function fillPanel(root, nums) {
    var amt = root.querySelector('[data-nqp-amt]'), incl = root.querySelector('[data-nqp-incl]');
    var line = root.querySelector('.nqp-line');
    if (nums.amount === null) { setHidden(line, true); return; }
    setHidden(line, false);
    setText(amt, fmt(nums.amount));
    setHidden(incl, nums.eligible);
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
        '<button type="button" class="nqp-opt" role="radio" data-nqp-opt="wallet"><span class="nqp-dot"></span><span class="nqp-t">فودافون كاش / إنستا باي</span><span class="nqp-badge" data-nqp-badge></span></button>' +
        panelHTML(true);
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
    var rows = findRows(snap), nums = readNumbers(rows);
    var block = ensurePayBlock(f);
    var opts = block.querySelectorAll('[data-nqp-opt]');
    for (var i = 0; i < opts.length; i++) {
      var on = opts[i].getAttribute('data-nqp-opt') === sel ? 'true' : 'false';
      if (opts[i].getAttribute('aria-checked') !== on) opts[i].setAttribute('aria-checked', on);
    }
    var badge = block.querySelector('[data-nqp-badge]');
    setText(badge, nums.eligible ? 'شحن مجاني' : 'شحن مجاني من ' + FREE_SHIP_MIN + ' ' + CURRENCY);
    var cls = nums.eligible ? 'nqp-badge' : 'nqp-badge nqp-off';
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
      var nums = readNumbers(findRows(snap));
      if (sel === 'wallet') {
        syncTag(f.field, true);
        saveFlag({ w: 1, ts: Date.now(), name: formVal(snap, N_NAME), phone: formVal(snap, N_PHONE), amount: nums.amount });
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

    var rows = findRows(snap), nums = readNumbers(rows);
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

    // لوحة التحويل (احتياطي لو العميل لسه ما بعتش السكرين)
    if (confirm) {
      var anchor = (please && please.el.parentElement === confirm.el.parentElement) ? please.el : confirm.el;
      var box = document.querySelector('[data-nqp="thanks"]');
      if (!box) {
        box = document.createElement('div');
        box.setAttribute('data-nqp', 'thanks');
        box.innerHTML = panelHTML(false);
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
    var cp = t.closest('[data-nqp-copy]');
    if (cp) { e.preventDefault(); e.stopPropagation(); copyText(WALLET_NUMBER, cp); return; }
    var wa = t.closest('[data-nqp-wa]');
    if (wa) {
      e.preventDefault(); e.stopPropagation();
      var info = { name: '', phone: '', amount: null };
      var thanks = wa.closest('[data-nqp="thanks"]');
      if (thanks && thanks._info) info = thanks._info;
      else {
        var snap = snapshot(), nums = readNumbers(findRows(snap));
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

