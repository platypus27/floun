import { rgb, type RGB } from "pdf-lib";
import tealTokens from "@kryv/teal/tokens.json";
import type { LineColor, RectFill } from "./pdfLayout";

// A PDF cannot resolve CSS custom properties, so the report reads Teal's own
// light-theme token values at build time. Paper is white, so the light values
// are used whatever theme the popup is showing.
type TealTokenName = keyof typeof tealTokens.tokens;

export function tealRgb(token: TealTokenName): RGB {
  const channels = /rgb\((\d+)\s+(\d+)\s+(\d+)\)/.exec(tealTokens.tokens[token].$value);
  if (!channels) {
    throw new Error(`Teal token ${token} is not an rgb(r g b) value.`);
  }
  const [red, green, blue] = channels.slice(1).map(channel => Number(channel) / 255);
  return rgb(red, green, blue);
}

// Which Teal token paints each report role. Status colours follow the status
// tokens (error, warning, success is tertiary) and info follows secondary.
export const reportColorTokens: Record<LineColor, TealTokenName> = {
  primary: "teal-color-primary",
  body: "teal-color-on-surface",
  muted: "teal-color-on-surface-variant",
  // Text on the solid severity pills. Teal has no single on-status token, so this is
  // on-primary (white), and reportColors.test.ts guards 4.5:1 against every pill fill.
  white: "teal-color-on-primary",
  severityVulnerable: "teal-color-error",
  severityReview: "teal-color-warning",
  severitySafe: "teal-color-tertiary",
  severityInfo: "teal-color-secondary",
};

export const reportFillTokens: Record<RectFill, TealTokenName> = {
  zebra: "teal-color-surface-container-high",
  rule: "teal-color-outline-variant",
  pillVulnerable: reportColorTokens.severityVulnerable,
  pillReview: reportColorTokens.severityReview,
  pillSafe: reportColorTokens.severitySafe,
  pillInfo: reportColorTokens.severityInfo,
};

const resolveAll = <Role extends string>(tokens: Record<Role, TealTokenName>) =>
  Object.fromEntries(
    Object.entries<TealTokenName>(tokens).map(([role, token]) => [role, tealRgb(token)])
  ) as Record<Role, RGB>;

export const reportColors = resolveAll(reportColorTokens);
export const rectFills = resolveAll(reportFillTokens);
