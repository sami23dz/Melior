const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const headers = () => ({ 'Referer': B() + '/' });
const get = async path => (await ctx.get(B() + path, { headers: headers() })).doc();
const idOf = url => '/manga/' + util.path(util.abs(url, B() + '/')).split('/').filter(Boolean).pop() + '/';

async function list(path) {
  const d = await get(path);
  const items = d.querySelectorAll('a[href*="/manga/"]').map(a => {
    const img = a.querySelector('img');
    const title = (img && img.getAttribute('alt') || util.txt(a.querySelector('h3, h4, .font-semibold'))).trim();
    const href = util.attrAbs(a, 'href');
    if (!img || !title || /\/manga\/(page\/|\?|$)/.test(href)) return null;
    return { id: idOf(href), title, cover: util.img(img) };
  }).filter(Boolean);
  return { items: items.filter((x, i) => items.findIndex(y => y.id === x.id) === i), hasNext: !!d.querySelector('a.next, a[rel=next]') };
}

// the chapter list is an array written inside an attribute: [[id, number, url, time, …], …]
function rowsOf(d) {
  for (const box of d.querySelectorAll('div[x-data]')) {
    const s = box.getAttribute('x-data');
    const at = s.indexOf('rows:');
    if (at < 0) continue;
    const from = s.indexOf('[', at);
    let depth = 0;
    for (let i = from; from >= 0 && i < s.length; i++) {
      if (s[i] === '[') depth++;
      else if (s[i] === ']' && --depth === 0) return JSON.parse(s.slice(from, i + 1));
    }
  }
  return [];
}

registerSource({
  id: 'mangadar', name: 'مانجا دار', lang: 'ar', version: 1,
  baseUrl: 'https://mangadar.com',

  popular: page => list('/manga/page/' + page + '/'),
  latest: page => list('/manga/' + (page > 1 ? 'page/' + page : '') + '?sort=new'),
  async search(q) {
    const r = (await ctx.get(B() + '/wp-admin/admin-ajax.php?action=mangaverse_search&q=' + encodeURIComponent(q), { headers: headers(), xhr: true })).json();
    return { items: (r.data || []).map(m => ({ id: idOf(m.url), title: m.title, cover: m.cover || '' })), hasNext: false };
  },

  async details(id) {
    const d = await get(id);
    const info = label => {
      const row = d.querySelectorAll('aside div').map(e => e.querySelectorAll('span')).filter(s => s.length > 1 && util.txt(s[0]).indexOf(label) >= 0)[0];
      return row ? util.txt(row[1]) : '';
    };
    const meta = name => { const e = d.querySelector(name); return e ? e.getAttribute('content') : ''; };
    const body = util.txt(d.querySelector('body'));
    return {
      title: util.txt(d.querySelector('h1')),
      cover: meta('meta[property="og:image"]'),
      author: info('المؤلف'),
      artist: info('الرسام'),
      status: util.status(info('الحالة') || (body.indexOf('مستمر') >= 0 ? 'ongoing' : body.indexOf('مكتمل') >= 0 ? 'completed' : '')),
      description: meta('meta[name="description"]') || util.txt(d.querySelector('p.text-neutral-400')),
      genres: util.uniq(d.querySelectorAll('a[href*="/genre/"]').map(e => util.txt(e))),
      chapters: rowsOf(d).filter(r => r.length >= 4 && r[2]).map(r => ({
        id: util.path(util.abs(r[2], B() + '/')), title: 'الفصل ' + r[1], number: parseFloat(r[1]) || 0, date: (parseInt(r[3], 10) || 0) * 1000
      })).sort((a, b) => b.number - a.number),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const d = await get(chapterId);
    const out = d.querySelectorAll('.reader-page img').map(i => ({ url: util.img(i), referer: B() + '/' })).filter(p => p.url);
    if (!out.length) throw fail('parse', 'No pages found in this chapter.');
    return out;
  }
});
