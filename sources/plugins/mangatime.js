const get = async (name, input) => {
  const r = await ctx.get(B() + '/api/trpc/' + name + '?input=' + encodeURIComponent(JSON.stringify({ json: input })), { headers: { 'Referer': B() + '/' } });
  return r.json().result.data.json;
};
const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const img = u => u ? util.abs(u, B() + '/') : '';

async function list(page, sortBy, query) {
  const input = { sortBy, sortOrder: 'desc', limit: 24, page };
  if (query) input.query = query;
  const d = await get('search.searchSeries', input);
  return {
    items: d.results.filter(s => s.type !== 'novel').map(s => ({ id: '/series/' + s.slug, title: s.title, cover: img(s.coverUrl) })),
    hasNext: !!d.hasMore
  };
}

registerSource({
  id: 'mangatime', name: 'Manga Time', lang: 'ar', version: 1,
  baseUrl: 'https://mangatime.org',

  popular: page => list(page, 'TRENDING'),
  latest: page => list(page, 'recent'),
  search: (query, page) => list(page, 'TRENDING', query),

  async details(id) {
    const s = await get('content.getSeriesBySlug', { slug: id.split('/').pop() });
    const c = await get('content.getChapters', { seriesId: s.id, limit: -1 });
    return {
      title: s.title,
      cover: img(s.coverUrl),
      author: s.author || '',
      artist: s.artist || '',
      status: util.status(s.status),
      description: util.plain(s.description),
      genres: (s.genres || []).map(g => g.name),
      chapters: c.chapters.filter(x => (x.isUnlocked || !x.isPremium) && !x.isBlocked && x.format === 'images').map(x => ({
        id: id + '/' + x.number + '#' + x.id, title: x.title || 'Chapter ' + x.number, number: x.number, date: Date.parse(x.publishedAt) || 0
      })).sort((a, b) => b.number - a.number),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const d = await get('content.getChapterPages', { chapterId: chapterId.split('#')[1] });
    const out = (d.pages || []).map(p => ({ url: img(typeof p === 'string' ? p : p.url || p.imageUrl), referer: B() + '/' })).filter(p => p.url);
    if (!out.length) throw fail('parse', 'No pages found in this chapter.');
    return out;
  }
});
