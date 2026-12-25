/**
 * 构建：src/ → dist/（可直接 wrangler pages deploy）
 */
import { mkdir, rm, copyFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const dist = path.join(root, 'dist');

await rm(dist, { recursive: true, force: true });
await mkdir(path.join(dist, 'content'), { recursive: true });

const mod = await import(pathToFileURL(path.join(src, 'content.mjs')).href);
const course = mod.default;
if (!course.chapters?.length) throw new Error('课程内容为空');
const ids = new Set();
for (const c of course.chapters) {
  if (!c.id) throw new Error('章节缺少 id：' + c.title);
  if (ids.has(c.id)) throw new Error('章节 id 重复：' + c.id);
  ids.add(c.id);
  (c.blocks || []).forEach((b) => {
    if (b.type === 'code' && typeof b.code === 'string') {
      b.code = b.code.replace(/^\n+/, '').replace(/\s+$/, '');
    }
  });
}
await writeFile(path.join(dist, 'content/course.json'), JSON.stringify(course), 'utf8');
console.log(`  课程数据（${course.chapters.length} 章，${(JSON.stringify(course).length / 1024).toFixed(1)} KB）`);

for (const f of ['index.html', 'style.css', 'app.js', 'favicon.svg', 'robots.txt', '_worker.js']) {
  const from = path.join(src, f);
  if (!existsSync(from)) continue;
  await copyFile(from, path.join(dist, f));
  console.log('  ' + f);
}
console.log('\n✓ 构建完成 → dist/');
