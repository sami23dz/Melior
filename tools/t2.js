const { makeSource } = require('./harness');
const assert = require('assert');
const card = (h) => `<div class="page-item-detail"><div class="post-title"><a href="${h}/manga/foo/">Foo</a></div></div>`;
const shield = '<html><title>One moment, please...</title><script>var u="/z0f76a1d14fd21a8fb5fd0d03e0fdc3d3cedae52f?wsidchk=1"</script></html>';
const res = (req, text, status = 200) => ({ status, url: req.url, text, headers: { 'content-type': 'text/html; charset=UTF-8' } });

(async () => {
  // moved sites: a remembered old address is swapped for the current one
  for (const [id, old] of [
    ['mangalek', 'https://mangalik.net'],
    ['mangastarz', 'https://starzmanga.com'],
    ['teamx', 'https://olympustaff.com'],
  ]) {
    const now = makeSource(id, () => null).meta.baseUrl;
    assert.notEqual(now, old);
    const s = makeSource(id, (req) => res(req, card(now) + '<div class="listupd"><div class="bsx"><a href="/series/foo" title="Foo"></a></div></div>'));
    assert.equal(s.declared().baseUrl, now, id + ' plugin address');
    const r = await s.call('popular', [1], true, old);
    assert(r.ok, JSON.stringify(r));
    assert(s.log.every(l => l.includes(now)), id + ' still calls the old address: ' + s.log[0]);
  }
  console.log('moved domains ok');

  // the "One moment, please..." check comes back as 200: it must be reported, not read as an empty list
  let s = makeSource('mangaspark', (req) => res(req, shield));
  let r = await s.call('popular', [1]);
  assert(!r.ok && r.code === 'challenge', JSON.stringify(r));

  // asked for by a person: the browser check opens on the site itself, then the request is repeated
  let passed = false; const opened = [];
  s = makeSource('mangaspark', (req) => res(req, passed ? card('https://sparkmanga.net') : shield), async (u) => { opened.push(u); passed = true; return true; });
  r = await s.call('popular', [1], false);
  assert(r.ok && r.value.items.length === 1, JSON.stringify(r));
  assert.deepEqual(opened, ['https://sparkmanga.net/']);
  console.log('webshield ok');
})().catch(e => { console.error(e.message || e); process.exit(1); });
