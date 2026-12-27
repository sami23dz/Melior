const assert = require('assert'), crypto = require('crypto');
const { pack, collect, check } = require('./publish');

check();
const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const text = pack(123, privateKey);
const cut = text.indexOf('\n'), sig = Buffer.from(text.slice(0, cut), 'hex'), payload = text.slice(cut + 1);
assert(crypto.verify('sha256', Buffer.from(payload), publicKey, sig));
assert(!crypto.verify('sha256', Buffer.from(payload.replace('"seq":123', '"seq":999')), publicKey, sig));
const o = JSON.parse(payload);
assert.deepEqual(o.files, collect());
for (const f of ['js/runtime.js', 'js/madara.js', 'plugins/index.json', 'plugins/teamx.js']) assert(o.files[f], f);
console.log('bundle ok');
