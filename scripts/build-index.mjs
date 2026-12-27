// 產生 docs/程式架構/檔案索引.md：src/ 每個檔案一行（行數、用途、匯出、類別方法）。
// 用途取自檔案裡第一段說明註解，所以新檔案開頭寫一句話說明就會出現在索引。
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const files = [];
const walk = (dir) => {
  for (const n of readdirSync(dir).sort()) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(js|jsx|css)$/.test(n)) files.push(p);
  }
};
walk(join(ROOT, 'src'));

const summary = (s) => {
  const m = s.match(/\/\*\*?([\s\S]*?)\*\/|(?:^|\n)\s*\/\/\s*(.+)/);
  if (!m) return '';
  const line = (m[1] ?? m[2]).split('\n').map((l) => l.replace(/^\s*\*?\s?/, '').trim()).find(Boolean) || '';
  return line.replace(/\|/g, '／').slice(0, 90);
};

let out = `# 檔案索引（自動產生，不要手改）

> \`npm run docs:index\` 重新產生（\`npm run check-docs\` 會順便跑）。找「某個功能在哪個檔」先 Grep 這份，再只讀那個檔。
> 格式：檔案（行數）｜用途｜匯出。超過 200 行的檔先 Grep 函式名，再讀那一段。
`;
let dir = null;
for (const f of files) {
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  const d = rel.slice(0, rel.lastIndexOf('/'));
  if (d !== dir) out += `\n## ${(dir = d)}/\n\n`;
  const s = readFileSync(f, 'utf8');
  const ex = [...s.matchAll(/export (?:default )?(?:async )?(?:function\*?|class|const|let) (\w+)/g)].map((m) => m[1]);
  out += `- **${rel.slice(d.length + 1)}**（${s.split('\n').length}）${summary(s) || '—'}${ex.length ? `｜${ex.slice(0, 8).join(', ')}${ex.length > 8 ? '…' : ''}` : ''}\n`;
}
writeFileSync(join(ROOT, 'docs/程式架構/檔案索引.md'), out);
console.log(`檔案索引：${files.length} 個檔案`);
