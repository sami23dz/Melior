const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const headers = () => ({ 'Referer': B() + '/' });
const ajax = async query => (await ctx.get(B() + '/wp-admin/admin-ajax.php?' + query, { headers: headers(), xhr: true })).doc();
const wp = async query => (await ctx.get(B() + '/wp-json/wp/v2/manga?' + query, { headers: headers(), xhr: true })).json();
const embedded = m => m._embedded || {};
const coverOf = m => ((embedded(m)['wp:featuredmedia'] || [])[0] || {}).source_url || '';
const terms = (m, tax) => [].concat(...(embedded(m)['wp:term'] || [])).filter(t => String(t.taxonomy).indexOf(tax) >= 0).map(t => util.plain(t.name));

let nonce = '';
async function list(page, orderby, q) {
  if (!nonce) {
    const input = (await ajax('type=search_form&action=get_nonce')).querySelector('input[name=search_nonce]');
    if (!input) throw fail('parse', 'The site changed how its search works.');
    nonce = input.getAttribute('value');
  }
  const res = await ctx.post(B() + '/wp-admin/admin-ajax.php?action=advanced_search', {
    nonce, inclusion: 'OR', exclusion: 'OR', page: String(page), genre: '[]', genre_exclude: '[]', author: '[]', artist: '[]',
    project: '0', type: '[]', status: '[]', order: 'desc', orderby, query: q || ''
  }, { headers: headers(), xhr: true, idempotent: true });
  const d = res.doc();
  const slugs = util.uniq(d.querySelectorAll('a[href*="/manga/"]').filter(a => a.querySelector('img'))
    .map(a => util.path(util.attrAbs(a, 'href')).split('/')[2]));
  if (!slugs.length) return { items: [], hasNext: false };
  const found = await wp(slugs.map(s => 'slug[]=' + s).join('&') + '&per_page=' + (slugs.length + 1) + '&_embed');
  const items = slugs.map(s => found.filter(m => m.slug === s)[0]).filter(m => m && terms(m, 'type').indexOf('Novel') < 0)
    .map(m => ({ id: '/manga/' + m.slug, title: util.plain(m.title.rendered), cover: coverOf(m) }));
  return { items, hasNext: !!d.querySelector('button svg') };
}

registerSource({
  id: 'rawkuma', name: 'Rawkuma', lang: 'ja', version: 1,
  baseUrl: 'https://rawkuma.net',

  popular: page => list(page, 'popular'),
  latest: page => list(page, 'updated'),
  search: (q, page) => list(page, 'popular', q.trim()),

  async details(id) {
    const m = (await wp('slug[]=' + id.split('/')[2] + '&_embed'))[0];
    if (!m) throw fail('parse', 'This series is no longer on the site.');
    const d = await ajax('manga_id=' + m.id + '&page=999&action=chapter_list');
    return {
      title: util.plain(m.title.rendered),
      cover: coverOf(m),
      author: terms(m, 'author').join(', '),
      artist: terms(m, 'artist').join(', '),
      status: util.status(terms(m, 'status')[0]),
      description: util.plain(m.content.rendered),
      genres: terms(m, 'genre'),
      chapters: d.querySelectorAll('div a').filter(a => a.querySelector('time')).map(a => {
        const title = util.own(a.querySelector('span')) || util.txt(a);
        return { id: util.path(util.attrAbs(a, 'href')), title, number: util.num(title.replace(/^.*?chapter/i, '')), date: Date.parse(a.querySelector('time').getAttribute('datetime')) || 0 };
      }),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const d = (await ctx.get(B() + chapterId, { headers: headers() })).doc();
    const out = d.querySelectorAll('section[data-image-data] img').map(i => ({ url: util.img(i), referer: B() + '/' })).filter(p => p.url);
    if (!out.length) throw fail('parse', 'No pages found in this chapter.');
    return out;
  }
});
