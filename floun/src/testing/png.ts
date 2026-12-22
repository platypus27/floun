import { unzlibSync } from "fflate";

export interface DecodedPng {
  width: number;
  height: number;
  rgba: Uint8Array;
}

// Minimal decoder for the 8-bit RGBA, non-interlaced PNGs Floun ships as icons.
export function decodePng(bytes: Uint8Array): DecodedPng {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  const data: Uint8Array[] = [];
  while (offset < bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const body = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      if (body[8] !== 8 || body[9] !== 6 || body[12] !== 0) throw new Error("Only 8-bit RGBA non-interlaced PNG is supported.");
    }
    if (type === "IDAT") data.push(body);
    offset += 12 + length;
  }
  const raw = unzlibSync(Uint8Array.from(data.flatMap(chunk => [...chunk])));
  const stride = width * 4;
  const out = new Uint8Array(stride * height);
  for (let row = 0; row < height; row += 1) {
    const filter = raw[row * (stride + 1)];
    for (let index = 0; index < stride; index += 1) {
      const value = raw[row * (stride + 1) + 1 + index];
      const left = index >= 4 ? out[row * stride + index - 4] : 0;
      const up = row > 0 ? out[(row - 1) * stride + index] : 0;
      const upLeft = row > 0 && index >= 4 ? out[(row - 1) * stride + index - 4] : 0;
      const paeth = () => {
        const estimate = left + up - upLeft;
        const [dl, du, dul] = [Math.abs(estimate - left), Math.abs(estimate - up), Math.abs(estimate - upLeft)];
        return dl <= du && dl <= dul ? left : du <= dul ? up : upLeft;
      };
      out[row * stride + index] = (value + [0, left, up, (left + up) >> 1, paeth()][filter]) & 255;
    }
  }
  return { width, height, rgba: out };
}

// The PNG inside a single-image .ico (Pillow and most tools embed PNG frames).
export function pngFromIco(bytes: Uint8Array): Uint8Array {
  const signature = [0x89, 0x50, 0x4e, 0x47];
  for (let offset = 0; offset < bytes.length - 4; offset += 1) {
    if (signature.every((value, index) => bytes[offset + index] === value)) return bytes.subarray(offset);
  }
  throw new Error("No PNG frame in .ico");
}
