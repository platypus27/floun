import { PDFDocument, PDFPage, StandardFonts } from "pdf-lib";
import { saveAs } from "file-saver";
import type { ReportContent } from "./reportDocument";
import {
  layoutCover,
  layoutReport,
  marginBottom,
  marginX,
  pageSize,
  sectionDefinitions,
  type PdfFontSet,
  type ReportLayout,
  type SectionPlan,
} from "./pdfLayout";
import { rectFills, reportColors } from "./reportColors";

interface CoverDetails {
  title: string;
  subtitle: string;
  logoBase64?: string;
  date: string;
  confidentialityNotice?: string;
}

interface ChromeRuntimeAssetApi {
  runtime?: {
    getURL?: (assetPath: string) => string;
  };
}

const defaultReportLogoAssetPath = "icons/floun.png";

const ruleColor = rectFills.rule;
const footerFontSize = 9;
const footerRuleY = marginBottom - 18;

export async function generatePDFReport(
  coverDetails: CoverDetails,
  content: ReportContent
): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  const fonts: PdfFontSet = {
    regular: await pdfDoc.embedFont(StandardFonts.Helvetica),
    bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
  };

  const plan = buildSectionPlan(content);
  const layout = layoutReport(fonts, plan);

  const contentPages: PDFPage[] = [];
  for (let pageIndex = 0; pageIndex < layout.pageCount; pageIndex += 1) {
    contentPages.push(pdfDoc.addPage(pageSize));
  }
  drawLayout(contentPages, layout, fonts);

  const coverPage = pdfDoc.insertPage(0, pageSize);
  await drawCoverPage(pdfDoc, coverPage, coverDetails, layout, fonts);

  stampFooters(pdfDoc, fonts);

  const pdfBytes = await pdfDoc.save();
  const pdfBlobPart = pdfBytes.buffer.slice(
    pdfBytes.byteOffset,
    pdfBytes.byteOffset + pdfBytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([pdfBlobPart], { type: "application/pdf" });
  saveAs(blob, "Quantum_Safe_Cryptography_Report.pdf");
}

export function buildSectionPlan(content: ReportContent): SectionPlan[] {
  const plan: SectionPlan[] = [];

  sectionDefinitions.forEach(([heading, key]) => {
    if (key === "vulnerabilityAnalysis") {
      plan.push({
        heading,
        type: "analysis",
        intro: String(content.vulnerabilityAnalysis),
        counts: content.statusCounts,
        findings: content.findingDisplays.map(display => ({
          title: display.title,
          severity: display.severity,
          location: display.location,
          confidence: display.confidence,
          fields: display.fields,
        })),
      });
      return;
    }

    plan.push({ heading, type: "prose", text: String(content[key as keyof ReportContent]) });
  });

  if (content.appendix.length) {
    plan.push({
      heading: "8. Appendices",
      type: "appendix",
      groups: content.appendix.map(group => ({
        heading: group.heading,
        entries: group.entries.map(entry => ({
          title: entry.title,
          extras: entry.extras,
        })),
      })),
    });
  }

  return plan;
}

function drawLayout(pages: PDFPage[], layout: ReportLayout, fonts: PdfFontSet): void {
  layout.rects.forEach(rect => {
    pages[rect.pageIndex].drawRectangle({
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      color: rectFills[rect.fill],
    });
  });

  layout.lines.forEach(line => {
    pages[line.pageIndex].drawText(line.text, {
      x: line.x,
      y: line.y,
      size: line.size,
      font: fonts[line.font],
      color: reportColors[line.color],
    });
  });
}

