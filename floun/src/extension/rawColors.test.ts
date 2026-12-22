import tealTokens from "@kryv/teal/tokens.json";
import { parseRgb, type Channels } from "../testing/contrast";

declare const process: { cwd: () => string };
declare function require(moduleName: string): any;

const { readdirSync, readFileSync, statSync } = require("fs");
const { join, relative } = require("path");

const projectRoot = process.cwd();

/*
 * Floun takes every colour from Teal. A colour literal is only acceptable where
 * the format cannot hold a token (see LITERAL_ONLY below), and there it must be
 * a Teal value. Everything else needs var(--teal-...) or a color-mix of tokens.
 */

// Files that may hold colour literals, with the reason. Keep this list short.
const ALLOWED_RAW = new Map<string, string>([
  [
    "fixtures/crypto-readiness.html",
    "Synthetic target page that the QA flows scan. It stands in for somebody else's website, not Floun's UI.",
  ],
]);

// Formats that cannot resolve CSS custom properties. Every literal in these
// files must equal a Teal token value, so a Teal change shows up as a test failure here.
const LITERAL_ONLY = [
  "../docs/brand",
  "../docs/store/assets",
];

// Blur and shadow are surface looks that Teal owns (ADR-0015: glass, depth and radius tokens).
// Floun may only set them to none or to a Teal token, so a new raw blur or shadow fails here.
const ALLOWED_SURFACE_EFFECTS = new Map<string, { reason: string; values: string[] }>([
  [
    "../docs/store/assets/floun-store-screenshot-source.html",
    {
      reason: "Static store artwork that is rendered to a PNG; it is not Floun's running UI and cannot load Teal tokens.",
      values: ["0 30px 70px rgb(26 35 38 / 0.18), 0 8px 22px rgb(26 35 38 / 0.12)"],
    },
  ],
]);

const SCANNED_EXTENSIONS = [".css", ".ts", ".tsx", ".html", ".json", ".svg", ".mjs"];
const SCANNED_ROOTS = ["src", "public", "scripts", "fixtures", "index.html", "../docs/brand", "../docs/store/assets"];
const SKIPPED = [/\.test\.tsx?$/, /node_modules/];

const HEX = /(?<![&\w])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;
const COLOR_FUNCTION = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(\s*(?:[0-9.]|(?:srgb|display-p3|rec2020)\b)/g;
const NAMED_COLOR_DECLARATION =
  /\b(?:color|background(?:-color)?|border(?:-[a-z]+)?(?:-color)?|outline(?:-color)?|fill|stroke|stop-color|caret-color|accent-color)\s*[:=]\s*["']?\s*(?:white|black|red|green|blue|yellow|orange|purple|pink|gray|grey|silver|beige|ivory|cream|tan|teal|navy|maroon|lime|aqua|cyan|magenta|gold|brown)\b/gi;
const RETIRED_VARIABLE = /--color-[\w-]+\s*:/g;

function listFiles(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path];
  return (readdirSync(path) as string[]).flatMap(entry => listFiles(join(path, entry)));
}

function scannedFiles(): string[] {
  return SCANNED_ROOTS
    .flatMap(root => listFiles(join(projectRoot, root)))
    .filter(file => SCANNED_EXTENSIONS.some(extension => file.endsWith(extension)))
    .filter(file => !SKIPPED.some(pattern => pattern.test(file)));
}

const name = (file: string): string => relative(projectRoot, file).split("\\").join("/");

// Named colours are checked in stylesheets and markup, and inside React inline
// style objects. Elsewhere `color: "white"` is just a role name (the PDF layout has one).
function namedColors(source: string, file: string): string[] {
  if (/\.(css|html|svg)$/.test(file)) return source.match(NAMED_COLOR_DECLARATION) ?? [];
  return (source.match(/style=\{\{[^}]*\}\}/g) ?? []).flatMap(style => style.match(NAMED_COLOR_DECLARATION) ?? []);
}

function rawColors(source: string, file = "sample.css"): string[] {
  return [
    ...(source.match(HEX) ?? []),
    ...(source.match(COLOR_FUNCTION) ?? []),
    ...namedColors(source, file),
    ...(source.match(RETIRED_VARIABLE) ?? []),
  ];
}

