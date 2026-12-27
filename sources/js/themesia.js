/* Themesia engine (WordPress "MangaStream / MangaReader" theme). */
Engines.themesia = function (cfg) {
  var C = {
    mangaDir: 'manga',
    card: '.listupd .bsx, .mrc-title',
    next: '.hpage a.r, .pagination a.next',
    dTitle: 'h1.entry-title',
    dCover: '.thumb img',
    dStatus: null, dAuthor: null, dArtist: null,
    chapterName: '.chapternum', chapterDate: '.chapterdate', locked: null, securePages: false,
    dDesc: '.entry-content[itemprop=description], .desc',
    dGenre: '.mgen a, .seriestugenre a',
    chapter: '#chapterlist li'
  };
  Object.keys(cfg).forEach(function (k) { C[k] = cfg[k]; });

  function B() { return String(ctx.base || C.baseUrl).replace(/\/+$/, ''); }
  function fail(msg) { return Object.assign(new Error(msg), { code: 'parse' }); }

  function cards(doc) {
    var out = [], seen = {};
    Array.prototype.forEach.call(doc.querySelectorAll(C.card), function (el) {
      var a = el.querySelector('a');
      var href = util.attrAbs(a, 'href');
      if (!href) return;
      var id = util.path(href);
      var title = util.txt(el.querySelector('.tt, h3 a')) || (a.getAttribute('title') || '').trim();
      if (title && !seen[id]) { seen[id] = 1; out.push({ id: id, title: title, cover: util.img(el.querySelector('img')) }); }
    });
    return out;
  }

  async function listing(url) {
    var doc = (await ctx.get(url)).doc();
    var items = cards(doc);
    return { items: items, hasNext: !!items.length && !!doc.querySelector(C.next) };
  }
  function ordered(order, page) {
    return listing(B() + '/' + C.mangaDir + '/?order=' + order + (page > 1 ? '&page=' + page : ''));
  }

  // "Status", "Author" and so on sit in different boxes from one skin of the theme to the next
  function info(doc, label) {
    var rows = doc.querySelectorAll('.tsinfo .imptdt, .infotable tr, .fmed');
    for (var i = 0; i < rows.length; i++) {
      var text = util.txt(rows[i]);
      if (!label.test(text)) continue;
      var v = util.txt(rows[i].querySelector('i, td:last-child, span')) || text.replace(label, '').trim();
      if (v && !/^(n\/a|-|_|\?)$/i.test(v)) return v;
    }
    return '';
  }

  function chapters(doc) {
    var out = [];
    Array.prototype.forEach.call(doc.querySelectorAll(C.chapter), function (li) {
      if (C.locked && (li.matches(C.locked) || li.querySelector(C.locked))) return; // behind coins
      var a = li.querySelector('a');
      var href = util.attrAbs(a, 'href');
      if (!/^https?:/.test(href) || /[{}]|%7B/i.test(href)) return;
      var name = util.txt(li.querySelector(C.chapterName)) || util.txt(a);
      var number = util.num(li.getAttribute('data-num'));
      out.push({ id: util.path(href), title: name, number: number == null ? util.num(name) : number, date: util.date(util.txt(li.querySelector(C.chapterDate))) });
    });
    return out;
  }

  function readerImages(text) {
    var m = /ts_reader\.run\(\s*(\{[\s\S]*?\})\s*\)\s*;?/.exec(text);
    if (!m) return [];
    var data;
    try { data = JSON.parse(m[1].replace(/!0\b/g, 'true').replace(/!1\b/g, 'false')); } catch (e) { return []; }
    var sources = data.sources || [];
    for (var i = 0; i < sources.length; i++) if (sources[i].images && sources[i].images.length) return sources[i].images;
    return [];
  }

  // some skins hand the pictures out through a second request
  async function secureImages(doc, ref) {
    var el = doc.querySelector('#comment_post_ID');
    if (!el || !el.value) return [];
    var r = await ctx.post(B() + '/wp-admin/admin-ajax.php', [['action', 'get_secure_chapter_images'], ['chapter_id', el.value]],
      { headers: { 'X-Requested-With': 'XMLHttpRequest', 'Referer': ref }, idempotent: true });
    var data = (r.json() || {}).data || {};
    if (data.status === 'locked') throw Object.assign(new Error('This chapter is locked by the site.'), { code: 'unsupported' });
    var holder = ctx.parse(String(data.content || ''), ref);
    return Array.prototype.map.call(holder.querySelectorAll('img'), util.img);
  }

  return {
    id: C.id, name: C.name, lang: C.lang || 'en', nsfw: !!C.nsfw, version: C.version || 1,
    baseUrl: C.baseUrl, mirrors: C.mirrors || [], retired: C.retired, note: C.note || '',

    popular: function (page) { return ordered('popular', page); },
    latest: function (page) { return ordered('update', page); },
    search: function (q, page) {
      if (!q) return ordered('popular', page);
      return listing(B() + (page > 1 ? '/page/' + page : '') + '/?s=' + encodeURIComponent(q));
    },

    details: async function (id) {
      var r = await ctx.get(B() + id);
      var doc = r.doc();
      var title = util.txt(doc.querySelector(C.dTitle));
      if (!title) throw fail('The page layout did not match (no title found). The site may have changed.');
      var desc = doc.querySelector(C.dDesc);
      var ps = desc ? Array.prototype.map.call(desc.querySelectorAll('p'), util.txt).filter(Boolean) : [];
      return {
        title: title,
        cover: util.img(doc.querySelector(C.dCover)),
        author: C.dAuthor ? util.txt(doc.querySelector(C.dAuthor)) : info(doc, /^(author|المؤلف)/i),
        artist: C.dArtist ? util.txt(doc.querySelector(C.dArtist)) : info(doc, /^(artist|الرسام)/i),
        status: util.status(C.dStatus ? util.txt(doc.querySelector(C.dStatus)) : info(doc, /^(status|الحالة)/i)),
        description: ps.length ? ps.join('\n\n') : util.txt(desc),
        genres: util.uniq(Array.prototype.map.call(doc.querySelectorAll(C.dGenre), util.txt)),
        chapters: chapters(doc),
        url: r.url
      };
    },

    pages: async function (chapterId) {
      var url = B() + chapterId;
      var r = await ctx.get(url);
      var list = C.securePages ? await secureImages(r.doc(), url) : readerImages(r.text);
      if (!list.length) list = Array.prototype.map.call(r.doc().querySelectorAll('#readerarea img'), util.img);
      var out = util.uniq(list.map(function (u) { return util.abs(u, url); }))
        .filter(function (u) { return !/^data:|readerarea\.svg/.test(u); })
        .map(function (u) { return { url: u, referer: url }; });
      if (!out.length) throw fail('No pages found in this chapter.');
      return out;
    }
  };
};
