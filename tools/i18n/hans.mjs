// 由繁體原文自動轉成簡體（OpenCC 台灣 → 大陸，含常用詞轉換）。
// 用法：node tools/i18n/hans.mjs（先跑 extract.mjs）
import fs from 'node:fs';
import * as OpenCC from 'opencc-js';
const conv = OpenCC.Converter({ from: 'twp', to: 'cn' });
const { keys } = JSON.parse(fs.readFileSync('tools/i18n/keys.json', 'utf8'));
const out = {};
for (const k of keys) {
  const v = conv(k);
  if (v !== k) out[k] = v;
}
fs.writeFileSync('apps/client/src/i18n/dict/zh-Hans.json', JSON.stringify(out, null, 1) + '\n');
console.log('zh-Hans', Object.keys(out).length);
