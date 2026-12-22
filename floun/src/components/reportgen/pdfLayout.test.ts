import { PDFDocument, StandardFonts } from "pdf-lib";
import {
  bodyFontSize,
  contentWidth,
  findingIndexColumns,
  layoutCover,
  layoutReport,
  marginBottom,
  marginX,
  pageSize,
  tableCellPadding,
  tableFontSize,
  wrapLineToWidth,
  type PdfFontSet,
  type SectionPlan,
} from "./pdfLayout";

async function createFonts(): Promise<PdfFontSet> {
  const pdfDoc = await PDFDocument.create();

  return {
    regular: await pdfDoc.embedFont(StandardFonts.Helvetica),
    bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
  };
}

function prosePlan(texts: string[]): SectionPlan[] {
  return texts.map((text, index) => ({
    heading: `${index + 1}. Section`,
    type: "prose",
    text,
  }));
}

function expectLayoutWithinMargins(layout: ReturnType<typeof layoutReport>): void {
  for (const line of layout.lines) {
    expect(line.x).toBeGreaterThanOrEqual(marginX);
    expect(line.x).toBeLessThanOrEqual(pageSize[0] - marginX);
    expect(line.x + line.width).toBeLessThanOrEqual(pageSize[0] - marginX);
    expect(line.y - line.size * 0.3).toBeGreaterThanOrEqual(marginBottom);
    expect(line.y).toBeLessThanOrEqual(pageSize[1] - marginX + line.size);
  }
}

describe("wrapLineToWidth", () => {
  test("wraps words within the available width without losing text", async () => {
    const fonts = await createFonts();
    const text = "The quick brown fox jumps over the lazy dog and keeps running";
    const lines = wrapLineToWidth(text, fonts.regular, bodyFontSize, 200);

    expect(lines.length).toBeGreaterThan(1);

    for (const line of lines) {
      expect(fonts.regular.widthOfTextAtSize(line, bodyFontSize)).toBeLessThanOrEqual(200);
    }

    expect(lines.join(" ")).toBe(text);
  });

  test("keeps a See-prefixed URL that fits on one line unbroken", async () => {
    const fonts = await createFonts();
    const longUrl = "https://example.com/very/deep/path?with=query&parameters=that&are=quite&long=indeed";
    const lines = wrapLineToWidth(`See ${longUrl}`, fonts.regular, bodyFontSize, contentWidth);

    expect(lines).toEqual([`See ${longUrl}`]);

    for (const line of lines) {
      expect(fonts.regular.widthOfTextAtSize(line, bodyFontSize)).toBeLessThanOrEqual(contentWidth);
    }
  });

  test("character-breaks long hashes and base64 values", async () => {
    const fonts = await createFonts();
    const longHash = "a3f1c8e92b47d06f5c31e8a94d72b06c5f1e3a98b47d206f5c31e8a94d72b06c";
    const lines = wrapLineToWidth(`Hash: ${longHash}`, fonts.regular, bodyFontSize, contentWidth);

    for (const line of lines) {
      expect(fonts.regular.widthOfTextAtSize(line, bodyFontSize)).toBeLessThanOrEqual(contentWidth);
    }

    expect(lines.join("").replace(/\s+/g, "")).toContain(`Hash:${longHash}`);
  });

  test("breaks long URLs after path punctuation instead of mid-word", async () => {
    const fonts = await createFonts();
    const url = "https://example.com/" + "segment/".repeat(14);
    const lines = wrapLineToWidth(`See ${url}`, fonts.regular, bodyFontSize, contentWidth);
    const nonFinalLines = lines.slice(0, -1);

    expect(nonFinalLines.length).toBeGreaterThan(0);

    for (const line of nonFinalLines) {
      expect("/-.".includes(line[line.length - 1])).toBe(true);
    }
  });

  test("fills lines by breaking after hyphens instead of dropping the word", async () => {
    const fonts = await createFonts();
    const text = "Review findings indicate migration-planning signals, while deprecated algorithms indicate higher-priority remediation risk.";
    const lines = wrapLineToWidth(text, fonts.regular, bodyFontSize, contentWidth);

    expect(lines[0].endsWith("higher-")).toBe(true);
    expect(lines[1].startsWith("priority remediation risk.")).toBe(true);

    for (const line of lines) {
      expect(fonts.regular.widthOfTextAtSize(line, bodyFontSize)).toBeLessThanOrEqual(contentWidth);
    }
  });
});

