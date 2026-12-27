/* MelioReader native runtime. Runs inside QuickJS (one instance per source). Plugins only see `ctx`, `util`, `Engines`, `registerSource`.
   The native side supplies: __http, __challenge, __sleep, __url_abs, __url_path, and the __d_* DOM helpers (Jsoup). */
(function () {
  'use strict';
  var def = null, ctx = null;

  /* ---------- DOM shim (just the surface sources use) ---------- */
  function El(i, doc) { this._i = i; this._doc = doc; }
  function wrap(i, doc) { return i < 0 ? null : new El(i, doc); }
  El.prototype.querySelector = function (s) { return wrap(__d_qs(this._i, String(s)), this._doc); };
  El.prototype.querySelectorAll = function (s) {
    var doc = this._doc;
    return JSON.parse(__d_qsa(this._i, String(s))).map(function (i) { return new El(i, doc); });
  };
  El.prototype.getAttribute = function (n) { return __d_has(this._i, String(n)) ? __d_attr(this._i, String(n)) : null; };
  El.prototype.hasAttribute = function (n) { return !!__d_has(this._i, String(n)); };
  El.prototype.matches = function (s) { return !!__d_matches(this._i, String(s)); };
  El.prototype.closest = function (s) { return wrap(__d_closest(this._i, String(s)), this._doc); };
  Object.defineProperty(El.prototype, 'textContent', { get: function () { return __d_text(this._i); } });
  Object.defineProperty(El.prototype, 'innerHTML', { get: function () { return __d_html(this._i, false); } });
  Object.defineProperty(El.prototype, 'outerHTML', { get: function () { return __d_html(this._i, true); } });
  Object.defineProperty(El.prototype, 'value', { get: function () { return __d_has(this._i, 'value') ? __d_attr(this._i, 'value') : ''; } });
  Object.defineProperty(El.prototype, 'ownerDocument', { get: function () { return this._doc; } });
  Object.defineProperty(El.prototype, 'nodeType', { get: function () { return 1; } });

  var DIGITS = { '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9, '۰': 0, '۱': 1, '۲': 2, '۳': 3, '۴': 4, '۵': 5, '۶': 6, '۷': 7, '۸': 8, '۹': 9 };
  var MONTHS = [
    ['january', 'jan', 'يناير', 'كانون الثاني', 'جانفي'],
    ['february', 'feb', 'فبراير', 'شباط', 'فيفري'],
    ['march', 'mar', 'مارس', 'آذار'],
    ['april', 'apr', 'أبريل', 'ابريل', 'نيسان', 'أفريل'],
    ['may', 'مايو', 'أيار', 'ماي', 'ماى'],
    ['june', 'jun', 'يونيو', 'يونيه', 'حزيران', 'جوان'],
    ['july', 'jul', 'يوليو', 'يوليوز', 'تموز', 'جويلية'],
    ['august', 'aug', 'أغسطس', 'اغسطس', 'آب', 'غشت', 'أوت'],
    ['september', 'sep', 'سبتمبر', 'أيلول', 'شتنبر'],
    ['october', 'oct', 'أكتوبر', 'اكتوبر', 'تشرين الأول'],
    ['november', 'nov', 'نوفمبر', 'تشرين الثاني', 'نونبر'],
    ['december', 'dec', 'ديسمبر', 'كانون الأول', 'دجنبر']
  ];
  var DUALS = { 'ثانيتين': '2 ثوان', 'دقيقتين': '2 دقائق', 'ساعتين': '2 ساعات', 'يومين': '2 أيام', 'أسبوعين': '2 أسابيع', 'شهرين': '2 أشهر', 'سنتين': '2 سنوات' };
  function wr(words) { return new RegExp('(?<![\\p{L}])(?:' + words.join('|') + ')', 'u'); }
  var UNITS = [
    ['year', 31536000000, wr(['year', 'año', 'ano', 'năm', 'yıl', 'سنة', 'سنوات', 'عام'])],
    ['month', 2592000000, wr(['month', 'mes', 'tháng', 'ay', 'شهر', 'أشهر', 'شهور'])],
    ['week', 604800000, wr(['week', 'semana', 'tuần', 'hafta', 'أسبوع', 'أسابيع'])],
    ['day', 86400000, wr(['day', 'día', 'dia', 'jour', 'hari', 'gün', 'ngày', 'أيام', 'يوم'])],
    ['hour', 3600000, wr(['hour', 'hora', 'heure', 'jam', 'saat', 'giờ', 'ساعة', 'ساعات'])],
    ['minute', 60000, wr(['minute', 'minuto', 'min', 'menit', 'dakika', 'phút', 'دقيقة', 'دقائق'])],
    ['second', 1000, wr(['second', 'segundo', 'sec', 'detik', 'giây', 'ثانية', 'ثوان'])]
  ];

  function normDigits(s) { return String(s).replace(/[٠-٩۰-۹]/g, function (c) { return DIGITS[c]; }); }

  var STATUS = {
    completed: ['completed', 'completo', 'completado', 'concluído', 'concluido', 'finalizado', 'achevé', 'terminé', 'مكتملة', 'مكتمل', 'منتهية', 'منتهي', 'tamamlandı', 'завершено', 'complété', 'end'],
    ongoing: ['ongoing', 'on going', 'on-going', 'updating', 'em lançamento', 'em andamento', 'en cours', 'مستمرة', 'مستمر', 'مستمره', 'جارية', 'جاري', 'devam ediyor', 'en curso', 'publishing'],
    hiatus: ['on hold', 'hiatus', 'pausado', 'en espera', 'متوقف', 'متوقفة', 'en pause', 'on-hold'],
    cancelled: ['canceled', 'cancelled', 'cancelado', 'ملغي', 'ملغية', 'abandonné']
  };

  var util = {
    form: function (data) {
      var pairs = Array.isArray(data) ? data : Object.keys(data).map(function (k) { return [k, data[k]]; });
      return pairs.map(function (p) { return encodeURIComponent(p[0]) + '=' + encodeURIComponent(p[1] == null ? '' : p[1]); }).join('&');
    },
    abs: function (u, base) {
      if (u == null) return '';
      u = String(u).trim();
      if (!u) return '';
      return __url_abs(u, String(base || ctx.base || ''));
    },
    path: function (href) { return __url_path(String(href)); },
    txt: function (el) { return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : ''; },
    own: function (el) {
      if (!el) return '';
      var s = __d_own(el._i).replace(/\s+/g, ' ').trim();
      return s || util.txt(el);
    },
    attrAbs: function (el, name) {
      if (!el) return '';
      var v = el.getAttribute(name);
      return v ? util.abs(v, el.ownerDocument.__base) : '';
    },
    srcset: function (v, base) {
      var best = null, bestW = -1;
      String(v).split(',').forEach(function (part) {
        var bits = part.trim().split(/\s+/);
        if (!bits[0]) return;
        var w = bits[1] ? parseFloat(bits[1]) : 0;
        if (w >= bestW) { bestW = w; best = bits[0]; }
      });
      return best ? util.abs(best, base) : '';
    },
    img: function (el) {
      if (!el) return '';
      var base = el.ownerDocument.__base;
      var names = ['data-src', 'data-lazy-src', 'data-lzl-src', 'data-cfsrc', 'data-manga-src'];
      for (var i = 0; i < names.length; i++) if (el.hasAttribute(names[i]) && el.getAttribute(names[i]).trim()) return util.abs(el.getAttribute(names[i]), base);
      if (el.hasAttribute('srcset') && el.getAttribute('srcset').trim()) return util.srcset(el.getAttribute('srcset'), base);
      return util.abs(el.getAttribute('src'), base);
    },
    num: function (s) {
      var m = normDigits(s || '').match(/(\d+(?:[.,]\d+)?)/);
      return m ? parseFloat(m[1].replace(',', '.')) : null;
    },
    status: function (s) {
      var t = String(s || '').toLowerCase();
      if (/(^|[\s(\[])(غير|لم|لا|ليس|ليست|not|non|un|in)[\s-]*(مكتمل|مكتملة|تكتمل|منتهي|منتهية|ينته|complete|completed|finished|ended)/.test(t)) return 'ongoing';
      var order = ['completed', 'ongoing', 'hiatus', 'cancelled'];
      for (var i = 0; i < order.length; i++) {
        var list = STATUS[order[i]];
        for (var j = 0; j < list.length; j++) if (t.indexOf(list[j]) >= 0) return order[i];
      }
      return 'unknown';
    },
    date: function (str) {
      if (!str) return 0;
      var v = normDigits(str);
      Object.keys(DUALS).forEach(function (d) { if (v.indexOf(d) >= 0) v = v.replace(d, DUALS[d]); });
      var low = v.toLowerCase().trim();
      var now = Date.now(), day = 86400000;
      var startToday = Math.floor(now / day) * day;
      if (/^(today|hoje|hoy|اليوم)/.test(low)) return startToday;
      if (/^(yesterday|ontem|ayer|أمس|امس|يوم واحد)/.test(low)) return startToday - day;
      var iso = low.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
      if (iso) return Date.UTC(+iso[1], +iso[2] - 1, +iso[3]);
      var dmy = low.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/);
      if (dmy) return Date.UTC(+dmy[3], +dmy[2] - 1, +dmy[1]);
      var mi = -1;
      for (var m = 0; m < 12 && mi < 0; m++) for (var k = 0; k < MONTHS[m].length; k++) if (low.indexOf(MONTHS[m][k]) >= 0) { mi = m; break; }
      var year = low.match(/(?:^|\D)((?:19|20)\d{2})(?:\D|$)/);
      if (mi >= 0 && year) {
        var rest = low.replace(year[1], ' ');
        var dd = rest.match(/(\d{1,2})/);
        return Date.UTC(+year[1], mi, dd ? +dd[1] : 1);
      }
      var amount = low.match(/(\d+)/);
      var n = amount ? +amount[1] : (/(منذ|\bago\b|\bhace\b|\bhá\b|il y a|önce|\blalu\b|trước)/.test(low) ? 1 : 0);
      if (n) {
        for (var u = 0; u < UNITS.length; u++) if (UNITS[u][2].test(low)) return now - n * UNITS[u][1];
      }
      var p = Date.parse(v);
      return isNaN(p) ? 0 : p;
    },
    // text of an HTML fragment that arrived inside data, paragraphs kept
    plain: function (html) {
      var named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—' };
      return String(html || '').replace(/<\s*br\s*\/?>|<\/\s*(p|div|li|h\d)\s*>/gi, '\n').replace(/<[^>]*>/g, '')
        .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, function (m, e) {
          if (e.charAt(0) !== '#') return named[e.toLowerCase()] || m;
          var n = e.charAt(1) === 'x' || e.charAt(1) === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
          return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
        }).replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
    },
    // the data a Next.js page streams into itself, joined into one string
    flight: function (html) {
      var out = '', re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g, m;
      while ((m = re.exec(String(html))) !== null) out += JSON.parse(m[1]);
      return out;
    },
    // the first {...} or [...] that follows "key": in the text and satisfies `ok`
    jsonAfter: function (text, key, ok) {
      var mark = '"' + key + '":', from = 0, at;
      while ((at = text.indexOf(mark, from)) >= 0) {
        from = at + mark.length;
        if (text[from] !== '{' && text[from] !== '[') continue;
        var depth = 0, quoted = false;
        for (var i = from; i < text.length; i++) {
          var c = text[i];
          if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; }
          else if (c === '"') quoted = true;
          else if (c === '{' || c === '[') depth++;
          else if ((c === '}' || c === ']') && --depth === 0) {
            try { var v = JSON.parse(text.slice(from, i + 1)); if (!ok || ok(v)) return v; } catch (e) {}
            break;
          }
        }
      }
      return null;
    },
    sleep: function (ms) { return __sleep(ms); },
    uniq: function (arr) { return arr.filter(function (x, i) { return x && arr.indexOf(x) === i; }); }
  };


  /* ---------- ctx ---------- */
  function parseHTML(text, base) {
    var b = base || ctx.base;
    var d = new El(__d_parse(String(text == null ? '' : text), String(b || '')), null);
    d._doc = d;
    d.__base = b;
    return d;
  }

  /* Errors the app can act on carry a code: challenge, blocked, ratelimit, timeout, network, http, parse, unsupported, error. */
  function fail(code, message, extra) { var e = new Error(message); e.code = code; if (extra) for (var k in extra) e[k] = extra[k]; return e; }
  function transportCode(msg) {
    return /^Blocked:/i.test(msg) ? 'blocked' : /timed? ?out|timeout/i.test(msg) ? 'timeout' : 'network';
  }

  /* One round trip through the native layer. Rejects only on transport errors (r.error). */
  async function send(req) {
    var r = JSON.parse(await __http(JSON.stringify(req)));
    if (r.error) throw fail(transportCode(String(r.error)), String(r.error));
    r.ok = r.status >= 200 && r.status < 300;
    r.json = function () { try { return JSON.parse(r.text); } catch (e) { throw fail('parse', 'The site returned data this source could not read.'); } };
    r.doc = function () { return parseHTML(r.text, r.url || req.url); };
    return r;
  }

  var searching = 0, SEARCH_TIMEOUT_MS = 10000;
  var loud = 0;   // calls in flight that a person asked for; background loads (Home, update checks) never open a browser check by themselves
  var RETRY_STATUS = { 429: 1, 502: 1, 503: 1, 504: 1 };
  var MAX_WAIT_MS = 8000;

  function hdr(r, name) { return (r.headers && r.headers[name]) || ''; }
  // 'challenge' = a browser check a person can pass, 'blocked' = the site refused this device, '' = neither
  function guard(r) {
    // Imunify360 "One moment, please..." page: answers 200 (415 on some hosts), so it looks like a page with nothing on it
    if (/html/i.test(hdr(r, 'content-type')) && String(r.text || '').slice(0, 32768).indexOf('wsidchk') >= 0) return 'challenge';
    if (r.status !== 403 && r.status !== 503) return '';
    var t = r.text || '';
    if (/blocked_why_headline|you have been blocked|error code:? 1020/i.test(t)) return 'blocked';
    if (hdr(r, 'cf-mitigated') === 'challenge' || /just a moment|cf-chl|challenge-platform|attention required/i.test(t)) return 'challenge';
    return '';
  }
  // Retry-After is seconds or an HTTP date. Returns milliseconds, or -1 when absent.
  function retryAfter(r) {
    var v = hdr(r, 'retry-after');
    if (!v) return -1;
    if (/^\d+$/.test(v)) return parseInt(v, 10) * 1000;
    var d = Date.parse(v);
    return isNaN(d) ? -1 : Math.max(0, d - Date.now());
  }
  function human(ms) {
    var s = Math.max(1, Math.round(ms / 1000));
    return s < 60 ? s + ' s' : Math.ceil(s / 60) + ' min';
  }

  // Ask the app to show the site in a real browser view so the person can pass its check. Resolves true when they finished.
  function solveChallenge(url) { return __challenge(url).then(function (v) { return !!v; }, function () { return false; }); }

  /* GET/HEAD retry up to `opts.retries` times (default 2) on 429/502/503/504, honoring Retry-After. Other methods never retry unless the
     plugin says the request is a read-only query (`idempotent: true`), e.g. a search or chapter-list POST. */
  async function request(req, opts) {
    opts = opts || {};
    var safe = req.method === 'GET' || req.method === 'HEAD' || opts.idempotent === true;
    var retries = opts.retries != null ? opts.retries : (safe ? 2 : 0);
    var solved = false;
    for (var attempt = 0; ; attempt++) {
      var r = await send(req);
      var g = guard(r);
      if (r.ok && !g) return r;
      var quiet = opts.challenge === false || searching > 0 || loud === 0;   // a search runs across many sources at once, so it never pops up a browser view
      if (g === 'challenge' && quiet && !opts.soft) throw fail('challenge', 'This source needs a browser check. Open it once and finish the check, then search again.');
      if (g === 'challenge' && !solved && !quiet) {
        solved = true;
        // a POST address opened in a browser shows nothing useful, so open the site's front page for those
        var page = req.method === 'GET' ? req.url : req.url.replace(/^(https?:\/\/[^\/]+).*$/, '$1/');
        if (await solveChallenge(page)) { attempt--; continue; }
        throw fail('challenge', 'The site wants a browser check and it was not completed. Open the source again and finish the check.');
      }
      if (RETRY_STATUS[r.status] && !g && attempt < retries) {
        var ra = retryAfter(r);
        if (ra <= MAX_WAIT_MS) { await util.sleep(ra >= 0 ? ra : 1000 * Math.pow(2, attempt)); continue; }
      }
      if (opts.soft && !(r.ok && g)) return r;
      if (g === 'challenge') throw fail('challenge', 'Blocked by a browser check. Try again in a moment.');
      if (g === 'blocked') throw fail('blocked', 'The site refused this device (blocked). Try another mirror or network.');
      if (r.status === 429) {
        var w = retryAfter(r);
        throw fail('ratelimit', 'The site is limiting requests' + (w >= 0 ? '. Try again in ' + human(w) : '. Wait a little and retry') + '.', { retryAfter: w });
      }
      throw fail('http', 'HTTP ' + r.status, { status: r.status });
    }
  }

  function buildReq(method, url, body, opts) {
    opts = opts || {};
    var headers = {};
    var h = opts.headers || {};
    Object.keys(h).forEach(function (k) { headers[k] = h[k]; });
    if (opts.referer) headers['Referer'] = opts.referer;
    if (opts.xhr) headers['X-Requested-With'] = 'XMLHttpRequest';
    var payload = null;
    if (body != null) {
      if (typeof body === 'string') payload = body;
      else if (opts.json) { payload = JSON.stringify(body); headers['Content-Type'] = 'application/json'; }
      else { payload = util.form(body); headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8'; }
    }
    var req = { url: url, method: method, headers: headers, body: payload };
    var t = opts.timeout || (searching > 0 ? SEARCH_TIMEOUT_MS : 0); // search must fail fast so a dead source frees its network slot
    if (t) req.timeout = t;
    return req;
  }

  ctx = {
    base: '',
    settings: {},
    get: function (url, opts) { return request(buildReq('GET', url, null, opts), opts); },
    post: function (url, body, opts) { return request(buildReq('POST', url, body == null ? '' : body, opts), opts); },
    parse: function (html, base) { return parseHTML(html, base); },
    log: function () { /* reserved */ }
  };

  globalThis.ctx = ctx;
  globalThis.util = util;
  var Engines = globalThis.Engines = {};

  function registerSource(d) { def = d; }

  /* ---------- entry points called from Kotlin ---------- */
  globalThis.__boot = function (code, base, settings) {
    ctx.base = String(base || '').replace(/\/+$/, '');
    ctx.settings = settings || {};
    var fn = new Function('registerSource', 'Engines', 'ctx', 'util', code);
    fn(registerSource, Engines, ctx, util);
    if (!def) throw new Error('Plugin did not call registerSource()');
    return 'ok';
  };

  // what the plugin declares about itself, as JSON (used when a source is installed)
  globalThis.__meta = function () {
    if (!def) throw new Error('Plugin did not call registerSource()');
    var methods = ['popular', 'latest', 'search', 'details', 'pages'].filter(function (m) { return typeof def[m] === 'function'; });
    var hosts = Array.isArray(def.hosts) && def.hosts.length ? def.hosts.slice(0, 30).map(function (x) {
      return String(x).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[\/:].*$/, '');
    }).filter(Boolean) : null;
    return JSON.stringify({
      id: def.id, name: def.name, lang: def.lang || 'en', nsfw: !!def.nsfw, version: def.version || 1,
      baseUrl: def.baseUrl || '', mirrors: def.mirrors || [], hosts: hosts, note: def.note || '',
      caps: { latest: methods.indexOf('latest') >= 0, search: methods.indexOf('search') >= 0 }
    });
  };

  // payload: { method, args, base, settings, quiet }  ->  JSON string { ok, value } or { ok:false, code, error }
  globalThis.__invoke = async function (payload) {
    var m = JSON.parse(payload);
    ctx.base = String(m.base || ctx.base).replace(/\/+$/, '');
    // an address the site has left, remembered from an earlier version or a backup
    if (def && def.retired && def.retired.indexOf(ctx.base) >= 0) ctx.base = def.baseUrl;
    ctx.settings = m.settings || {};
    var isSearch = m.method === 'search';
    if (isSearch) searching++;
    if (!m.quiet) loud++;
    try {
      if (!def || typeof def[m.method] !== 'function') throw fail('unsupported', 'This source does not support ' + m.method);
      var v = await def[m.method].apply(def, m.args || []);
      return JSON.stringify({ ok: true, value: v === undefined ? null : v });
    } catch (e) {
      return JSON.stringify({ ok: false, code: (e && e.code) || 'error', error: String(e && e.message || e), status: e && e.status, retryAfter: e && e.retryAfter });
    } finally {
      if (isSearch) searching--;
      if (!m.quiet) loud--;
    }
  };
})();
