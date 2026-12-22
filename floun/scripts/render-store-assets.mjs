import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Renders the Chrome Web Store artwork from its sources, so a Teal or copy change is one command.
// Needs a Chromium based browser (FLOUN_CHROME_BIN, or google-chrome-stable / chromium on PATH) and
// the Noto Sans typeface, which the popup itself renders in.
// The popup and report pictures are captured from the real production build, see docs/store/assets.

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "..", "..");
const assetsRoot = join(repoRoot, "docs", "store", "assets");
const screenshotSource = pathToFileURL(join(assetsRoot, "floun-store-screenshot-source.html")).href;
const promoSource = pathToFileURL(join(repoRoot, "docs", "brand", "floun-v3-promo.svg")).href;

export const renders = [
  { source: `${screenshotSource}?scene=scan`, size: [1280, 800], output: "floun-store-screenshot-1280x800.png" },
  { source: `${screenshotSource}?scene=results`, size: [1280, 800], output: "floun-store-screenshot-results-1280x800.png" },
  { source: `${screenshotSource}?scene=report`, size: [1280, 800], output: "floun-store-screenshot-report-1280x800.png" },
  { source: promoSource, size: [440, 280], output: "floun-small-promo-440x280.png" },
];

function findBrowser() {
  const candidates = [process.env.FLOUN_CHROME_BIN, "google-chrome-stable", "chromium", "chromium-browser", "google-chrome"];
  for (const candidate of candidates.filter(Boolean)) {
    if (candidate.includes("/") ? existsSync(candidate) : (process.env.PATH || "").split(":").some((dir) => existsSync(join(dir, candidate)))) {
      return candidate;
    }
  }
  throw new Error("No Chromium based browser found. Set FLOUN_CHROME_BIN.");
}

function main() {
  const browser = findBrowser();
  for (const { source, size, output } of renders) {
    execFileSync(browser, [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      `--window-size=${size.join(",")}`,
      `--screenshot=${join(assetsRoot, output)}`,
      source,
    ], { stdio: "ignore" });
    console.log(` - ${join(assetsRoot, output)} (${size.join("x")})`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
