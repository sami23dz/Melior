const THUMB = 'thumbnail_';

function B() { return ctx.base.replace(/\/+$/, ''); }
function pageQ(p) { return p > 1 ? '?page=' + p : ''; }
function hasNext(doc) { return !!doc.querySelector('a[rel=next]'); }
function imgOf(el) { return el ? (util.attrAbs(el, 'data-src') || util.attrAbs(el, 'src')) : ''; }

function gridItems(doc) {
  return Array.prototype.map.call(doc.querySelectorAll('div.listupd div.bsx'), el => {
    const a = el.querySelector('a');
    return a ? { id: util.path(util.attrAbs(a, 'href')), title: (a.getAttribute('title') || '').trim(), cover: imgOf(el.querySelector('img')) } : null;
  }).filter(Boolean);
}

function smallAfter(doc, label) {
  for (const box of doc.querySelectorAll('.full-list-info')) {
    const s = box.querySelectorAll('small');
    if (s.length > 1 && s[0].textContent.indexOf(label) >= 0) return util.txt(s[1]);
  }
  return '';
}

function chapterRows(doc) {
  const out = [];
  doc.querySelectorAll('div.chapter-card').forEach(el => {
    if (el.querySelector('span.locked')) return;
    const a = el.querySelector('a');
    if (!a) return;
    const n = el.getAttribute('data-number') || '';
    const t = util.txt(el.querySelector('div.chapter-info div.chapter-title'));
    const same = [n, 'الفصل ' + n, 'الفصل رقم ' + n];
    const secs = parseInt(el.getAttribute('data-date'), 10);
    out.push({
      id: util.path(util.attrAbs(a, 'href')),
      title: ('الفصل ' + n + (t && same.indexOf(t) < 0 ? ' - ' + t : '')).trim(),
      number: util.num(n),
      date: secs ? secs * 1000 : 0
    });
  });
  return out;
}

registerSource({
  id: 'teamx', name: 'Team X', lang: 'ar', version: 1,
  baseUrl: 'https://fareeqx.com',
  retired: ['https://olympustaff.com'],

  async popular(page) {
    const doc = (await ctx.get(B() + '/series/' + pageQ(page))).doc();
    return { items: gridItems(doc), hasNext: hasNext(doc) };
  },

  async latest(page) {
    const doc = (await ctx.get(B() + (page > 1 ? '/' + pageQ(page) : '/'))).doc();
    const items = [];
    doc.querySelectorAll('div.last-chapter div.box').forEach(el => {
      const a = el.querySelector('div.info a');
      if (!a) return;
      const img = el.querySelector('div.imgu img');
      items.push({
        id: util.path(util.attrAbs(a, 'href')),
        title: util.txt(a.querySelector('h3')),
        cover: img ? util.attrAbs(img, 'src').replace(THUMB, '') : ''
      });
    });
    return { items, hasNext: hasNext(doc) };
  },

  async search(query, page) {
    if (!query) return this.popular(page);
    const doc = (await ctx.get(B() + '/search?keyword=' + encodeURIComponent(query))).doc();
    const items = Array.prototype.map.call(doc.querySelectorAll('div.tx-grid a.tx-card'), el => {
      const img = el.querySelector('img');
      return { id: util.path(util.attrAbs(el, 'href')), title: util.txt(el.querySelector('h3')), cover: img ? util.attrAbs(img, 'src').replace(THUMB, '') : '' };
    });
    return { items, hasNext: false };
  },

  async details(id) {
    const r = await ctx.get(B() + id);
    const doc = r.doc();
    let desc = util.txt(doc.querySelector('div.review-content'));
    const author = smallAfter(doc, 'الرسام');
    const chapters = chapterRows(doc);
    let last = 1;
    doc.querySelectorAll('ul.pagination a.page-link').forEach(a => { const n = parseInt(util.txt(a), 10); if (n > last) last = n; });
    // Three pages at a time: a long series has dozens, and all at once looks like an attack to the site.
    for (let p = 2; p <= last; p += 3) {
      const batch = [];
      for (let q = p; q < p + 3 && q <= last; q++) batch.push(ctx.get(B() + id + '?page=' + q).then(x => chapterRows(x.doc())));
      (await Promise.all(batch)).forEach(rows => rows.forEach(c => chapters.push(c)));
    }
    return {
      title: util.txt(doc.querySelector('div.author-info-title h1')),
      cover: util.attrAbs(doc.querySelector('div.text-right img'), 'src'),
      author: author && author !== 'غير معروف' ? author : '',
      status: util.status(smallAfter(doc, 'الحالة')),
      description: desc,
      genres: util.uniq(Array.prototype.map.call(doc.querySelectorAll('div.review-author-info a'), util.txt)),
      chapters,
      url: r.url
    };
  },

  async pages(chapterId) {
    const doc = (await ctx.get(B() + chapterId)).doc();
    const out = [];
    doc.querySelectorAll('div.image_list canvas[data-src], div.image_list img[src]').forEach(el => {
      const u = el.hasAttribute('src') ? util.attrAbs(el, 'src') : util.attrAbs(el, 'data-src');
      if (u) out.push({ url: u, referer: B() + chapterId });
    });
    if (!out.length) throw Object.assign(new Error('No pages found in this chapter.'), { code: 'parse' });
    return out;
  }
});
