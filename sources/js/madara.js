/* Madara (WordPress manga theme) engine. Selectors and request shapes follow the Keiyoushi multisrc implementation. */
Engines.madara = function (cfg) {
  var C = {
    mangaSub: 'manga', listMode: 'ajax', chapterMode: 'page', pageSize: 25, filterNonManga: true, hasLatest: true, popularPath: null,
    archive: 'div.page-item-detail, .manga__item, .c-tabs-item__content',
    searchCard: '.c-tabs-item__content',
    urlSel: '.post-title a', titleSel: null,
    dTitle: 'div.post-title h3, div.post-title h1, #manga-title > h1',
    dAuthor: 'div.author-content > a, div.manga-authors > a',
    dArtist: 'div.artist-content > a',
    dStatus: null,
    dDesc: 'div.description-summary div.summary__content, div.summary_content div.post-content_item > h5 + div, div.summary_content div.manga-excerpt',
    dThumb: 'div.summary_image img',
    dGenre: 'div.genres-content a',
    dTag: 'div.tags-content a',
    chapterItem: 'li.wp-manga-chapter', chapterUrl: 'a', chapterName: null, chapterDate: 'span.chapter-release-date',
    pageSel: 'div.page-break, li.blocks-gallery-item, .reading-content .text-left',
    nextSel: 'div.nav-previous, a.nextpostslink, #navigation-ajax',
    pageImgNot: null
  };
  Object.keys(cfg).forEach(function (k) { C[k] = cfg[k]; });

  var forceArchive = false, emptyAjax = 0, goodMode = null, firstSeen = {};
  var ADULT = /^(adults?( only| content)?|mature 18\+|18\+|\+18|r-?18|smut|hentai|erotica|porn(ographic)?)$|للكبار|للبالغين|إباحي|اباحي/i;
  var UPDATING = /updating|atualizando|قيد التحديث|غير معروف/i;

  function B() { return String(ctx.base || C.baseUrl).replace(/\/+$/, ''); }
  function sub() { return '/' + C.mangaSub + '/'; }
  function xhrHeaders(ref) { return { 'X-Requested-With': 'XMLHttpRequest', 'Referer': ref || (B() + '/') }; }

  function cardToItem(el) {
    var link = el.querySelector(C.urlSel);
    if (!link) return null;
    var href = util.attrAbs(link, 'href');
    if (!href) return null;
    var title = C.titleSel ? util.txt(el.querySelector(C.titleSel)) : util.txt(link);
    var img = el.matches('img') ? el : el.querySelector('img');
    var item = { id: util.path(href), title: title, cover: util.img(img) };
    if (Array.prototype.some.call(el.querySelectorAll('.manga-title-badges, .mg_genres a'), function (t) { return ADULT.test(util.txt(t)); })) item.adult = true;
    return item;
  }

  function parseArchive(doc) {
    var els = doc.querySelectorAll(C.archive);
    if (!els.length) els = doc.querySelectorAll(C.searchCard);
    var out = [], seen = {};
    Array.prototype.forEach.call(els, function (el) {
      var it = cardToItem(el);
      if (it && it.title && !seen[it.id]) { seen[it.id] = 1; out.push(it); }
    });
    return out;
  }

  async function ajaxList(page, mode, query) {
    var f = [
      ['action', 'madara_load_more'], ['page', String(page - 1)], ['template', 'madara-core/content/content-archive'],
      ['vars[paged]', '1'], ['vars[template]', 'archive'], ['vars[posts_per_page]', String(C.pageSize)],
      ['vars[post_type]', 'wp-manga'], ['vars[post_status]', 'publish'], ['vars[manga_archives_item_layout]', 'big_thumbnail']
    ];
    if (C.filterNonManga) f.push(['vars[meta_query][0][key]', '_wp_manga_chapter_type'], ['vars[meta_query][0][value]', 'manga']);
    function sort(key) { f.push(['vars[orderby]', 'meta_value_num'], ['vars[meta_key]', key], ['vars[order]', 'DESC']); }
    if (mode === 'popular') sort('_wp_manga_views');
    else if (mode === 'latest') sort('_latest_update');
    else if (query) f.push(['vars[s]', query]);
    var r = await ctx.post(B() + '/wp-admin/admin-ajax.php', f, { headers: xhrHeaders(), idempotent: true });
    var items = parseArchive(r.doc());
    return { items: items, hasNext: moreAfter(items, 'ajax|' + mode + '|' + (query || ''), page) };
  }

  // Sites do not all honour the page size, so "a full page" is no sign there is another. Any result means maybe; an empty one ends it.
  // A site that ignores the page number and answers with page 1 again is caught by comparing the first title with the page before.
  function moreAfter(items, key, page) {
    if (!items.length) return false;
    var first = items[0].id, prev = firstSeen[key + '|' + (page - 1)];
    firstSeen[key + '|' + page] = first;
    return !(page > 1 && prev === first);
  }

  async function archiveList(page, order, path, query) {
    var u;
    if (query) {
      u = B() + '/' + (page > 1 ? 'page/' + page + '/' : '') + '?s=' + encodeURIComponent(query) + '&post_type=wp-manga';
    } else {
      u = B() + (path || sub()) + (page > 1 ? 'page/' + page + '/' : '') + (order ? '?m_orderby=' + order : '');
    }
    var doc = (await ctx.get(u)).doc();
    return { items: parseArchive(doc), hasNext: !!doc.querySelector(C.nextSel) };
  }

  async function list(page, mode, query) {
    if (C.listMode === 'ajax' && !forceArchive) {
      var r = await ajaxList(page, mode, query);
      if (r.items.length) { emptyAjax = 0; return r; }
      if (page > 1 || mode === 'search') return r;
      // One empty answer can be a hiccup or a check page; two in a row mean this site does not serve the AJAX list.
      if (++emptyAjax < 2) return r;
      forceArchive = true;
    }
    if (mode === 'popular') return archiveList(page, C.popularPath != null ? '' : 'views', C.popularPath || sub());
    if (mode === 'latest') return archiveList(page, 'latest', sub());
    return archiveList(page, '', sub(), query);
  }

  function mangaId(doc) {
    var a = doc.querySelector('[id^=manga-chapters-holder]');
    if (a && a.getAttribute('data-id')) return a.getAttribute('data-id');
    a = doc.querySelector('input.rating-post-id');
    if (a && a.value) return a.value;
    a = doc.querySelector('a[data-post]');
    if (a && a.getAttribute('data-post')) return a.getAttribute('data-post');
    a = doc.querySelector('link[rel=shortlink]');
    var m = a && /\?p=(\d+)/.exec(a.getAttribute('href') || '');
    return m ? m[1] : null;
  }

  function parseChapters(doc) {
    var out = [];
    Array.prototype.forEach.call(doc.querySelectorAll(C.chapterItem), function (el) {
      var link = el.querySelector(C.chapterUrl);
      var href = util.attrAbs(link, 'href');
      if (!href || /\/n-a\/?$/.test(href)) return; // empty placeholder rows
      var name = C.chapterName ? util.txt(el.querySelector(C.chapterName)) : util.txt(link);
      var img = el.querySelector('img:not(.thumb)');
      var spanA = el.querySelector('span a');
      var dateStr = (img && img.getAttribute('alt') && img.getAttribute('alt').trim()) ||
        (spanA && spanA.getAttribute('title') && spanA.getAttribute('title').trim()) ||
        util.txt(el.querySelector(C.chapterDate));
      out.push({ id: util.path(href), title: name, number: util.num(name), date: util.date(dateStr) });
    });
    return out;
  }

  async function fetchChapters(path, postId, doc, mode) {
    var ref = B() + path;
    if (mode === 'page') return parseChapters(doc);
    if (mode === 'admin-ajax') {
      if (!postId) return [];
      var r = await ctx.post(B() + '/wp-admin/admin-ajax.php', [['action', 'manga_get_chapters'], ['manga', postId]], { headers: xhrHeaders(ref), idempotent: true });
      return parseChapters(r.doc());
    }
    if (mode === 'manga-ajax') {
      var r2 = await ctx.post(B() + path.replace(/\/?$/, '/') + 'ajax/chapters/', '', { headers: xhrHeaders(ref), idempotent: true });
      return parseChapters(r2.doc());
    }
    if (mode === 'manga-ajax-paginated') {
      var all = [], last = null;
      for (var p = 1; p <= 200; p++) {
        var rp = await ctx.post(B() + path.replace(/\/?$/, '/') + 'ajax/chapters/?t=' + p, '', { headers: xhrHeaders(ref), soft: true, idempotent: true });
        if (rp.status === 404) break;
        if (!rp.ok) throw new Error('HTTP ' + rp.status);
        var ch = parseChapters(rp.doc());
        if (!ch.length || ch[ch.length - 1].id === last) break;
        all = all.concat(ch);
        last = ch[ch.length - 1].id;
      }
      return all;
    }
    if (mode === 'query') {
      var slug = path.replace(/\/+$/, '').split('/').pop();
      var rq = await ctx.post(B() + '/index.php', [['manga-core', slug], ['manga_ajax', '1'], ['maction', 'get_chapters']], { headers: xhrHeaders(ref), idempotent: true });
      return parseChapters(rq.doc());
    }
    return [];
  }

  function listText(doc, sel) {
    return util.uniq(Array.prototype.map.call(doc.querySelectorAll(sel), util.txt)).filter(function (t) { return !UPDATING.test(t); });
  }

  return {
    id: C.id, name: C.name, lang: C.lang || 'ar', nsfw: !!C.nsfw, version: C.version || 1,
    baseUrl: C.baseUrl, mirrors: C.mirrors || [], retired: C.retired, note: C.note || '',

    popular: function (page) { return list(page, 'popular'); },
    latest: C.hasLatest ? function (page) { return list(page, 'latest'); } : undefined,
    search: function (q, page) { return list(page, 'search', q); },

    details: async function (id) {
      var r = await ctx.get(B() + id);
      var doc = r.doc();
      var titleEl = doc.querySelector(C.dTitle);
      var title = util.own(titleEl);
      var descEl = doc.querySelector(C.dDesc);
      var desc = '';
      if (descEl) {
        var ps = descEl.querySelectorAll('p');
        desc = ps.length ? Array.prototype.map.call(ps, util.txt).filter(Boolean).join('\n\n') : util.txt(descEl);
      }
      Array.prototype.forEach.call(doc.querySelectorAll('.post-content_item'), function (it) {
        var head = util.txt(it.querySelector('.summary-heading'));
        if (/alt|بديل|الأسماء|اسماء|أسماء/i.test(head)) {
          var alt = util.own(it.querySelector('.summary-content'));
          if (alt && !UPDATING.test(alt)) desc = (desc ? desc + '\n\n' : '') + alt;
        }
      });
      var statusEls = C.dStatus ? doc.querySelectorAll(C.dStatus) : [];
      var statusText = '';
      if (statusEls.length) statusText = util.txt(statusEls[statusEls.length - 1]);
      else {
        var ps2 = doc.querySelector('.post-status .summary-content');
        var all = doc.querySelectorAll('div.summary-content');
        statusText = util.txt(ps2 || all[all.length - 1]);
      }
      if (!title) throw Object.assign(new Error('The page layout did not match (no title found). The site may have changed.'), { code: 'parse' });
      var postId = mangaId(doc);
      var order = [goodMode || C.chapterMode, C.chapterMode, 'page', 'manga-ajax', 'admin-ajax'];
      var chapters = [];
      var lastErr = null;
      for (var i = 0; i < order.length && !chapters.length; i++) {
        if (order.indexOf(order[i]) !== i) continue;
        try { chapters = await fetchChapters(id, postId, doc, order[i]); if (chapters.length) goodMode = order[i]; } catch (e) { lastErr = e; }
      }
      if (!chapters.length && lastErr) throw lastErr;
      return {
        title: title,
        cover: util.img(doc.querySelector(C.dThumb)),
        author: listText(doc, C.dAuthor).join(', '),
        artist: listText(doc, C.dArtist).join(', '),
        status: util.status(statusText),
        description: desc,
        genres: util.uniq(listText(doc, C.dGenre).concat(listText(doc, C.dTag))),
        chapters: chapters,
        url: r.url
      };
    },

    pages: async function (chapterId) {
      var url = B() + chapterId;
      var doc = (await ctx.get(url)).doc();
      if (doc.querySelector('#single-pager')) {
        doc = (await ctx.get(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'style=list')).doc();
      }
      if (doc.querySelector('#chapter-protector-data')) throw Object.assign(new Error('This chapter is encrypted by the site (not supported yet).'), { code: 'unsupported' });
      var out = [], seen = {};
      Array.prototype.forEach.call(doc.querySelectorAll(C.pageSel), function (el) {
        if (el.querySelector('.blocks-gallery-item')) return; // a gallery wrapper: its items are matched on their own
        var img = el.matches('img') ? el : el.querySelector('img');
        if (!img) return;
        if (C.pageImgNot && img.matches(C.pageImgNot)) return;
        var src = util.img(img);
        if (src && !seen[src]) { seen[src] = 1; out.push({ url: src, referer: url }); }
      });
      if (!out.length) throw Object.assign(new Error('No pages found in this chapter.'), { code: 'parse' });
      return out;
    }
  };
};
