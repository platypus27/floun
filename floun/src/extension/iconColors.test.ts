import tealTokens from "@kryv/teal/tokens.json";
import { decodePng, pngFromIco } from "../testing/png";
import { parseRgb } from "../testing/contrast";

declare const process: { cwd: () => string };
declare function require(moduleName: string): any;
const { readFileSync } = require("fs");
const { join } = require("path");

const token = (name: keyof typeof tealTokens.tokens) => parseRgb(tealTokens.tokens[name].$value).join(",");
const tile = token("teal-color-primary-container");
const mark = token("teal-color-primary");

// PNG icons cannot use CSS variables, so their pixels are pinned to Teal's light values:
// the tile is primary-container and the wordmark is primary.
function opaqueColourCounts(file: string): Map<string, number> {
  const bytes = new Uint8Array(readFileSync(join(process.cwd(), "public/icons", file)));
  const { rgba } = decodePng(file.endsWith(".ico") ? pngFromIco(bytes) : bytes);
  const counts = new Map<string, number>();
  for (let index = 0; index < rgba.length; index += 4) {
    if (rgba[index + 3] !== 255) continue;
    const key = `${rgba[index]},${rgba[index + 1]},${rgba[index + 2]}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

const dominant = (counts: Map<string, number>) => [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];

describe("icon colours follow Teal", () => {
  for (const file of ["floun.png", "icon_128.png", "icon_48.png", "icon_16.png", "favicon.ico"]) {
    it(`${file} tile is Teal primary-container`, () => {
      expect(dominant(opaqueColourCounts(file))).toBe(tile);
    });
  }

  for (const file of ["floun.png", "icon_128.png", "favicon.ico"]) {
    it(`${file} wordmark is Teal primary`, () => {
      expect(opaqueColourCounts(file).get(mark) ?? 0).toBeGreaterThan(50);
    });
  }

  it("keeps no pixel from the retired 1.x teal", () => {
    for (const file of ["floun.png", "icon_128.png", "favicon.ico"]) {
      const counts = opaqueColourCounts(file);
      expect(counts.get("0,106,108") ?? 0, file).toBe(0);
      expect(counts.get("224,245,244") ?? 0, file).toBe(0);
    }
  });
});
