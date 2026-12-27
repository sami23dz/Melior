const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const get = async path => ctx.get(B() + path, { headers: { 'Referer': B() + '/' } });
const file = path => path ? util.abs(path, B() + '/') : '';

async function list(page, sort, q) {
  const r = (await get('/api/series?contentMode=comics&limit=24&page=' + page + (sort ? '&sort=' + sort : '') + (q ? '&q=' + encodeURIComponent(q) : ''))).json();
  return {
    items: (r.data || []).map(s => ({ id: '/series/comic/' + (s.urlSlug || s.slug), title: s.title, cover: file(s.coverImage) })),
    hasNext: !!(r.meta && r.meta.hasMore)
  };
}

registerSource({
  id: 'kaynscans', name: 'Kayn Scans', lang: 'en', version: 1,
  baseUrl: 'https://kaynscans.com',

  popular: page => list(page, 'popular'),
  latest: page => list(page, 'updated'),
  search: (q, page) => list(page, '', q),

  async details(id) {
    const res = await get(id);
    const data = util.flight(res.text);
    const s = util.jsonAfter(data, 'series', v => v.title && v.coverImage);
    const chapters = util.jsonAfter(data, 'chapters', v => Array.isArray(v) && v.length && v[0].number != null);
    if (!s || !chapters) throw fail('parse', 'The site returned a page this source could not read.');
    const all = chapters.slice();
    const total = Number((data.match(/"totalPages":(\d+)/) || [])[1] || 1);
    for (let p = 2; p <= Math.min(total, 40); p++) {
      const more = util.jsonAfter(util.flight((await get(id + '?page=' + p)).text), 'chapters', v => Array.isArray(v) && v.length && v[0].number != null);
      if (more) all.push(...more);
    }
    const about = res.doc().querySelector('meta[name="description"]');
    return {
      title: s.title,
      cover: file(s.coverImage),
      author: s.author && s.author.name || '',
      status: util.status(s.status),
      description: typeof s.description === 'string' && s.description[0] !== '$' ? util.plain(s.description) : about ? about.getAttribute('content') : '',
      genres: s.genreNames || (s.genres || []).map(g => g.name || g),
      chapters: all.filter((c, i) => !c.isLocked && all.findIndex(x => x.number === c.number) === i).sort((a, b) => b.number - a.number).map(c => ({
        id: id + '/chapter/' + c.number, number: c.number, title: 'Chapter ' + c.number + (c.title ? ': ' + c.title : ''), date: Date.parse(c.publishedAt) || 0
      })),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const c = util.jsonAfter(util.flight((await get(chapterId)).text), 'chapter', v => Array.isArray(v.pages));
    if (!c || !c.pages.length) throw fail('parse', 'No pages found in this chapter.');
    if (c.pages.some(p => p.fragmentMap || p.isEncrypted || (p.tiles && p.tiles.length))) throw fail('unsupported', 'The site scrambles the pages of this new chapter, so it cannot be shown. Older chapters work.');
    return c.pages.filter(p => p.imageUrl).map(p => ({ url: file(p.imageUrl), referer: B() + '/' }));
  }
});
