const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const get = async path => (await ctx.get(B() + path, { headers: { 'Referer': B() + '/' } })).doc();
const link = a => util.path(util.attrAbs(a, 'href'));
const nextPage = d => d.querySelectorAll('div.pagination li').some(li => /next/i.test(util.txt(li)));

async function popular(page) {
  const d = await get('/advanced.php?list=' + page + '&status=all&orderby=VIEWS%20DESC');
  const items = d.querySelectorAll('div#advanced-content > div.advanced-element').map(e => {
    const a = e.querySelector('a');
    return a && { id: link(a), title: util.own(e.querySelector('h1')), cover: util.img(e.querySelector('img')) };
  }).filter(Boolean);
  return { items, hasNext: nextPage(d) };
}

registerSource({
  id: 'demonicscans', name: 'Demonic Scans', lang: 'en', version: 1,
  baseUrl: 'https://demonicscans.org',

  popular,

  async latest(page) {
    const d = await get('/lastupdates.php?list=' + page);
    const items = d.querySelectorAll('div#updates-container > div.updates-element').map(e => {
      const a = e.querySelector('div.updates-element-info a');
      if (!a || e.querySelector('.toffee-badge')) return null;
      return { id: link(a), title: util.own(a), cover: util.img(e.querySelector('div.thumb img')) };
    }).filter(Boolean);
    return { items, hasNext: nextPage(d) };
  },

  async search(q) {
    const d = await get('/search.php?manga=' + encodeURIComponent(q));
    const items = d.querySelectorAll('a[href]').map(a => {
      const name = a.querySelector('div.seach-right > div');
      return name && { id: link(a), title: util.own(name), cover: util.img(a.querySelector('img')) };
    }).filter(Boolean);
    return { items, hasNext: false };
  },

  async details(id) {
    const d = await get(id);
    const stat = label => {
      const row = d.querySelectorAll('div#manga-info-stats > div').map(e => e.querySelectorAll('li')).filter(l => l.length > 1 && util.txt(l[0]).indexOf(label) >= 0)[0];
      return row ? util.txt(row[1]) : '';
    };
    return {
      title: util.own(d.querySelector('h1.big-fat-titles')),
      cover: util.img(d.querySelector('div#manga-page img')),
      author: stat('Author'),
      status: util.status(stat('Status')),
      description: util.txt(d.querySelector('div#manga-info-rightColumn > div > div.white-font')),
      genres: d.querySelectorAll('div.genres-list > li').map(e => util.txt(e)),
      chapters: d.querySelectorAll('div#chapters-list a.chplinks').map(a => {
        const title = util.own(a);
        return { id: link(a), title, number: util.num(title.replace(/^.*?chapter/i, '')), date: util.date(util.txt(a.querySelector('span'))) };
      }),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const d = await get(chapterId);
    const out = d.querySelectorAll('div > img.imgholder').map(i => ({ url: util.img(i), referer: B() + '/' })).filter(p => p.url);
    if (!out.length) throw fail('parse', 'No pages found in this chapter.');
    return out;
  }
});
