// 一次性的轉換工具：把 apps/client 裡畫面上的中文字串包進 t()。
// 反覆執行直到沒有變化（先包最裡面的，再包外層的樣板字串）。
// 用法：node tools/i18n/wrap.mjs <檔案...>
import fs from 'node:fs';
import { createRequire } from 'node:module';
const ts = createRequire(process.env.TSJS || import.meta.url)('typescript');

const CJK = /[㐀-鿿豈-﫿]/;
const SKIP_CALLEE = new Set(['t', 'tv', 'tref', 'log', 'warn', 'error', 'info', 'debug', 'getItem', 'setItem', 'removeItem', 'require', 'querySelector', 'closest']);

function calleeName(call) {
  const e = call.expression;
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isPropertyAccessExpression(e)) return e.name.text;
  return '';
}

function isSkipped(node) {
  const p = node.parent;
  if (!p) return true;
  if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p)) return true;
  if ((ts.isPropertyAssignment(p) || ts.isPropertySignature(p) || ts.isMethodDeclaration(p) || ts.isPropertyDeclaration(p)) && p.name === node) return true;
  if (ts.isElementAccessExpression(p) && p.argumentExpression === node) return true;
  if (ts.isCaseClause(p)) return true;
  if (ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken].includes(p.operatorToken.kind)) return true;
  if (ts.isCallExpression(p) && SKIP_CALLEE.has(calleeName(p))) return true;
  if (ts.isEnumMember(p)) return true;
  // 經文物件 { source: 'scripture', reference, text }：由 tv() 依出處換譯本，不包 t()
  if (ts.isPropertyAssignment(p) && ts.isObjectLiteralExpression(p.parent) && p.parent.properties.some((x) => ts.isPropertyAssignment(x) && x.name.getText() === 'source' && x.initializer.getText().includes('scripture'))) return true;
  return false;
}

function hasCandidate(node, sf) {
  let found = false;
  const visit = (n) => {
    if (found) return;
    if (n !== node && candidate(n, sf)) { found = true; return; }
    ts.forEachChild(n, visit);
  };
  ts.forEachChild(node, visit);
  return found;
}

function candidate(n, sf) {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return CJK.test(n.text) && !isSkipped(n);
  if (ts.isTemplateExpression(n)) {
    if (ts.isTaggedTemplateExpression(n.parent)) return false;
    const lits = [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join('');
    return CJK.test(lits) && !isSkipped(n);
  }
  if (ts.isJsxText(n)) return CJK.test(n.text);
  return false;
}

const q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;

function transform(file) {
  const src = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits = [];
  const visit = (n) => {
    if (candidate(n, sf) && !hasCandidate(n, sf)) {
      const start = n.getStart(sf), end = n.getEnd();
      let rep;
      if (ts.isJsxText(n)) {
        const raw = src.slice(n.pos, n.end);
        const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
        const core = m[2].replace(/\s*\n\s*/g, ' ');
        edits.push({ start: n.pos + m[1].length, end: n.end - m[3].length, rep: `{t(${q(core)})}` });
        return;
      }
      if (ts.isTemplateExpression(n)) {
        let key = n.head.text; const vars = [];
        n.templateSpans.forEach((s, i) => { key += `{${i}}` + s.literal.text; vars.push(`${i}: ${s.expression.getText(sf)}`); });
        rep = `t(${q(key)}, { ${vars.join(', ')} })`;
      } else rep = `t(${q(n.text)})`;
      if (ts.isJsxAttribute(n.parent)) rep = `{${rep}}`;
      edits.push({ start, end, rep });
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  if (!edits.length) return false;
  let out = src;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.rep + out.slice(e.end);
  fs.writeFileSync(file, out);
  return true;
}

import path from 'node:path';
for (const f of process.argv.slice(2)) {
  let n = 0;
  while (transform(f) && n < 6) n++;
  if (!n) continue;
  // 加上 import { t } from '.../i18n'
  let s = fs.readFileSync(f, 'utf8');
  if (/from '(\.\.?\/)+i18n'/.test(s) || /from '\.\/index'/.test(s) && f.includes('/i18n/')) {
    if (!/import \{[^}]*\bt\b[^}]*\} from '(\.\.?\/)+i18n'/.test(s)) s = s.replace(/import \{([^}]*)\} from '((\.\.?\/)+i18n)';/, (m, a, b) => `import { t,${a}} from '${b}';`);
  } else {
    let rel = path.relative(path.dirname(f), 'apps/client/src/i18n');
    if (!rel.startsWith('.')) rel = './' + rel;
    const lines = s.split('\n');
    let last = -1;
    for (let i = 0; i < lines.length; i++) if (/^import .* from '.*';$/.test(lines[i]) || /^\} from '.*';$/.test(lines[i])) last = i;
    lines.splice(last + 1, 0, `import { t } from '${rel}';`);
    s = lines.join('\n');
  }
  fs.writeFileSync(f, s);
  console.log('wrapped', f, n);
}
