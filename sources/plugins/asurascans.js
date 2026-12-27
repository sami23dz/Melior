const B = () => ctx.base.replace(/\/+$/, '');
const API = () => B().replace('https://', 'https://api.').replace('api.www.', 'api.') + '/api';
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const headers = () => ({ 'Referer': B() + '/' });
const api = async path => (await ctx.get(API() + path, { headers: headers() })).json();

async function list(page, sort, q) {
  const r = await api('/series?offset=' + (page - 1) * 20 + '&limit=20&sort=' + sort + '&order=desc' + (q ? '&search=' + encodeURIComponent(q) : ''));
  return {
    items: (r.data || []).map(s => ({ id: '/series/' + s.slug, title: s.title, cover: s.cover || '' })),
    hasNext: !!(r.meta && r.meta.has_more)
  };
}

registerSource({
  id: 'asurascans', name: 'Asura Scans', lang: 'en', version: 1,
  baseUrl: 'https://asurascans.com',

  popular: page => list(page, 'popular'),
  latest: page => list(page, 'latest'),
  search: (q, page) => list(page, 'popular', q),

  async details(id) {
    const s = (await api(id)).series;
    const chapters = (await api(id + '/chapters')).data || [];
    const now = Date.now();
    return {
      title: s.title,
      cover: s.cover || '',
      author: s.author || '',
      artist: s.artist || '',
      status: util.status(s.status),
      description: util.plain(s.description),
      genres: (s.genres || []).map(g => g.name),
      // early-access chapters need a paid account
      chapters: chapters.filter(c => !c.is_premium && !(Date.parse(c.early_access_until) > now)).sort((a, b) => b.number - a.number).map(c => ({
        id: id + '/chapters/' + c.number, number: c.number, title: 'Chapter ' + c.number + (c.title ? ': ' + c.title : ''), date: Date.parse(c.published_at) || 0
      })),
      url: B() + (s.public_url || '/comics/' + s.slug)
    };
  },

  async pages(chapterId) {
    const d = (await api(chapterId)).data || {};
    const pages = (d.chapter || {}).pages || [];
    if (d.is_locked || !pages.length) throw fail('parse', 'No pages found in this chapter.');
    if (pages.some(p => p.tiles && p.tiles.length)) throw fail('unsupported', 'This chapter\'s images are scrambled by the site.');
    return pages.map(p => ({ url: p.url, referer: B() + '/' }));
  }
});
