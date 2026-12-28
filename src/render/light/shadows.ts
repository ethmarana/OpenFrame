import { ShaderChunk } from 'three';

// three.js reads a shadow edge five times per pixel, which looks grainy when the
// edge is wide. Read it sixteen times for a smooth one. This changes the shared
// shader text once, before any material is built.
const from = ShaderChunk.shadowmap_pars_fragment.indexOf('shadow = (');
const to = ShaderChunk.shadowmap_pars_fragment.indexOf(') * 0.2;', from);
if (from > 0 && to > 0)
  ShaderChunk.shadowmap_pars_fragment =
    ShaderChunk.shadowmap_pars_fragment.slice(0, from) +
    `shadow = 0.0;
    for ( int i = 0; i < 16; i ++ )
      shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 16, phi ) * radius, shadowCoord.z ) );
    shadow /= 16.0;` +
    ShaderChunk.shadowmap_pars_fragment.slice(to + ') * 0.2;'.length);
