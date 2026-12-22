import { PDFFont } from "pdf-lib";

export interface PdfFontSet {
  regular: PDFFont;
  bold: PDFFont;
}

export type LayoutFont = keyof PdfFontSet;

export type LineColor =
  | "primary"
  | "body"
  | "muted"
  | "white"
  | "severityVulnerable"
  | "severityReview"
  | "severitySafe"
  | "severityInfo";

export type RectFill =
  | "zebra"
  | "rule"
  | "pillVulnerable"
  | "pillReview"
  | "pillSafe"
  | "pillInfo";

export type LineKind =
  | "sectionHeading"
  | "subHeading"
  | "body"
  | "label"
  | "value"
  | "findingTitle"
  | "findingLocation"
  | "tableHeader"
  | "tableCell"
  | "pill";

export interface LayoutLine {
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  size: number;
  font: LayoutFont;
  color: LineColor;
  kind: LineKind;
  text: string;
}

export interface LayoutRect {
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: RectFill;
}

export interface SectionLayoutInfo {
  heading: string;
  startPageIndex: number;
}

export interface ReportLayout {
  pageCount: number;
  lines: LayoutLine[];
  rects: LayoutRect[];
  sections: SectionLayoutInfo[];
}

export interface FieldSpec {
  label: string;
  value: string;
}

export interface FindingBlockSpec {
  title: string;
  severity: string;
  location?: string;
  confidence?: string;
  fields: FieldSpec[];
}

export interface AppendixGroupSpec {
  heading: string;
  entries: Array<{ title: string; extras: FieldSpec[] }>;
}

export interface StatusCountSpec {
  vulnerable: number;
  review: number;
  safe: number;
  informational: number;
}

export type SectionPlan =
  | { heading: string; type: "prose"; text: string }
  | {
      heading: string;
      type: "analysis";
      intro: string;
      counts: StatusCountSpec;
      findings: FindingBlockSpec[];
    }
  | { heading: string; type: "appendix"; groups: AppendixGroupSpec[] };

export interface TableColumn {
  header: string;
  width: number;
}

export const pageSize: [number, number] = [600, 800];
export const marginX = 50;
export const marginTop = 56;
export const marginBottom = 64;
export const contentWidth = pageSize[0] - marginX * 2;

export const bodyFontSize = 11;
export const headingFontSize = 16;
export const subHeadingFontSize = 12;

export const lineHeightFactor = 1.45;
export const paragraphGapFactor = 0.55;
export const sectionGap = 10;

export const sectionDefinitions: Array<[string, string]> = [
  ["1. Introduction", "introduction"],
  ["2. Executive Summary", "executiveSummary"],
  ["3. Readiness Analysis", "vulnerabilityAnalysis"],
  ["4. Risk Assessment", "riskAssessment"],
  ["5. Recommendations", "recommendations"],
  ["6. Next Steps", "nextStep"],
  ["7. Conclusion", "conclusion"],
];

const severityOrder = ["Vulnerable", "Review", "Safe", "Info"];

const severityMeta: Record<string, { color: LineColor; pillFill: RectFill }> = {
  Vulnerable: { color: "severityVulnerable", pillFill: "pillVulnerable" },
  Review: { color: "severityReview", pillFill: "pillReview" },
  Safe: { color: "severitySafe", pillFill: "pillSafe" },
  Info: { color: "severityInfo", pillFill: "pillInfo" },
};

export const tableFontSize = 9.5;

// A finding keeps its title with its first three rows and, when it splits, leaves two rows or more on the last page.
export const findingMinHeadRows = 3;
export const findingMinTailRows = 2;
export const appendixMinHeadRows = 2;
export const appendixMinTailRows = 2;
const tableLineHeight = 12.5;
export const tableCellPadding = 4;
const smallLineFactor = 1.35;

const findingTitleSize = 11.5;
const findingGridLabelWidth = 100;
const findingGridIndent = 12;
const pillHeight = 12;
const pillTextSize = 8;
const blockRuleGap = 6;

const snakeIdentifier = /^[A-Za-z0-9]+(?:_[A-Za-z0-9]+){2,}$/;

