const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const get = async path => ctx.get(B() + path, { headers: { 'Referer': B() + '/' } });
const idOf = a => '/manga/' + util.path(util.attrAbs(a, 'href')).split('/')[2];
const coverFor = id => B() + '/uploads/manga/' + id.split('/')[2] + '/cover/cover_250x350.jpg';

async function list(path, selector) {
  const d = (await get(path)).doc();
  const items = d.querySelectorAll(selector).map(e => {
    const a = e.querySelector('.media-heading a, .manga-heading a, h5 a, a[href*="/manga/"]');
    if (!a || util.path(util.attrAbs(a, 'href')).indexOf('/manga/') !== 0) return null;
    const id = idOf(a);
    return { id, title: util.txt(a), cover: util.img(e.querySelector('img')) || coverFor(id) };
  }).filter(i => i && i.title);
  return { items: items.filter((x, i) => items.findIndex(y => y.id === x.id) === i), hasNext: !!d.querySelector('.pagination a[rel=next]') };
}

registerSource({
  id: 'onma', name: 'مانجا اون لاين', lang: 'ar', version: 1,
  baseUrl: 'https://www.onma.me',

  popular: page => list('/filterList?page=' + page + '&sortBy=views&asc=false', 'div.chapter-container, div.media'),
  latest: page => list('/latest-release?page=' + page, 'div.mangalist div.manga-item'),
  async search(q) {
    const r = (await get('/search?query=' + encodeURIComponent(q))).json();
    return { items: (r.suggestions || []).map(s => ({ id: '/manga/' + s.data, title: s.value, cover: coverFor('/manga/' + s.data) })), hasNext: false };
  },

  async details(id) {
    const d = (await get(id)).doc();
    const title = util.txt(d.querySelector('.panel-heading') || d.querySelector('.widget-title, .listmanga-header'));
    const info = {};
    d.querySelectorAll('.panel-body h3').forEach(h => {
      const value = h.querySelector('div.text');
      if (value) info[util.own(h).replace(/\s*:\s*$/, '')] = value;
    });
    const text = name => info[name] ? util.txt(info[name]) : '';
    return {
      title,
      cover: util.img(d.querySelector('.row img.img-responsive')) || coverFor(id),
      author: text('المؤلف'),
      artist: text('الرسام'),
      status: util.status(text('الحالة')),
      description: util.txt(d.querySelector('.row .well p') || d.querySelector('.row .well')),
      genres: info['التصنيفات'] ? info['التصنيفات'].querySelectorAll('a').map(a => util.txt(a)) : [],
      chapters: d.querySelectorAll('ul.chapters > li').map(li => {
        const a = li.querySelector('.chapter-title-rtl a');
        if (!a) return null;
        const path = util.path(util.attrAbs(a, 'href'));
        const extra = util.txt(li.querySelector('.chapter-title-rtl em'));
        const number = util.num(path.split('/').pop());
        return { id: path, number, title: 'الفصل ' + number + (extra ? ': ' + extra : ''), date: util.date(util.txt(li.querySelector('.date-chapter-title-rtl'))) };
      }).filter(Boolean),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const d = (await get(chapterId)).doc();
    const out = d.querySelectorAll('#all > img.img-responsive').map(i => ({ url: util.abs((i.getAttribute('data-src') || i.getAttribute('src') || '').trim(), B() + '/'), referer: B() + '/' })).filter(p => p.url);
    if (!out.length) throw fail('parse', 'No pages found in this chapter.');
    return out;
  }
});
