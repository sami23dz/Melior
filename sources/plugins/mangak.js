const B = () => ctx.base.replace(/\/+$/, '');
const API = () => B().replace('https://', 'https://api.');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const api = async path => (await ctx.get(API() + path, { headers: { 'Referer': B() + '/' }, xhr: true })).json().data;
const pageProps = async path => {
  const d = (await ctx.get(B() + path, { headers: { 'Referer': B() + '/' } })).doc();
  const s = d.querySelector('script#__NEXT_DATA__');
  if (!s) throw fail('parse', 'The site returned a page this source could not read.');
  return JSON.parse(s.textContent).props.pageProps;
};
const names = list => (list || []).map(x => x.name).filter(Boolean);

async function list(page, sort, q) {
  const d = await api('/titles/search?page=' + page + '&limit=24' + (sort ? '&sort=' + sort : '') + (q ? '&q=' + encodeURIComponent(q.slice(0, 50)) : ''));
  return { items: d.items.map(m => ({ id: util.path(util.abs(m.url, B() + '/')), title: m.name, cover: m.cover || '' })), hasNext: !!d.pagination.has_next };
}

registerSource({
  id: 'mangak', name: 'MangaK', lang: 'en', version: 1,
  baseUrl: 'https://mangak.io',

  popular: page => list(page, 'views_today'),
  latest: page => list(page, 'latest'),
  search: (q, page) => list(page, '', q),

  async details(id) {
    const m = (await pageProps(id)).initialManga;
    const c = await api('/titles/' + m.id + '/chapters?cv=' + Date.now());
    return {
      title: m.name,
      cover: m.cover || '',
      author: names(m.authors).join(', '),
      artist: names(m.artists).join(', '),
      status: util.status(m.status),
      description: util.plain(m.summary),
      genres: names(m.genres),
      chapters: c.chapters.map(x => ({ id: util.path(util.abs(x.url, B() + '/')), title: x.name, number: x.number != null ? Number(x.number) : util.num(x.name), date: Date.parse(x.updated_at) || 0 })),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const c = (await pageProps(chapterId)).initialChapter || {};
    const urls = c.images && c.images.length ? c.images : (c.pages || []).map(p => p.url);
    if (!urls.length) throw fail('parse', 'No pages found in this chapter.');
    return urls.map(url => ({ url, referer: B() + '/' }));
  }
});
