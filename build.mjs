import {build} from 'esbuild';
await build({entryPoints:['src/schedule-entry.tsx'],bundle:true,outfile:'dist/assets/escalas.js',minify:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
await build({entryPoints:['src/schedule/lib/engine.ts'],outfile:'dist/engine.mjs',platform:'node',format:'esm'});
