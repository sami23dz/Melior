const { makeSource } = require('./harness');
const assert = require('assert');
(async () => {
  // --- mangaswat (JSON API)
  let s = makeSource('mangaswat', (req) => {
    const u = req.url;
    if (u.includes('/series/?order_by')) return { status: 200, url: u, headers: {}, text: JSON.stringify({ results: [{ id: 7, title: 'Hi', poster: { medium: 'http://c/1.jpg' } }], next: 'x' }) };
    if (u.includes('/chapters/?serie=')) return { status: 200, url: u, headers: {}, text: JSON.stringify({ results: [{ id: 1, chapter: '12', created_at: '2024-01-02T00:00:00Z' }], next: null }) };
    if (u.match(/\/series\/7\/$/)) return { status: 200, url: u, headers: {}, text: JSON.stringify({ title: 'Hi', poster: { medium: 'c' }, author: { name: 'A' }, status: { name: 'ongoing' }, story: 's', genres: [{ name: 'g' }] }) };
    if (u.match(/\/chapters\/1\/$/)) return { status: 200, url: u, headers: {}, text: JSON.stringify({ images: [{ image: 'http://i/1.jpg' }] }) };
  });
  let r = await s.call('popular', [1]); assert(r.ok, JSON.stringify(r)); assert.equal(r.value.items[0].title, 'Hi'); assert(r.value.hasNext);
  r = await s.call('details', ['7']); assert(r.ok, JSON.stringify(r)); assert.equal(r.value.chapters[0].number, 12); assert.equal(r.value.status, 'ongoing');
  r = await s.call('pages', ['1']); assert(r.ok); assert.equal(r.value[0].url, 'http://i/1.jpg');
  r = await s.call('nope', []); assert(!r.ok && r.code === 'unsupported');
  console.log('mangaswat ok');

  // --- madara (HTML): 3asq-like archive + details + chapters + pages
  const archive = `<div class="page-item-detail"><div class="post-title"><a href="/manga/foo/">Foo Title</a></div><img data-src="/c/foo.jpg"></div>
    <div class="page-item-detail"><div class="post-title"><a href="https://3asq.online/manga/bar/">Bar</a></div><img src="/c/bar.jpg"><span class="manga-title-badges">Adult</span></div><a class="nextpostslink" href="#"></a>`;
  const detail = `<html><head><link rel="shortlink" href="https://3asq.online/?p=99"></head><body>
    <div class="post-title"><h1>Foo Title <span>HOT</span></h1></div>
    <div class="author-content"><a>Auth</a></div><div class="summary_image"><img data-src="/t.jpg"></div>
    <div class="genres-content"><a>Action</a><a>Drama</a></div>
    <div class="description-summary"><div class="summary__content"><p>Hello</p><p>World</p></div></div>
    <div class="post-status"><div class="summary-content">OnGoing</div></div></body></html>`;
  const chapters = `<li class="wp-manga-chapter"><a href="/manga/foo/chapter-2/">Chapter 2</a><span class="chapter-release-date"><i>2 days ago</i></span></li>
    <li class="wp-manga-chapter"><a href="/manga/foo/chapter-1/">Chapter 1</a><span class="chapter-release-date"><i>January 5, 2024</i></span></li>`;
  const chPage = `<div class="reading-content"><div class="page-break"><img data-src=" /p/1.jpg "></div><div class="page-break"><img src="/p/2.jpg"></div></div>`;
  s = makeSource('manga3asq', (req) => {
    const u = req.url, ok = (t) => ({ status: 200, url: u, headers: {}, text: t });
    if (u.includes('/manga/foo/ajax/chapters/')) return u.includes('t=1') ? ok(chapters) : { status: 404, url: u, text: '', headers: {} };
    if (u.endsWith('/manga/foo/')) return ok(detail);
    if (u.includes('/manga/foo/chapter-2')) return ok(chPage);
    if (u.includes('3asq.online/manga/') || u.includes('?s=')) return ok(archive);
  });
  r = await s.call('popular', [1]); assert(r.ok, JSON.stringify(r)); console.log(JSON.stringify(r.value));
  assert.equal(r.value.items.length, 2); assert.equal(r.value.items[1].adult, true); assert(!r.value.items[0].adult); assert.equal(r.value.items[0].id, '/manga/foo/'); assert.equal(r.value.items[0].cover, 'https://3asq.online/c/foo.jpg'); assert(r.value.hasNext);
  r = await s.call('details', ['/manga/foo/']); assert(r.ok, JSON.stringify(r)); console.log(JSON.stringify(r.value));
  assert.equal(r.value.title, 'Foo Title'); assert.equal(r.value.chapters.length, 2); assert.equal(r.value.genres.length, 2); assert.equal(r.value.description, 'Hello\n\nWorld');
  r = await s.call('pages', ['/manga/foo/chapter-2/']); assert(r.ok, JSON.stringify(r)); console.log(JSON.stringify(r.value));
  assert.equal(r.value.length, 2);
  // errors
  s = makeSource('mangalionz', (req) => ({ status: 429, url: req.url, text: '', headers: { 'retry-after': '120' } }));
  r = await s.call('popular', [1]); console.log(JSON.stringify(r)); assert(!r.ok && r.code === 'ratelimit');
  s = makeSource('mangalionz', (req) => ({ status: 403, url: req.url, text: '<title>Just a moment...</title>', headers: {} }));
  r = await s.call('popular', [1]); console.log(JSON.stringify(r)); assert(!r.ok && r.code === 'challenge');
  s = makeSource('mangalek', () => null);
  const d = s.declared(); assert.equal(d.id, 'mangalek'); assert(d.mirrors.length === 5); assert(d.caps.search && d.caps.latest);
  console.log('meta ok');
  console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
