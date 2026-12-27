const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const get = async path => (await ctx.get(B() + path, { headers: { 'Referer': B() + '/' } })).doc();

async function list(page, extra) {
  const d = await get('/search?page=' + page + extra);
  const items = d.querySelectorAll('article.series-card').map(c => {
    const a = c.querySelector('h3 a');
    return a && { id: util.path(util.attrAbs(a, 'href')), title: util.txt(a), cover: util.img(c.querySelector('.cover-link img')) };
  }).filter(Boolean);
  return { items, hasNext: !!d.querySelector('.pagination a[rel=next]') };
}

registerSource({
  id: 'mangabolt', name: 'MangaBolt', lang: 'en', version: 1,
  baseUrl: 'https://mangabolt.com',

  popular: page => list(page, ''),
  latest: page => list(page, '&sort=updated'),
  search: (q, page) => list(page, '&q=' + encodeURIComponent(q)),

  async details(id) {
    const d = await get(id + '?chapters=all');
    const o = d.querySelector('section.series-overview');
    if (!o) throw fail('parse', 'The site returned a page this source could not read.');
    const labels = o.querySelectorAll('.series-facts dt'), values = o.querySelectorAll('.series-facts dd');
    const fact = name => { const i = labels.map(e => util.txt(e)).findIndex(t => t.indexOf(name) === 0); return i >= 0 ? util.txt(values[i]) : ''; };
    return {
      title: util.txt(o.querySelector('h1')),
      cover: util.img(o.querySelector('.series-cover img')),
      author: fact('Author'),
      status: util.status(fact('Status')),
      description: util.txt(o.querySelector('.series-description')),
      genres: o.querySelectorAll('.genre-list a').map(e => util.txt(e)),
      chapters: d.querySelectorAll('ol[data-full-chapters] li[data-chapter-entry] > a').map(a => {
        const title = util.txt(a.querySelector('.chapter-row-copy') || a);
        const time = a.querySelector('time');
        return { id: util.path(util.attrAbs(a, 'href')), title, number: util.num(title.replace(/^.*?chapter/i, '')), date: time ? Date.parse(time.getAttribute('datetime')) || 0 : 0 };
      }),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const d = await get(chapterId);
    const out = d.querySelectorAll('[data-reader-stage] [data-page-slot] img').map(i => ({ url: util.img(i), referer: B() + '/' })).filter(p => p.url);
    if (!out.length) throw fail('parse', 'No pages found in this chapter.');
    return out;
  }
});
