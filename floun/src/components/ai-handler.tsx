import {
  AnalysisModuleResult,
  buildFindingGroupLabels,
  buildFindingGroups,
} from "./analysisModules";
import { generateChatMessage, hasDeepseekApiKey } from "./reportgen/deepseekService";
import {
  FindingGroups,
  ReportSections,
  buildPromptFindingsText,
  buildReportContent,
  countFindingsBySeverity,
  countVulnerableFindings,
  fallbackSections,
  flattenFindingGroups,
  reportSectionPrompts,
} from "./reportgen/reportDocument";
import type { ReportDraftingSettings } from "./reportgen/reportDraftingSettings";

const scanNoticeText = (scanWarnings: string[]): string => (
  `This scan was partial and the results cover only the parts that ran. ${scanWarnings.join(" ")}`
);

async function buildReportSections(
  groups: FindingGroups,
  settings: ReportDraftingSettings,
  scanWarnings: string[]
): Promise<ReportSections> {
  const findingsText = buildPromptFindingsText(groups) + (
    scanWarnings.length > 0 ? `\n\nThe scan was partial. ${scanWarnings.join(" ")}` : ""
  );
  const allFindings = flattenFindingGroups(groups);
  const vulnerableCount = countVulnerableFindings(allFindings);
  const reviewCount = countFindingsBySeverity(allFindings, "Review");

  if (!hasDeepseekApiKey(settings)) {
    return fallbackSections(findingsText, vulnerableCount, reviewCount);
  }

  const prompts = reportSectionPrompts(findingsText);
  let draftedSections: string[];

  try {
    draftedSections = await Promise.all([
      generateChatMessage(prompts.introduction, settings),
      generateChatMessage(prompts.executiveSummary, settings),
      generateChatMessage(prompts.vulnerabilityAnalysis, settings),
      generateChatMessage(prompts.riskAssessment, settings),
      generateChatMessage(prompts.recommendations, settings),
      generateChatMessage(prompts.nextStep, settings),
      generateChatMessage(prompts.conclusion, settings),
    ]);
  } catch {
    return fallbackSections(findingsText, vulnerableCount, reviewCount);
  }

  const [
    introduction,
    executiveSummary,
    vulnerabilityAnalysis,
    riskAssessment,
    recommendations,
    nextStep,
    conclusion,
  ] = draftedSections;

  return {
    introduction,
    executiveSummary,
    vulnerabilityAnalysis,
    riskAssessment,
    recommendations,
    nextStep,
    conclusion,
  };
}

export async function createReport(
  moduleResults: AnalysisModuleResult[],
  settings: ReportDraftingSettings = { apiKey: "", consented: false },
  scanWarnings: string[] = []
) {
  const groups = buildFindingGroups(moduleResults);
  const groupLabels = buildFindingGroupLabels(moduleResults);
  const drafted = await buildReportSections(groups, settings, scanWarnings);
  // Drafted text cannot be trusted to mention what did not run, so the notice is always added here.
  const sections = scanWarnings.length > 0
    ? { ...drafted, executiveSummary: `${drafted.executiveSummary} ${scanNoticeText(scanWarnings)}` }
    : drafted;
  const { generatePDFReport } = await import("./reportgen/pdfService");

  await generatePDFReport({
    title: "Quantum Safe Cryptography Report",
    subtitle: "Reviewing Crypto-Readiness and Migration Signals",
    date: new Date().toLocaleDateString(),
    confidentialityNotice: "Confidential - For Internal Use Only",
  }, buildReportContent(groups, sections, groupLabels));
}