const preferredBreakCharacters = new Set(["/", "-", ".", "?", "&", "=", "_", "+", ":", "#", "%", "~"]);

export const findingIndexColumns: TableColumn[] = [
  { header: "Title", width: 186 },
  { header: "Status", width: 70 },
  { header: "Location", width: 150 },
  { header: "Confidence", width: 94 },
];

function findPreferredBreak(chunk: string, minimumIndex: number): number {
  for (let index = chunk.length - 1; index >= minimumIndex; index -= 1) {
    if (preferredBreakCharacters.has(chunk[index])) {
      return index + 1;
    }
  }

  return -1;
}

function breakLongWord(word: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const chunks: string[] = [];
  let chunk = "";

  for (const character of word) {
    if (chunk && font.widthOfTextAtSize(chunk + character, fontSize) > maxWidth) {
      const minimumIndex = Math.max(0, Math.floor(chunk.length * 0.4) - 1);
      const breakAt = findPreferredBreak(chunk, minimumIndex);

      if (breakAt > 0 && breakAt < chunk.length) {
        chunks.push(chunk.slice(0, breakAt));
        chunk = chunk.slice(breakAt) + character;
      } else {
        chunks.push(chunk);
        chunk = character;
      }
    } else {
      chunk += character;
    }
  }

  if (chunk) {
    chunks.push(chunk);
  }

  return chunks;
}

function splitToBudget(
  word: string,
  font: PDFFont,
  fontSize: number,
  budget: number
): { head: string; rest: string } {
  let cut = 0;

  for (let index = 1; index <= word.length; index += 1) {
    if (font.widthOfTextAtSize(word.slice(0, index), fontSize) <= budget) {
      cut = index;
    } else {
      break;
    }
  }

  if (cut === 0) {
    return { head: "", rest: word };
  }

  const minimumIndex = Math.max(0, Math.floor(cut * 0.4) - 1);
  const breakAt = findPreferredBreak(word.slice(0, cut), minimumIndex);

  if (breakAt > 0) {
    return { head: word.slice(0, breakAt), rest: word.slice(breakAt) };
  }

  return { head: word.slice(0, cut), rest: word.slice(cut) };
}

function hyphenHead(
  word: string,
  budget: number,
  font: PDFFont,
  fontSize: number
): string | null {
  if (budget <= 0) {
    return null;
  }

  let head: string | null = null;

  for (let index = 3; index <= word.length - 4; index += 1) {
    if (word[index] !== "-") {
      continue;
    }

    const candidate = word.slice(0, index + 1);

    if (font.widthOfTextAtSize(candidate, fontSize) <= budget) {
      head = candidate;
    } else {
      break;
    }
  }

  return head;
}

export function wrapLineToWidth(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const spaceWidth = font.widthOfTextAtSize(" ", fontSize);
  const words = text.split(" ").filter(Boolean);
  const lines: string[] = [];
  let currentLine = "";

  const pushCurrentLine = (): void => {
    if (currentLine) {
      lines.push(currentLine);
      currentLine = "";
    }
  };

  for (let word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;

    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      currentLine = candidate;
      continue;
    }

    if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
      if (currentLine) {
        const spaceLeft = maxWidth - font.widthOfTextAtSize(currentLine, fontSize) - spaceWidth;
        const head = hyphenHead(word, spaceLeft, font, fontSize);

        if (head) {
          lines.push(`${currentLine} ${head}`);
          currentLine = "";
          word = word.slice(head.length);
        }
      }

      pushCurrentLine();
      currentLine = word;
      continue;
    }

    if (snakeIdentifier.test(word)) {
      // A cipher suite name such as TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256 breaks only after an underscore,
      // so no token is ever split in the middle and a short word never trails the text before it.
      let line = currentLine;
      let joiner = currentLine ? " " : "";

      for (const piece of word.split(/(?<=_)/)) {
        if (font.widthOfTextAtSize(line + joiner + piece, fontSize) <= maxWidth) {
          line += joiner + piece;
        } else {
          if (line) lines.push(line);
          const chunks = font.widthOfTextAtSize(piece, fontSize) <= maxWidth
            ? [piece]
            : breakLongWord(piece, font, fontSize, maxWidth);
          lines.push(...chunks.slice(0, -1));
          line = chunks[chunks.length - 1];
        }
        joiner = "";
      }

      currentLine = line;
      continue;
    }

    if (currentLine) {
      const budget = maxWidth - font.widthOfTextAtSize(currentLine, fontSize) - spaceWidth;
      const { head, rest } = splitToBudget(word, font, fontSize, budget);

      if (head) {
        lines.push(`${currentLine} ${head}`);
        word = rest;
      } else {
        pushCurrentLine();
      }
    }

    const chunks = breakLongWord(word, font, fontSize, maxWidth);
    lines.push(...chunks.slice(0, -1));
    currentLine = chunks.length ? chunks[chunks.length - 1] : "";
  }

  pushCurrentLine();

  return lines;
}

