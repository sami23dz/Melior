const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const headers = () => ({ 'Referer': B() + '/' });
const api = async path => (await ctx.get(B() + '/api/v1/' + path, { headers: headers(), xhr: true })).json();
const COVERS = 'https://bulbasaur.poke-black-and-white.net/covers/';

const cover = img => {
  if (!img) return '';
  const own = img.cover && img.cover.path ? String(img.cover.path).trim().replace(/\\/g, '/') : '';
  if (own) return own.indexOf('http') === 0 ? own : COVERS + own;
  return img.file || img.cdn_mangadex || img.cdn_mangaupdate || img.cdn_mangaupdates || '';
};

async function list(page, sort, q) {
  const r = await api('title/search-advanced?page=' + page + '&limit=24' + (sort ? '&sort_by=' + sort + '&sort_order=desc' : '') +
    '&tag_mode=AND&adult_mode=no_18' + (q ? '&keyword=' + encodeURIComponent(q) : '') + '&chapterLanguage=en');
  return {
    items: (r.data || []).filter(m => m.slug && m.name).map(m => ({ id: '/title-detail/' + m.slug, title: m.name, cover: cover(m.image) })),
    hasNext: !!(r.pagination && r.pagination.page < r.pagination.total_pages)
  };
}

registerSource({
  id: 'mangaball', name: 'MangaBall', lang: 'en', version: 1,
  baseUrl: 'https://mangaball.net',

  popular: page => list(page, 'views'),
  latest: page => list(page, 'lastupdate'),
  search: (q, page) => list(page, '', q),

  async details(id) {
    const m = (await api('title/detail/' + id.split('/').pop())).data;
    const r = (await ctx.post(B() + '/api/v1/chapter/chapter-listing-by-title-id', { title_id: m.id }, { json: true, headers: headers(), xhr: true, idempotent: true })).json();
    return {
      title: m.name,
      cover: cover(m.image),
      author: (m.author || []).map(a => a.name).join(', '),
      status: util.status(m.status),
      description: util.plain((m.description || []).join('\n')),
      genres: (m.tags || []).map(t => t.name),
      chapters: (r.data || []).filter(c => c.lang === 'en').sort((a, b) => (b.number || 0) - (a.number || 0)).map(c => {
        const name = (c.name || '').trim();
        return {
          id: '/chapter-detail/' + c.id, number: c.number, scanlator: c.group ? c.group.name : '',
          title: name.indexOf(String(c.number)) >= 0 ? name : 'Ch. ' + c.number + (name ? ' ' + name : ''),
          date: c.created_at ? Date.parse(String(c.created_at).replace(' ', 'T') + 'Z') || 0 : 0
        };
      }),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const r = await api('chapter-detail?chapter_id=' + encodeURIComponent(chapterId.split('/').pop()));
    const pages = ((r.data || {}).chapter || {}).pages || [];
    if (!pages.length) throw fail('parse', 'No pages found in this chapter.');
    return pages.map(url => ({ url, referer: B() + '/' }));
  }
});