const SURFACE_EFFECT = /(?:-webkit-)?(?:backdrop-filter|box-shadow|backdropFilter|boxShadow|WebkitBackdropFilter)["']?\s*[:=]\s*([^;}]*)/gi;
const TEAL_TOKEN_OR_NONE = /^["'`]?\s*(?:none|var\(\s*--teal-[\w-]+\s*\))\s*(?:!important)?\s*["'`]?$/i;

function rawSurfaceEffects(source: string, allowedValues: string[] = []): string[] {
  return [...source.matchAll(SURFACE_EFFECT)]
    .filter(match => !TEAL_TOKEN_OR_NONE.test(match[1].trim()))
    .filter(match => !allowedValues.includes(match[1].trim().replace(/\s+/g, " ")))
    .map(match => match[0].trim());
}

function tealValues(): Set<string> {
  const values = new Set<string>();
  for (const token of Object.values<any>(tealTokens.tokens)) {
    if (token.$type !== "color" || !/^rgb\(\d+ \d+ \d+\)$/.test(token.$value)) continue;
    values.add(parseRgb(token.$value).join(","));
    const dark = token.$extensions?.["teal.themes"]?.dark;
    if (typeof dark === "string" && /^rgb\(\d+ \d+ \d+\)$/.test(dark)) values.add(parseRgb(dark).join(","));
  }
  return values;
}

function channelsOfLiteral(literal: string): Channels | null {
  const hex = /^#([0-9a-fA-F]{3,8})$/.exec(literal)?.[1];
  if (hex) {
    const full = hex.length <= 4 ? [...hex].map(digit => digit + digit).join("") : hex;
    return [0, 2, 4].map(offset => parseInt(full.slice(offset, offset + 2), 16)) as unknown as Channels;
  }
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(literal);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}

describe("raw colours in the source", () => {
  const files = scannedFiles();

  it("scans the files it is meant to guard", () => {
    const names = files.map(name);
    expect(names).toContain("src/App.css");
    expect(names).toContain("src/components/reportgen/pdfService.tsx");
    expect(names).toContain("public/manifest.json");
    expect(names).toContain("index.html");
    expect(names).toContain("../docs/brand/floun-v3-wordmark.svg");
    expect(names).toContain("../docs/store/assets/floun-store-screenshot-source.html");
  });

  it("detects the colour forms it exists to catch", () => {
    for (const sample of ["color: #fff;", "fill: #0f6a6c", "rgba(0, 0, 0, .5)", "rgb(15 106 108)", "hsl(180 50% 40%)", "oklch(0.5 0.1 200)", "background: white;", "--color-primary: 1 2 3;"]) {
      expect(rawColors(sample), sample).not.toEqual([]);
    }
    for (const sample of ["color: var(--teal-color-primary);", "color-mix(in srgb, var(--teal-color-primary) 10%, transparent)", "rgb(red, green, blue)", "&#123;", "#section"]) {
      expect(rawColors(sample), sample).toEqual([]);
    }
  });

  it("allows raw colours only in the justified list", () => {
    const offenders = files
      .filter(file => !ALLOWED_RAW.has(name(file)))
      .filter(file => !LITERAL_ONLY.some(root => name(file).startsWith(root)))
      .map(file => ({ file: name(file), colors: rawColors(readFileSync(file, "utf8"), file) }))
      .filter(entry => entry.colors.length > 0);

    expect(offenders).toEqual([]);
  });

  it("detects raw blur and shadow, and accepts Teal tokens", () => {
    for (const sample of ["backdrop-filter: blur(16px);", "-webkit-backdrop-filter: blur(4px)", "box-shadow: 0 1px 2px black;", "box-shadow: 0 0 0 1px var(--teal-border-subtle);", 'style={{ boxShadow: "0 1px 2px #000" }}', "backdrop-filter: var(--teal-glass-filter) blur(2px);", "box-shadow: var(--teal-depth-1),\n  0 0 8px red;"]) {
      expect(rawSurfaceEffects(sample), sample).not.toEqual([]);
    }
    for (const sample of ["box-shadow: none;", "box-shadow: var(--teal-depth-2);", "backdrop-filter: none;", "box-shadow: var(--teal-depth-1) !important;", "filter: blur(2px);"]) {
      expect(rawSurfaceEffects(sample), sample).toEqual([]);
    }
  });

  it("sets no raw blur or shadow outside the justified list", () => {
    const offenders = files
      .map(file => ({ file: name(file), effects: rawSurfaceEffects(readFileSync(file, "utf8"), ALLOWED_SURFACE_EFFECTS.get(name(file))?.values) }))
      .filter(entry => entry.effects.length > 0);

    expect(offenders).toEqual([]);
  });

  it("keeps the surface allow list short and every entry justified", () => {
    expect(ALLOWED_SURFACE_EFFECTS.size).toBeLessThanOrEqual(3);
    for (const [file, { reason }] of ALLOWED_SURFACE_EFFECTS) {
      expect(reason.length, file).toBeGreaterThan(30);
      expect(files.map(name), `${file} is on the allow list but is not scanned`).toContain(file);
    }
  });

  it("keeps the allow list short and every entry justified", () => {
    expect(ALLOWED_RAW.size).toBeLessThanOrEqual(3);
    for (const [file, reason] of ALLOWED_RAW) {
      expect(reason.length, file).toBeGreaterThan(30);
      expect(files.map(name), `${file} is on the allow list but is not scanned`).toContain(file);
    }
  });

  it("only uses Teal token values where the format cannot hold a token", () => {
    const known = tealValues();
    const unknown = files
      .filter(file => LITERAL_ONLY.some(root => name(file).startsWith(root)))
      .flatMap(file => [...readFileSync(file, "utf8").matchAll(new RegExp(`${HEX.source}|rgba?\\([^)]*\\)`, "g"))]
        .map(match => ({ file: name(file), literal: match[0], channels: channelsOfLiteral(match[0]) }))
        .filter(entry => !entry.channels || !known.has(entry.channels.join(","))))
      .map(entry => `${entry.file}: ${entry.literal}`);

    expect(unknown).toEqual([]);
  });

  it("declares no theme-color or manifest colours", () => {
    const manifest = JSON.parse(readFileSync(join(projectRoot, "public/manifest.json"), "utf8"));
    expect(manifest.theme_color).toBeUndefined();
    expect(manifest.background_color).toBeUndefined();
    expect(readFileSync(join(projectRoot, "index.html"), "utf8")).not.toMatch(/name=["']theme-color["']/);
  });
});


describe("raw colours in React inline styles", () => {
  it("flags named colours inside style objects only", () => {
    const tsx = "x.tsx";
    expect(rawColors('<div style={{ color: "white" }} />', tsx)).not.toEqual([]);
    expect(rawColors('const role = { color: "white" };', tsx)).toEqual([]);
  });
});
