import {mkdir,copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {bundle} from '@remotion/bundler';
await mkdir('build',{recursive:true});
for(const name of ['index.html','style.css','preload.cjs'])
  await copyFile('app/'+name,'build/'+name);
await build({entryPoints:['app/main.mjs'],bundle:true,platform:'node',packages:'external',
  format:'esm',outfile:'build/main.mjs'});
await build({entryPoints:['app/ui.jsx'],bundle:true,platform:'browser',minify:true,
  format:'iife',jsx:'automatic',outfile:'build/ui.js',define:{'process.env.NODE_ENV':'"production"'}});
if(!process.argv.includes('--only-ui')) {
  await bundle({entryPoint:resolve('src/index.tsx'),outDir:resolve('build/reel')});
}