async function drawCoverPage(
  pdfDoc: PDFDocument,
  page: PDFPage,
  coverDetails: CoverDetails,
  layout: ReportLayout,
  fonts: PdfFontSet
): Promise<void> {
  const rawLogoData = coverDetails.logoBase64 || await loadDefaultLogoBase64();
  const logoImage = await embedLogo(pdfDoc, rawLogoData);
  const cover = layoutCover(
    fonts,
    coverDetails,
    layout.sections.map(section => ({ heading: section.heading, pageNumber: section.startPageIndex + 2 })),
    logoImage ? logoImage.height / logoImage.width : null
  );

  if (logoImage && cover.logo) {
    page.drawImage(logoImage, cover.logo);
  }

  cover.texts.forEach(line => {
    page.drawText(line.text, {
      x: line.x,
      y: line.y,
      size: line.size,
      font: fonts[line.font],
      color: reportColors[line.color],
    });
  });

  page.drawLine({
    start: { x: marginX, y: cover.ruleY },
    end: { x: page.getWidth() - marginX, y: cover.ruleY },
    thickness: 1,
    color: ruleColor,
  });

  cover.toc.forEach(entry => {
    const numberLabel = String(entry.pageNumber);
    const labelWidth = fonts.regular.widthOfTextAtSize(entry.heading, 11);
    const numberWidth = fonts.regular.widthOfTextAtSize(numberLabel, 11);

    page.drawText(entry.heading, {
      x: marginX,
      y: entry.y,
      size: 11,
      font: fonts.regular,
      color: reportColors.body,
    });
    page.drawText(numberLabel, {
      x: page.getWidth() - marginX - numberWidth,
      y: entry.y,
      size: 11,
      font: fonts.regular,
      color: reportColors.body,
    });

    let dotsX = marginX + labelWidth + 8;
    const dotsEndX = page.getWidth() - marginX - numberWidth - 8;
    const dotAdvance = fonts.regular.widthOfTextAtSize(".", 11) * 2;

    while (dotsX < dotsEndX) {
      page.drawText(".", {
        x: dotsX,
        y: entry.y,
        size: 11,
        font: fonts.regular,
        color: ruleColor,
      });
      dotsX += dotAdvance;
    }
  });
}

function stampFooters(pdfDoc: PDFDocument, fonts: PdfFontSet): void {
  const pages = pdfDoc.getPages();
  const total = pages.length;

  pages.forEach((page, index) => {
    if (index === 0) {
      return;
    }

    const pageLabel = `Page ${index + 1} of ${total}`;
    const pageLabelWidth = fonts.regular.widthOfTextAtSize(pageLabel, footerFontSize);

    page.drawLine({
      start: { x: marginX, y: footerRuleY },
      end: { x: page.getWidth() - marginX, y: footerRuleY },
      thickness: 1,
      color: ruleColor,
    });
    page.drawText("Quantum Safe Cryptography Report", {
      x: marginX,
      y: footerRuleY - 14,
      size: footerFontSize,
      font: fonts.regular,
      color: reportColors.muted,
    });
    page.drawText(pageLabel, {
      x: page.getWidth() - marginX - pageLabelWidth,
      y: footerRuleY - 14,
      size: footerFontSize,
      font: fonts.regular,
      color: reportColors.muted,
    });
  });
}

async function loadDefaultLogoBase64(): Promise<string | null> {
  try {
    const response = await fetch(resolveDefaultReportLogoAssetUrl());

    if (!response.ok) {
      return null;
    }

    return blobToDataUrl(await response.blob());
  } catch {
    return null;
  }
}

export function resolveDefaultReportLogoAssetUrl(
  chromeApi?: ChromeRuntimeAssetApi
): string {
  return resolveReportAssetUrl(defaultReportLogoAssetPath, chromeApi);
}

export function resolveReportAssetUrl(
  assetPath: string,
  chromeApi: ChromeRuntimeAssetApi | undefined = (globalThis as typeof globalThis & {
    chrome?: ChromeRuntimeAssetApi;
  }).chrome
): string {
  try {
    const resolvedUrl = chromeApi?.runtime?.getURL?.(assetPath);
    return resolvedUrl || assetPath;
  } catch {
    return assetPath;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      resolve(typeof reader.result === "string" ? reader.result : "");
    };
    reader.onerror = () => reject(reader.error || new Error("Logo conversion failed."));
    reader.readAsDataURL(blob);
  });
}

async function embedLogo(pdfDoc: PDFDocument, rawLogoData: string | null) {
  try {
    if (!rawLogoData) {
      return null;
    }

    if (rawLogoData.startsWith("data:image/png;base64,")) {
      return await pdfDoc.embedPng(rawLogoData.split(",")[1]);
    }

    if (rawLogoData.startsWith("data:image/jpeg;base64,")) {
      return await pdfDoc.embedJpg(rawLogoData.split(",")[1]);
    }

    return null;
  } catch {
    return null;
  }
}