interface LayoutState {
  pageIndex: number;
  cursorY: number;
  lines: LayoutLine[];
  rects: LayoutRect[];
  sections: SectionLayoutInfo[];
}

function pushLine(state: LayoutState, line: Omit<LayoutLine, "pageIndex">): void {
  state.lines.push({
    pageIndex: state.pageIndex,
    ...line,
  });
}

function pushRect(state: LayoutState, rect: Omit<LayoutRect, "pageIndex">): void {
  state.rects.push({ pageIndex: state.pageIndex, ...rect });
}

function createState(): LayoutState {
  return {
    pageIndex: 0,
    cursorY: pageSize[1] - marginTop,
    lines: [],
    rects: [],
    sections: [],
  };
}

function smallLineHeight(size: number): number {
  return size * smallLineFactor;
}

function layoutProse(state: LayoutState, fonts: PdfFontSet, text: string): void {
  const bodyLineHeight = bodyFontSize * lineHeightFactor;
  const paragraphGap = bodyLineHeight * paragraphGapFactor;
  let pendingGap = 0;

  String(text).split("\n").forEach(rawLine => {
    if (rawLine.trim() === "") {
      pendingGap += paragraphGap;
      return;
    }

    const wrappedLines = wrapLineToWidth(rawLine, fonts.regular, bodyFontSize, contentWidth);

    state.cursorY -= pendingGap;
    pendingGap = 0;

    wrappedLines.forEach(wrappedLine => {
      if (state.cursorY - bodyLineHeight < marginBottom) {
        state.pageIndex += 1;
        state.cursorY = pageSize[1] - marginTop;
      }

      pushLine(state, {
        x: marginX,
        y: state.cursorY - bodyFontSize,
        width: fonts.regular.widthOfTextAtSize(wrappedLine, bodyFontSize),
        size: bodyFontSize,
        font: "regular",
        color: "body",
        kind: "body",
        text: wrappedLine,
      });
      state.cursorY -= bodyLineHeight;
    });
  });
}

function layoutSectionHeading(state: LayoutState, fonts: PdfFontSet, heading: string): void {
  const bodyLineHeight = bodyFontSize * lineHeightFactor;
  const headingLineHeight = headingFontSize * lineHeightFactor;
  const paragraphGap = bodyLineHeight * paragraphGapFactor;

  if (state.cursorY - (headingLineHeight + paragraphGap + bodyLineHeight * 2) < marginBottom) {
    state.pageIndex += 1;
    state.cursorY = pageSize[1] - marginTop;
  }

  state.sections.push({ heading, startPageIndex: state.pageIndex });
  pushLine(state, {
    x: marginX,
    y: state.cursorY - headingFontSize,
    width: fonts.bold.widthOfTextAtSize(heading, headingFontSize),
    size: headingFontSize,
    font: "bold",
    color: "primary",
    kind: "sectionHeading",
    text: heading,
  });
  state.cursorY -= headingLineHeight + paragraphGap;
}

