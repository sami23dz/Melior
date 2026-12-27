// Packs sources/ into one signed file that the app downloads. Usage: node tools/publish.js <out file>
// Needs SOURCES_SIGNING_KEY (the private key, PEM text). `npm test` checks the sources; this step only signs.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const assets = path.join(__dirname, '../sources');
const RUNTIME_API = 1; // same number as SourceBundle.RUNTIME_API

function collect() {
  const files = {};
  for (const dir of ['js', 'plugins'])
    for (const f of fs.readdirSync(path.join(assets, dir)).sort()) files[dir + '/' + f] = fs.readFileSync(path.join(assets, dir, f), 'utf8');
  return files;
}

// Every listed source must start, and agree with the list about its address.
function check() {
  const { makeSource } = require('./harness');
  for (const m of JSON.parse(fs.readFileSync(path.join(assets, 'plugins/index.json'), 'utf8'))) {
    const d = makeSource(m.id, () => null).declared();
    if (d.id !== m.id || d.baseUrl !== m.baseUrl) throw new Error(`${m.file}: id or address differs from index.json`);
  }
}

function pack(seq, privateKey, files = collect()) {
  const payload = JSON.stringify({ seq, api: RUNTIME_API, files });
  return crypto.sign('sha256', Buffer.from(payload, 'utf8'), privateKey).toString('hex') + '\n' + payload;
}

if (require.main === module) {
  const out = process.argv[2], key = process.env.SOURCES_SIGNING_KEY;
  if (!out || !key) { console.error('Usage: SOURCES_SIGNING_KEY=... node publish-sources.js <out file>'); process.exit(1); }
  const seq = Number(execFileSync('git', ['log', '-1', '--format=%ct', '--', '.'], { cwd: assets }).toString().trim());
  fs.writeFileSync(out, pack(seq, key));
  console.log('wrote', out, 'version', seq);
}
module.exports = { pack, collect, check };
