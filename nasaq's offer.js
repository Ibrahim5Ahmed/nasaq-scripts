
/* NASAQ - عرض اشتري 2 والثالثة مجانًا (v6.1)
   للعرض فقط ولا يغيّر الأسعار ولا الطلب الفعلي.
   للحذف: امسح السكربت ده بس (وامسح أي نسخة قديمة v3 / v4 / v5 لو لسه موجودة).
   للفحص: زوّد ?nqdebug=1 في آخر الرابط، هيظهر شريط صغير تحت بيوضح السكربت قرأ إيه. */
(function () {
  'use strict';
  if (window.__nasaqOfferV6) return;
  window.__nasaqOfferV6 = true;
  window.__nasaqOfferV5 = true;

  var DEBUG = false;
  var CURRENCY = 'ج.م';
  var FREE_EVERY = 3;
  var STATE_KEY = 'nasaq_offer_v6';
  var SHIP_KEY = 'nasaq_ship_v6';
  // لو سعر الشحن عندك ثابت (مثلًا 70) اكتبه هنا: [70] — بيساعد في صفحة الدفع وهي مقفولة. سيبه فاضي لو مش عارف.
  var SHIPPING_OPTIONS = [];
  var STATE_TTL = 6 * 60 * 60 * 1000;
  var FRAME_TXT = '🖼️ برواز مجاني';

  var SINGLES = ['A Good Day', 'Be Your Best', 'Focus on Goals', 'Believe in Yourself',
    'Power of Discipline', 'Stay Focused', 'Focus on What Matters', 'Good Things', 'Your Future', 'One more step', 'Abstract Archway',
    'Geometric Stone', 'Soft Arch', 'Earthy Arched', 'Botanical Sun', 'Minimalist Botanical', 'Minimalist Circle Print', 'Monochrome',
    'Monstera', 'Mono Arch', 'Half Circle', 'Organic Flow', 'Focus Path', 'Better Daily', 'Zen Pagoda'];
  var SETS = ['Teal Harmony', 'Zen Japan', 'Arches', 'Shapes & Lines', 'Golden Leaves',
    'Botanical Balance', 'Mindset & Discipline', 'Rise & Grind', 'Play Pause Stop',
    'Home & Family', 'Terra Harmony', 'Daily Growth', 'Blue Arts', 'Calm forms', 'Soft Geometry', 'Daily Reminders', 'Modern Arches', 'Earth Tones',
    'Balanced Shapes', 'Botanical Arches', 'Botanical Harmony', 'Arch Collection', 'Sage Botanicals'];
  var PRICES = {
    single: { '30*40': 375, '20*30': 325 },
    set: { '30*40': 750, '20*30': 650 }
  };

  /* ---------- أدوات عامة ---------- */
  function log() {
    if (DEBUG && window.console) console.log.apply(console, ['[NASAQ offer]'].concat([].slice.call(arguments)));
  }
  function digits(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
      .replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); })
      .replace(/٫/g, '.')
      .replace(/[٬،,]/g, '');
  }
  function norm(s) {
    return String(s == null ? '' : s).replace(/[\u200e\u200f\u202a-\u202e]/g, '')
      .replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function normAr(s) {
    return norm(s).replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/\s*[:：]\s*$/, '').trim();
  }
  function normList(a) { return a.map(normAr); }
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
  function fmt(n) { return Math.round(n).toLocaleString('en-US') + ' ' + CURRENCY; }
  function inNasaq(node) {
    var el = node && node.nodeType === 1 ? node : (node && node.parentElement);
    return !!(el && el.closest && el.closest('[data-nasaq-new],[data-nq-debug]'));
  }
  function isNew(n) { return !!(n && n.hasAttribute && n.hasAttribute('data-nasaq-new') && !n.hasAttribute('data-nq-frame')); }
  function ownText(el) {
    var s = '';
    for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3) s += n.nodeValue;
    return s;
  }
  function isInt(x) { return Math.abs(x - Math.round(x)) < 0.001; }
  function maxOf(a) { return Math.max.apply(null, a); }

  /* ---------- الكلمات اللي بندور عليها ---------- */
  var SUBTOTAL_LABELS = normList(['اجمالي المنتجات', 'مجموع المنتجات', 'المجموع الفرعي', 'اجمالي السلة']);
  var TOTAL_LABELS = normList(['الاجمالي', 'الاجمالي الكلي', 'الاجمالي النهائي', 'المجموع',
    'المجموع الكلي', 'اجمالي الطلب', 'اجمالي السعر']);
  var COMPACT_LABELS = normList(['ملخص طلبك']);
  var SHIP_LABELS = normList(['الشحن', 'مصاريف الشحن', 'سعر الشحن', 'تكلفة الشحن', 'التوصيل', 'مصاريف التوصيل']);
  var SUMMARY_MARKS = SUBTOTAL_LABELS.concat(COMPACT_LABELS, SHIP_LABELS,
    normList(['الاجمالي الكلي', 'الاجمالي النهائي', 'المجموع', 'المجموع الكلي', 'اجمالي الطلب']));
  var FORM_MARKS = normList(['اضف للسلة', 'اضغط هنا للشراء']);
  var FORM_PREFIX = normAr('يرجى ادخال معلوماتك');
  var ORDER_MARKS = normList(['حالة الطلب', 'حالة الدفع', 'تتبع الشحنة']);

  var KIND = {};
  SINGLES.forEach(function (n) { KIND[n.toLowerCase()] = 'single'; });
  SETS.forEach(function (n) { KIND[n.toLowerCase()] = 'set'; });
  var NAMES = Object.keys(KIND).sort(function (a, b) { return b.length - a.length; });

  var CUR_SRC = '(?:ج\\.?\\s?م\\.?|جنيه(?:\\s*مصري)?|egp|l\\.?e\\.?|e£|£)';
  var NUM_SRC = '\\d+(?:\\.\\d+)?';
  var PRICE_RE = new RegExp('^(?:' + NUM_SRC + '\\s*' + CUR_SRC + '|' + CUR_SRC + '\\s*' + NUM_SRC + ')$', 'i');
  function isPriceText(t) { return !!t && t.length <= 30 && PRICE_RE.test(digits(t).trim()); }
  function parsePrice(text) {
    var m = digits(text).match(/\d+(?:\.\d+)?/);
    return m ? parseFloat(m[0]) : null;
  }
  function groupOf(a) {
    if (COMPACT_LABELS.indexOf(a) > -1) return 'compact';
    if (SHIP_LABELS.indexOf(a) > -1) return 'ship';
    if (SUBTOTAL_LABELS.indexOf(a) > -1) return 'sub';
    if (TOTAL_LABELS.indexOf(a) > -1) return 'total';
    return null;
  }

  var timer = null;
  var badgeEl = null;
  var lastRun = 0;
  var RUN = 0;

  /* ---------- مسح الصفحة (مرة واحدة، على الأماكن اللي فيها نص قصير بس) ---------- */
  function matchName(text) {
    var t = norm(text);
    if (t.length < 6 || t.length > 80) return null;
    for (var i = 0; i < NAMES.length; i++) {
      var n = NAMES[i];
      if (t === n) return n;
      if (t.indexOf(n) === 0 && /^[\s\-–|(·,:×x]/.test(t.charAt(n.length))) return n;
    }
    return null;
  }
  function countLeaves(node, leaves) {
    var c = 0;
    for (var i = 0; i < leaves.length; i++) if (node.contains(leaves[i].el)) c++;
    return c;
  }
  function inAny(list, node) {
    for (var i = 0; i < list.length; i++) if (node.contains(list[i])) return true;
    return false;
  }

  var SKIP_TAG = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|OPTION|TITLE)$/;

  // الأب ده فيه سطر سلة حقيقي (اسم منتج + عدد + إجمالي السطر)؟
  function hasCartRows(root, out) {
    var tmp = { leaves: out.leaves.filter(function (l) { return root.contains(l.el); }),
      formMarks: out.formMarks, sumMarks: out.sumMarks, product: true };
    for (var i = 0; i < tmp.leaves.length; i++) {
      var r = rowFor(tmp.leaves[i], tmp);
      if (r && lineTotalOf(r) !== null) return true;
    }
    return false;
  }

  function scan() {
    var out = { leaves: [], sumMarks: [], formMarks: [], labels: [], prices: [], addToCart: false,
      order: false, qty: null, qtyEl: null, qtys: [], root: null };
    var stamp = ++RUN, list = [];
    function add(e) {
      if (e && e !== document.body && e !== document.documentElement && e.__nq !== stamp) { e.__nq = stamp; list.push(e); }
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
      if (!p || SKIP_TAG.test(p.tagName) || inNasaq(p)) continue;
      add(p);
      add(p.parentElement);
    }

    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      var nc = el.children.length;
      var leaf = nc === 0;
      var own = leaf ? el.textContent : ownText(el);
      if (own && /[a-z]/i.test(own)) {
        var nm = matchName(own);
        if (nm && visible(el)) out.leaves.push({ el: el, name: nm });
      }
      if (nc > 6) continue;
      var tc = el.textContent;
      if (!tc || tc.length > 40) continue;
      var a = normAr(tc);
      if (!a) continue;
      if (leaf) {
        if (SUMMARY_MARKS.indexOf(a) > -1) out.sumMarks.push(el);
        if (FORM_MARKS.indexOf(a) > -1 || a.indexOf(FORM_PREFIX) === 0) out.formMarks.push(el);
        if (a === 'اضف للسلة') out.addToCart = true;
        if (ORDER_MARKS.indexOf(a) > -1 && shown(el)) out.order = true;
      }
      if (out.qty === null && tc.length <= 30) {
        var m = digits(tc).trim().match(/^عدد القطع\s*:?\s*(\d+)$/);
        if (m) { out.qty = parseInt(m[1], 10); out.qtyEl = el; out.qtys.push({ n: out.qty, el: el }); }
      } else if (tc.length <= 30) {
        var m2 = digits(tc).trim().match(/^عدد القطع\s*:?\s*(\d+)$/);
        if (m2) out.qtys.push({ n: parseInt(m2[1], 10), el: el });
      }
      var g = groupOf(a);
      var isLabel = g !== null;
      var isPrice = !isLabel && isPriceText(tc);
      if (!isLabel && !isPrice) continue;
      var childMatch = false;
      for (var c = 0; c < nc; c++) {
        var ct = el.children[c].textContent;
        if (isPriceText(ct) || groupOf(normAr(ct)) !== null) { childMatch = true; break; }
      }
      if (childMatch) continue;
      if (isLabel) out.labels.push({ el: el, group: g, label: a }); else out.prices.push(el);
    }

    // حدود السلة الحقيقية: أقرب أب بيضم "اجمالي المنتجات" وسطور المنتجات.
    // كده اسم المنتج اللي في صفحة المنتج نفسها (اللي ورا السلة) ما بيتحسبش سطر سلة.
    var rootFirst = null, rootClean = null, rootRows = null;
    if (out.leaves.length) {
      for (var q = 0; q < out.labels.length && !rootRows; q++) {
        if (out.labels[q].group !== 'sub' || !shown(out.labels[q].el)) continue;
        var cur = out.labels[q].el.parentElement;
        for (var d = 0; cur && cur !== document.body && d < 12; d++, cur = cur.parentElement) {
          if (countLeaves(cur, out.leaves) >= 1) {
            if (!rootFirst) rootFirst = cur;
            if (!rootClean && !inAny(out.formMarks, cur)) rootClean = cur;
            // لو في أكتر من "اجمالي المنتجات" في الصفحة (مثلًا ملخص فورم المنتج + السلة): ناخد اللي حواليه سطور سلة حقيقية
            if (hasCartRows(cur, out)) rootRows = cur;
            break;
          }
        }
      }
    }
    out.root = rootRows || rootClean || rootFirst;
    if (out.root) {
      out.leaves = out.leaves.filter(function (l) { return out.root.contains(l.el); });
      // "عدد القطع" بتاع السلة نفسها (مش بتاع فورم صفحة المنتج)
      for (var z = 0; z < out.qtys.length; z++) {
        if (out.root.contains(out.qtys[z].el)) { out.qty = out.qtys[z].n; out.qtyEl = out.qtys[z].el; break; }
      }
    }
    var cartUrl = /checkout|cart|basket|order|thank/i.test(location.pathname + location.hash);
    out.product = out.addToCart && !cartUrl && !out.root;
    return out;
  }

  /* ---------- قراءة سطر المنتج ---------- */
  var BAD_INPUT = /^(checkbox|radio|hidden|submit|button|file|search|email|password|image|reset)$/i;
  var SIZE_ANY = /(20|30|40)\s*[*x×✕]\s*(20|30|40)/i;
  var QTY_TXT = /^(?:[×x]\s*(\d{1,2})|(\d{1,2})\s*[×x]|الكمي[ةه]\s*:?\s*(\d{1,2}))$/i;

  function isStepper(el) {
    var p = el.parentElement;
    for (var i = 0; p && i < 2; i++, p = p.parentElement) {
      if (p.querySelectorAll('button,[role="button"],svg').length >= 2) return true;
    }
    return false;
  }
  function isSizePart(el, t) {
    if (t !== '20' && t !== '30' && t !== '40') return false;
    var p = el.parentElement;
    for (var i = 0; p && i < 2; i++, p = p.parentElement) {
      if (SIZE_ANY.test(digits(p.textContent))) return true;
    }
    return false;
  }
  function qtyInfo(row) {
    var cands = [];
    var inputs = row.querySelectorAll('input,select');
    for (var i = 0; i < inputs.length; i++) {
      var inp = inputs[i];
      if (BAD_INPUT.test(inp.type || '') || !visible(inp)) continue;
      var v = parseInt(digits(inp.value), 10);
      if (v > 0 && v < 100) cands.push({ n: v, el: inp });
    }
    var els = row.querySelectorAll('span,div,p,b,strong,button,label,bdi,i,small');
    for (var j = 0; j < els.length; j++) {
      var e = els[j];
      if (e.children.length || !visible(e) || inNasaq(e)) continue;
      var t = digits(e.textContent).trim();
      if (/^\d{1,2}$/.test(t)) {
        if (parseInt(t, 10) > 0 && !isSizePart(e, t)) cands.push({ n: parseInt(t, 10), el: e });
      } else {
        var m = t.match(QTY_TXT);
        if (m) {
          var q = parseInt(m[1] || m[2] || m[3], 10);
          if (q > 0) cands.push({ n: q, el: e });
        }
      }
    }
    for (var k = 0; k < cands.length; k++) if (isStepper(cands[k].el)) return { n: cands[k].n, strong: true };
    return cands.length ? { n: cands[0].n, strong: false } : null;
  }
  function qtyOf(row) { var q = qtyInfo(row); return q ? q.n : null; }

  function sizeOf(row) {
    var re = /(?:^|[^\d])(20|30|40)\s*[*x×✕]\s*(20|30|40)(?!\d)/gi;
    var t = digits(row.textContent), m;
    while ((m = re.exec(t))) {
      var k = m[1] + '*' + m[2];
      if (k === '30*40' || k === '20*30') return k;
      if (k === '40*30') return '30*40';
      if (k === '30*20') return '20*30';
      re.lastIndex = m.index + 1;
    }
    return null;
  }
  function lineTotalOf(row) {
    var m = digits(row.textContent).match(/ال[اإأ]جمالي\s*:?\s*(?:ج\.?\s?م\.?\s*)?(\d+(?:\.\d+)?)/);
    return m ? parseFloat(m[1]) : null;
  }
  function rowPrices(row) {
    var out = [];
    var els = row.querySelectorAll('*');
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (e.children.length > 2 || inNasaq(e)) continue;
      var t = e.textContent;
      if (!isPriceText(t)) continue;
      var dup = false;
      for (var c = 0; c < e.children.length; c++) if (isPriceText(e.children[c].textContent)) dup = true;
      if (dup || !visible(e)) continue;
      try {
        var td = window.getComputedStyle(e).textDecorationLine || '';
        if (td.indexOf('line-through') > -1) continue;
      } catch (err) { /* ignore */ }
      var v = parsePrice(t);
      if (v !== null) out.push(v);
    }
    return out;
  }

  function unitOf(kind, size) { return (PRICES[kind] && size && PRICES[kind][size]) || null; }
  function catalogUnits(kind) {
    var o = PRICES[kind] || {};
    return Object.keys(o).map(function (k) { return o[k]; });
  }

  function readRow(row, name) {
    var kind = KIND[name];
    var size = sizeOf(row);
    var unit = unitOf(kind, size);
    var qi = qtyInfo(row);
    var qty = qi ? qi.n : null;
    var strong = !!(qi && qi.strong);
    var line = lineTotalOf(row);
    var how = 'label';
    if (line === null) {
      how = 'prices';
      var ps = rowPrices(row);
      var i;
      if (!unit && ps.length) {
        var us = catalogUnits(kind);
        for (i = 0; i < us.length && !unit; i++) {
          if (ps.indexOf(us[i]) > -1 || (qty !== null && ps.indexOf(us[i] * qty) > -1)) unit = us[i];
        }
      }
      if (qty === null && unit && ps.length) {
        var q0 = maxOf(ps) / unit;
        if (isInt(q0) && q0 >= 1 && q0 < 100) qty = Math.round(q0);
      }
      if (qty !== null) {
        if (unit && (!ps.length || ps.indexOf(unit * qty) > -1 || ps.indexOf(unit) > -1)) { line = unit * qty; if (!ps.length) how = 'catalog'; }
        else if (ps.length >= 2) line = maxOf(ps);
        else if (ps.length === 1 && qty === 1) line = ps[0];
      }
    }
    if (qty === null && line !== null && unit) {
      var q = line / unit;
      if (isInt(q) && q >= 1 && q < 100) qty = Math.round(q);
    }
    if (!qty || line === null || !(line > 0)) return null;
    var price = line / qty;
    if (!strong && unit && Math.abs(price - unit) > 0.5) {
      var q2 = line / unit;
      if (isInt(q2) && q2 >= 1 && q2 < 100) { qty = Math.round(q2); price = unit; }
    }
    return { name: name, kind: kind, qty: qty, size: size, price: price, line: line, how: how };
  }

  function rowFor(leaf, ctx) {
    var cur = leaf.el.parentElement, partial = null;
    for (var depth = 0; cur && cur !== document.body && depth < 8; depth++) {
      if (countLeaves(cur, ctx.leaves) > 1) break;
      var hasForm = inAny(ctx.formMarks, cur);
      var polluted = hasForm || inAny(ctx.sumMarks, cur);
      var line = polluted ? null : lineTotalOf(cur);
      var q = qtyOf(cur);
      if (line !== null && q !== null) return hasForm ? null : cur;
      if (!partial && (line !== null || (q !== null && !ctx.product))) partial = cur;
      if (polluted) break;
      cur = cur.parentElement;
    }
    return ctx.product && partial && lineTotalOf(partial) === null ? null : partial;
  }

  /* ---------- حساب العرض ---------- */
  function offerOf(su) {
    var u = su.slice().sort(function (a, b) { return a - b; });
    var free = Math.floor(u.length / FREE_EVERY);
    var d = 0;
    for (var k = 0; k < free; k++) d += u[k];
    return { singles: u.length, free: free, discount: d };
  }
  // توفير البرواز المجاني: نص سعر الـ set (375 للمقاس 30*40 / 325 للمقاس 20*30)
  function setSaveOf(comp) {
    var save = 0, count = 0;
    for (var k in comp) {
      if (k.indexOf('set|') === 0 && PRICES.set[k.slice(4)]) {
        save += comp[k] * (PRICES.set[k.slice(4)] / 2);
        count += comp[k];
      }
    }
    return { save: save, count: count };
  }

  function compute(ctx) {
    var items = [], seen = [], frames = [], complete = true;
    ctx.leaves.forEach(function (l) {
      var row = rowFor(l, ctx);
      if (!row || seen.indexOf(row) > -1) return;
      seen.push(row);
      if (KIND[l.name] === 'set') frames.push(row);
      var it = readRow(row, l.name);
      if (!it) { complete = false; log('سطر مش مفهوم:', l.name); return; }
      items.push(it);
    });
    if (!seen.length) return null;
    var totalQty = 0, subtotal = 0, su = [], comp = {};
    items.forEach(function (it) {
      totalQty += it.qty;
      subtotal += it.qty * it.price;
      if (it.kind === 'single') for (var i = 0; i < it.qty; i++) su.push(it.price);
      var sz = it.size;
      if (!sz || unitOf(it.kind, sz) !== it.price) {
        sz = null;
        var ks = Object.keys(PRICES[it.kind]);
        for (var j = 0; j < ks.length; j++) if (PRICES[it.kind][ks[j]] === it.price) sz = ks[j];
      }
      if (sz) { var key = it.kind + '|' + sz; comp[key] = (comp[key] || 0) + it.qty; }
    });
    log('الأصناف اللي اتقرت:', items);
    return { items: items, rows: seen, frames: frames, complete: complete, totalQty: totalQty, subtotal: subtotal, su: su, comp: comp };
  }

  /* لما الصفحة ما بتعرضش المنتجات: نعرف التركيبة من عدد القطع + إجمالي المنتجات */
  var TYPES = [];
  ['single', 'set'].forEach(function (k) {
    Object.keys(PRICES[k]).forEach(function (sz) { TYPES.push({ key: k + '|' + sz, kind: k, price: PRICES[k][sz] }); });
  });
  // Slist: قيم الإجمالي المحتملة (قيمة واحدة لو معروفة، أو أكتر لو الشحن مش معروف)
  function infer(n, Slist, prev) {
    if (!n || n < 1 || n > 24) return null;
    var raw = [];
    Slist.forEach(function (S) {
      if (!(S > 0)) return;
      (function rec(i, left, sum, counts) {
        var t = TYPES[i];
        if (i === TYPES.length - 1) {
          if (sum + left * t.price === S) raw.push({ c: counts.concat([left]), S: S });
          return;
        }
        for (var c = 0; c <= left; c++) rec(i + 1, left - c, sum + c * t.price, counts.concat([c]));
      })(0, n, 0, []);
    });
    if (!raw.length) return null;
    var cands = raw.map(function (x) {
      var su = [], comp = {}, dist = 0;
      x.c.forEach(function (cnt, i) {
        if (!cnt) return;
        comp[TYPES[i].key] = cnt;
        if (TYPES[i].kind === 'single') for (var j = 0; j < cnt; j++) su.push(TYPES[i].price);
      });
      if (prev) TYPES.forEach(function (t, i) { dist += Math.abs((x.c[i] || 0) - (prev[t.key] || 0)); });
      return { su: su, comp: comp, dist: dist, S: x.S, o: offerOf(su), ss: setSaveOf(comp).save };
    });
    cands.sort(function (a, b) { return a.dist - b.dist; });
    var best = cands[0];
    var ambiguous = cands.some(function (x) {
      return x.dist === best.dist && (x.o.discount !== best.o.discount || x.o.singles !== best.o.singles || x.ss !== best.ss);
    });
    if (ambiguous) return null;
    return { totalQty: n, subtotal: best.S, su: best.su, comp: best.comp };
  }
  // لو الشحن مش معروف: كل القيم الممكنة (الإجمالي كله مضاعفات 25)
  function shipRange(T) {
    var out = [];
    for (var s = ((T % 25) + 25) % 25; s <= 200; s += 25) if (T - s > 0) out.push(T - s);
    return out;
  }

  /* ---------- حفظ آخر حالة للسلة ---------- */
  function saveState(o) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({
        qty: o.totalQty, lines: o.items ? o.items.length : null, subtotal: o.subtotal, su: o.su, comp: o.comp || {}, ts: Date.now()
      }));
    } catch (e) { /* ignore */ }
  }
  function loadState() {
    try {
      var s = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
      if (s && Date.now() - s.ts < STATE_TTL && s.su) return s;
    } catch (e) { /* ignore */ }
    return null;
  }
  function saveShip(v) {
    try { localStorage.setItem(SHIP_KEY, JSON.stringify({ v: v, ts: Date.now() })); } catch (e) { /* ignore */ }
  }
  function loadShip() {
    try {
      var s = JSON.parse(localStorage.getItem(SHIP_KEY) || 'null');
      if (s && typeof s.v === 'number' && Date.now() - s.ts < 14 * 24 * 3600 * 1000) return s.v;
    } catch (e) { /* ignore */ }
    return null;
  }
  function clearState() {
    try { localStorage.removeItem(STATE_KEY); } catch (e) { /* ignore */ }
  }

  /* ---------- أرقام الإجمالي في الصفحة ---------- */
  function inRows(el, rows) {
    for (var i = 0; i < rows.length; i++) if (rows[i].contains(el)) return true;
    return false;
  }
  // عنصر في منطقة فورم صفحة المنتج (قريب من زراير الفورم ومش في السلة)؟
  function inFormZone(el, ctx) {
    if (!ctx.root || !ctx.formMarks.length) return false;
    var cur = el.parentElement;
    for (; cur && cur !== document.body; cur = cur.parentElement) {
      if (cur.contains(ctx.root)) return false;
      if (inAny(ctx.formMarks, cur)) return true;
    }
    return false;
  }
  function findTargets(ctx, rows) {
    function ok(el) {
      if (inRows(el, rows)) return false;
      // السعر الأصلي اللي إحنا مخبيينه: نعتبره ظاهر لو أبوه ظاهر
      if (el.hasAttribute('data-nasaq-old')) return !!el.parentElement && shown(el.parentElement);
      return shown(el);
    }
    var labels = ctx.labels.filter(function (l) { return ok(l.el); });
    var prices = ctx.prices.filter(function (p) { return ok(p); });
    var targets = [];
    labels.forEach(function (lb) {
      var cur = lb.el.parentElement;
      for (var d = 0; cur && cur !== document.body && d < 5; d++) {
        var inside = prices.filter(function (p) { return cur.contains(p); });
        if (inside.length === 1) {
          var dup = targets.some(function (t) { return t.p === inside[0]; });
          if (!dup) targets.push({ p: inside[0], label: lb.label, group: lb.group, form: inFormZone(lb.el, ctx) });
          break;
        }
        if (inside.length > 1) break;
        cur = cur.parentElement;
      }
    });
    return targets;
  }
  function readTotals(tg) {
    var r = { sub: null, tot: null, ship: null, cmp: null };
    // الأول أرقام السلة، وبعدين (لو ناقص حاجة) أرقام فورم صفحة المنتج
    [false, true].forEach(function (formPass) {
      tg.forEach(function (t) {
        if (!!t.form !== formPass) return;
        var v = parsePrice(t.p.textContent);
        if (v === null) return;
        if (t.group === 'sub' && r.sub === null) r.sub = v;
        else if (t.group === 'total' && r.tot === null) r.tot = v;
        else if (t.group === 'ship' && r.ship === null) r.ship = v;
        else if (t.group === 'compact' && r.cmp === null) r.cmp = v;
      });
    });
    return r;
  }

  /* ---------- العرض على الشاشة ---------- */
  // عنصر بعرض السطر كله: لو الأب flex أفقي بنلفّه، ولو عمودي ما بنلمسش الارتفاع أبدًا
  function fullWidth(el, parent) {
    var cs = parent ? window.getComputedStyle(parent) : null;
    var flex = !!(cs && cs.display.indexOf('flex') > -1);
    if (flex && cs.flexDirection.indexOf('column') === -1) {
      if (parent.style.flexWrap !== 'wrap') parent.style.flexWrap = 'wrap';
      if (el.style.flex !== '0 0 100%') el.style.flex = '0 0 100%';
    } else if (el.style.flex !== '0 0 auto') {
      el.style.flex = '0 0 auto';
    }
  }
  function restore(p) {
    p.style.display = p.__nqDisp || '';
    p.__nqDisp = null;
    p.removeAttribute('data-nasaq-old');
    var n = p.nextElementSibling;
    if (isNew(n) && !n.hasAttribute('data-nq-clone') && n !== badgeEl && n.parentNode) n.parentNode.removeChild(n);
    var c = p.previousElementSibling;
    if (c && c.hasAttribute('data-nq-clone') && c.parentNode) c.parentNode.removeChild(c);
  }
  function cleanup(keep) {
    var olds = document.querySelectorAll('[data-nasaq-old]');
    for (var i = 0; i < olds.length; i++) {
      if (!keep || keep.indexOf(olds[i]) === -1) restore(olds[i]);
    }
  }
  function removeBadge() {
    if (badgeEl && badgeEl.parentNode) badgeEl.parentNode.removeChild(badgeEl);
    badgeEl = null;
  }
  function sweep() {
    var nodes = document.querySelectorAll('[data-nasaq-new]');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n === badgeEl || n.hasAttribute('data-nq-frame')) continue;
      if (n.hasAttribute('data-nq-clone')) {
        var nx = n.nextElementSibling;
        if ((!nx || !nx.hasAttribute('data-nasaq-old')) && n.parentNode) n.parentNode.removeChild(n);
        continue;
      }
      var prev = n.previousElementSibling;
      if (!prev || !prev.hasAttribute('data-nasaq-old')) {
        if (n.parentNode) n.parentNode.removeChild(n);
      }
    }
  }
  function clearAll() { cleanup(null); removeBadge(); sweep(); }

  function progressMsg(singles) {
    var r = singles % FREE_EVERY;
    if (r === 1) return 'اطلب لوحة كمان وخد التالتة هدية';
    if (r === 2) return 'ليك لوحة مجانية! أضف لوحة تالتة';
    return '';
  }
  function sideOf(p) {
    try {
      var a = p.getBoundingClientRect();
      var b = p.parentElement.getBoundingClientRect();
      if (!b.width) return 'left';
      return (a.left + a.width / 2) < (b.left + b.width / 2) ? 'left' : 'right';
    } catch (e) { return 'left'; }
  }
  function wideAncestor(p) {
    var vw = document.documentElement.clientWidth || window.innerWidth;
    var cur = p.parentElement;
    for (var d = 0; cur && cur !== document.body && d < 8; d++) {
      if (cur.getBoundingClientRect().width >= vw * 0.6) return cur;
      cur = cur.parentElement;
    }
    return p.parentElement;
  }

  // التوفير الكلي = الفرق بين السعر القديم المشطوب والسعر الجديد (سنجل + برواز الـ set)
  function applyTarget(t, info) {
    var p = t.p;
    var compact = t.group === 'compact';
    var oldVal = parsePrice(p.textContent);
    if (oldVal === null) return null;
    if (info.check && (oldVal < info.subtotal - 0.5 || oldVal - info.subtotal > 1500)) return null;
    var has = (info.discount + info.setSave) > 0 && oldVal > info.discount;
    var msg = progressMsg(info.singles);
    if (compact ? !has : (!has && !msg)) return null;
    if (has) {
      // نسخة مني من السعر (بنفس الشكل) تتشطب وتعرض السعر القديم + قيمة البرواز، والأصلي بيتخبّى
      var cl = p.previousElementSibling;
      if (!(cl && cl.hasAttribute('data-nq-clone'))) {
        cl = p.cloneNode(false);
        cl.removeAttribute('id');
        cl.removeAttribute('data-nasaq-old');
        cl.setAttribute('data-nasaq-new', '1');
        cl.setAttribute('data-nq-clone', '1');
        cl.style.display = p.style.display === 'none' ? (p.__nqDisp || '') : p.style.display;
        cl.style.textDecoration = 'line-through';
        cl.style.opacity = '0.55';
        p.insertAdjacentElement('beforebegin', cl);
      }
      var oldShow = fmt(oldVal + info.setSave);
      if (cl._sig !== oldShow) { cl.textContent = oldShow; cl._sig = oldShow; }
      if (!p.hasAttribute('data-nasaq-old')) {
        p.__nqDisp = p.style.display;
        p.setAttribute('data-nasaq-old', '1');
      }
      if (p.style.display !== 'none') p.style.display = 'none';
      var el = p.nextElementSibling;
      if (!isNew(el) || el === badgeEl || el.hasAttribute('data-nq-clone')) {
        el = document.createElement('div');
        el.setAttribute('data-nasaq-new', '1');
        el.style.cssText = 'display:block;box-sizing:border-box;margin-top:2px;' +
          'white-space:nowrap;font-weight:700;font-size:17px;line-height:1.25;color:#15803d;';
        p.insertAdjacentElement('afterend', el);
      }
      fullWidth(el, p.parentElement);
      var sd = sideOf(cl);
      if (el.style.textAlign !== sd) el.style.textAlign = sd;
      var val = fmt(oldVal - info.discount);
      if (el._sig !== val) { el.textContent = val; el._sig = val; }
    }
    return { p: p, has: has, compact: compact };
  }

  // رسالة واحدة صغيرة بس في الصفحة، فيها مجموع التوفير (سنجل + برواز الـ set)
  function placeBadge(last, info) {
    var msg = progressMsg(info.singles);
    var total = info.discount + info.setSave;
    if (!last || (total <= 0 && !msg)) { removeBadge(); return; }
    var html = '';
    if (total > 0) {
      html += '<div style="padding:3px 8px;border-radius:8px;background:#e8f7ee;color:#14532d;' +
        'font-weight:700;font-size:12px;line-height:1.4;text-align:center;">🎁 اشتري 2 والثالثة مجانًا · وفّرت ' +
        fmt(total) + '</div>';
    }
    if (msg) {
      html += '<div style="' + (total > 0 ? 'margin-top:4px;' : '') + 'padding:2px 8px;border-radius:8px;background:#fff3d6;' +
        'border:1px solid #f59e0b;color:#7c2d12;font-weight:700;font-size:11px;line-height:1.4;' +
        'text-align:center;">🎁 ' + msg + '</div>';
    }
    var anchor = wideAncestor(last.p);
    if (!anchor || !anchor.parentElement) { removeBadge(); return; }
    if (!badgeEl || !badgeEl.isConnected) {
      badgeEl = document.createElement('div');
      badgeEl.setAttribute('data-nasaq-new', '1');
      badgeEl.style.cssText = 'display:block;width:100%;box-sizing:border-box;margin:4px 0;';
    }
    if (badgeEl.previousElementSibling !== anchor) anchor.insertAdjacentElement('afterend', badgeEl);
    fullWidth(badgeEl, anchor.parentElement);
    if (badgeEl._sig !== html) { badgeEl.innerHTML = html; badgeEl._sig = html; }
  }

  // صورة السطر: لو الصورة برّه أصغر عنصر للسطر بنطلع أب أو اتنين (من غير ما نضم منتج تاني)
  function imgFor(row, ctx) {
    var cur = row;
    for (var d = 0; cur && cur !== document.body && d < 4; d++) {
      var imgs = cur.querySelectorAll('img'), img = null, best = 0;
      for (var i = 0; i < imgs.length; i++) {
        var area = imgs[i].offsetWidth * imgs[i].offsetHeight;
        if (area > best) { best = area; img = imgs[i]; }
      }
      if (img && best >= 400) return img;
      var par = cur.parentElement;
      if (!par || par === document.body || countLeaves(par, ctx.leaves) > 1 ||
        inAny(ctx.sumMarks, par) || inAny(ctx.formMarks, par)) break;
      cur = par;
    }
    return null;
  }

  /* علامة "برواز مجاني" على صورة أي set في السلة (كل سطر لوحده) */
  function applyFrames(rows, ctx) {
    var keep = [];
    rows.forEach(function (row) {
      var img = imgFor(row, ctx);
      if (!img) return;
      var el = img.nextElementSibling;
      if (!el || !el.hasAttribute('data-nq-frame')) {
        el = document.createElement('div');
        el.setAttribute('data-nasaq-new', '1');
        el.setAttribute('data-nq-frame', '1');
        el.textContent = FRAME_TXT;
        el.style.cssText = 'position:absolute;z-index:2;pointer-events:none;white-space:nowrap;font-size:10px;' +
          'font-weight:700;line-height:1;padding:3px 6px;border-radius:6px;background:#15803d;color:#fff;' +
          'transform:translate(-50%,-100%);';
        img.insertAdjacentElement('afterend', el);
      }
      var left = Math.round(img.offsetLeft + img.offsetWidth / 2);
      var top = Math.round(img.offsetTop + img.offsetHeight - 4);
      var sig = left + ',' + top;
      if (el._sig !== sig) { el.style.left = left + 'px'; el.style.top = top + 'px'; el._sig = sig; }
      keep.push(el);
    });
    var all = document.querySelectorAll('[data-nq-frame]');
    for (var j = 0; j < all.length; j++) {
      if (keep.indexOf(all[j]) === -1 && all[j].parentNode) all[j].parentNode.removeChild(all[j]);
    }
  }

  function apply(info, tg) {
    if (!info || (info.singles < 1 && !(info.setSave > 0))) { clearAll(); return; }
    log('أماكن الإجمالي:', tg.map(function (t) { return t.group + '=' + t.p.textContent.trim(); }), info);
    var kept = [];
    var last = null;
    tg.forEach(function (t) {
      if (t.group === 'ship') return;
      if (t.form) {
        var fv = parsePrice(t.p.textContent);
        if (fv === null || (t.group === 'sub' ? Math.abs(fv - info.subtotal) >= 1 :
          (fv < info.subtotal - 0.5 || fv - info.subtotal > 250))) return;
      }
      var r = applyTarget(t, info);
      if (!r) return;
      if (r.has) kept.push(r.p);
      if (!r.compact) last = r;
    });
    cleanup(kept);
    placeBadge(last, info);
    sweep();
  }

  /* ---------- وضع الفحص ---------- */
  var DBG = /[?&]nqdebug=1/.test(location.search);
  var dbgEl = null;
  function dbg(src, ctx, res, info, n, S, T) {
    var txt = 'src=' + src + ' root=' + (ctx.root ? 'yes' : 'no') + ' n=' + n + ' S=' + S + ' T=' + T +
      (res ? ' rows=[' + res.items.map(function (i) { return i.name + 'x' + i.qty + '@' + i.price + '(' + i.how + ')'; }).join(', ') + ']' +
        (res.complete ? '' : ' INCOMPLETE') : ' rows=none') +
      (info ? ' singles=' + info.singles + ' free=' + info.free + ' disc=' + info.discount + ' setSave=' + info.setSave : ' no-info');
    window.__nqOffer = txt;
    if (!DBG) return;
    if (!dbgEl || !dbgEl.isConnected) {
      dbgEl = document.createElement('div');
      dbgEl.setAttribute('data-nq-debug', '1');
      dbgEl.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:rgba(0,0,0,.8);color:#0f0;' +
        'font:11px monospace;padding:4px 6px;direction:ltr;pointer-events:none;';
      document.body.appendChild(dbgEl);
    }
    if (dbgEl.textContent !== txt) dbgEl.textContent = txt;
  }

  /* ---------- التشغيل ---------- */
  function mkInfo(su, subtotal, check, comp) {
    var o = offerOf(su);
    var ss = setSaveOf(comp || {});
    return { discount: o.discount, free: o.free, singles: o.singles, setSave: ss.save, setCount: ss.count,
      subtotal: subtotal || 0, check: !!check };
  }

  function run() {
    lastRun = Date.now();
    try {
      if (!document.body || document.hidden) return;
      var ctx = scan();
      if (ctx.order) { clearState(); clearAll(); applyFrames([], ctx); dbg('order-page', ctx, null, null, null, null, null); return; }
      var res = compute(ctx);
      var tg = findTargets(ctx, res ? res.rows : []);
      var n = ctx.qty;
      // "عدد القطع" لازم يكون جوه السلة نفسها، مش عداد تاني في الصفحة
      if (ctx.root && ctx.qtyEl && !ctx.root.contains(ctx.qtyEl)) n = null;
      var tv = readTotals(tg);
      var S = tv.sub !== null ? tv.sub : ((tv.tot !== null && tv.ship !== null && tv.tot >= tv.ship) ? tv.tot - tv.ship : null);
      var T = tv.tot !== null ? tv.tot : tv.cmp;
      // نتعلّم سعر الشحن كل ما يظهر في الصفحة (بيفيد لما صفحة الدفع تبقى مقفولة)
      var shipSeen = tv.ship !== null ? tv.ship : ((tv.sub !== null && T !== null && T >= tv.sub) ? T - tv.sub : null);
      if (shipSeen !== null && shipSeen <= 500) saveShip(shipSeen);
      var info = null, src = 'none';

      var rowsOk = !!(res && res.complete && res.items.length &&
        (S !== null ? Math.abs(S - res.subtotal) < 1 : (n === null || n === res.totalQty)));
      if (rowsOk) {
        info = mkInfo(res.su, res.subtotal, false, res.comp);
        src = 'rows';
        saveState(res);
      } else {
        var st = loadState(), shipK = loadShip();
        var nOk = !!(st && (n === null || n === st.qty || n === st.lines));
        // 1) آخر سلة محفوظة ومطابقة بالظبط
        if (nOk && ((S !== null && st.subtotal === S) ||
          (S === null && n !== null && T !== null && shipK !== null && T === st.subtotal + shipK))) {
          info = mkInfo(st.su, st.subtotal, true, st.comp);
          src = 'state';
        }
        // 2) استنتاج من عدد القطع + الإجمالي (الشحن: المتعلَّم أو المكتوب فوق أو أي قيمة ممكنة لو النتيجة مش بتتغيّر)
        if (!info && n !== null && (S !== null || T !== null)) {
          var inf = null;
          if (S !== null) inf = infer(n, [S], st ? st.comp : null);
          else {
            var ships = shipK !== null ? [shipK] : SHIPPING_OPTIONS.slice();
            if (ships.length) inf = infer(n, ships.map(function (x) { return T - x; }), st ? st.comp : null);
            if (!inf) inf = infer(n, shipRange(T), null);
          }
          if (inf) {
            info = mkInfo(inf.su, inf.subtotal, true, inf.comp);
            src = 'infer';
            if (S !== null) saveState(inf);
          }
        }
        // 3) صفحة الدفع مقفولة: آخر سلة محفوظة بنفس عدد القطع والفرق في الإجمالي = الشحن بس
        if (!info && nOk && n !== null && S === null && T !== null && T - st.subtotal >= 0 && T - st.subtotal <= 250) {
          info = mkInfo(st.su, st.subtotal, true, st.comp);
          src = 'state-loose';
        }
      }
      dbg(src, ctx, res, info, n, S, T);
      applyFrames(res ? res.frames : [], ctx);
      apply(info, tg);
    } catch (e) { log('خطأ:', e); window.__nqErr = String(e && e.stack || e); }
  }
  window.__nqRun = run;

  // تأخير ثابت (مش بيتصفّر مع كل تغيير): الحساب بيحصل بعد 250ms من أول تغيير حتى لو الصفحة بتتحدّث باستمرار
  function schedule(ms) {
    if (timer) return;
    timer = setTimeout(function () { timer = null; run(); }, ms || 250);
  }

  try {
    ['nasaq_offer_v2', 'nasaq_offer_v3', 'nasaq_offer_v4', 'nasaq_offer_v5'].forEach(function (k) { localStorage.removeItem(k); });
  } catch (e) { /* ignore */ }

  function isOwn(m) {
    if (inNasaq(m.target)) return true;
    if (m.type !== 'childList') return false;
    var l = [].slice.call(m.addedNodes).concat([].slice.call(m.removedNodes));
    return l.length > 0 && l.every(function (n) { return n.nodeType === 1 && n.hasAttribute('data-nasaq-new'); });
  }
  new MutationObserver(function (muts) {
    for (var i = 0; i < muts.length; i++) {
      if (!isOwn(muts[i])) { schedule(); return; }
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  // بعد أي ضغطة: المنصة بتحدّث الإجمالي بعد وقت، فنعيد الحساب كذا مرة
  function burst() { schedule(150); setTimeout(run, 700); setTimeout(run, 1600); setTimeout(run, 3000); }
  ['click', 'change'].forEach(function (ev) {
    document.addEventListener(ev, function (e) { if (!inNasaq(e.target)) burst(); }, true);
  });
  ['input', 'keyup'].forEach(function (ev) {
    document.addEventListener(ev, function (e) { if (!inNasaq(e.target)) schedule(); }, true);
  });
  document.addEventListener('load', function (e) {
    if (e.target && e.target.tagName === 'IMG') schedule();
  }, true);
  window.addEventListener('resize', function () { schedule(); });
  // شبكة أمان
  setInterval(function () { if (!document.hidden && Date.now() - lastRun > 2500) run(); }, 3000);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();

