const B = () => ctx.base.replace(/\/+$/, '');
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const get = async path => (await ctx.get(B() + path, { headers: { 'Referer': B() + '/' } })).doc();
const card = (a, title, img) => ({ id: util.path(util.attrAbs(a, 'href')), title, cover: util.img(img) });
const meta = (d, name) => { const e = d.querySelector('meta[property="' + name + '"]'); return e ? e.getAttribute('content') : ''; };

registerSource({
  id: 'kuramanga', name: 'KuraManga', lang: 'en', version: 1,
  baseUrl: 'https://kuramanga.com',

  async popular() {
    const d = await get('/');
    const items = d.querySelectorAll('a.sp-card').map(a => card(a, util.txt(a.querySelector('.sp-cap h3')), a.querySelector('img'))).filter(i => i.title);
    return { items: items.filter((x, i) => items.findIndex(y => y.id === x.id) === i), hasNext: false };
  },

  async latest(page) {
    const d = await get('/?page=' + page);
    const items = d.querySelectorAll('.update-list .update-row').map(r => {
      const a = r.querySelector('a.update-series-link'), img = r.querySelector('img');
      return a && card(a, util.txt(r.querySelector('h3, h4, .update-title')) || a.getAttribute('title') || (img && img.getAttribute('alt')) || util.txt(a), img);
    }).filter(i => i && i.title);
    return { items, hasNext: !!d.querySelector('a[data-lu-next]:not(.is-disabled)') };
  },

  async search(q, page) {
    const r = (await ctx.get(B() + '/search?ajax=1&page=' + page + '&name=' + encodeURIComponent(q) + '&adult=0', { headers: { 'Referer': B() + '/' }, xhr: true })).json();
    const items = (r.data || []).map(m => ({ id: '/' + m.normalized_title, title: m.title, cover: util.abs(m.thumb || m.cover_image_url || '', B() + '/') }));
    return { items, hasNext: page * items.length < (r.total || 0) };
  },

  async details(id) {
    const d = await get(id);
    const credit = names => {
      const row = d.querySelectorAll('.mp-cred').filter(e => names.test(util.txt(e.querySelector('.mp-cred-k'))))[0];
      return row ? util.txt(row.querySelector('.mp-cred-v')) : '';
    };
    return {
      title: util.txt(d.querySelector('h1.manga-title')),
      cover: util.abs(meta(d, 'og:image'), B() + '/'),
      author: credit(/author|story/i),
      artist: credit(/art/i),
      status: util.status(util.txt(d.querySelector('.mp-status'))),
      description: util.txt(d.querySelector('.summary-inner') || d.querySelector('.mp-synopsis')),
      genres: d.querySelectorAll('.genre-list a.genre-chip').map(e => util.txt(e)),
      chapters: d.querySelectorAll('.chapter-list .chapter-item').map(e => {
        const a = e.querySelector('a');
        if (!a) return null;
        const path = util.path(util.attrAbs(a, 'href'));
        const title = util.txt(a.querySelector('.chapter-name, .chapter-title, span')) || util.txt(a);
        return { id: path, title, number: util.num(path.split('/').pop()), date: util.date(util.txt(e.querySelector('time'))) };
      }).filter(Boolean),
      url: B() + id
    };
  },

  async pages(chapterId) {
    const d = await get(chapterId);
    const out = d.querySelectorAll('#chapterImages img').map(i => ({ url: util.img(i), referer: B() + '/' })).filter(p => p.url);
    if (!out.length) throw fail('parse', 'No pages found in this chapter.');
    return out;
  }
});