describe("layoutReport", () => {
  test("keeps every text line inside the page margins", async () => {
    const fonts = await createFonts();
    const longUrl = "https://example.com/" + "segment/".repeat(20);
    const layout = layoutReport(fonts, [
      { heading: "1. Introduction", type: "prose", text: "Short intro." },
      {
        heading: "2. Analysis", type: "analysis",
        intro: "Intro prose.",
        counts: { vulnerable: 1, review: 0, safe: 1, informational: 0 },
        findings: [
          {
            title: "Weak Crypto",
            severity: "Vulnerable",
            location: `inline script (inline) ${longUrl}`,
            confidence: "High",
            fields: [
              { label: "Rationale", value: `Weak because of ${longUrl}` },
              { label: "Recommendation", value: "Rotate keys." },
            ],
          },
        ],
      },
      {
        heading: "3. Appendices", type: "appendix",
        groups: [
          {
            heading: "Tokens Results:",
            entries: [
              {
                title: "Session token may be weak",
                extras: [{ label: "Details", value: `Failed checks: ${longUrl}` }],
              },
            ],
          },
        ],
      },
    ]);

    expectLayoutWithinMargins(layout);
  });

  test("records every planned section with a monotonic start page", async () => {
    const fonts = await createFonts();
    const layout = layoutReport(fonts, prosePlan(["one two three", "four five six", "seven eight nine"]));

    expect(layout.sections.map(section => section.heading)).toEqual(["1. Section", "2. Section", "3. Section"]);

    layout.sections.forEach((section, index) => {
      expect(section.startPageIndex).toBeGreaterThanOrEqual(0);

      if (index > 0) {
        expect(section.startPageIndex).toBeGreaterThanOrEqual(layout.sections[index - 1].startPageIndex);
      }
    });
  });

  test("moves a section heading to the next page instead of orphaning it", async () => {
    const fonts = await createFonts();
    const fillLine = "alpha bravo charlie delta echo foxtrot golf hotel india juliett";
    const block = Array.from({ length: 37 }, () => fillLine).join("\n");

    const layout = layoutReport(fonts, prosePlan([block, "one two three four five six"]));

    expect(layout.sections[1].startPageIndex).toBe(1);

    const headingLine = layout.lines.find(line => line.text === "2. Section");
    expect(headingLine).toBeDefined();

    const bodyLinesOnHeadingPage = layout.lines.filter(line => (
      line.pageIndex === headingLine?.pageIndex && line.kind === "body"
    ));

    expect(bodyLinesOnHeadingPage.length).toBeGreaterThan(0);
  });

  test("preserves blank-line paragraph breaks in the vertical rhythm", async () => {
    const fonts = await createFonts();
    const single = layoutReport(fonts, prosePlan(["one two three four five six seven"]));
    const spaced = layoutReport(fonts, prosePlan(["one two three four five six seven\n\neight nine ten eleven twelve"]));

    const lastLineOf = (layout: typeof single) => Math.min(...layout.lines.map(line => line.y));
    expect(lastLineOf(spaced)).toBeLessThan(lastLineOf(single));
  });

  test("repeats the table header when the index splits across a page", async () => {
    const fonts = await createFonts();
    const findings = Array.from({ length: 40 }, (_, index) => ({
      title: `Finding ${index} with a descriptive title`,
      severity: index % 3 === 0 ? "Vulnerable" : "Review",
      location: `https://example.com/assets/module-${index}/bundle.min.js`,
      confidence: "High",
      fields: [{ label: "Rationale", value: `Rationale ${index}` }],
    }));

    const layout = layoutReport(fonts, [
      {
        heading: "1. Analysis", type: "analysis",
        intro: "",
        counts: { vulnerable: 14, review: 26, safe: 0, informational: 0 },
        findings,
      },
    ]);

    const headerPages = new Set(
      layout.lines
        .filter(line => line.kind === "tableHeader" && line.text === "Confidence")
        .map(line => line.pageIndex)
    );

    expect(headerPages.size).toBeGreaterThanOrEqual(2);
  });

  test("keeps every table cell line inside its column minus padding", async () => {
    const fonts = await createFonts();
    const layout = layoutReport(fonts, [
      {
        heading: "1. Analysis", type: "analysis",
        intro: "",
        counts: { vulnerable: 1, review: 1, safe: 0, informational: 0 },
        findings: [
          {
            title: "A very long finding title that definitely wraps across multiple index cell lines",
            severity: "Vulnerable",
            location: `https://example.com/assets/a-rather-long-path/that/wraps?cachebust=${"abc123".repeat(8)}`,
            confidence: "High",
            fields: [{ label: "Rationale", value: "Rationale one." }],
          },
          {
            title: "Short",
            severity: "Review",
            location: "inline script (inline)",
            confidence: "",
            fields: [{ label: "Rationale", value: "Rationale two." }],
          },
        ],
      },
    ]);

    const columnStarts: number[] = [];
    let columnX = marginX;
    findingIndexColumns.forEach(column => {
      columnStarts.push(columnX);
      columnX += column.width;
    });

    const tableLines = layout.lines.filter(line => (
      (line.kind === "tableCell" || line.kind === "tableHeader") &&
      columnStarts.some(start => line.x === start + tableCellPadding)
    ));
    expect(tableLines.length).toBeGreaterThan(0);

    tableLines.forEach(line => {
      const columnIndex = columnStarts.findIndex(start => line.x === start + tableCellPadding);

      expect(columnIndex).toBeGreaterThanOrEqual(0);
      expect(line.x + line.width).toBeLessThanOrEqual(
        columnStarts[columnIndex] + findingIndexColumns[columnIndex].width - tableCellPadding
      );
    });
  });

  test("renders Not rated in muted text for findings without a confidence", async () => {
    const fonts = await createFonts();
    const layout = layoutReport(fonts, [
      {
        heading: "1. Analysis", type: "analysis",
        intro: "",
        counts: { vulnerable: 0, review: 1, safe: 0, informational: 1 },
        findings: [
          {
            title: "Rated finding",
            severity: "Review",
            location: "inline script (inline)",
            confidence: "Medium",
            fields: [],
          },
          {
            title: "Unrated finding",
            severity: "Info",
            location: "SSL Header",
            confidence: "",
            fields: [],
          },
        ],
      },
    ]);

    const notRated = layout.lines.find(line => line.kind === "tableCell" && line.text === "Not rated");
    expect(notRated).toBeDefined();
    expect(notRated?.color).toBe("muted");

    const rated = layout.lines.find(line => line.kind === "tableCell" && line.text === "Medium");
    expect(rated?.color).toBe("body");
  });

  test("keeps a finding title with at least its first three grid rows", async () => {
    const fonts = await createFonts();
    const fillLine = "alpha bravo charlie delta echo foxtrot golf hotel india juliett";
    const block = Array.from({ length: 33 }, () => fillLine).join("\n");

    const layout = layoutReport(fonts, [
      { heading: "1. Prose", type: "prose", text: block },
      {
        heading: "2. Analysis", type: "analysis",
        intro: "",
        counts: { vulnerable: 1, review: 0, safe: 0, informational: 0 },
        findings: [
          {
            title: "Lonely Finding",
            severity: "Vulnerable",
            location: "inline script (inline)",
            confidence: "High",
            fields: [
              { label: "Rationale", value: "Rationale one." },
              { label: "Limitations", value: "Limitations one." },
              { label: "Recommendation", value: "Recommendation one." },
            ],
          },
        ],
      },
    ]);

    const titleLine = layout.lines.find(line => line.text === "Lonely Finding");
    expect(titleLine).toBeDefined();

    const titlePage = titleLine?.pageIndex;
    const rowsOnPage = layout.lines.filter(line => (
      line.pageIndex === titlePage && (line.kind === "label" || line.kind === "value")
    ));

    expect(rowsOnPage.length).toBeGreaterThanOrEqual(3);
  });
});

