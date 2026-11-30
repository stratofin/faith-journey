// 收集所有要翻譯的原文（繁體中文）與用到的經文出處。
// 輸出 tools/i18n/keys.json：{ keys: [原文...], verses: { 出處: 和合本原文 } }
// 用法：TSJS=<有 typescript 5 的路徑> node tools/i18n/extract.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const ts = createRequire(process.env.TSJS || import.meta.url)('typescript');

const CJK = /[㐀-鿿]/;
const keys = new Set();
const verses = {};

function files(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...files(p));
    else if (/\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) && !p.includes('/i18n/')) out.push(p);
  }
  return out;
}

const isScripture = (obj) => ts.isObjectLiteralExpression(obj) && obj.properties.some((x) => ts.isPropertyAssignment(x) && x.name.getText() === 'source' && x.initializer.getText().includes('scripture'));
const propText = (obj, name) => {
  const p = obj.properties.find((x) => ts.isPropertyAssignment(x) && x.name.getText() === name);
  return p && (ts.isStringLiteral(p.initializer) || ts.isNoSubstitutionTemplateLiteral(p.initializer)) ? p.initializer.text : null;
};

function scan(file, mode) {
  const src = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (n) => {
    if (ts.isObjectLiteralExpression(n) && isScripture(n)) {
      const ref = propText(n, 'reference'), text = propText(n, 'text');
      if (ref) verses[ref] ??= text ?? '';
      return;
    }
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && ['t', 'tr'].includes(n.expression.text)) {
      const a = n.arguments[0];
      if (a && (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a)) && CJK.test(a.text)) keys.add(a.text);
    }
    // shared：內容資料裡的中文字串（啟動時整批翻譯）
    if (mode === 'shared' && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && CJK.test(n.text)) {
      const p = n.parent;
      const isKey = (ts.isPropertyAssignment(p) && p.name === n) || ts.isLiteralTypeNode(p) || ts.isImportDeclaration(p);
      if (!isKey) keys.add(n.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

for (const f of files('apps/client/src')) scan(f, 'client');
for (const f of files('packages/shared/src')) scan(f, 'shared');
// 經文出處本身也可能出現在說明文字裡
const sorted = [...keys].sort();
fs.writeFileSync('tools/i18n/keys.json', JSON.stringify({ keys: sorted, verses }, null, 1) + '\n');
console.log('keys', sorted.length, 'chars', sorted.join('').length, 'verses', Object.keys(verses).length);
