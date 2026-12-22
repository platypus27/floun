declare const process: { cwd: () => string };
declare function require(moduleName: string): any;

const { readFileSync } = require("fs");
const { join } = require("path");

const projectRoot = process.cwd();
const repoRoot = join(projectRoot, "..");
const readRepoFile = (path: string) => readFileSync(join(repoRoot, path), "utf8");

test("the v3 store contract matches the Teal UI and shipped BYOK behavior", () => {
  const listing = readRepoFile("docs/store/CHROME_WEB_STORE_LISTING.md");
  const privacyFields = readRepoFile("docs/store/CHROME_WEB_STORE_PRIVACY.md");
  const privacyPolicy = readRepoFile("docs/store/PRIVACY_POLICY.md");
  const releaseChecklist = readRepoFile("docs/RELEASE_CHECKLIST.md");
  const rootReadme = readRepoFile("README.md");
  const extensionReadme = readRepoFile("floun/README.md");
  const packageJson = JSON.parse(readRepoFile("floun/package.json"));
  const lockfile = JSON.parse(readRepoFile("floun/package-lock.json"));
  const manifest = JSON.parse(readRepoFile("floun/public/manifest.json"));
  const storeReadinessScript = readRepoFile("floun/scripts/check-store-readiness.mjs");
  const combined = [listing, privacyFields, privacyPolicy, releaseChecklist, rootReadme, extensionReadme].join("\n");

  expect(combined).not.toContain("floun-2.0.0.zip");
  expect(combined).not.toContain("floun-2.0.zip");
  expect(combined).not.toContain("VITE_DEEPSEEK_API_KEY");
  expect(combined).not.toContain("ssl-checker.io");
  expect(packageJson.version).toBe("3.0.0");
  const tealVersion = packageJson.dependencies["@kryv/teal"];
  expect(tealVersion).toMatch(/^\d+\.\d+\.\d+$/);
  expect(lockfile.packages["node_modules/@kryv/teal"].version).toBe(tealVersion);
  expect(manifest.version).toBe("3.0.0");
  expect(listing).toMatch(/user-supplied DeepSeek API key/i);
  expect(listing).toMatch(/explicit consent/i);
  expect(listing).toMatch(/saved on this device/i);
  expect(privacyFields).toMatch(/device-local extension storage/i);
  expect(privacyPolicy).toMatch(/extension is uninstalled/i);
  expect(privacyPolicy).toContain(
    "Floun's use and transfer of user data complies with the Chrome Web Store User Data Policy, including its Limited Use requirements."
  );
  expect(privacyPolicy).toMatch(/SSL Labs.*DeepSeek/s);
  expect(releaseChecklist).toContain("docs/release/3.0.0/QA_EVIDENCE.md");
  expect(listing).toMatch(/Teal design system/i);
  expect(storeReadinessScript).toContain("must not contain an alpha channel");

  const screenshots = [
    "floun-store-screenshot-1280x800.png",
    "floun-store-screenshot-results-1280x800.png",
    "floun-store-screenshot-report-1280x800.png",
  ];
  for (const screenshot of screenshots) {
    expect(listing).toContain(`docs/store/assets/${screenshot}`);
    expect(storeReadinessScript).toContain(screenshot);
  }
});

export {};

test("no store text or picture says the scan is local, and every privacy text says the hostname goes to SSL Labs and when", () => {
  const pictureTexts = [
    readRepoFile("docs/store/assets/floun-store-screenshot-source.html"),
    readRepoFile("docs/brand/floun-v3-promo.svg"),
  ];
  for (const text of pictureTexts) {
    expect(text).not.toMatch(/scan(?: the current site)? locally/i);
  }

  const listing = readRepoFile("docs/store/CHROME_WEB_STORE_LISTING.md");
  const privacyFields = readRepoFile("docs/store/CHROME_WEB_STORE_PRIVACY.md");
  const privacyPolicy = readRepoFile("docs/store/PRIVACY_POLICY.md");
  for (const text of [listing, privacyFields, privacyPolicy]) {
    expect(text).toMatch(/hostname[^.]*SSL Labs|SSL Labs[^.]*hostname/);
    expect(text).toMatch(/Scan current site/);
  }
  for (const text of [privacyFields, privacyPolicy]) {
    expect(text).toMatch(/each time the user clicks/i);
    expect(text).toMatch(/connect to (?:that|the scanned) site/);
  }
});
