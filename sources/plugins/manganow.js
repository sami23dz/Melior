const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const get = async path => (await ctx.get(B() + path, { headers: { 'Referer': B() + '/' } })).doc();

async function list(path) {
  const d = await get(path);
  const items = d.querySelectorAll('.manga_list-sbs a.manga-poster, .item a.manga-poster').map(a => {
    const img = a.querySelector('img');
    return img && { id: util.path(util.attrAbs(a, 'href')), title: img.getAttribute('alt'), cover: util.img(img) };
  }).filter(i => i && i.title);
  return { items: items.filter((x, i) => items.findIndex(y => y.id === x.id) === i), hasNext: !!d.querySelector('ul.pagination > li.active + li') };
}

registerSource({
  id: 'manganow', name: 'MangaNow', lang: 'en', version: 1,
  baseUrl: 'https://manganow.to',

  popular: page => list('/filter?sort=most-viewed&page=' + page),
  latest: page => list('/filter?sort=latest-updated&page=' + page),
  search: (q, page) => list('/search?keyword=' + encodeURIComponent(q) + '&page=' + page),

  async details(id) {
    const d = await get(id);
    const info = label => {
      const row = d.querySelectorAll('.anisc-info > .item').filter(e => util.txt(e.querySelector('.item-head')).indexOf(label) === 0)[0];
      return row ? row.querySelectorAll('a.name, .name').map(e => util.txt(e)).join(', ') : '';
    };
    return {
      title: util.txt(d.querySelector('h2.manga-name')),
      cover: util.img(d.querySelector('.manga-poster img')),
      author: info('Author'),
      status: util.status(info('Status')),
      description: util.txt(d.querySelector('.description')),
      genres: d.querySelectorAll('.genres > a').map(e => util.txt(e)),
      chapters: d.querySelectorAll('#en-chapters > li.chapter-item').map(li => {
        const a = li.querySelector('a');
        const title = util.txt(a.querySelector('.name') || a);
        return { id: util.path(util.attrAbs(a, 'href')), title, number: Number(li.getAttribute('data-number')), date: 0 };
      }),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const d = await get(chapterId);
    const reader = d.querySelector('[data-reading-id]');
    if (!reader) throw fail('parse', 'Could not find this chapter on the site.');
    const res = (await ctx.get(B() + '/ajax/image/list/' + reader.getAttribute('data-reading-id') + '?mode=vertical',
      { headers: { 'Referer': B() + chapterId }, xhr: true })).json();
    const list = ctx.parse(res.html, B() + '/').querySelectorAll('.iv-card');
    const out = list.map(e => e.getAttribute('data-url') || '').filter(u => u && !/manganow\.jpg$/.test(u)).map(u => {
      const url = util.abs(u, B() + '/');
      // the image host answers with a placeholder when another site is the referer
      return { url, referer: (url.match(/^https?:\/\/[^\/]+/) || [B()])[0] + '/' };
    });
    if (!out.length) throw fail('parse', 'No pages found in this chapter.');
    return out;
  }
});
