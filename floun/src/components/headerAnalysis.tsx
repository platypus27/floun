import { AnalysisFinding } from './analysisFinding';
import { classifyTlsCipher, classifyTlsNamedGroup } from './cryptoRules';
import type { TlsNamedGroupScanData, TlsScanData } from '../extension/scanTypes';

const joinList = (items: string[]): string => (
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`
);

const protocolRank = (protocol: string): number => {
  const match = /^(SSL|TLS) (\d+)\.(\d+)$/.exec(protocol);
  return match ? (match[1] === "SSL" ? 0 : 100) + Number(match[2]) * 10 + Number(match[3]) : 1000;
};

// One entry per suite for the whole host: every endpoint (for example an IPv4 and an IPv6 address)
// is merged, and a suite offered under several protocols keeps all of them.
const mergeCipherSuites = (tlsData: TlsScanData): Map<string, Set<string>> => {
  const suites = new Map<string, Set<string>>();

  tlsData.endpoints.forEach((endpoint) => {
    endpoint.cipherSuites.forEach((suite) => {
      const protocols = suites.get(suite.name) ?? new Set<string>();
      suite.protocols.forEach((protocol) => protocols.add(protocol));
      suites.set(suite.name, protocols);
    });
  });

  return suites;
};

const namedGroupFindings = (tlsData: TlsScanData): AnalysisFinding[] => {
  const reported = tlsData.endpoints.filter((endpoint) => endpoint.namedGroups !== undefined);

  if (reported.length === 0) {
    return [{
      source: "SSL Header",
      severity: "Info",
      title: "Key exchange groups were not reported",
      location: "SSL Header",
      details: "SSL Labs did not report key exchange groups for this host, so Floun cannot tell whether a hybrid post-quantum group such as X25519MLKEM768 is offered.",
    }];
  }

  const groups = new Map<string, TlsNamedGroupScanData>();
  reported.forEach((endpoint) => endpoint.namedGroups!.forEach((group) => {
    if (!groups.has(group.name)) groups.set(group.name, group);
  }));

  const hybrids = [...groups.values()].filter((group) => classifyTlsNamedGroup(group) !== null);

  if (hybrids.length === 0) {
    return [{
      source: "SSL Header",
      severity: "Info",
      title: "No hybrid post-quantum key exchange group reported",
      location: "SSL Header",
      details: `SSL Labs reported these key exchange groups: ${[...groups.keys()].join(", ")}. None of them is a hybrid post-quantum group that SSL Labs knows of.`,
    }];
  }

  return hybrids.map((group) => {
    const rule = classifyTlsNamedGroup(group)!;

    return {
      ruleId: rule.id,
      source: "SSL Header",
      severity: rule.severity,
      confidence: rule.confidence,
      title: `Hybrid post-quantum key exchange group offered: ${group.name}`,
      location: "SSL Header",
      rationale: rule.rationale,
      limitations: rule.limitations,
      references: rule.references,
      standardStatus: rule.standardStatus,
      updatedAt: rule.updatedAt,
      recommendation: rule.recommendation,
    };
  });
};

export const HeaderSecurityCheck = (tlsData: TlsScanData | null): AnalysisFinding[] => {
  if (!tlsData) {
    return [{
      source: "SSL Header",
      severity: "Info",
      title: "No TLS endpoint data found",
      location: "SSL Header",
      details: "The TLS scan did not return endpoint data.",
    }];
  }

  const safeFindings: AnalysisFinding[] = [];
  const reviewFindings: AnalysisFinding[] = [];

  mergeCipherSuites(tlsData).forEach((protocolSet, cipher) => {
    const rule = classifyTlsCipher(cipher);
    const protocols = [...protocolSet].sort((first, second) => protocolRank(first) - protocolRank(second));
    const protocolLabel = protocols.length > 0 ? joinList(protocols) : "TLS";
    const verb = protocols.length > 1 ? "offer" : "offers";
    const title = ({
      Safe: `${protocolLabel} reports ${rule.name} ${cipher}`,
      Info: `${protocolLabel} ${verb} cipher suite ${cipher}`,
      Vulnerable: `${protocolLabel} ${verb} deprecated cipher suite ${cipher}`,
    } as Record<string, string | undefined>)[rule.severity] ?? `${protocolLabel} cipher needs migration review: ${cipher}`;

    (rule.severity === "Safe" ? safeFindings : reviewFindings).push({
      ruleId: rule.id,
      source: "SSL Header",
      severity: rule.severity,
      confidence: rule.confidence,
      title,
      location: "SSL Header",
      details: protocols.length > 0
        ? `Offered under ${joinList(protocols)}.`
        : "SSL Labs did not report the protocol for this suite.",
      rationale: rule.rationale,
      limitations: rule.limitations,
      references: rule.references,
      standardStatus: rule.standardStatus,
      updatedAt: rule.updatedAt,
      recommendation: rule.recommendation,
    });
  });

  const suiteFindings = [...safeFindings, ...reviewFindings];

  if (suiteFindings.length === 0) {
    return [{
      source: "SSL Header",
      severity: "Info",
      title: "No valid cipher suites found",
      location: "SSL Header",
      details: "The TLS scan completed, but no cipher suite entries were available to analyze.",
    }];
  }

  return [...suiteFindings, ...namedGroupFindings(tlsData)];
};
