const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const get = async path => (await ctx.get(B() + path, { headers: { 'Referer': B() + '/' } })).doc();
const coverOf = e => {
  const s = e.querySelector('source');
  return s && s.getAttribute('srcset') ? util.abs(s.getAttribute('srcset').replace('small', 'normal'), B() + '/') : util.img(e.querySelector('img'));
};

async function list(page, sort, q) {
  const d = await get('/search/data?text=' + encodeURIComponent((q || '').replace(/[!#:(),-]/g, ' ').trim()) + '&sort=' + encodeURIComponent(sort) +
    '&order=' + (sort === 'Best Match' ? 'Ascending' : 'Descending') + '&official=Any&anime=Any&adult=Any&limit=32&offset=' + (page - 1) * 32 + '&display_mode=Full%20Display');
  const items = d.querySelectorAll('article > section > a').map(a => {
    const names = a.querySelectorAll('div').filter(e => !e.getAttribute('class'));
    const img = a.querySelector('img');
    const title = names.length ? util.txt(names[names.length - 1]) : img ? (img.getAttribute('alt') || '').replace(/ cover$/i, '') : '';
    return { id: util.path(util.attrAbs(a, 'href')), title, cover: coverOf(a) };
  }).filter(i => i.title);
  return { items, hasNext: !!d.querySelector('button') };
}

registerSource({
  id: 'weebcentral', name: 'Weeb Central', lang: 'en', version: 1,
  baseUrl: 'https://weebcentral.com',

  popular: page => list(page, 'Popularity'),
  latest: page => list(page, 'Latest Updates'),
  search: (q, page) => list(page, 'Best Match', q),

  async details(id) {
    const d = await get(id);
    const rows = d.querySelectorAll('li').map(li => ({ li, label: util.txt(li.querySelector('strong')) }));
    const row = name => { const r = rows.filter(x => x.label.indexOf(name) === 0)[0]; return r && r.li; };
    const links = name => row(name) ? row(name).querySelectorAll('a').map(a => util.txt(a)) : [];
    const about = row('Description');
    const full = (await get('/series/' + id.split('/')[2] + '/full-chapter-list'));
    return {
      title: util.txt(d.querySelector('h1')),
      cover: coverOf(d.querySelector('section[x-data] > section') || d),
      author: links('Author').join(', '),
      status: util.status(links('Status')[0]),
      description: about ? util.txt(about.querySelector('p')) : '',
      genres: links('Tag').concat(links('Type')),
      chapters: full.querySelectorAll('div[x-data] > a').map(a => {
        const title = util.txt(a.querySelector('span.flex > span') || a);
        const time = a.querySelector('time[datetime]');
        return { id: util.path(util.attrAbs(a, 'href')), title, number: util.num(title.replace(/^.*?(chapter|episode)/i, '')), date: time ? Date.parse(time.getAttribute('datetime')) || 0 : 0 };
      }),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const d = await get(chapterId + '/images?is_prev=False&reading_style=long_strip');
    const out = d.querySelectorAll('section[x-data*="scroll"] > img').map(i => ({ url: util.img(i), referer: B() + '/' })).filter(p => p.url);
    if (!out.length) throw fail('parse', 'No pages found in this chapter.');
    return out;
  }
});