function layoutSubHeading(state: LayoutState, fonts: PdfFontSet, text: string, keepWithHeight = 0): void {
  const lineHeight = smallLineHeight(subHeadingFontSize);

  if (state.cursorY - (lineHeight + 4 + keepWithHeight) < marginBottom) {
    startNewPageUnlessAtTop(state);
  }

  pushLine(state, {
    x: marginX,
    y: state.cursorY - subHeadingFontSize,
    width: fonts.bold.widthOfTextAtSize(text, subHeadingFontSize),
    size: subHeadingFontSize,
    font: "bold",
    color: "primary",
    kind: "subHeading",
    text,
  });
  state.cursorY -= lineHeight + 4;
}

function wrapCell(text: string, font: PDFFont, width: number): string[] {
  const innerWidth = width - tableCellPadding * 2;
  return wrapLineToWidth(text, font, tableFontSize, Math.max(innerWidth, tableFontSize * 2));
}

function layoutTable(
  state: LayoutState,
  fonts: PdfFontSet,
  columns: TableColumn[],
  rows: string[][],
  options: { zebra?: boolean; cellColor?: (rowIndex: number, columnIndex: number) => LineColor } = {}
): void {
  if (!rows.length) {
    return;
  }

  const columnXs: number[] = [];
  let columnX = marginX;
  columns.forEach(column => {
    columnXs.push(columnX);
    columnX += column.width;
  });

  const headerLines = columns.map(column => wrapCell(column.header, fonts.bold, column.width));
  const headerHeight = Math.max(...headerLines.map(lines => lines.length)) * tableLineHeight + tableCellPadding * 2;

  const emitHeader = (): void => {
    pushRect(state, {
      x: marginX,
      y: state.cursorY - headerHeight,
      width: contentWidth,
      height: 1,
      fill: "rule",
    });

    headerLines.forEach((lines, columnIndex) => {
      lines.forEach((line, lineIndex) => {
        pushLine(state, {
          x: columnXs[columnIndex] + tableCellPadding,
          y: state.cursorY - tableCellPadding - tableFontSize - lineIndex * tableLineHeight,
          width: fonts.bold.widthOfTextAtSize(line, tableFontSize),
          size: tableFontSize,
          font: "bold",
          color: "primary",
          kind: "tableHeader",
          text: line,
        });
      });
    });

    state.cursorY -= headerHeight;
  };

  if (state.cursorY - headerHeight < marginBottom) {
    state.pageIndex += 1;
    state.cursorY = pageSize[1] - marginTop;
  }
  emitHeader();

  rows.forEach((row, rowIndex) => {
    const cellLines = row.map((cell, columnIndex) => wrapCell(cell, fonts.regular, columns[columnIndex].width));
    const rowHeight = Math.max(...cellLines.map(lines => lines.length)) * tableLineHeight + tableCellPadding * 2;

    if (state.cursorY - rowHeight < marginBottom) {
      state.pageIndex += 1;
      state.cursorY = pageSize[1] - marginTop;
      emitHeader();
    }

    if (options.zebra && rowIndex % 2 === 1) {
      pushRect(state, {
        x: marginX,
        y: state.cursorY - rowHeight,
        width: contentWidth,
        height: rowHeight,
        fill: "zebra",
      });
    }

    cellLines.forEach((lines, columnIndex) => {
      const color = options.cellColor?.(rowIndex, columnIndex) || "body";

      lines.forEach((line, lineIndex) => {
        pushLine(state, {
          x: columnXs[columnIndex] + tableCellPadding,
          y: state.cursorY - tableCellPadding - tableFontSize - lineIndex * tableLineHeight,
          width: fonts.regular.widthOfTextAtSize(line, tableFontSize),
          size: tableFontSize,
          font: "regular",
          color,
          kind: "tableCell",
          text: line,
        });
      });
    });

    state.cursorY -= rowHeight;
  });

  pushRect(state, {
    x: marginX,
    y: state.cursorY,
    width: contentWidth,
    height: 1,
    fill: "rule",
  });
  state.cursorY -= sectionGap;
}

const pageContentHeight = pageSize[1] - marginTop - marginBottom;

function pageTop(): number {
  return pageSize[1] - marginTop;
}

function startNewPage(state: LayoutState): void {
  state.pageIndex += 1;
  state.cursorY = pageTop();
}

