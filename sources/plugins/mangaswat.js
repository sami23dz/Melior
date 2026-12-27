function B() { return ctx.base.replace(/\/+$/, ''); }
function API() { return B() + '/v2/api/v2'; }
function get(url) { return ctx.get(url, { xhr: true, headers: { Accept: 'application/json' }, referer: B() + '/' }); }

function toList(j) {
  return {
    items: (j.results || []).map(m => ({ id: String(m.id != null ? m.id : m.serie_id), title: m.title, cover: m.poster ? m.poster.medium : '' })),
    hasNext: !!j.next
  };
}

registerSource({
  id: 'mangaswat', name: 'MangaSwat', lang: 'ar', version: 3,
  baseUrl: 'https://appswat.com',

  async popular(page) { return toList((await get(API() + '/series/?order_by=-followers_count&page=' + page)).json()); },
  async latest(page) { return toList((await get(API() + '/series/releases/?page=' + page)).json()); },
  async search(query, page) { return toList((await get(API() + '/series/?search=' + encodeURIComponent(query) + '&page=' + page)).json()); },

  async details(id) {
    const [dr, chapters] = await Promise.all([get(API() + '/series/' + id + '/'), (async () => {
      const out = [];
      let next = API() + '/chapters/?serie=' + encodeURIComponent(id) + '&order_by=-order&page_size=200';
      for (let i = 0; next && i < 100; i++) {
        const j = (await get(next)).json();
        (j.results || []).forEach(c => out.push({ id: String(c.id), title: c.chapter, number: util.num(c.chapter), date: Date.parse(c.created_at) || 0 }));
        next = j.next;
      }
      return out;
    })()]);
    const d = dr.json();
    return {
      title: d.title,
      cover: d.poster ? d.poster.medium : '',
      author: d.author ? d.author.name : '',
      artist: d.artist ? d.artist.name : '',
      status: util.status(d.status ? d.status.name : ''),
      description: d.story || '',
      genres: (d.genres || []).map(g => g.name),
      chapters,
      url: B() + '/series/' + id
    };
  },

  async pages(chapterId) {
    const j = (await get(API() + '/chapters/' + chapterId + '/')).json();
    const out = (j.images || []).map(i => ({ url: i.image, referer: B() + '/' })).filter(p => p.url);
    if (!out.length) throw Object.assign(new Error('No pages found in this chapter.'), { code: 'parse' });
    return out;
  }
});
