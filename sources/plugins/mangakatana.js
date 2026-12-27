const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const get = async path => (await ctx.get(B() + path, { headers: { 'Referer': B() + '/' } })).doc();

async function list(path) {
  const d = await get(path);
  const items = d.querySelectorAll('div#book_list > div.item').map(c => {
    const a = c.querySelector('div.text > h3 > a');
    return a && { id: util.path(util.attrAbs(a, 'href')), title: util.txt(a), cover: util.img(c.querySelector('img')) };
  }).filter(Boolean);
  // a search with one hit lands on the series page itself
  if (!items.length && d.querySelector('h1.heading') && d.querySelector('div.media div.cover img')) {
    const link = d.querySelector('meta[property="og:url"]');
    if (link) items.push({ id: util.path(link.getAttribute('content')), title: util.txt(d.querySelector('h1.heading')), cover: util.img(d.querySelector('div.media div.cover img')) });
  }
  return { items, hasNext: !!d.querySelector('a.next.page-numbers') };
}

registerSource({
  id: 'mangakatana', name: 'MangaKatana', lang: 'en', version: 1,
  baseUrl: 'https://mangakatana.com',

  popular: page => list('/manga/page/' + page),
  latest: page => list('/latest/page/' + page),
  search: (q, page) => list((page > 1 ? '/page/' + page : '/') + '?search=' + encodeURIComponent(q) + '&search_by=book_name'),

  async details(id) {
    const d = await get(id);
    return {
      title: util.txt(d.querySelector('h1.heading')),
      cover: util.img(d.querySelector('div.media div.cover img')),
      author: d.querySelectorAll('.author').map(e => util.txt(e)).join(', '),
      status: util.status(util.txt(d.querySelector('.value.status'))),
      description: util.txt(d.querySelector('.summary > p')),
      genres: d.querySelectorAll('.genres > a').map(e => util.txt(e)),
      chapters: d.querySelectorAll('tr').filter(tr => tr.querySelector('.chapter a')).map(tr => {
        const a = tr.querySelector('.chapter a');
        const title = util.txt(a);
        return { id: util.path(util.attrAbs(a, 'href')), title, number: util.num(title.replace(/^.*?chapter/i, '')), date: util.date(util.txt(tr.querySelector('.update_time')).replace(/-/g, ' ')) };
      }),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const text = (await ctx.get(B() + chapterId, { headers: { 'Referer': B() + '/' } })).text;
    const name = (text.match(/data-src['"],\s*(\w+)/) || [])[1] || 'thzq';
    const block = (text.match(new RegExp('var\\s+' + name + '\\s*=\\s*\\[([\\s\\S]*?)\\]')) || [])[1] || '';
    const urls = (block.match(/'[^']+'/g) || []).map(s => s.slice(1, -1));
    if (!urls.length) throw fail('parse', 'No pages found in this chapter.');
    return urls.map(url => ({ url, referer: B() + '/' }));
  }
});
