import tealTokens from "@kryv/teal/tokens.json";
import { contrastRatio, parseRgb, type Channels } from "../../testing/contrast";
import { rectFills, reportColors, reportColorTokens, reportFillTokens, tealRgb } from "./reportColors";

const white: Channels = [255, 255, 255];
const channelsOf = (color: { red: number; green: number; blue: number }): Channels => [
  Math.round(color.red * 255),
  Math.round(color.green * 255),
  Math.round(color.blue * 255),
];

describe("PDF report colours", () => {
  it("pins each role to the Teal 1.5 light token values", () => {
    expect(channelsOf(reportColors.primary)).toEqual([2, 92, 63]);
    expect(channelsOf(reportColors.body)).toEqual([19, 30, 32]);
    expect(channelsOf(reportColors.muted)).toEqual([76, 89, 93]);
    expect(channelsOf(reportColors.white)).toEqual([255, 255, 255]);
    expect(channelsOf(reportColors.severityVulnerable)).toEqual([162, 7, 17]);
    expect(channelsOf(reportColors.severityReview)).toEqual([162, 78, 16]);
    expect(channelsOf(reportColors.severitySafe)).toEqual([2, 118, 36]);
    expect(channelsOf(reportColors.severityInfo)).toEqual([34, 88, 122]);
    expect(channelsOf(rectFills.zebra)).toEqual([232, 238, 239]);
    expect(channelsOf(rectFills.rule)).toEqual([196, 206, 209]);
  });

  it("uses the status tokens, with info on secondary", () => {
    expect(reportColorTokens.severityVulnerable).toBe("teal-color-error");
    expect(reportColorTokens.severityReview).toBe("teal-color-warning");
    expect(reportColorTokens.severitySafe).toBe("teal-color-tertiary");
    expect(reportColorTokens.severityInfo).toBe("teal-color-secondary");
    expect(reportFillTokens.pillInfo).toBe(reportColorTokens.severityInfo);
  });

  it("reads Teal's light values, never the dark theme values", () => {
    const roles = [...Object.values(reportColorTokens), ...Object.values(reportFillTokens)];
    for (const name of new Set(roles)) {
      const token = tealTokens.tokens[name] as { $value: string; $extensions?: { "teal.themes"?: { dark?: string } } };
      const dark = token.$extensions?.["teal.themes"]?.dark;
      expect(channelsOf(tealRgb(name)), name).toEqual(parseRgb(token.$value));
      if (dark) expect(channelsOf(tealRgb(name)), `${name} must not be its dark value`).not.toEqual(parseRgb(dark));
    }
  });

  it("keeps report text readable on white paper (4.5:1)", () => {
    for (const role of ["primary", "body", "muted", "severityVulnerable", "severityReview", "severitySafe", "severityInfo"] as const) {
      expect(contrastRatio(channelsOf(reportColors[role]), white)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps white pill text readable on every severity fill (4.5:1)", () => {
    for (const fill of ["pillVulnerable", "pillReview", "pillSafe", "pillInfo"] as const) {
      expect(contrastRatio(white, channelsOf(rectFills[fill]))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps body text readable on the zebra stripe (4.5:1)", () => {
    const zebra = channelsOf(rectFills.zebra);
    expect(contrastRatio(channelsOf(reportColors.body), zebra)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(channelsOf(reportColors.muted), zebra)).toBeGreaterThanOrEqual(4.5);
  });
});