describe("finding block severity pill", () => {
  const findingPlan = (titles: string[]): SectionPlan[] => [{
    heading: "1. Analysis", type: "analysis",
    intro: "",
    counts: { vulnerable: titles.length, review: 0, safe: 0, informational: 0 },
    findings: titles.map(title => ({
      title,
      severity: "Review",
      location: "SSL Header",
      confidence: "Medium",
      fields: [{ label: "Rationale", value: "Short." }],
    })),
  }];

  const longTitles = [
    "TLS 1.3 cipher needs migration review: TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384",
    "TLS 1.3 cipher needs migration review: TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384_AND_A_VERY_LONG_UNBROKEN_SUFFIX_NAME_THAT_CANNOT_FIT_ON_ONE_LINE_AT_ALL",
    "Certificate uses a signature algorithm that needs a careful migration review before the next audit cycle ends",
  ];

  test.each(longTitles)("keeps the pill and title inside the margins: %s", async title => {
    const fonts = await createFonts();
    const layout = layoutReport(fonts, findingPlan([title]));
    const right = pageSize[0] - marginX;
    const pill = layout.rects.filter(rect => rect.fill === "pillReview");

    expect(pill).toHaveLength(1);
    expect(pill[0].x).toBeGreaterThanOrEqual(marginX);
    expect(pill[0].x + pill[0].width).toBeLessThanOrEqual(right);
    for (const line of layout.lines.filter(entry => entry.kind === "findingTitle" || entry.kind === "pill")) {
      expect(line.x + line.width, line.text).toBeLessThanOrEqual(right);
    }
    expect(layout.lines.filter(entry => entry.kind === "findingTitle").map(entry => entry.text).join("").replace(/[\s-]/g, "")).toBe(title.replace(/[\s-]/g, ""));
    expectLayoutWithinMargins(layout);
  });

  test("leaves a short title on one line with the pill right after it", async () => {
    const fonts = await createFonts();
    const layout = layoutReport(fonts, findingPlan(["Found MD5 Hashing"]));
    const titles = layout.lines.filter(entry => entry.kind === "findingTitle");
    const pill = layout.rects.find(rect => rect.fill === "pillReview")!;
    const pillText = layout.lines.find(entry => entry.kind === "pill")!;

    expect(titles).toHaveLength(1);
    expect(titles[0].x).toBe(marginX);
    expect(pill.x).toBe(marginX + titles[0].width + 8);
    expect(pill.y).toBe(titles[0].y - 2);
    expect(pillText.x).toBe(pill.x + 6);
    expect(pillText.y).toBe(titles[0].y + 1.5);
  });
});


