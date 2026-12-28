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

// A point light burns anything touching it to white. Real lamps have a size, so
// level the light off within about a meter of the source.
ShaderChunk.lights_pars_begin = ShaderChunk.lights_pars_begin.replace(
  '1.0 / max( pow( lightDistance, decayExponent ), 0.01 )',
  '1.0 / ( pow( lightDistance, decayExponent ) + 1.0 )',
);
