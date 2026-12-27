/* MangaBox sites (MangaKakalot family): HTML lists, a JSON chapter list, page images named in a script. */
Engines.mangabox = function (cfg) {
  function B() { return String(ctx.base || cfg.baseUrl).replace(/\/+$/, ''); }
  function fail(code, msg) { return Object.assign(new Error(msg), { code: code }); }
  function ref() { return { headers: { 'Referer': B() + '/' } }; }

  async function list(path) {
    var d = (await ctx.get(B() + path, ref())).doc();
    var cards = d.querySelectorAll('.list-comic-item-wrap, .list-truyen-item-wrap, .story_item');
    var items = cards.map(function (c) {
      var a = c.querySelector('a.list-story-item, h3 a');
      if (!a) return null;
      var h = c.querySelector('h3 a');
      return { id: util.path(util.attrAbs(a, 'href')), title: a.getAttribute('title') || util.txt(h || a), cover: util.img(c.querySelector('img')) };
    }).filter(Boolean);
    return { items: items, hasNext: !!d.querySelector('.page_select + a[href]:not(.page_last)') };
  }

  return {
    id: cfg.id, name: cfg.name, lang: cfg.lang || 'en', version: 1, baseUrl: cfg.baseUrl,
    popular: function (page) { return list('/manga-list/hot-manga?page=' + page); },
    latest: function (page) { return list('/manga-list/latest-manga?page=' + page); },
    search: function (q, page) {
      var term = String(q).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');
      return list('/search/story/' + encodeURIComponent(term) + '?page=' + page);
    },
    details: async function (id) {
      var slug = id.replace(/\/+$/, '').split('/').pop();
      var d = (await ctx.get(B() + '/manga/' + slug, ref())).doc();
      var line = function (label) {
        var li = d.querySelectorAll('.manga-info-text li').filter(function (e) { return util.txt(e).indexOf(label) === 0; })[0];
        return li ? util.txt(li).split(':').slice(1).join(':').trim() : '';
      };
      var res = (await ctx.get(B() + '/api/manga/' + slug + '/chapters?limit=-1', { headers: { 'Referer': B() + id }, xhr: true })).json();
      var chapters = ((res.data || {}).chapters || []).map(function (c) {
        return { id: '/manga/' + slug + '/' + c.chapter_slug, title: c.chapter_name, number: Number(c.chapter_num), date: Date.parse(c.updated_at) || 0 };
      });
      var about = d.querySelector('#contentBox');
      return {
        title: util.txt(d.querySelector('.manga-info-text h1')),
        cover: util.img(d.querySelector('.manga-info-pic img')),
        author: line('Author(s)'),
        status: util.status(line('Status')),
        description: about ? util.txt(about).replace(/^.*?summary:\s*/i, '') : '',
        genres: d.querySelectorAll('li.genres a').map(function (a) { return util.txt(a); }),
        chapters: chapters,
        url: B() + id
      };
    },
    pages: async function (chapterId) {
      var text = (await ctx.get(B() + chapterId, ref())).text;
      var read = function (name) {
        var m = text.match(new RegExp('var\\s+' + name + '\\s*=\\s*(\\[[^\\]]*\\])'));
        return m ? JSON.parse(m[1]) : [];
      };
      var hosts = read('cdns').concat(read('backupImage')), files = read('chapterImages');
      if (!hosts.length || !files.length) throw fail('parse', 'No pages found in this chapter.');
      return files.map(function (f) { return { url: hosts[0].replace(/\/+$/, '') + '/' + f.replace(/^\/+/, ''), referer: B() + '/' }; });
    }
  };
};
