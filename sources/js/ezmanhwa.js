/* EZManhwa platform: a JSON API under /api/v1. */
Engines.ezmanhwa = function (cfg) {
  var C = {};
  Object.keys(cfg).forEach(function (k) { C[k] = cfg[k]; });

  function B() { return String(ctx.base || C.baseUrl).replace(/\/+$/, ''); }
  function fail(code, msg) { return Object.assign(new Error(msg), { code: code }); }
  async function get(path) { return (await ctx.get(C.apiUrl + path, { headers: { 'Accept': 'application/json', 'Referer': B() + '/' } })).json(); }

  async function list(path, page) {
    var d = await get(path + 'page=' + page + '&perPage=20');
    var items = (d.data || []).filter(function (s) { return s.type !== 'NOVEL'; }).map(function (s) {
      return { id: '/series/' + s.slug, title: s.title, cover: s.cover || '' };
    });
    return { items: items, hasNext: (d.current || page) < (d.totalPages || 0) };
  }

  return {
    id: C.id, name: C.name, lang: C.lang || 'en', nsfw: !!C.nsfw, version: C.version || 1,
    baseUrl: C.baseUrl, mirrors: C.mirrors || [],

    popular: function (page) { return list('/series?sort=popular&', page); },
    latest: function (page) { return list('/series?sort=latest&', page); },
    search: function (q, page) { return q ? list('/series/search?q=' + encodeURIComponent(q) + '&', page) : list('/series?sort=popular&', page); },

    details: async function (id) {
      var s = await get(id);
      var path = id + '/chapters?sort=desc&perPage=100&page=';
      var first = await get(path + 1), rows = first.data || [];
      // three at a time: a long series has many pages of chapters
      for (var p = 2; p <= (first.totalPages || 1); p += 3) {
        var batch = [];
        for (var q = p; q < p + 3 && q <= first.totalPages; q++) batch.push(get(path + q));
        (await Promise.all(batch)).forEach(function (d) { rows = rows.concat(d.data || []); });
      }
      return {
        title: s.title,
        cover: s.cover || '',
        author: (s.author || '').trim(),
        artist: (s.artist || '').trim(),
        status: util.status(String(s.status || '').replace('MASS_RELEASED', 'ongoing')),
        description: util.plain(s.description),
        genres: (s.genres || []).map(function (g) { return g.name; }),
        chapters: rows.filter(function (c) { return c.requiresPurchase !== true; }).map(function (c) {
          return { id: id + '/chapters/' + c.slug, title: 'Chapter ' + c.number + (c.title ? ' - ' + c.title : ''), number: Number(c.number), date: Date.parse(c.becameFreeAt || c.createdAt) || 0 };
        }),
        url: B() + id
      };
    },

    pages: async function (chapterId) {
      var d = await get(chapterId);
      if (d.requiresPurchase) throw fail('unsupported', 'This chapter is locked by the site.');
      var out = (d.images || []).map(function (i) { return { url: i.url, referer: B() + '/' }; });
      if (!out.length) throw fail('parse', 'No pages found in this chapter.');
      return out;
    }
  };
};