// Moves to the next page unless the cursor already sits at the top of one: a block taller than a page
// would otherwise leave a blank page behind and still not fit.
function startNewPageUnlessAtTop(state: LayoutState): void {
  if (state.cursorY < pageTop() - 0.5) {
    startNewPage(state);
  }
}

interface GridRow {
  field: FieldSpec;
  valueLines: string[];
  height: number;
  // A row taller than a page cannot move whole; it is written line by line across pages.
  oversize: boolean;
}

function measureGridRows(fonts: PdfFontSet, fields: FieldSpec[], indent: number, labelWidth: number): GridRow[] {
  const valueX = marginX + indent + labelWidth + 10;
  const valueWidth = pageSize[0] - marginX - valueX;
  const lineHeight = smallLineHeight(tableFontSize);

  return fields.map(field => {
    const valueLines = wrapLineToWidth(field.value, fonts.regular, tableFontSize, Math.max(valueWidth, tableFontSize * 2));
    const height = Math.max(valueLines.length, 1) * lineHeight + 3;
    return { field, valueLines, height, oversize: height > pageContentHeight };
  });
}

// How many leading rows must stay together: a block of fewer than minHead + minTail rows stays whole,
// a longer one may split but keeps minHead rows on its first page and minTail rows on its last.
export function rowsToKeepTogether(rowCount: number, minHead: number, minTail: number): number {
  return rowCount < minHead + minTail ? rowCount : minHead;
}

function layoutFieldGrid(
  state: LayoutState,
  fonts: PdfFontSet,
  fields: FieldSpec[],
  labelWidth: number,
  indent: number,
  minHead: number,
  minTail: number
): void {
  const labelX = marginX + indent;
  const valueX = labelX + labelWidth + 10;
  const lineHeight = smallLineHeight(tableFontSize);
  const rows = measureGridRows(fonts, fields, indent, labelWidth);
  const headRows = rowsToKeepTogether(rows.length, minHead, minTail);

  const pushLabel = (text: string) => pushLine(state, {
    x: labelX,
    y: state.cursorY - tableFontSize,
    width: fonts.bold.widthOfTextAtSize(text, tableFontSize),
    size: tableFontSize,
    font: "bold",
    color: "muted",
    kind: "label",
    text,
  });
  const pushValue = (text: string, y: number) => pushLine(state, {
    x: valueX,
    y,
    width: fonts.regular.widthOfTextAtSize(text, tableFontSize),
    size: tableFontSize,
    font: "regular",
    color: "body",
    kind: "value",
    text,
  });

  let start = 0;
  while (start < rows.length) {
    const row = rows[start];

    if (row.oversize) {
      // Keep the label with at least two lines of its value, then flow the rest across pages.
      if (state.cursorY - (2 * lineHeight + 3) < marginBottom) {
        startNewPageUnlessAtTop(state);
      }
      pushLabel(row.field.label);
      row.valueLines.forEach(line => {
        if (state.cursorY - lineHeight < marginBottom) {
          startNewPage(state);
        }
        pushValue(line, state.cursorY - tableFontSize);
        state.cursorY -= lineHeight;
      });
      state.cursorY -= 3;
      start += 1;
      continue;
    }

    let fit = 0;
    let used = 0;
    while (start + fit < rows.length && !rows[start + fit].oversize && state.cursorY - used - rows[start + fit].height >= marginBottom) {
      used += rows[start + fit].height;
      fit += 1;
    }

    const left = rows.length - (start + fit);
    const lastIsOversize = rows[rows.length - 1].oversize;
    // A single last row must not sit alone on the next page: take one more row along with it.
    if (left === 1 && !lastIsOversize && fit - 1 >= (start === 0 ? headRows : 1)) {
      fit -= 1;
    }

    if (fit === 0) {
      if (state.cursorY < pageTop() - 0.5) {
        startNewPage(state);
        continue;
      }
      fit = 1;
    }

    for (let index = start; index < start + fit; index += 1) {
      const placed = rows[index];
      pushLabel(placed.field.label);
      placed.valueLines.forEach((line, lineIndex) => pushValue(line, state.cursorY - tableFontSize - lineIndex * lineHeight));
      state.cursorY -= placed.height;
    }
    start += fit;

    if (start < rows.length) {
      startNewPage(state);
    }
  }
}

