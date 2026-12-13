import { build } from 'esbuild';

await Promise.all([
  build({
    entryPoints: ['electron/main/index.ts'],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    outfile: 'dist-electron/main.cjs',
    external: ['electron', 'better-sqlite3', 'exceljs'],
    sourcemap: true
  }),
  build({
    entryPoints: ['electron/preload/index.ts'],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    outfile: 'dist-electron/preload.cjs',
    external: ['electron'],
    sourcemap: true
  })
]);
