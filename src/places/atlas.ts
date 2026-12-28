// Everything printed in a place shares one picture, so any number of signs costs
// one material. This file decides where each goes; textures.ts paints them.
export type Print =
  | { kind: 'sign'; text: string; detail?: string; ink: string; paper: string; font?: 'bold' | 'serif' | 'hand' | 'neat'; border?: string; round?: boolean }
  | { kind: 'lines'; title?: string; lines: string[]; ink: string; paper: string; font?: 'hand' | 'chalk' | 'neat'; accent?: string }
  | { kind: 'poster'; theme: 'space' | 'sport' | 'music' | 'mountain' | 'cat' | 'sea' | 'science' | 'map' | 'letters' | 'smile' | 'flower' | 'abstract'; text?: string; seed: number }
  | { kind: 'clock'; hour: number; minute: number; ink: string; paper: string; roman?: boolean }
  | { kind: 'round'; text: string; ink: string; paper: string; border: string }
  | { kind: 'screen'; theme: 'desktop' | 'game' | 'show' | 'code' | 'chart'; seed: number }
  | { kind: 'rug'; ink: string; paper: string; style: 'border' | 'stripes' | 'round' | 'medallion' };

export type Slot = { art: Print; x: number; y: number; w: number; h: number };
export const SHEET = 2048;
const gap = 4;

export class Atlas {
  slots: Slot[] = [];
  private seen = new Map<string, number[]>();
  private rows: { y: number; h: number; x: number }[] = [];
  private next = 0;

  // Reserve space and return the texture area as left, bottom, right, top.
  add(art: Print, [w, h]: [number, number]): number[] {
    const key = JSON.stringify([art, Math.round(w * 50), Math.round(h * 50)]);
    const old = this.seen.get(key);
    if (old) return old;
    // Sharp enough to read in a close shot without one sign filling the sheet.
    let scale = Math.min(190, 620 / Math.max(w, h));
    scale = Math.max(scale, 72 / Math.max(w, h));
    let spot = this.find(w * scale, h * scale);
    while (!spot && scale > 8) {
      scale *= 0.7;
      spot = this.find(w * scale, h * scale);
    }
    // A place may hold more signs than fit. The rest stay blank rather than fail.
    if (!spot) return [0, 0, 0, 0];
    this.slots.push({ art, ...spot });
    const area = [
      (spot.x + 0.5) / SHEET,
      1 - (spot.y + spot.h - 0.5) / SHEET,
      (spot.x + spot.w - 0.5) / SHEET,
      1 - (spot.y + 0.5) / SHEET,
    ];
    this.seen.set(key, area);
    return area;
  }
  private find(width: number, height: number) {
    const [w, h] = [Math.max(8, Math.round(width)), Math.max(8, Math.round(height))];
    let row = this.rows.find((r) => r.h >= h && r.h < h * 1.5 && r.x + w <= SHEET);
    if (!row) {
      if (this.next + h > SHEET) return null;
      this.rows.push((row = { y: this.next, h, x: 0 }));
      this.next += h + gap;
    }
    const spot = { x: row.x, y: row.y, w, h };
    row.x += w + gap;
    return spot;
  }
}
