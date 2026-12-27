import { rmSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** public/models/ 裡 hero 開頭的是人物試作檔（共約 45 MB，遊戲沒用到），正式版輸出時拿掉；原始檔不動 */
function dropTrialModels() {
  let out = 'dist';
  return {
    name: 'drop-trial-models',
    apply: 'build',
    configResolved: (c) => void (out = resolve(c.root, c.build.outDir)),
    closeBundle() {
      const dir = join(out, 'models');
      try {
        for (const f of readdirSync(dir)) if (/^hero.*\.glb$/.test(f)) rmSync(join(dir, f));
      } catch {
        /* 沒有 models 資料夾 */
      }
    },
  };
}

export default defineConfig({
  base: './', // 相對路徑：放在子目錄（例如 itch.io、GitHub Pages）也能開
  plugins: [react(), dropTrialModels()],
  server: { port: 5173 },
  build: {
    chunkSizeWarningLimit: 900,
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }, { name: 'react', test: /node_modules[\\/]react/ }] } } },
  },
});
