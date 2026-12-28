// Just enough PNG to tile stills into one picture without a dependency.
import { crc32, deflateSync, inflateSync } from 'node:zlib';
function decode(file) {
  let width, height, channels;
  const data = [];
  for (let at = 8; at < file.length; ) {
    const size = file.readUInt32BE(at),
      type = file.toString('latin1', at + 4, at + 8),
      body = file.subarray(at + 8, at + 8 + size);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      channels = { 2: 3, 6: 4 }[body[9]];
      if (body[8] !== 8 || !channels || body[12]) throw Error('Unsupported PNG');
    } else if (type === 'IDAT') data.push(body);
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(data)),
    row = width * channels,
    out = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const a = x >= channels ? out[y * row + x - channels] : 0,
        b = y ? out[(y - 1) * row + x] : 0,
        c = y && x >= channels ? out[(y - 1) * row + x - channels] : 0;
      let guess = 0;
      if (filter === 1) guess = a;
      else if (filter === 2) guess = b;
      else if (filter === 3) guess = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c,
          [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
        guess = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * row + x] = raw[y * (row + 1) + 1 + x] + guess;
    }
  }
  return { width, height, channels, out };
}
export function tile(files, columns, gap = 4) {
  const images = files.map(decode);
  const w = images[0].width + gap,
    h = images[0].height + gap,
    width = w * columns,
    height = h * Math.ceil(images.length / columns);
  const raw = Buffer.alloc((width * 3 + 1) * height);
  images.forEach((image, i) => {
    const left = (i % columns) * w,
      top = Math.floor(i / columns) * h;
    for (let y = 0; y < Math.min(image.height, h); y++)
      for (let x = 0; x < Math.min(image.width, w); x++) {
        const from = (y * image.width + x) * image.channels;
        image.out.copy(raw, (top + y) * (width * 3 + 1) + 1 + (left + x) * 3, from, from + 3);
      }
  });
  const chunk = (type, body) => {
    const b = Buffer.alloc(body.length + 12);
    b.writeUInt32BE(body.length, 0);
    b.write(type, 4, 'latin1');
    body.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, body.length + 8)), body.length + 8);
    return b;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const magic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([magic, chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
