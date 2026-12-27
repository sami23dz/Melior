const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const get = async path => (await ctx.get(B() + path, { headers: { 'Referer': B() + '/' } })).doc();
const meta = (d, name) => { const e = d.querySelector('meta[property="' + name + '"]'); return e ? e.getAttribute('content') : ''; };

async function list(page, order, q) {
  const r = await ctx.get(B() + '/wp-json/wp/v2/manga?page=' + page + '&per_page=24&orderby=' + order + '&order=desc&_embed=wp:featuredmedia' +
    (q ? '&search=' + encodeURIComponent(q) : ''), { headers: { 'Referer': B() + '/' } });
  const items = r.json().map(m => {
    const media = ((m._embedded || {})['wp:featuredmedia'] || [])[0] || {};
    return { id: '/manga/' + m.slug + '/', title: util.plain(m.title.rendered), cover: media.source_url || '' };
  });
  return { items, hasNext: page < Number((r.headers || {})['x-wp-totalpages'] || 0) };
}

registerSource({
  id: 'mangack', name: 'Mangack', lang: 'en', version: 1,
  baseUrl: 'https://mangack.com',

  popular: page => list(page, 'date'),
  latest: page => list(page, 'modified'),
  search: (q, page) => list(page, 'relevance', q),

  async details(id) {
    const d = await get(id);
    const info = {};
    d.querySelectorAll('table.infobox tr').forEach(tr => {
      const cells = tr.querySelectorAll('td, th');
      if (cells.length > 1) info[util.txt(cells[0]).toLowerCase().replace(/[^a-z]/g, '')] = util.txt(cells[1]);
    });
    return {
      title: util.txt(d.querySelector('h1.entry-title')),
      cover: meta(d, 'og:image'),
      author: info.author || info.authors || '',
      artist: info.artist || '',
      status: util.status(info.status),
      description: meta(d, 'og:description').trim(),
      genres: (info.genres || info.genre || '').split(',').map(s => s.trim()).filter(Boolean),
      chapters: d.querySelectorAll('ul.chapterslist li').map(li => {
        const a = li.querySelector('a.title') || li.querySelector('a[href*="/chapter/"]');
        if (!a) return null;
        const title = util.txt(a);
        return { id: util.path(util.attrAbs(a, 'href')), title, number: util.num(title.replace(/^.*?chapter/i, '')), date: util.date(util.txt(li.querySelector('.entry-date'))) };
      }).filter(Boolean),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const d = await get(chapterId);
    const out = d.querySelectorAll('.entry-content img').map(i => ({ url: util.img(i), referer: B() + '/' })).filter(p => p.url && !/logo|banner|discord/i.test(p.url));
    if (!out.length) throw fail('parse', 'No pages found in this chapter.');
    return out;
  }
});
