// WCAG 2.x relative luminance and contrast ratio, shared by the colour tests.
export type Channels = readonly [number, number, number];

const linear = (channel: number): number => {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

export const luminance = ([red, green, blue]: Channels): number =>
  0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);

export const contrastRatio = (first: Channels, second: Channels): number => {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
};

export const parseRgb = (value: string): Channels => {
  const match = /rgb\((\d+)\s+(\d+)\s+(\d+)\)/.exec(value);
  if (!match) throw new Error(`Not an rgb(r g b) value: ${value}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
};