// Height of the first `count` rows, used to keep a heading with them. A row taller than a page
// counts only its label line and two lines of value, since the rest flows to the next page.
function measureFieldGridHeight(fonts: PdfFontSet, fields: FieldSpec[], count: number, labelWidth: number, indent: number): number {
  const lineHeight = smallLineHeight(tableFontSize);

  return measureGridRows(fonts, fields, indent, labelWidth).slice(0, count).reduce(
    (height, row) => height + (row.oversize ? 2 * lineHeight + 3 : row.height),
    0
  );
}

function layoutFindingBlock(
  state: LayoutState,
  fonts: PdfFontSet,
  finding: FindingBlockSpec,
  index: number,
  total: number
): void {
  const titleLineHeight = smallLineHeight(findingTitleSize);
  const locationLineHeight = smallLineHeight(tableFontSize);
  const meta = severityMeta[finding.severity] || severityMeta.Info;
  const severityLabel = finding.severity;
  const pillTextWidth = fonts.bold.widthOfTextAtSize(severityLabel, pillTextSize);
  const pillWidth = pillTextWidth + 12;
  // A title that fits stays on one line. A longer one wraps to the content width, and the
  // pill follows the last title line when it fits there, else it takes a line of its own.
  const titleLines = fonts.bold.widthOfTextAtSize(finding.title, findingTitleSize) <= contentWidth
    ? [finding.title]
    : wrapLineToWidth(finding.title, fonts.bold, findingTitleSize, contentWidth);
  const lastTitleWidth = fonts.bold.widthOfTextAtSize(titleLines[titleLines.length - 1], findingTitleSize);
  const pillOnOwnLine = lastTitleWidth + 8 + pillWidth > contentWidth;
  const titleRows = titleLines.length + (pillOnOwnLine ? 1 : 0);
  const locationLines = finding.location
    ? wrapLineToWidth(finding.location, fonts.regular, tableFontSize, contentWidth)
    : [];
  const firstRowsHeight = measureFieldGridHeight(
    fonts,
    finding.fields,
    rowsToKeepTogether(finding.fields.length, findingMinHeadRows, findingMinTailRows),
    findingGridLabelWidth,
    findingGridIndent
  );
  const keepHeight =
    titleLineHeight * titleRows +
    (locationLines.length ? locationLines.length * locationLineHeight + 4 : 0) +
    firstRowsHeight +
    8;

  if (state.cursorY - keepHeight < marginBottom) {
    startNewPageUnlessAtTop(state);
  }

  titleLines.forEach((line, lineIndex) => {
    pushLine(state, {
      x: marginX,
      y: state.cursorY - findingTitleSize - lineIndex * titleLineHeight,
      width: fonts.bold.widthOfTextAtSize(line, findingTitleSize),
      size: findingTitleSize,
      font: "bold",
      color: "body",
      kind: "findingTitle",
      text: line,
    });
  });

  const pillRow = pillOnOwnLine ? titleLines.length : titleLines.length - 1;
  const pillX = pillOnOwnLine ? marginX : marginX + lastTitleWidth + 8;
  const pillBaseY = state.cursorY - findingTitleSize - pillRow * titleLineHeight;
  pushRect(state, {
    x: pillX,
    y: pillBaseY - 2,
    width: pillWidth,
    height: pillHeight,
    fill: meta.pillFill,
  });
  pushLine(state, {
    x: pillX + 6,
    y: pillBaseY + 1.5,
    width: pillTextWidth,
    size: pillTextSize,
    font: "bold",
    color: "white",
    kind: "pill",
    text: severityLabel,
  });
  state.cursorY -= titleLineHeight * titleRows + 3;

  locationLines.forEach(line => {
    pushLine(state, {
      x: marginX,
      y: state.cursorY - tableFontSize,
      width: fonts.regular.widthOfTextAtSize(line, tableFontSize),
      size: tableFontSize,
      font: "regular",
      color: "muted",
      kind: "findingLocation",
      text: line,
    });
    state.cursorY -= locationLineHeight;
  });

  if (locationLines.length) {
    state.cursorY -= 4;
  }

  layoutFieldGrid(state, fonts, finding.fields, findingGridLabelWidth, findingGridIndent, findingMinHeadRows, findingMinTailRows);

  if (index < total - 1) {
    state.cursorY -= blockRuleGap;
    pushRect(state, {
      x: marginX,
      y: state.cursorY,
      width: contentWidth,
      height: 0.75,
      fill: "rule",
    });
    state.cursorY -= blockRuleGap;
  }
}

