import test from 'node:test';
import assert from 'node:assert/strict';
import a from '../episodes/episode01.json' with {type:'json'};
import b from '../episodes/episode02.json' with {type:'json'};
import {episodeSchema, duration, locate} from '../src/timeline.ts';
import {walk} from '../src/animation/walk.ts';

test('examples parse and have distinct runtimes', () => {
  assert.equal(duration(episodeSchema.parse(a)),150);
  assert.equal(duration(episodeSchema.parse(b)),165);
});
test('every frame belongs to the intended shot', () => {
  for(let f=0; f<150; f++) {
    const beat=locate(a.shots,f);
    assert.equal(beat.index, f<60 ? 0 : f<90 ? 1 : 2);
    assert.equal(beat.local, f-[0,60,90][beat.index]);
    assert.ok(beat.u >= 0 && beat.u <= 1);
  }
});
test('the reveal starts at 90 and ends at 149', () => {
  assert.equal(locate(a.shots,89).shot.label,'1 WISH');
  assert.equal(locate(a.shots,90).shot.label,'999 WISHES');
  assert.equal(locate(a.shots,90).u, 0);
  assert.equal(locate(a.shots,149).u, 1);
  assert.throws(() => locate(a.shots,150));
  assert.throws(() => locate(a.shots,-1));
});
test('jumping back does not change a pose, even on a one-frame shot', () => {
  const target=locate(a.shots,102);
  locate(a.shots,6);
  assert.deepEqual(locate(a.shots,102),target);
  assert.equal(locate([{...a.shots[0], frames:1}],0).u,0);
});
test('bad inputs fail before rendering', () => {
  for(const props of [{shots:[]},{actor:'missing'},{voice:'../audio.wav'},
    ...[{action:'teleport'},{camera:'spin'},{frames:0},{frames:1.5}].map(
      patch => ({shots:[{...a.shots[0],...patch}]}))]) {
    assert.throws(()=>episodeSchema.parse({...a,...props}));
  }
});
test('the supporting shoe stays planted during each step', () => {
  assert.equal(walk(0).z,-2.4);
  assert.equal(walk(1).z,0);
  for(let step=0;step<5;step++) {
    const s=step%2===0 ? -1 : 1;
    const pos=t=>{const pose=walk((step+t)/5);return pose.z+pose.foot(s).z};
    assert.ok(Math.abs(pos(0.1)-pos(0.9)) < 1e-8);
  }
});
