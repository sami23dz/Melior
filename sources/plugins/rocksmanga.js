const B = () => ctx.base.replace(/\/+$/, '');
const API = () => B().replace('https://', 'https://api.').replace('api.www.', 'api.');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const get = async path => ctx.get(B() + path, { headers: { 'Referer': B() + '/' } });
const file = path => path ? util.abs(path, API() + '/') : '';

async function list(query) {
  const d = (await get('/browse' + query)).doc();
  const items = d.querySelectorAll('.unit').map(u => {
    const a = u.querySelector('.info > a[href]');
    return a && { id: util.path(util.attrAbs(a, 'href')), title: util.txt(a), cover: util.img(u.querySelector('img')) };
  }).filter(Boolean);
  return { items: items.filter((x, i) => items.findIndex(y => y.id === x.id) === i), hasNext: !!d.querySelector('li.page-item > a.page-link[rel=next]') };
}

registerSource({
  id: 'rocksmanga', name: 'روكس مانجا', lang: 'ar', version: 1,
  baseUrl: 'https://rocksmanga.com',

  popular: page => list('?sort=most_viewed&page=' + page),
  latest: page => list('?page=' + page),
  search: (q, page) => list('?search=' + encodeURIComponent(q) + '&page=' + page),

  async details(id) {
    const res = await get(id);
    const d = res.doc(), data = util.flight(res.text);
    const m = util.jsonAfter(data, 'manga', v => v.title);
    const chapters = util.jsonAfter(data, 'chapters', v => Array.isArray(v));
    if (!m || !chapters) throw fail('parse', 'The site returned a page this source could not read.');
    const author = d.querySelector('[itemprop=author]');
    const cover = d.querySelector('meta[property="og:image"]');
    return {
      title: m.title,
      cover: cover ? cover.getAttribute('content') : '',
      author: author ? util.txt(author) : '',
      status: util.status(util.txt(d.querySelector('.info > p'))),
      description: util.plain(m.synopsis),
      genres: d.querySelectorAll('a[href*="/browse?genre="]').map(e => util.txt(e)),
      chapters: chapters.slice().sort((a, b) => Number(b.number) - Number(a.number)).map(c => ({
        id: id + '/chapter/' + c.number, number: Number(c.number), date: Date.parse(c.created_at) || 0,
        title: c.title && c.title !== String(c.number) ? 'الفصل ' + c.number + ': ' + c.title : 'الفصل ' + c.number
      })),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const data = util.flight((await get(chapterId)).text);
    const c = util.jsonAfter(data, 'chapter', v => Array.isArray(v.pages));
    if (!c || !c.pages.length) throw fail('parse', 'No pages found in this chapter.');
    return c.pages.map(p => ({ url: file(typeof p === 'string' ? p : p.url), referer: B() + '/' }));
  }
});