function layoutAnalysisSection(state: LayoutState, fonts: PdfFontSet, plan: Extract<SectionPlan, { type: "analysis" }>): void {
  layoutProse(state, fonts, plan.intro);

  const countsColumns: TableColumn[] = severityOrder.map(severity => ({
    header: severity,
    width: contentWidth / severityOrder.length,
  }));
  const countsRow = [
    String(plan.counts.vulnerable),
    String(plan.counts.review),
    String(plan.counts.safe),
    String(plan.counts.informational),
  ];
  layoutTable(state, fonts, countsColumns, [countsRow], {
    cellColor: (_rowIndex, columnIndex) => severityMeta[severityOrder[columnIndex]].color,
  });

  if (!plan.findings.length) {
    return;
  }

  const indexColumns: TableColumn[] = findingIndexColumns;
  const indexRows = plan.findings.map(finding => [
    finding.title,
    finding.severity,
    finding.location || "",
    finding.confidence || "Not rated",
  ]);
  layoutTable(state, fonts, indexColumns, indexRows, {
    zebra: true,
    cellColor: (rowIndex, columnIndex) => {
      if (columnIndex === 1) {
        return severityMeta[plan.findings[rowIndex].severity]?.color || "body";
      }

      if (columnIndex === 3 && !plan.findings[rowIndex].confidence) {
        return "muted";
      }

      return "body";
    },
  });

  plan.findings.forEach((finding, index) => {
    layoutFindingBlock(state, fonts, finding, index, plan.findings.length);
  });
}

function layoutAppendixSection(state: LayoutState, fonts: PdfFontSet, plan: Extract<SectionPlan, { type: "appendix" }>): void {
  const entryTitleSize = 10.5;
  const entryTitleLineHeight = smallLineHeight(entryTitleSize);
  const subHeadingHeight = smallLineHeight(subHeadingFontSize) + 4;
  // A title that fits stays on one line, a longer one wraps (names break after an underscore).
  const entryTitleLines = (title: string) => fonts.bold.widthOfTextAtSize(title, entryTitleSize) <= contentWidth
    ? [title]
    : wrapLineToWidth(title, fonts.bold, entryTitleSize, contentWidth);
  const entryKeepHeight = (entry: { title: string; extras: FieldSpec[] }) =>
    entryTitleLineHeight * entryTitleLines(entry.title).length + 2 + measureFieldGridHeight(
      fonts,
      entry.extras,
      rowsToKeepTogether(entry.extras.length, appendixMinHeadRows, appendixMinTailRows),
      findingGridLabelWidth,
      findingGridIndent
    );

  plan.groups.forEach(group => {
    // A sub-heading is kept with the first rows of its first entry.
    layoutSubHeading(state, fonts, group.heading, group.entries.length ? entryKeepHeight(group.entries[0]) : 0);

    group.entries.forEach(entry => {
      if (state.cursorY - entryKeepHeight(entry) < marginBottom) {
        startNewPageUnlessAtTop(state);
      }

      entryTitleLines(entry.title).forEach(titleLine => {
        pushLine(state, {
          x: marginX,
          y: state.cursorY - entryTitleSize,
          width: fonts.bold.widthOfTextAtSize(titleLine, entryTitleSize),
          size: entryTitleSize,
          font: "bold",
          color: "body",
          kind: "findingTitle",
          text: titleLine,
        });
        state.cursorY -= entryTitleLineHeight;
      });
      state.cursorY -= 2;

      layoutFieldGrid(state, fonts, entry.extras, findingGridLabelWidth, findingGridIndent, appendixMinHeadRows, appendixMinTailRows);
      state.cursorY -= 6;
    });
  });
}

