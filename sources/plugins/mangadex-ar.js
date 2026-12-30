// Official MangaDex API. Its rules ask for an honest User-Agent and credit for the scanlation groups.
const ID = 'mangadex-ar', NAME = 'MangaDex (عربي)', LANG = 'ar';
const API = 'https://api.mangadex.org';
const HEADERS = { headers: { 'User-Agent': 'MelioReader/0.5' } };
const RATINGS = '&contentRating[]=safe&contentRating[]=suggestive';
const SIZE = 24;

const get = async path => (await ctx.get(API + path.replace(/\[\]/g, '%5B%5D').replace(/\[(\w+)\]/g, '%5B$1%5D'), HEADERS)).json();
const text = o => (o && (o[LANG] || o.en || o['ja-ro'] || o[Object.keys(o)[0]])) || '';
// Many series are filed under their romanised name; the readable one is then among the alternative titles.
const named = (a, l) => a.title[l] || ((a.altTitles || []).find(t => t[l]) || {})[l];
const titleOf = a => named(a, LANG) || named(a, 'en') || text(a.title);
const rel = (m, type) => (m.relationships || []).filter(r => r.type === type && r.attributes);
const cover = m => { const c = rel(m, 'cover_art')[0]; return c ? 'https://uploads.mangadex.org/covers/' + m.id + '/' + c.attributes.fileName + '.512.jpg' : ''; };

async function list(page, order, query) {
  const d = await get('/manga?limit=' + SIZE + '&offset=' + (page - 1) * SIZE + '&includes[]=cover_art&availableTranslatedLanguage[]=' + LANG +
    '&hasAvailableChapters=true' + RATINGS + (order ? '&order[' + order + ']=desc' : '') + (query ? '&title=' + encodeURIComponent(query) : ''));
  return {
    items: d.data.map(m => ({ id: '/manga/' + m.id, title: titleOf(m.attributes), cover: cover(m) })),
    hasNext: page * SIZE < d.total
  };
}

registerSource({
  id: ID, name: NAME, lang: LANG, version: 2,
  baseUrl: API,

  popular: page => list(page, 'followedCount'),
  latest: page => list(page, 'latestUploadedChapter'),
  search: (query, page) => query ? list(page, 'relevance', query) : list(page, 'followedCount'),

  async details(id) {
    const m = (await get(id + '?includes[]=cover_art&includes[]=author&includes[]=artist')).data;
    const a = m.attributes;
    const chapters = [];
    for (let offset = 0; offset < 10000; offset += 500) {
      const d = await get(id + '/feed?translatedLanguage[]=' + LANG + '&limit=500&offset=' + offset + '&order[chapter]=desc&includes[]=scanlation_group' + RATINGS);
      d.data.forEach(c => {
        const x = c.attributes;
        if (x.externalUrl || !x.pages) return;
        const group = rel(c, 'scanlation_group').map(g => g.attributes.name).join(', ');
        chapters.push({
          id: '/chapter/' + c.id,
          title: (x.chapter ? 'Chapter ' + x.chapter : 'Oneshot') + (x.title ? ' - ' + x.title : '') + (group ? ' [' + group + ']' : ''),
          number: x.chapter ? Number(x.chapter) : null,
          date: Date.parse(x.publishAt) || 0
        });
      });
      if (offset + 500 >= d.total) break;
    }
    return {
      title: titleOf(a),
      cover: cover(m),
      author: rel(m, 'author').map(r => r.attributes.name).join(', '),
      artist: rel(m, 'artist').map(r => r.attributes.name).join(', '),
      status: util.status(a.status),
      description: text(a.description),
      genres: (a.tags || []).map(t => t.attributes.name.en),
      chapters,
      url: 'https://mangadex.org/title/' + m.id
    };
  },

  async pages(chapterId) {
    const d = await get('/at-home/server/' + chapterId.split('/').pop());
    const out = d.chapter.data.map(f => ({ url: d.baseUrl + '/data/' + d.chapter.hash + '/' + f }));
    if (!out.length) throw Object.assign(new Error('No pages found in this chapter.'), { code: 'parse' });
    return out;
  }
});
