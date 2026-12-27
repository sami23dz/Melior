const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const get = async path => ctx.get(B() + '/api/v1/' + path, { headers: { 'Referer': B() + '/series' }, xhr: true });
const file = p => !p ? '' : util.abs(/^(http|\/)/.test(p) ? p : '/uploads/' + p, B() + '/');

async function list(page, sort, q) {
  const r = await get('manga?limit=24&offset=' + (page - 1) * 24 + (sort ? '&sort=' + sort : '') + (q ? '&q=' + encodeURIComponent(q) : ''));
  const items = r.json().map(m => ({ id: '/manga/' + m.slug, title: m.title, cover: file(m.cover) }));
  return { items, hasNext: page * 24 < Number((r.headers || {})['x-total-count'] || 0) };
}

registerSource({
  id: 'kencomics', name: 'Ken Comics', lang: 'en', version: 1,
  baseUrl: 'https://kencomics.com',

  popular: page => list(page, 'popular'),
  latest: page => list(page, 'newest'),
  search: (q, page) => list(page, '', q.trim()),

  async details(id) {
    const m = (await get('manga/' + id.split('/').pop())).json();
    return {
      title: m.title,
      cover: file(m.cover),
      author: m.author || '',
      artist: m.artist || '',
      status: util.status(m.status),
      description: util.plain(m.description),
      genres: m.genres || [],
      chapters: (m.chapters || []).filter(c => !c.is_locked).sort((a, b) => b.chapter_number - a.chapter_number).map(c => ({
        id: id + '/chapter-' + c.chapter_number + '#' + c.id, number: c.chapter_number, title: 'Chapter ' + c.chapter_number,
        date: Date.parse(c.released_at || c.created_at) || 0
      })),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const pages = (await get('chapters/' + chapterId.split('#')[1])).json().content || [];
    if (!pages.length) throw fail('parse', 'No pages found in this chapter.');
    return pages.map(p => ({ url: file(p), referer: B() + '/' }));
  }
});
