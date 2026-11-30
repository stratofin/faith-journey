// 產生 apps/client/src/i18n/verses.json：以出處（和合本書名）為鍵。
// 英文 BBE、韓文 개역한글(1961)、日文 口語訳(1955) 來自 verses-src.json（見 docs/I18N.md）；
// 簡體由和合本原文經 OpenCC 轉換。
import fs from 'node:fs';
import * as OpenCC from 'opencc-js';
const conv = OpenCC.Converter({ from: 'tw', to: 'cn' });
const src = JSON.parse(fs.readFileSync('tools/i18n/verses-src.json', 'utf8'));
const { verses } = JSON.parse(fs.readFileSync('tools/i18n/keys.json', 'utf8'));
for (const [ref, d] of Object.entries(src)) {
  d['zh-Hans'] = { reference: d['zh-Hans']?.reference ?? conv(ref), text: conv(verses[ref] ?? '') };
}
const missing = Object.keys(verses).filter((r) => !src[r]);
if (missing.length) console.warn('沒有譯本的出處（會顯示和合本）：', missing);
fs.writeFileSync('apps/client/src/i18n/verses.json', JSON.stringify(src, null, 1) + '\n');
console.log('verses', Object.keys(src).length);
