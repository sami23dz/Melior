const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const headers = () => ({ 'Referer': B() + '/' });
const api = async path => (await ctx.get(B() + path, { headers: headers(), xhr: true })).json();
const file = u => u ? util.abs(u, B() + '/') : '';

// the site's page data is one flat list where values point at each other by position
function unflatten(text) {
  let flat;
  try { flat = JSON.parse(text.split('\n')[0]); } catch (e) { throw fail('parse', 'The site returned a page this source could not read.'); }
  const done = {};
  const at = i => {
    if (i < 0) return null;
    if (i in done) return done[i];
    const v = flat[i];
    if (Array.isArray(v)) {
      if (typeof v[0] === 'string') return done[i] = v[0] === 'D' ? v[1] : null;
      const out = done[i] = [];
      v.forEach(x => out.push(at(x)));
      return out;
    }
    if (v && typeof v === 'object') {
      const out = done[i] = {};
      Object.keys(v).forEach(k => { out[flat[Number(k.slice(1))]] = at(v[k]); });
      return out;
    }
    return done[i] = v;
  };
  return at(0);
}

async function list(page, sort, q) {
  const r = await api('/api/search?page=' + page + '&limit=56&sortBy=' + sort + '&sortOrder=desc' + (q ? '&search=' + encodeURIComponent(q) : ''));
  const p = r.pagination || {};
  return {
    items: (r.manga_list || r.mangaList || []).map(m => ({
      id: '/manga/' + (m.manga_id || m.id), title: m.title, cover: file(m.photo), adult: !!(m.is_adult || m.is_blurworthy)
    })),
    hasNext: (p.current_page || page) < (p.total_pages || 0)
  };
}

registerSource({
  id: 'mangadot', name: 'MangaDot', lang: 'en', version: 1,
  baseUrl: 'https://mangadot.net',
  mirrors: ['https://mangadot.to'],

  popular: page => list(page, 'tracked'),
  latest: page => list(page, 'latest'),
  search: (q, page) => list(page, 'views', q),

  async details(id) {
    const text = (await ctx.get(B() + id + '.data?_routes=pages/MangaDetailPage', { headers: headers(), xhr: true })).text;
    const route = unflatten(text)['pages/MangaDetailPage'];
    const m = route && route.data && route.data.mangaData && route.data.mangaData.manga;
    if (!m) throw fail('parse', 'The site returned a page this source could not read.');
    const rows = await api('/api/manga/' + id.split('/').pop() + '/chapters/list?lang=en');
    const seen = {};
    const chapters = rows.filter(c => !c.language || c.language.toLowerCase() === 'en').reverse().filter(c => {
      const key = c.chapter_number;
      if (seen[key]) return false;
      return seen[key] = true;
    }).sort((a, b) => (b.chapter_number || 0) - (a.chapter_number || 0));
    return {
      title: m.title,
      cover: file(m.photo),
      author: m.authors || '',
      artist: m.artists || '',
      status: util.status(m.status),
      description: util.plain(m.description),
      genres: m.genres || [],
      chapters: chapters.map(c => {
        const n = c.chapter_number || 0, name = (c.chapter_title || '').trim();
        return {
          id: '/chapter/' + (c.source === 'user' || !c.source ? 'uploads' : 'chapters') + '/' + c.id, number: n,
          title: name.indexOf(String(n)) >= 0 ? name.replace(/(\d)\.0\b/, '$1') : 'Chapter ' + n + (name ? ': ' + name : ''),
          scanlator: c.group_name || c.scanlator_name || '', date: util.date(c.date_added)
        };
      }),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const parts = chapterId.split('/');
    const r = await api('/api/' + parts[2] + '/' + parts[3] + '/images');
    const out = (r.images || []).map(i => ({ url: file(i.url), referer: B() + '/' })).filter(p => p.url);
    if (!out.length) throw fail('parse', 'No pages found in this chapter.');
    return out;
  }
});
