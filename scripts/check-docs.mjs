// 文件檢查：CLAUDE.md 和 docs/ 底下所有 .md 寫到的檔案路徑、函式名稱、文件連結，是不是都還存在。
// 用法：node scripts/check-docs.mjs（或 npm run check-docs）。有過時的項目會列出來，並以代碼 1 結束。
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const DOCS = ['CLAUDE.md'];
(function walkDocs(dir) {
  for (const name of readdirSync(join(ROOT, dir))) {
    const p = dir + '/' + name;
    if (statSync(join(ROOT, p)).isDirectory()) walkDocs(p);
    else if (name.endsWith('.md')) DOCS.push(p);
  }
})('docs');

// 收集 src/ 底下所有程式檔
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(js|jsx|css)$/.test(name)) files.push(p.replace(/\\/g, '/'));
  }
})(join(ROOT, 'src'));
const byName = new Map();
for (const f of files) {
  const b = basename(f);
  if (!byName.has(b)) byName.set(b, []);
  byName.get(b).push(f);
}

/** 文件裡的路徑對應到哪些實際檔案（路徑可能從 src/、game/ 或只寫檔名開始） */
function resolve(ref) {
  const clean = ref.replace(/^src\//, '');
  const hits = (byName.get(basename(clean)) || []).filter((f) => f.endsWith('/' + clean) || f.endsWith(clean));
  if (hits.length) return hits;
  return existsSync(join(ROOT, ref)) ? [join(ROOT, ref)] : [];
}

const problems = [];
for (const doc of DOCS) {
  const path = join(ROOT, doc);
  if (!existsSync(path)) continue;
  const lines = readFileSync(path, 'utf8').split('\n');
  lines.forEach((line, i) => {
    // 1) 反引號裡的檔案路徑
    for (const m of line.matchAll(/`([\w./-]+\.(?:js|jsx|css|md))`/g)) {
      if (/xxx/i.test(m[1])) continue; // 範例用的佔位名稱
      if (/新增\s*$/.test(line.slice(0, m.index))) continue; // 「新增 `x.js`」是預計要做的檔案
      if (!resolve(m[1]).length) problems.push(`${doc}:${i + 1} 找不到檔案 ${m[1]}`);
    }
    // 0) Markdown 連結 [文字](相對路徑)：連到的文件或資料夾要存在
    for (const m of line.matchAll(/\]\(([^)#\s]+)\)/g)) {
      if (/^https?:/.test(m[1])) continue;
      if (!existsSync(join(ROOT, dirname(doc), decodeURI(m[1])))) problems.push(`${doc}:${i + 1} 連結失效 ${m[1]}`);
    }
    // 2) 「檔案 › `名稱`、`名稱`」或「檔案（`名稱`、`名稱`）」：名稱要出現在那個檔案裡
    for (const m of line.matchAll(/`([\w./-]+\.(?:js|jsx))`\s*(?:›|（)\s*((?:`[^`]+`[、，,\s/]*)+)/g)) {
      const targets = resolve(m[1]);
      if (!targets.length) continue;
      const src = targets.map((t) => readFileSync(t, 'utf8')).join('\n');
      for (const n of m[2].matchAll(/`([^`]+)`/g)) {
        for (const id of n[1].split(/[\s/]+/)) {
          const name = id.replace(/\(.*$/, '').replace(/^\w+\./, '');
          if (!/^[A-Za-z_$][\w$]*$/.test(name)) continue;
          if (!new RegExp(`\\b${name.replace(/\$/g, '\\$')}\\b`).test(src)) problems.push(`${doc}:${i + 1} ${m[1]} 裡找不到 ${name}`);
        }
      }
    }
  });
}

if (problems.length) {
  console.log(`文件有 ${problems.length} 處過時：\n` + problems.map((p) => '  - ' + p).join('\n'));
  process.exit(1);
}
console.log('文件檢查通過：寫到的檔案與函式都存在。');
