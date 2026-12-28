import { useLayoutEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Cast, Motion } from './shared';

// Ink on a curved surface, with a stable texture per mounted face.
export function TownFace({
  who,
  m,
  frame,
  open,
}: {
  who: Cast;
  m: Motion;
  frame: number;
  open: number;
}) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = 512;
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }, []);
  useLayoutEffect(() => () => texture.dispose(), [texture]);
  useLayoutEffect(() => {
    const c = texture.image.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 768, 512);
    c.setTransform(2, 0, 0, 2, 384, 248);
    const ink = '#180f16',
      chef = who === 'chef',
      s = m.surprise;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    function oval(x: number, y: number, w: number, h: number, color: string, outline = 0, angle = 0) {
      c.beginPath();
      c.ellipse(x, y, w, h, angle, 0, 2 * Math.PI);
      c.fillStyle = color;
      c.fill();
      if (outline) {
        c.strokeStyle = ink;
        c.lineWidth = outline;
        c.stroke();
      }
    }
    function line(
      x: number,
      y: number,
      cx: number,
      cy: number,
      ex: number,
      ey: number,
      width: number,
      color = ink,
    ) {
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(cx, cy, ex, ey);
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    }
    const gaze = Math.sin(frame * 0.075) * 1.6 + 12 * m.headYaw;
    for (const d of [-1, 1]) {
      const x = d * (51 + s * 3),
        y = -4 + (d === 1 ? -3 : 1) - 6 * s;
      if (m.blink) line(x - 32, y + 6, x, y - 15, x + 32, y + 6, 7);
      else {
        oval(x, y, 43 + 4 * s, 37 + 11 * s, '#fffdf8', 6, -d * 0.13);
        oval(x + gaze - 6 * d, y + 2 + (chef ? 2 : 0), 11 - s * 3, 12 - s * 3, ink);
        if (!s) oval(x + gaze - 6 * d - 3, y - 2, 2.65, 2.65, '#ffffff');
      }
      if (!chef || s > 0)
        line(
          x - 27,
          y - 50 - 11 * s + 5 * d,
          x,
          y - 66 - 14 * s,
          x + 25,
          y - 53 - 11 * s - 5 * d,
          7,
          who === 'luna' ? '#352341' : ink,
        );
      if (who === 'luna') line(x - 11, y + 47, x + 3, y + 49, x + 15, y + 46, 9, '#eb8279');
    }
    if (chef) {
      c.fillStyle = '#25130e';
      c.beginPath();
      c.moveTo(-70, 39);
      c.quadraticCurveTo(-45, 3, 0, 11);
      c.quadraticCurveTo(42, 3, 70, 39);
      c.quadraticCurveTo(22, 43, 0, 37);
      c.quadraticCurveTo(-15, 43, -70, 39);
      c.fill();
    }
    const y = chef ? 72 : 64;
    const height = 2 + open * 18 + 11 * m.dance + 17 * s;
    const width = chef ? 29 : 34;
    if (height < 5) line(-width, y - 5, 0, y + 20, width, y - 5, 6);
    else if (s > 0.5) oval(0, y, 18, Math.min(height, 28), ink);
    else {
      const h = Math.min(32, height);
      c.beginPath();
      c.moveTo(-width, y - 7);
      c.quadraticCurveTo(0, y + 1 - h * 0.42, width, y - 7);
      c.bezierCurveTo(width - 3, y + 9 + h, -width + 4, y + 9 + h, -width, y - 7);
      c.fillStyle = ink;
      c.fill();
      c.save();
      c.clip();
      oval(3, y + 13 + h * 0.52, 21, 10, '#f47477');
      if (h > 10)
        line(-width, y - 4 - h * 0.2, 0, y + 4 - h * 0.2, width, y - 4 - h * 0.2, 9, '#fffefa');
      c.restore();
    }
    texture.needsUpdate = true;
  }, [texture, m, who, frame, open]);
  return (
    <mesh position={[0, -0.025, 0]}>
      <cylinderGeometry args={[0.608, 0.608, 0.766, 64, 1, true, -0.965, 1.93]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