describe("cipher suite names in the findings table", () => {
  const registry = async () => (await import("../../testing/iana-tls-cipher-suite-names.json")).default;
  const prefix = "TLS 1.0, TLS 1.1 and TLS 1.2 cipher needs migration review:";
  const titleColumn = findingIndexColumns[0];
  const innerWidth = titleColumn.width - tableCellPadding * 2;

  test("the registry fixture holds the whole IANA list, including its longest names", async () => {
    const { names } = await registry();

    expect(names.length).toBeGreaterThan(300);
    expect(names).toContain("TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256");
    expect(names).toContain("TLS_GOSTR341112_256_WITH_KUZNYECHIK_CTR_OMAC");
  });

  test("every IANA name breaks only after an underscore and stays inside its cell", async () => {
    const fonts = await createFonts();
    const { names } = await registry();
    const broken: string[] = [];
    const wide: string[] = [];

    // The text before the name decides how much room is left on its line, so try every title shape.
    const prefixes = [
      prefix,
      "TLS 1.2 cipher needs migration review:",
      "TLS 1.2 offers cipher suite",
      "TLS 1.0 and TLS 1.2 offer deprecated cipher suite",
      "TLS 1.3 reports ML-KEM TLS suite name",
    ];

    for (const title of prefixes) {
      for (const name of names) {
        const lines = wrapLineToWidth(`${title} ${name}`, fonts.regular, tableFontSize, innerWidth);
        const fragments = lines.join(" ").split(" ").slice(title.split(" ").length);

        if (fragments.join("") !== name || fragments.slice(0, -1).some((fragment) => !fragment.endsWith("_"))) {
          broken.push(`${title} ${name} -> ${fragments.join(" | ")}`);
        }
        if (lines.some((line) => fonts.regular.widthOfTextAtSize(line, tableFontSize) > innerWidth)) wide.push(name);
      }
    }

    expect(broken).toEqual([]);
    expect(wide).toEqual([]);
  });

  test("a name that fits on a line of its own moves down whole instead of splitting after the text before it", async () => {
    const fonts = await createFonts();
    const lines = wrapLineToWidth(
      "TLS 1.2 cipher needs migration review: TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384",
      fonts.regular,
      tableFontSize,
      innerWidth
    );

    expect(lines.some((line) => /\bTL?S?$/.test(line.replace("TLS 1.2", "")))).toBe(false);
    expect(lines.join(" ")).toContain("review:");
    expect(lines[lines.length - 1]).toMatch(/SHA384$/);
  });

  test("a table row with the longest name keeps all of its text inside the title column", async () => {
    const fonts = await createFonts();
    const name = "TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256";
    const layout = layoutReport(fonts, [{
      heading: "3. Readiness Analysis",
      type: "analysis",
      intro: "",
      counts: { vulnerable: 0, review: 1, safe: 0, informational: 0 },
      findings: [{
        title: `${prefix} ${name}`,
        severity: "Review",
        location: "SSL Header",
        confidence: "Medium",
        fields: [],
      }],
    }]);
    const titleLines = layout.lines.filter((line) => line.kind === "tableCell" && line.x < marginX + titleColumn.width && line.text !== "Review");

    expect(titleLines.length).toBeGreaterThan(1);
    titleLines.forEach((line) => {
      expect(line.x + line.width).toBeLessThanOrEqual(marginX + titleColumn.width - tableCellPadding + 0.01);
    });
  });
});

