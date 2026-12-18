/* NASAQ - الدفع بالمحفظة (فودافون كاش / إنستا باي) + سياسة الشحن والاستبدال في السلة (v2)
   مستقل عن باقي السكربتات. للحذف: امسح السكربت ده بس.
   1) السلة: سطر صغير بسياسة الشحن والاستبدال، وزر "التفاصيل" بيفتح النص الكامل.
   2) إتمام الطلب وفورم صفحة المنتج: اختيار الدفع عند الاستلام أو المحفظة.
      لو اختار المحفظة والطلب بعد الخصم 750 ج.م أو أكتر: الشحن يتشطب ويبقى 0، والإجمالي من غير الشحن.
   3) تم الطلب: لو الطلب بالمحفظة بتظهر رسالة التجهيز والأسعار بعد التعديل، وصندوق "بيانات التحويل" مقفول.
   ملحوظة: التعديل في العرض بس، الطلب نفسه بيتسجل في Easy Orders بالشحن. وبيتسجل في العنوان علامة [دفع محفظة] عشان تعرفه.
   للفحص: افتح أي صفحة وزوّد ?nqdebug=1 في آخر الرابط. */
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
  var POLICY_SHORT = '🚚 الشحن خلال 3–5 أيام عمل · ↩️ استبدال واسترجاع خلال 14 يومًا';
  var POLICY = [
    ['🚚 الشحن:', 'خلال 3–5 أيام عمل كحد أقصى بعد تأكيد الطلب.'],
    ['↩️ الاستبدال والاسترجاع:', 'خلال 14 يومًا من الاستلام، بشرط عدم استخدام المنتج وبقائه بحالته الأصلية. الشحن علينا في حالات الاستبدال والاسترجاع المستحقة.']
  ];
  var FLAG_KEY = 'nqp_last';
  var SEL_KEY = 'nqp_sel';
  var SHIP_KEY = 'nqp_ship';
  var STATE_KEY = 'nasaq_offer_v6';    // بتاع كود العرض (بنقرأ منه بس)
  var FLAG_TTL = 60 * 60 * 1000;
  var DBG = /[?&]nqdebug=1/.test(location.search);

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
  function visible(el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); }
  function shown(el) {
    if (!visible(el)) return false;
    var cur = el;
    while (cur && cur !== document.body) {
      var cs = window.getComputedStyle(cur);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
      if (cs.overflowY !== 'visible' && cur.getBoundingClientRect().height < 2) return false;
      cur = cur.parentElement;
    }
    return true;
  }
  function vis(el) {
    if (!el.getClientRects().length) return false;
    return window.getComputedStyle(el).visibility !== 'hidden';
  }
  function mine(el) { return !!(el && el.closest && el.closest('[data-nqp]')); }
  function inOwn(el) { return !!(el && el.closest && el.closest('[data-nqp],[data-nasaq-new]')); }
  function sideOf(el) {
    try {
      var a = el.getBoundingClientRect(), b = el.parentElement.getBoundingClientRect();
      if (!b.width) return 'left';
      return (a.left + a.width / 2) < (b.left + b.width / 2) ? 'left' : 'right';
    } catch (e) { return 'left'; }
  }

  // جمل البحث السريع (متقسمة عشان ما تظهرش حرفيًا جوه نص السكربت)
  var P_CART = ['سلة', 'التسوق'].join(' ');
  var P_ADDR = ['العنوان', 'بالتفصيل'].join(' ');
  var P_THANKS = ['شكرا', 'لاتمامك'].join(' ');
  var N_CART = normAr(P_CART);
  var N_ORDER1 = normAr('إتمام الطلب');
  var N_ORDER2 = normAr('اضغط هنا للشراء');
  var N_ADDR = normAr(P_ADDR);
  var N_NAME = normAr('اسمك بالكامل');
  var N_PHONE = normAr('رقم الهاتف');
  var N_GOV = normAr('المحافظة');
  var N_THANKS = normAr(P_THANKS + ' الطلب');
  var N_CONFIRM = normAr('لقد استلمنا طلبك');
  var N_PLEASE = normAr('يرجى الانتظار لمكالمتنا');
  var N_PAYSTATE = normAr('في انتظار الدفع');
  var N_PAYLABEL = normAr('بيانات الدفع');
  var FIELD_LABELS = [N_NAME, N_PHONE, normAr('رقم هاتف بديل'), N_GOV, N_ADDR];

  var GROUPS = Object.create(null);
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
      'html [data-nqp-swap]{font-size:0!important;text-align:var(--nqp-ta,start)}' +
      'html [data-nqp-swap] *{display:none!important}' +
      'html [data-nqp-swap]::after{content:"\\200C" attr(data-nqp-swap);font-size:var(--nqp-fs,16px);line-height:var(--nqp-lh,normal)}' +
      'html [data-nqp-old]::before{content:"\\200C" attr(data-nqp-old);display:block;font-size:var(--nqp-fs,16px);' +
        'line-height:var(--nqp-lh,normal);text-decoration:line-through;opacity:.55}' +
      'html [data-nqp-old]::after{display:block;color:#15803d;font-weight:700}' +
      'html [data-nqp-hide],html [data-nqp-mask]{display:none!important}' +
      '[data-nqp]{direction:rtl;text-align:right;box-sizing:border-box;font-family:inherit}' +
      '[data-nqp] *{box-sizing:border-box}' +
      '[data-nqp] [hidden]{display:none!important}' +
      '[data-nqp="pay"]{display:block;width:100%;margin:18px 0 14px}' +
      '.nqp-h{font-size:15px;font-weight:700;margin:0 0 8px;color:#2f2a26}' +
      '.nqp-opt{display:flex;align-items:center;gap:10px;width:100%;margin:0 0 8px;padding:12px 14px;background:#fff;' +
        'border:1.5px solid #e3d6c9;border-radius:10px;font:inherit;font-size:14.5px;color:#2f2a26;cursor:pointer;' +
        'text-align:right;-webkit-tap-highlight-color:transparent;min-height:0}' +
      '.nqp-opt[aria-checked="true"]{border-color:#8a5a3c;background:#fbf7f2}' +
      '.nqp-dot{flex:0 0 18px;width:18px;height:18px;border:2px solid #b9a595;border-radius:50%;position:relative}' +
      '.nqp-opt[aria-checked="true"] .nqp-dot{border-color:#8a5a3c}' +
      '.nqp-opt[aria-checked="true"] .nqp-dot::after{content:"";position:absolute;top:3px;left:3px;right:3px;bottom:3px;background:#8a5a3c;border-radius:50%}' +
      '.nqp-tx{flex:1 1 auto;display:block}' +
      '.nqp-t{display:block;line-height:1.5}' +
      '.nqp-sub{display:block;font-size:12px;line-height:1.5;color:#7a6a5d;font-weight:500}' +
      '.nqp-sub.nqp-ok{color:#15803d;font-weight:700}' +
      '.nqp-panel{display:block;margin:0 0 4px;padding:14px;background:#fbf7f2;border:1.5px solid #e3d6c9;border-radius:10px}' +
      '.nqp-line{font-size:14px;color:#2f2a26;margin:0 0 2px;line-height:1.7}' +
      '.nqp-line b{font-size:18px;color:#8a5a3c}' +
      '.nqp-amtn{font-size:12.5px;color:#15803d;font-weight:600;margin:0 0 10px}' +
      '.nqp-hint{font-size:12.5px;color:#7a6a5d;margin:0 0 10px}' +
      '.nqp-num{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fff;border:1px dashed #c9b6a5;border-radius:8px;padding:10px 12px;margin:0 0 8px}' +
      '.nqp-numtxt{font-size:19px;font-weight:700;letter-spacing:.5px;direction:ltr;color:#2f2a26}' +
      '.nqp-copy{flex:0 0 auto;padding:6px 14px;border:1px solid #8a5a3c;border-radius:8px;background:#fff;color:#8a5a3c;font:inherit;font-size:13px;cursor:pointer;min-height:0}' +
      '.nqp-meta{font-size:13px;color:#6f5f53;margin:0 0 12px}' +
      '.nqp-wa{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:12px;border:0;border-radius:10px;background:#1f9d55;color:#fff;font:inherit;font-size:15px;font-weight:700;cursor:pointer;min-height:0}' +
      '.nqp-note{font-size:12.5px;color:#7a6a5d;margin-top:8px;text-align:center}' +
      '[data-nqp="policy"]{display:block;margin:8px 0 0;padding:0 2px;font-size:11.5px;line-height:1.6;color:#6a5a4f}' +
      '.nqp-more{display:inline;margin:0;padding:0;border:0;background:none;font:inherit;font-size:11.5px;color:#8a5a3c;text-decoration:underline;cursor:pointer;min-height:0}' +
      '.nqp-pd{margin-top:6px}' +
      '.nqp-pl{margin:0 0 4px}' +
      '.nqp-pl b{font-weight:700;color:#3b2a20}' +
      '[data-nqp="thanks"]{display:block;max-width:420px;margin:16px auto 0;padding:0 16px}' +
      '.nqp-acc{display:flex;align-items:center;justify-content:space-between;width:100%;margin:0 0 8px;padding:12px 14px;background:#fff;border:1.5px solid #e3d6c9;border-radius:10px;font:inherit;font-size:14.5px;color:#2f2a26;cursor:pointer;min-height:0}' +
      '.nqp-acc svg{transition:transform .2s ease}' +
      '.nqp-acc[aria-expanded="true"] svg{transform:rotate(180deg)}' +
      '[data-nqp="debug"]{position:fixed;left:0;right:0;bottom:0;z-index:2147483647;max-height:38vh;overflow:hidden;pointer-events:none;background:rgba(0,0,0,.88);color:#9ff;' +
        'font:10px/1.5 monospace;direction:ltr;text-align:left;padding:6px;white-space:pre-wrap;word-break:break-all}';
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
      if (!raw || raw.length > 80 || !/\S/.test(raw)) continue;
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
  function govText(snap) {
    var g = fieldOf(snap, N_GOV);
    if (!g || g.field.tagName !== 'SELECT') return '';
    var o = g.field.options[g.field.selectedIndex];
    return o ? String(o.text || '').trim() : '';
  }

  // السلة المفتوحة فوق الصفحة (عشان ما نلمسش أرقامها)
  function drawerRoot(snap) {
    var t = find(snap, function (x) { return x === N_CART; }, true);
    if (!t) return null;
    var cur = t.el.parentElement;
    for (var d = 0; cur && cur !== document.body && d < 10; d++, cur = cur.parentElement) {
      if (window.getComputedStyle(cur).position === 'fixed') return cur;
    }
    return null;
  }

  /* ---------- الأسعار والعناوين (نفس منطق كود العرض) ---------- */
  var RUN = 0;
  function collect() {
    var out = { labels: [], prices: [], qty: null };
    var stamp = ++RUN, list = [];
    function add(e) {
      if (e && e !== document.body && e !== document.documentElement && e.__nqp !== stamp) { e.__nqp = stamp; list.push(e); }
    }
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var v = n.nodeValue;
        return (v && v.length <= 80 && /\S/.test(v)) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var tn;
    while ((tn = w.nextNode())) {
      var p = tn.parentElement;
      if (!p || SKIP_TAG.test(p.tagName) || inOwn(p)) continue;
      add(p); add(p.parentElement);
    }
    list.sort(function (a, b) { return a === b ? 0 : ((a.compareDocumentPosition(b) & 4) ? -1 : 1); });
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml' || inOwn(el)) continue;
      var nc = el.children.length;
      if (nc > 6) continue;
      var tc = el.textContent;
      if (!tc || tc.length > 40) continue;
      var a = normAr(tc);
      if (!a) continue;
      var g = GROUPS[a] || null;
      var isPrice = !g && isPriceText(tc);
      if (!g && !isPrice) {
        if (out.qty === null) {
          var mq = digits(tc).trim().match(/^عدد القطع\s*:?\s*(\d+)$/);
          if (mq) out.qty = parseInt(mq[1], 10);
        }
        continue;
      }
      var childMatch = false;
      for (var c = 0; c < nc; c++) {
        var ct = el.children[c].textContent;
        if (isPriceText(ct) || GROUPS[normAr(ct)]) { childMatch = true; break; }
      }
      if (childMatch) continue;
      if (g) out.labels.push({ el: el, group: g, done: false }); else out.prices.push(el);
    }
    return out;
  }

  // سعر سطر منتج (جنبه صورة المنتج) مش سطر إجمالي
  function itemLike(p, labels) {
    var cur = p.parentElement;
    for (var d = 0; cur && cur !== document.body && d < 5; d++, cur = cur.parentElement) {
      var imgs = cur.getElementsByTagName('img');
      if (!imgs.length) continue;
      var n = 0;
      for (var i = 0; i < labels.length; i++) if (cur.contains(labels[i].el)) n++;
      if (n === 0) return true;
      // سطر منتج جواه "الاجمالي" بتاعه وعدّاد الكمية (زي السلة)
      return imgs.length === 1 && n === 1 && cur.querySelectorAll('button,[role="button"]').length >= 2;
    }
    return false;
  }

  function mkRow(m) {
    var p = m.p, els = [], finalEl = null;
    if (p.hasAttribute('data-nasaq-old')) {
      var cl = p.previousElementSibling, nw = p.nextElementSibling;
      if (cl && cl.hasAttribute('data-nq-clone')) els.push({ el: cl, kind: 'strike' });
      if (nw && nw.hasAttribute('data-nasaq-new') && !nw.hasAttribute('data-nq-clone') && !nw.hasAttribute('data-nq-frame')) {
        els.push({ el: nw, kind: 'final' });
        finalEl = nw;
      }
    } else els.push({ el: p, kind: 'plain' });
    var orig = parsePrice(p.textContent);
    var val = finalEl ? parsePrice(finalEl.textContent) : orig;
    var sh = p.hasAttribute('data-nasaq-old') ? (!!p.parentElement && shown(p.parentElement)) : shown(p);
    return { group: m.group, label: m.label, p: p, how: m.how, els: els, orig: orig, val: val, shown: sh };
  }

  function buildRows(sc, drawer) {
    var rows = { sub: [], ship: [], total: [], compact: [], labels: [] };
    var labels = sc.labels.filter(function (l) { return !(drawer && drawer.contains(l.el)); });
    var prices = sc.prices.filter(function (p) { return !(drawer && drawer.contains(p)); });
    var taken = [], mapped = [];
    function pOk(p, relaxed) {
      if (itemLike(p, labels)) return false;
      if (p.hasAttribute('data-nasaq-old')) return !!p.parentElement && (relaxed || shown(p.parentElement));
      return relaxed ? true : shown(p);
    }
    function pass(lbs, relaxed, how) {
      var ps = prices.filter(function (p) { return pOk(p, relaxed); });
      lbs.forEach(function (lb) {
        if (lb.done) return;
        var cur = lb.el.parentElement;
        for (var d = 0; cur && cur !== document.body && d < 5; d++, cur = cur.parentElement) {
          var inside = ps.filter(function (p) { return cur.contains(p); });
          if (inside.length === 1) {
            if (taken.indexOf(inside[0]) === -1) {
              taken.push(inside[0]);
              mapped.push({ p: inside[0], label: lb.el, group: lb.group, how: how });
              lb.done = true;
            }
            break;
          }
          if (inside.length > 1) break;
        }
      });
    }
    // 1) الظاهر في الصفحة، 2) الشحن والإجمالي لو الملخص مقفول (موجود في الصفحة بس مش ظاهر)
    pass(labels.filter(function (l) { return shown(l.el); }), false, 'dom');
    pass(labels.filter(function (l) { return !l.done && (l.group === 'ship' || l.group === 'total'); }), true, 'dom-hidden');
    // 3) لو الهيكل مختلف: السعر اللي على نفس السطر
    labels.filter(function (l) { return !l.done && shown(l.el); }).forEach(function (lb) {
      var lr = lb.el.getBoundingClientRect(), cy = lr.top + lr.height / 2, best = null, bd = 1e9;
      prices.forEach(function (p) {
        if (taken.indexOf(p) > -1 || !pOk(p, false)) return;
        var pr = p.getBoundingClientRect(), py = pr.top + pr.height / 2;
        var dy = Math.abs(py - cy);
        if (dy > Math.max(18, lr.height)) return;
        var sc2 = dy * 10 + Math.abs((pr.left + pr.width / 2) - (lr.left + lr.width / 2)) / 100;
        if (sc2 < bd) { bd = sc2; best = p; }
      });
      if (best) { taken.push(best); mapped.push({ p: best, label: lb.el, group: lb.group, how: 'geo' }); lb.done = true; }
    });
    mapped.forEach(function (m) { rows[m.group].push(mkRow(m)); });
    rows.labels = labels;
    return rows;
  }

  function pickRow(list) {
    for (var i = 0; i < list.length; i++) if (list[i].shown) return list[i];
    return list[0] || null;
  }
  function shipFromState(T, n) {
    try {
      var st = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
      if (!st || typeof st.subtotal !== 'number' || Date.now() - st.ts > 3 * 3600 * 1000) return null;
      if (n !== null && n !== st.qty && n !== st.lines) return null;
      var d = T - st.subtotal;
      if (d >= 0 && d <= 250) return d;
    } catch (e) { /* ignore */ }
    return null;
  }
  function saveShip(gov, v) {
    if (!gov) return;
    try { sessionStorage.setItem(SHIP_KEY, JSON.stringify({ g: gov, v: v, ts: Date.now() })); } catch (e) { /* ignore */ }
  }
  function loadShip(gov) {
    if (!gov) return null;
    try {
      var s = JSON.parse(sessionStorage.getItem(SHIP_KEY) || 'null');
      if (s && s.g === gov && typeof s.v === 'number' && Date.now() - s.ts < 12 * 3600 * 1000) return s.v;
    } catch (e) { /* ignore */ }
    return null;
  }
  // الأرقام اللي بنحتاجها: الإجمالي (بعد الخصم) والشحن (من الصفحة، أو من آخر سلة، أو من آخر مرة اتشاف فيها)
  function readNumbers(rows, ctx, strict) {
    var shipRow = pickRow(rows.ship), totRow = pickRow(rows.total) || pickRow(rows.compact);
    var o = { total: totRow ? totRow.val : null, ship: null, shipSrc: 'none', eligible: false, amount: null };
    if (shipRow && shipRow.orig !== null) {
      o.ship = shipRow.orig; o.shipSrc = shipRow.shown ? 'row' : 'row-hidden';
      if (!strict) saveShip(ctx.gov, o.ship);
    } else if (!strict && totRow && totRow.orig !== null) {
      var s = shipFromState(totRow.orig, ctx.qty);
      if (s !== null) { o.ship = s; o.shipSrc = 'state'; }
      else {
        var c = loadShip(ctx.gov);
        if (c !== null) { o.ship = c; o.shipSrc = 'cache'; }
      }
    }
    if (o.total !== null && o.ship !== null) {
      o.eligible = o.ship > 0 && (o.total - o.ship) >= FREE_SHIP_MIN;
      o.amount = o.eligible ? o.total - o.ship : o.total;
    }
    return o;
  }

  /* ---------- تبديل المعروض من غير ما نلمس نص الصفحة ---------- */
  function swap(el, text, kind, old, ta) {
    if (el.getAttribute('data-nqp-swap') === text && el.getAttribute('data-nqp-kind') === kind &&
        (el.getAttribute('data-nqp-old') || null) === (old || null)) return;
    if (!el.hasAttribute('data-nqp-swap')) {
      var cs = window.getComputedStyle(el);
      el.style.setProperty('--nqp-fs', cs.fontSize);
      el.style.setProperty('--nqp-lh', cs.lineHeight);
    }
    if (ta) el.style.setProperty('--nqp-ta', ta); else el.style.removeProperty('--nqp-ta');
    el.setAttribute('data-nqp-kind', kind);
    if (old) el.setAttribute('data-nqp-old', old); else el.removeAttribute('data-nqp-old');
    el.setAttribute('data-nqp-swap', text);
  }
  function unswap(el) {
    el.removeAttribute('data-nqp-swap');
    el.removeAttribute('data-nqp-kind');
    el.removeAttribute('data-nqp-old');
    el.style.removeProperty('--nqp-fs');
    el.style.removeProperty('--nqp-lh');
    el.style.removeProperty('--nqp-ta');
  }
  function syncSwaps(kind, want) {
    var cur = document.querySelectorAll('[data-nqp-swap][data-nqp-kind="' + kind + '"]');
    for (var i = 0; i < cur.length; i++) {
      var keep = false;
      for (var j = 0; j < want.length; j++) if (want[j].el === cur[i]) { keep = true; break; }
      if (!keep) unswap(cur[i]);
    }
    want.forEach(function (w) { if (w.text !== null) swap(w.el, w.text, kind, w.old, w.ta); });
  }
  function syncMasks(list) {
    var cur = document.querySelectorAll('[data-nqp-mask]');
    for (var i = 0; i < cur.length; i++) if (list.indexOf(cur[i]) === -1) cur[i].removeAttribute('data-nqp-mask');
    list.forEach(function (el) { if (!el.hasAttribute('data-nqp-mask')) el.setAttribute('data-nqp-mask', '1'); });
  }

  // أكبر غلاف بيضم السطر ده بس (العنوان + القيمة)
  function rowBox(labelEl, pEl, labels) {
    var best = null, cur = labelEl.parentElement;
    for (var d = 0; cur && cur !== document.body && d < 7; d++, cur = cur.parentElement) {
      if (cur.getBoundingClientRect().height > 130) break;
      var other = false;
      for (var i = 0; i < labels.length; i++) if (labels[i].el !== labelEl && cur.contains(labels[i].el)) { other = true; break; }
      if (other) break;
      if (cur.contains(pEl)) best = cur;
    }
    return best;
  }
  // رقم قديم فاضل ظاهر جنب القيمة الجديدة في نفس السطر؟ بنخبّيه
  function collectMasks(r, labels, masks) {
    var R = rowBox(r.label, r.p, labels);
    if (!R) return;
    var vals = [r.orig, r.val];
    r.els.forEach(function (e) { vals.push(parsePrice(e.el.textContent)); });
    var els = R.getElementsByTagName('*');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.children.length || inOwn(el) || r.label.contains(el) || r.p.contains(el)) continue;
      var inSwap = false;
      for (var k = 0; k < r.els.length; k++) if (r.els[k].el.contains(el)) { inSwap = true; break; }
      if (inSwap || !el.getClientRects().length) continue;
      var t = (el.textContent || '').trim();
      if (!/^[0-9٠-٩][0-9٠-٩,٬.٫]*$/.test(t)) continue;
      var v = parsePrice(t);
      if (v !== null && vals.indexOf(v) > -1) masks.push(el);
    }
  }
  // الشحن يتشطب ويبقى 0، والإجمالي ينزل بقيمة الشحن
  function planSwaps(rows, nums, active) {
    var want = [], masks = [];
    if (!(active && nums.eligible)) return { want: want, masks: masks };
    function addRow(r, forceVal) {
      r.els.forEach(function (e) {
        var raw = e.el.textContent, v = parsePrice(raw);
        if (v === null) return;
        var nv = forceVal === null ? v - nums.ship : forceVal;
        if (nv < 0) return;
        var txt = withNumber(raw, nv);
        if (txt === null) return;
        var both = e.kind === 'plain';
        want.push({ el: e.el, text: txt, old: both ? String(raw).replace(/\s+/g, ' ').trim() : null, ta: both ? sideOf(e.el) : null });
      });
      collectMasks(r, rows.labels, masks);
    }
    rows.ship.forEach(function (r) { addRow(r, 0); });
    rows.total.forEach(function (r) { addRow(r, null); });
    rows.compact.forEach(function (r) { addRow(r, null); });
    return { want: want, masks: masks };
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
      block.innerHTML = '<div class="nqp-ps">' + POLICY_SHORT + ' <button type="button" class="nqp-more" data-nqp-more>التفاصيل</button></div>' +
        '<div class="nqp-pd" hidden>' + POLICY.map(function (p) {
          return '<div class="nqp-pl"><b>' + p[0] + '</b> ' + p[1] + '</div>';
        }).join('') + '</div>';
    }
    fullRowAfter(host, block);
  }

  /* ---------- لوحة التحويل (بتتكرر في إتمام الطلب وتم الطلب) ---------- */
  var ICON_UP = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" ' +
    'stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg>';
  var ICON_DOWN = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" ' +
    'stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M6 9l6 6 6-6"/></svg>';
  function panelHTML(withNote) {
    return '<div class="nqp-panel" data-nqp-panel>' +
      '<div data-nqp-amtbox><div class="nqp-line">المبلغ المطلوب تحويله: <b data-nqp-amt></b> ' + CURRENCY + '</div>' +
      '<div class="nqp-amtn" data-nqp-amtn></div></div>' +
      '<div class="nqp-hint" data-nqp-hint hidden>افتح «ملخص طلبك» لعرض المبلغ المطلوب.</div>' +
      '<div class="nqp-num"><span class="nqp-numtxt">' + WALLET_NUMBER + '</span>' +
      '<button type="button" class="nqp-copy" data-nqp-copy>نسخ</button></div>' +
      '<div class="nqp-meta">اسم صاحب المحفظة: <b>' + WALLET_NAME + '</b></div>' +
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
  function fillPanel(root, nums, hintOk) {
    var box = root.querySelector('[data-nqp-amtbox]'), hint = root.querySelector('[data-nqp-hint]');
    if (nums.amount === null) { setHidden(box, true); setHidden(hint, !hintOk); return; }
    setHidden(box, false); setHidden(hint, true);
    setText(root.querySelector('[data-nqp-amt]'), fmt(nums.amount));
    setText(root.querySelector('[data-nqp-amtn]'),
      nums.eligible ? 'بعد الخصم، والشحن مجاني' : (nums.ship === 0 ? 'بعد الخصم' : 'شامل الشحن'));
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
        '<button type="button" class="nqp-opt" role="radio" data-nqp-opt="cod"><span class="nqp-dot"></span>' +
          '<span class="nqp-tx"><span class="nqp-t">الدفع عند الاستلام</span></span></button>' +
        '<button type="button" class="nqp-opt" role="radio" data-nqp-opt="wallet"><span class="nqp-dot"></span>' +
          '<span class="nqp-tx"><span class="nqp-t">فودافون كاش / إنستا باي</span><span class="nqp-sub" data-nqp-sub></span></span></button>' +
        panelHTML(true);
    }
    if (f.wrap.nextElementSibling !== block) f.wrap.insertAdjacentElement('afterend', block);
    return block;
  }
  function removePayBlock() {
    var olds = document.querySelectorAll('[data-nqp="pay"]');
    for (var i = 0; i < olds.length; i++) olds[i].parentNode.removeChild(olds[i]);
  }
  var lastRows = null, lastNums = null, lastInfo = '';
  function handleForm(snap, plan) {
    var f = fieldOf(snap, N_ADDR);
    if (!f) { removePayBlock(); return false; }
    var sc = collect();
    var rows = buildRows(sc, drawerRoot(snap));
    var nums = readNumbers(rows, { qty: sc.qty, gov: govText(snap) }, false);
    lastRows = rows; lastNums = nums;
    var block = ensurePayBlock(f);
    var opts = block.querySelectorAll('[data-nqp-opt]');
    for (var i = 0; i < opts.length; i++) {
      var on = opts[i].getAttribute('data-nqp-opt') === sel ? 'true' : 'false';
      if (opts[i].getAttribute('aria-checked') !== on) opts[i].setAttribute('aria-checked', on);
    }
    var sub = block.querySelector('[data-nqp-sub]');
    setText(sub, nums.eligible ? 'شحن مجاني ✓' : 'شحن مجاني للطلبات فوق ' + FREE_SHIP_MIN + ' ' + CURRENCY);
    var cls = nums.eligible ? 'nqp-sub nqp-ok' : 'nqp-sub';
    if (sub && sub.className !== cls) sub.className = cls;
    setHidden(block.querySelector('[data-nqp-panel]'), sel !== 'wallet');
    fillPanel(block, nums, true);
    var pl = planSwaps(rows, nums, sel === 'wallet');
    plan.want = plan.want.concat(pl.want); plan.masks = plan.masks.concat(pl.masks);
    return true;
  }

  // لما العميل يضغط إتمام الطلب: نكتب العلامة في العنوان ونحفظ بيانات الطلب
  function onOrderClick() {
    try {
      var snap = snapshot(), f = fieldOf(snap, N_ADDR);
      if (!f) return;
      if (sel === 'wallet') {
        syncTag(f.field, true);
        saveFlag({ w: 1, ts: Date.now(), name: formVal(snap, N_NAME), phone: formVal(snap, N_PHONE), amount: lastNums ? lastNums.amount : null });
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
  function handleThanks(snap, plan) {
    var th = find(snap, function (t) { return t.indexOf(N_THANKS) === 0; }, true);
    if (!th) { cleanThanks(); return false; }
    if (sel !== 'cod') setSel('cod');
    var tags = tagNodes(), flag = loadFlag();
    if (flag && !flag.url) { flag.url = location.href; saveFlag(flag); }
    var mineFlag = !!(flag && flag.url === location.href);
    // بنفتكر إن الصفحة دي طلب محفظة (لأن العلامة بتتشال من العرض بعد أول مرة)
    if (tags.length > 0 || mineFlag) walletSeen = location.href;
    if (walletSeen !== location.href) { cleanThanks(); return true; }

    tags.forEach(function (n) { n.nodeValue = stripTag(n.nodeValue); });

    var sc = collect();
    var rows = buildRows(sc, null), nums = readNumbers(rows, { qty: null, gov: '' }, true);
    lastRows = rows; lastNums = nums;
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
    var pl = planSwaps(rows, nums, true);
    plan.want = plan.want.concat(pl.want); plan.masks = plan.masks.concat(pl.masks);

    // بيانات التحويل: صندوق مقفول (للي لسه ما حولش)
    if (confirm) {
      var anchor = (please && please.el.parentElement === confirm.el.parentElement) ? please.el : confirm.el;
      var box = document.querySelector('[data-nqp="thanks"]');
      if (!box) {
        box = document.createElement('div');
        box.setAttribute('data-nqp', 'thanks');
        box.innerHTML = '<button type="button" class="nqp-acc" data-nqp-acc aria-expanded="false"><span>بيانات التحويل</span>' + ICON_DOWN + '</button>' +
          panelHTML(false).replace('data-nqp-panel>', 'data-nqp-panel hidden>');
      }
      if (anchor.nextElementSibling !== box) anchor.insertAdjacentElement('afterend', box);
      fillPanel(box, nums, false);
      var nm = mineFlag ? flag.name : '', ph = mineFlag ? flag.phone : '';
      if (!nm) nm = pageValue(snap, 'الاسم', function (v) { return v.length <= 60 && !/\d/.test(v); });
      if (!ph) ph = pageValue(snap, 'الهاتف', function (v) { return /^[0-9٠-٩+\s-]{8,}$/.test(v); });
      box._info = { name: nm, phone: ph, amount: nums.amount };
    }
    return true;
  }

  /* ---------- وضع الفحص ---------- */
  function renderDebug() {
    var d = document.querySelector('[data-nqp="debug"]');
    if (!d) { d = document.createElement('div'); d.setAttribute('data-nqp', 'debug'); document.body.appendChild(d); }
    var L = ['sel=' + sel + ' url=' + location.pathname];
    if (lastNums) L.push('total=' + lastNums.total + ' ship=' + lastNums.ship + '(' + lastNums.shipSrc + ') eligible=' + lastNums.eligible + ' amount=' + lastNums.amount);
    if (lastRows) {
      ['sub', 'ship', 'total', 'compact'].forEach(function (g) {
        lastRows[g].forEach(function (r) {
          L.push(g + ' [' + r.how + (r.shown ? '' : ',hidden') + '] orig=' + r.orig + ' val=' + r.val + ' els=' + r.els.map(function (e) { return e.kind + ':' + e.el.tagName.toLowerCase(); }).join('+'));
        });
      });
      var sr = lastRows.ship[0];
      if (sr) {
        var R = rowBox(sr.label, sr.p, lastRows.labels) || sr.p.parentElement;
        L.push('shipRow: ' + (R ? R.outerHTML.replace(/\s+/g, ' ').slice(0, 700) : ''));
      }
    }
    var txt = L.join('\n');
    if (d.textContent !== txt) d.textContent = txt;
  }

  /* ---------- التشغيل ---------- */
  var busy = false, hadStuff = false;
  function relevant() {
    var t = document.body.textContent || '';
    return t.indexOf(P_ADDR) > -1 || t.indexOf(P_THANKS) > -1 || t.indexOf(P_CART) > -1;
  }
  function cleanupAll() {
    removePayBlock();
    var o = document.querySelectorAll('[data-nqp="policy"],[data-nqp="debug"]');
    for (var i = 0; i < o.length; i++) o[i].parentNode.removeChild(o[i]);
    cleanThanks(); syncSwaps('price', []); syncMasks([]);
    hadStuff = false;
  }
  function tick() {
    if (busy || !document.body) return;
    busy = true;
    try {
      if (!relevant()) { if (hadStuff) cleanupAll(); busy = false; return; }
      hadStuff = true;
      ensureStyle();
      var snap = snapshot();
      ensurePolicy(snap);
      var plan = { want: [], masks: [] };
      var onForm = handleForm(snap, plan);
      if (!onForm) handleThanks(snap, plan); else cleanThanks();
      syncSwaps('price', plan.want);
      syncMasks(plan.masks);
      if (DBG) renderDebug();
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
    var more = t.closest('[data-nqp-more]');
    if (more) {
      e.preventDefault(); e.stopPropagation();
      var pd = more.closest('[data-nqp="policy"]').querySelector('.nqp-pd');
      var open = pd.hasAttribute('hidden');
      setHidden(pd, !open);
      more.textContent = open ? 'إخفاء' : 'التفاصيل';
      return;
    }
    var acc = t.closest('[data-nqp-acc]');
    if (acc) {
      e.preventDefault(); e.stopPropagation();
      var pn = acc.closest('[data-nqp="thanks"]').querySelector('[data-nqp-panel]');
      var o2 = pn.hasAttribute('hidden');
      setHidden(pn, !o2);
      acc.setAttribute('aria-expanded', o2 ? 'true' : 'false');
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
        var snap = snapshot();
        info = { name: formVal(snap, N_NAME), phone: formVal(snap, N_PHONE), amount: lastNums ? lastNums.amount : null };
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

