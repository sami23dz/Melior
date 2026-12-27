/* Iken platform: a JSON API on api.<site>, used by several scanlation sites. */
Engines.iken = function (cfg) {
  var C = { pagesFromHtml: false, perPage: 18 };
  Object.keys(cfg).forEach(function (k) { C[k] = cfg[k]; });

  function B() { return String(ctx.base || C.baseUrl).replace(/\/+$/, ''); }
  function api() { return C.apiUrl || B().replace('https://', 'https://api.'); }
  function fail(code, msg) { return Object.assign(new Error(msg), { code: code }); }

  async function get(path) {
    try { return (await ctx.get(api() + path, { headers: { 'Referer': B() + '/' } })).json(); }
    catch (e) {
      // the API hands out its cookie from the site's front page
      if (e.status !== 403 && e.code !== 'challenge' && e.code !== 'blocked') throw e;
      await ctx.get(B() + '/', { soft: true });
      return (await ctx.get(api() + path, { headers: { 'Referer': B() + '/' } })).json();
    }
  }

  function locked(c) { return c.isLocked === true || c.isTimeLocked === true || c.isPermanentlyLocked === true || c.isAccessible === false || (c.chapterPurchased === false && c.price > 0); }
  function item(p) { return { id: '/series/' + p.slug, title: p.postTitle, cover: p.featuredImage || '' }; }

  async function query(page, sort, term) {
    var d = await get('/api/query?page=' + page + '&perPage=' + C.perPage + '&searchTerm=' + encodeURIComponent(term || '') +
      (sort ? '&orderBy=' + sort + '&orderDirection=desc' : ''));
    var items = (d.posts || []).filter(function (p) { return !p.isNovel && p.seriesType !== 'NOVEL'; }).map(item);
    return { items: items, hasNext: (d.totalCount || 0) > page * C.perPage };
  }

  return {
    id: C.id, name: C.name, lang: C.lang || 'en', nsfw: !!C.nsfw, version: C.version || 1,
    baseUrl: C.baseUrl, mirrors: C.mirrors || [],

    popular: function (page) { return query(page, 'totalViews'); },
    latest: function (page) { return query(page, 'lastChapterAddedAt'); },
    search: function (q, page) { return query(page, q ? '' : 'totalViews', q); },

    details: async function (id) {
      var slug = id.replace(/\/+$/, '').split('/').pop();
      var d = await get('/api/post?postSlug=' + encodeURIComponent(slug));
      var p = d.post;
      if (!p) throw fail('parse', 'The site returned data this source could not read.');
      var list = p.chapters || [];
      if (!list.length || (d.totalChapterCount || 0) > list.length) {
        var all = ((await get('/api/chapters?postId=' + p.id)).post || {}).chapters || [];
        if (all.length > list.length) list = all;
      }
      return {
        title: p.postTitle,
        cover: p.featuredImage || '',
        author: p.author || '',
        artist: p.artist || '',
        status: util.status(String(p.seriesStatus || '').replace('MASS_RELEASED', 'ongoing')),
        description: util.plain(p.postContent),
        genres: util.uniq((p.genres || []).map(function (g) { return g.name; })),
        chapters: list.filter(function (c) { return !locked(c); }).map(function (c) {
          return { id: '/series/' + slug + '/' + c.slug + '#' + c.id, title: 'Chapter ' + c.number + (c.title ? ' - ' + c.title : ''), number: Number(c.number), date: Date.parse(c.createdAt) || 0 };
        }).sort(function (a, b) { return b.number - a.number; }),
        url: B() + id
      };
    },

    pages: async function (chapterId) {
      var parts = chapterId.split('#'), url = B() + parts[0], out;
      if (C.pagesFromHtml) {
        var doc = (await ctx.get(url)).doc();
        out = Array.prototype.map.call(doc.querySelectorAll('img[data-reader-page-image], .comic-images-wrapper img'), util.img);
      } else {
        var c = (await get('/api/chapter?chapterId=' + parts[1])).chapter || {};
        if (locked(c) || c.isShortLinkLocked || c.isLockedByCoins) throw fail('unsupported', 'This chapter is locked by the site.');
        out = (c.images || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).map(function (i) { return i.url.replace(/ /g, '%20'); });
      }
      out = util.uniq(out);
      if (!out.length) throw fail('parse', 'No pages found in this chapter.');
      return out.map(function (u) { return { url: u, referer: B() + '/' }; });
    }
  };
};
