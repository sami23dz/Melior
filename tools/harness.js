const fs = require('fs'), vm = require('vm');
const { parseHTML } = require('linkedom');
const A = require('path').join(__dirname, '../sources/');
function textOf(node) {
  if (node.nodeType === 3) return node.nodeValue;
  if (/^(script|style)$/i.test(node.nodeName)) return '';
  return [...node.childNodes].filter(c => c.nodeType === 1 || c.nodeType === 3).map(textOf).join('');
}
function makeSource(id, routes, challenge = async () => false) {
  const handles = []; const reg = (n) => { handles.push(n); return handles.length - 1; };
  const sb = { console, JSON, Promise, Date, Math, RegExp, Array, Object, String, Number, Error, encodeURIComponent, decodeURIComponent, parseFloat, parseInt, isFinite, isNaN, Function };
  sb.globalThis = sb;
  const log = [];
  Object.assign(sb, {
    __d_parse: (html) => { const { document } = parseHTML(html); return reg(document); },
    __d_qs: (h, s) => { const e = handles[h].querySelector(s); return e ? reg(e) : -1; },
    __d_qsa: (h, s) => JSON.stringify([...handles[h].querySelectorAll(s)].map(reg)),
    __d_has: (h, n) => handles[h].hasAttribute(n),
    __d_attr: (h, n) => handles[h].getAttribute(n) || '',
    // like the app's parser: script and style contents are data, not text (read them with innerHTML)
    __d_text: (h) => textOf(handles[h]),
    __d_own: (h) => [...handles[h].childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue).join(''),
    __d_matches: (h, s) => handles[h].matches ? handles[h].matches(s) : false,
    __d_closest: (h, s) => { const e = handles[h].closest(s); return e ? reg(e) : -1; },
    __d_html: (h, o) => o ? handles[h].outerHTML : handles[h].innerHTML,
    __url_abs: (u, b) => { try { return new URL(u, b).href; } catch (e) { return u; } },
    __url_path: (h) => { try { const u = new URL(h); return u.pathname + u.search; } catch (e) { return h; } },
    __sleep: (ms) => new Promise(r => setTimeout(r, Math.min(ms, 5))),
    __challenge: challenge,
    __http: async (j) => { const req = JSON.parse(j); log.push(req.method + ' ' + req.url + (req.body ? ' ' + req.body : ''));
      const r = await routes(req); return JSON.stringify(r || { status: 404, url: req.url, text: '', headers: {} }); },
  });
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(A + 'js/runtime.js', 'utf8'), sb);
  for (const f of fs.readdirSync(A + 'js').sort()) if (f !== 'runtime.js') vm.runInContext(fs.readFileSync(A + 'js/' + f, 'utf8'), sb);
  const meta = JSON.parse(fs.readFileSync(A + 'plugins/index.json', 'utf8')).find(m => m.id === id);
  sb.__boot(fs.readFileSync(A + 'plugins/' + meta.file, 'utf8'), meta.baseUrl, {});
  return { meta, log, declared: () => JSON.parse(sb.__meta()), call: async (method, args, quiet = true, base = meta.baseUrl) => JSON.parse(await vm.runInContext('__invoke', sb)(JSON.stringify({ method, args, base, settings: {}, quiet }))) };
}
module.exports = { makeSource };