describe("the cover page", () => {
  const details = {
    title: "Quantum Safe Cryptography Report",
    subtitle: "Reviewing Crypto-Readiness and Migration Signals",
    date: "22/12/2026",
    confidentialityNotice: "Confidential - For Internal Use Only",
  };
  const sections = ["1. Introduction", "2. Executive Summary", "3. Readiness Analysis", "4. Risk Assessment", "5. Recommendations", "6. Next Steps", "7. Conclusion", "8. Appendices"]
    .map((heading, index) => ({ heading, pageNumber: index + 2 }));

  test("is balanced on the page instead of hugging the top edge", async () => {
    const cover = layoutCover(await createFonts(), details, sections, 1);

    expect(cover.topGap).toBeGreaterThanOrEqual(56);
    expect(cover.bottomGap).toBeGreaterThan(0);
    // Slightly more room below than above, never the three to one of a top-heavy page.
    expect(cover.bottomGap / cover.topGap).toBeGreaterThanOrEqual(1);
    expect(cover.bottomGap / cover.topGap).toBeLessThanOrEqual(1.6);
  });

  test("keeps every element, its size, its font, its colour role and the order of the old cover", async () => {
    const cover = layoutCover(await createFonts(), details, sections, 1);

    expect(cover.texts.map(({ text, size, font, color }) => ({ text, size, font, color }))).toEqual([
      { text: details.title, size: 22, font: "bold", color: "primary" },
      { text: details.subtitle, size: 13, font: "regular", color: "body" },
      { text: "Date: 22/12/2026", size: 11, font: "regular", color: "body" },
      { text: details.confidentialityNotice, size: 11, font: "bold", color: "body" },
      { text: "Table of Contents", size: 15, font: "bold", color: "primary" },
    ]);
    expect(cover.toc.map(({ heading, pageNumber }) => ({ heading, pageNumber }))).toEqual(sections);
    expect(cover.logo).toMatchObject({ width: 120, height: 120, x: marginX });
  });

  test("keeps the old spacing between the elements, so only the position on the page changes", async () => {
    const cover = layoutCover(await createFonts(), details, sections, 1);
    const [title, subtitle, date, notice, tocHeading] = cover.texts;

    expect(cover.logo!.y - title.y).toBeCloseTo(32 + 22 * 0, 5);
    expect(title.y - subtitle.y).toBeCloseTo(22 * 1.4 + 8, 5);
    expect(subtitle.y - cover.ruleY).toBeCloseTo(13 * 1.4 + 20, 5);
    expect(cover.ruleY - date.y).toBeCloseTo(22, 5);
    expect(date.y - notice.y).toBeCloseTo(11 * 1.4 + 6, 5);
    expect(notice.y - tocHeading.y).toBeCloseTo(11 * 1.4 + 28, 5);
    expect(tocHeading.y - cover.toc[0].y).toBeCloseTo(15 * 1.4 + 12, 5);
    expect(cover.toc[0].y - cover.toc[1].y).toBe(18);
  });

  test("stays inside the page without a logo and with a long title", async () => {
    const cover = layoutCover(await createFonts(), { ...details, title: "A very long report title ".repeat(6) }, sections, null);

    expect(cover.logo).toBeNull();
    expect(cover.topGap).toBeGreaterThanOrEqual(56);
    expect(cover.bottomGap).toBeGreaterThanOrEqual(0);
    cover.texts.forEach(line => expect(line.y).toBeLessThan(pageSize[1]));
  });
});