export function layoutReport(fonts: PdfFontSet, plan: SectionPlan[]): ReportLayout {
  const state = createState();

  plan.forEach(section => {
    layoutSectionHeading(state, fonts, section.heading);

    if (section.type === "prose") {
      layoutProse(state, fonts, section.text);
    } else if (section.type === "analysis") {
      layoutAnalysisSection(state, fonts, section);
    } else {
      layoutAppendixSection(state, fonts, section);
    }

    state.cursorY -= sectionGap;
  });

  return {
    pageCount: state.pageIndex + 1,
    lines: state.lines,
    rects: state.rects,
    sections: state.sections,
  };
}

export interface CoverDetailsSpec {
  title: string;
  subtitle: string;
  date: string;
  confidentialityNotice?: string;
}

export interface CoverTextLine {
  text: string;
  x: number;
  y: number;
  size: number;
  font: LayoutFont;
  color: LineColor;
}

export interface CoverTocEntry {
  heading: string;
  pageNumber: number;
  y: number;
}

export interface CoverLayout {
  logo: { x: number; y: number; width: number; height: number } | null;
  texts: CoverTextLine[];
  ruleY: number;
  toc: CoverTocEntry[];
  /** Space above the first element and below the last one, in points. */
  topGap: number;
  bottomGap: number;
}

const coverLogoWidth = 120;
const coverTocLineHeight = 18;
const coverTocFontSize = 11;
// The cover holds little, so it sits slightly above the middle of the page instead of leaving
// the bottom third empty. 0.42 of the free space goes above it: the optical centre.
const coverTopShare = 0.42;

export function layoutCover(
  fonts: PdfFontSet,
  details: CoverDetailsSpec,
  sections: { heading: string; pageNumber: number }[],
  logoAspect: number | null
): CoverLayout {
  const [, pageHeight] = pageSize;
  // Positions are measured downwards from the first element, then moved to their place on the page.
  let offset = 0;
  const texts: Array<Omit<CoverTextLine, "y"> & { offset: number }> = [];
  let logoHeight = 0;
  let ruleOffset = 0;

  const addText = (text: string, size: number, font: LayoutFont, color: LineColor, gapAfter: number): void => {
    wrapLineToWidth(text, fonts[font], size, contentWidth).forEach(line => {
      texts.push({ text: line, x: marginX, offset, size, font, color });
      offset += size * 1.4;
    });
    offset += gapAfter;
  };

  if (logoAspect !== null) {
    logoHeight = coverLogoWidth * logoAspect;
    offset += logoHeight + 32;
  } else {
    offset += 8;
  }

  addText(details.title, 22, "bold", "primary", 8);
  addText(details.subtitle, 13, "regular", "body", 20);
  ruleOffset = offset;
  offset += 22;
  addText(`Date: ${details.date}`, 11, "regular", "body", 6);
  if (details.confidentialityNotice) {
    addText(details.confidentialityNotice, 11, "bold", "body", 28);
  } else {
    offset += 28;
  }
  addText("Table of Contents", 15, "bold", "primary", 12);

  const tocOffsets = sections.map(() => {
    const entryOffset = offset;
    offset += coverTocLineHeight;
    return entryOffset;
  });

  const contentHeight = offset - coverTocLineHeight + coverTocFontSize;
  const free = Math.max(0, pageHeight - contentHeight);
  const topGap = Math.max(marginTop, free * coverTopShare);
  const startY = pageHeight - topGap;
  const place = (down: number): number => startY - down;

  return {
    logo: logoAspect !== null
      ? { x: marginX, y: place(logoHeight), width: coverLogoWidth, height: logoHeight }
      : null,
    texts: texts.map(({ offset: down, ...rest }) => ({ ...rest, y: place(down) })),
    ruleY: place(ruleOffset),
    toc: sections.map((section, index) => ({ ...section, y: place(tocOffsets[index]) })),
    topGap,
    bottomGap: pageHeight - topGap - contentHeight,
  };
}
