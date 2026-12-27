const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const headers = () => ({ 'Referer': B() + '/', 'Cookie': 'isAdult=1' });
const get = async path => (await ctx.get(B() + path, { headers: headers() })).doc();

async function list(path, selector) {
  const d = await get(path);
  const items = d.querySelectorAll(selector).map(li => {
    const a = li.querySelector('a'), img = li.querySelector('img');
    return a && { id: util.path(util.attrAbs(a, 'href')), title: a.getAttribute('title') || util.txt(a), cover: util.img(img) };
  }).filter(Boolean);
  return { items, hasNext: !!d.querySelector('.pager-list-left a.active + a + a') };
}

registerSource({
  id: 'fanfox', name: 'MangaFox', lang: 'en', version: 1,
  baseUrl: 'https://fanfox.net',

  popular: page => list('/directory/' + (page > 1 ? page + '.html' : ''), 'ul.manga-list-1-list li'),
  latest: page => list('/directory/' + (page > 1 ? page + '.html' : '') + '?latest', 'ul.manga-list-1-list li'),
  search: (q, page) => list('/search?title=' + encodeURIComponent(q) + '&page=' + page, 'ul.manga-list-4-list li'),

  async details(id) {
    const d = await get(id);
    const img = d.querySelector('.detail-info-cover-img');
    return {
      title: util.txt(d.querySelector('.detail-info-right-title-font')),
      cover: util.img(img),
      author: d.querySelectorAll('.detail-info-right-say a').map(e => util.txt(e)).join(', '),
      status: util.status(util.txt(d.querySelector('.detail-info-right-title-tip'))),
      description: util.txt(d.querySelector('p.fullcontent')),
      genres: d.querySelectorAll('.detail-info-right-tag-list a').map(e => util.txt(e)),
      chapters: d.querySelectorAll('ul.detail-main-list li a').map(a => {
        const title = util.txt(a.querySelector('.title3') || a.querySelector('.detail-main-list-main p'));
        const when = util.txt(a.querySelector('.title2')).replace(/,/g, ' ');
        return { id: util.path(util.attrAbs(a, 'href')), title, number: util.num(title.replace(/^.*?ch\./i, '')), date: util.date(when) };
      }),
      url: B() + id
    };
  },

  // the mobile site shows a whole chapter on one page
  async pages(chapterId) {
    const mobile = B().replace('://', '://m.').replace('m.www.', 'm.');
    const d = (await ctx.get(mobile + chapterId.replace('/manga/', '/roll_manga/'), { headers: { 'Referer': mobile + '/', 'Cookie': 'readway=2; isAdult=1' } })).doc();
    const out = d.querySelectorAll('#viewer img').map(i => ({ url: util.abs(i.getAttribute('data-original') || i.getAttribute('src'), mobile + '/'), referer: mobile + '/' }))
      .filter(p => p.url && !/loading/i.test(p.url));
    if (!out.length) throw fail('parse', 'No pages found in this chapter.');
    return out;
  }
});