describe("page breaks inside findings and appendix entries", () => {
  const fillLine = "alpha bravo charlie delta echo foxtrot golf hotel india juliett";
  const rowValue = "A value that wraps onto a second line because it holds enough words to be wider than the value column of the grid.";

  const findingPlan = (fillerLines: number, rowsPerFinding: number, findingCount = 6): SectionPlan[] => [
    { heading: "1. Prose", type: "prose", text: Array.from({ length: fillerLines }, () => fillLine).join("\n") },
    {
      heading: "2. Analysis",
      type: "analysis",
      intro: "",
      counts: { vulnerable: 0, review: findingCount, safe: 0, informational: 0 },
      findings: Array.from({ length: findingCount }, (_, finding) => ({
        title: `Finding ${finding}`,
        severity: "Review",
        location: "SSL Header",
        confidence: "Medium",
        fields: Array.from({ length: rowsPerFinding }, (_, row) => ({ label: `F${finding}R${row}`, value: rowValue })),
      })),
    },
    {
      heading: "3. Appendix",
      type: "appendix",
      groups: [
        {
          heading: "TLS Results:",
          entries: Array.from({ length: findingCount }, (_, entry) => ({
            title: `Entry ${entry}`,
            extras: Array.from({ length: 4 }, (_, row) => ({ label: `E${entry}R${row}`, value: rowValue })),
          })),
        },
      ],
    },
  ];

  const pageOf = (layout: ReturnType<typeof layoutReport>, text: string) => {
    // The findings index table repeats each finding title, so look at the title and label lines only.
    const line = layout.lines.find(item => item.text === text && item.kind !== "tableCell");
    expect(line, text).toBeDefined();
    return line!.pageIndex;
  };

  test.each([3, 5])("a heading keeps at least its first rows and the last page of a split holds at least two rows (%i rows each)", async (rows) => {
    const fonts = await createFonts();

    for (let filler = 0; filler <= 60; filler += 1) {
      const layout = layoutReport(fonts, findingPlan(filler, rows));

      for (let finding = 0; finding < 6; finding += 1) {
        const rowPages = Array.from({ length: rows }, (_, row) => pageOf(layout, `F${finding}R${row}`));
        const headPage = pageOf(layout, `Finding ${finding}`);
        const keepRows = rows < 5 ? rows : 3;

        for (let row = 0; row < keepRows; row += 1) {
          expect(rowPages[row], `filler ${filler} finding ${finding} row ${row}`).toBe(headPage);
        }
        const perPage = new Map<number, number>();
        rowPages.forEach(page => perPage.set(page, (perPage.get(page) || 0) + 1));
        if (perPage.size > 1) {
          for (const [page, count] of perPage) {
            expect(count, `filler ${filler} finding ${finding} page ${page}`).toBeGreaterThanOrEqual(2);
          }
        }
      }
    }
  });

  test("a four-row finding is not split when only one row would be left behind", async () => {
    const fonts = await createFonts();

    for (let filler = 0; filler <= 60; filler += 1) {
      const layout = layoutReport(fonts, findingPlan(filler, 4));

      for (let finding = 0; finding < 6; finding += 1) {
        const pages = new Set(Array.from({ length: 4 }, (_, row) => pageOf(layout, `F${finding}R${row}`)));
        expect(pages.size, `filler ${filler} finding ${finding}`).toBe(1);
      }
    }
  });

  test("an appendix entry title stays with its first two rows, a split leaves two rows or more behind, and the sub-heading stays with its first entry", async () => {
    const fonts = await createFonts();

    for (let filler = 0; filler <= 60; filler += 1) {
      const layout = layoutReport(fonts, findingPlan(filler, 5));

      expect(pageOf(layout, "TLS Results:"), `filler ${filler}`).toBe(pageOf(layout, "Entry 0"));
      for (let entry = 0; entry < 6; entry += 1) {
        const rowPages = Array.from({ length: 4 }, (_, row) => pageOf(layout, `E${entry}R${row}`));
        const titlePage = pageOf(layout, `Entry ${entry}`);

        expect(rowPages[0], `filler ${filler} entry ${entry}`).toBe(titlePage);
        expect(rowPages[1], `filler ${filler} entry ${entry}`).toBe(titlePage);
        expect(rowPages[2], `filler ${filler} entry ${entry}`).toBe(rowPages[3]);
      }
    }
  });

  test("a finding taller than a page still breaks, keeps every line, adds no blank page and ends", async () => {
    const fonts = await createFonts();
    const hugeValue = Array.from({ length: 160 }, () => fillLine).join(" ");
    const plan: SectionPlan[] = [
      { heading: "1. Prose", type: "prose", text: Array.from({ length: 20 }, () => fillLine).join("\n") },
      {
        heading: "2. Analysis",
        type: "analysis",
        intro: "",
        counts: { vulnerable: 0, review: 2, safe: 0, informational: 0 },
        findings: [
          { title: "Huge", severity: "Review", location: "SSL Header", confidence: "Medium", fields: [
            { label: "Small", value: "one" },
            { label: "Huge", value: hugeValue },
            { label: "Tail", value: "two" },
            { label: "Last", value: "three" },
          ] },
          { title: "After", severity: "Review", fields: [{ label: "Only", value: "x" }] },
        ],
      },
    ];

    const layout = layoutReport(fonts, plan);
    const valueText = layout.lines.filter(line => line.kind === "value").map(line => line.text).join(" ");

    expect(layout.pageCount).toBeGreaterThan(2);
    expect(layout.pageCount).toBeLessThan(10);
    expect(valueText.split(" ").filter(word => word === "alpha").length).toBe(160);
    for (let page = 0; page < layout.pageCount; page += 1) {
      expect(layout.lines.some(line => line.pageIndex === page), `page ${page}`).toBe(true);
    }
    expect(pageOf(layout, "Huge")).toBe(pageOf(layout, "Small"));
    expect(pageOf(layout, "Tail")).toBe(pageOf(layout, "Last"));
    expectLayoutWithinMargins(layout);
  });
  test("an appendix entry title with the longest IANA name and the longest protocol list stays inside the margins", async () => {
    const fonts = await createFonts();
    const { names } = (await import("../../testing/iana-tls-cipher-suite-names.json")).default;
    const prefix = "TLS 1.0, TLS 1.1 and TLS 1.2 cipher needs migration review: ";
    const layout = layoutReport(fonts, [{
      heading: "1. Appendices",
      type: "appendix",
      groups: [{ heading: "TLS Results:", entries: names.map(name => ({ title: prefix + name, extras: [{ label: "Rule ID", value: "x" }] })) }],
    }]);

    expectLayoutWithinMargins(layout);
    const titles = layout.lines.filter(line => line.kind === "findingTitle").map(line => line.text);
    expect(titles.join("").replace(/\s/g, "")).toContain(names[names.length - 1].replace(/\s/g, ""));
  });

});
