import { getErrorMessage } from "./errors";
import { completeMeta, partialMeta, unavailableMeta } from "./scanMeta";
import type {
  CertificateScanData,
  ScanAdapterResult,
  ScanTarget,
  TlsCipherSuiteScanData,
  TlsNamedGroupScanData,
  TlsScanData,
} from "../scanTypes";

const TRANSPORT_SCAN = Object.freeze({
  maxAttempts: 15,
  pollDelayMs: 5000,
});

type FetchLike = typeof fetch;

interface TransportScanOptions {
  fetchImpl?: FetchLike;
  maxAttempts?: number;
  pollDelayMs?: number;
  delayFn?: (ms: number) => Promise<void>;
}

interface SslLabsResponse {
  status?: unknown;
  statusMessage?: unknown;
  endpoints?: unknown;
  certs?: unknown;
}

export interface TransportScanResult {
  tls: ScanAdapterResult<TlsScanData | null>;
  certificate: ScanAdapterResult<CertificateScanData | null>;
}

const delay = (ms: number): Promise<void> => (
  new Promise((resolve) => setTimeout(resolve, ms))
);

const asObject = (value: unknown): Record<string, unknown> => (
  value && typeof value === "object" ? value as Record<string, unknown> : {}
);

const normalizedString = (value: unknown): string | null => (
  typeof value === "string" && value.trim() ? value.trim() : null
);

const normalizedStrings = (
  values: unknown,
  selector: (value: Record<string, unknown>) => unknown
): string[] => (
  Array.isArray(values)
    ? values
      .map((value) => normalizedString(selector(asObject(value))))
      .filter((value): value is string => Boolean(value))
    : []
);

const asNumber = (value: unknown): number | null => (
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null
);

// SSL Labs numbers protocols with their TLS wire version: 0x0300 is SSL 3.0, 0x0301 is TLS 1.0 and so on.
// This is the only place a protocol is derived, and it is derived from that number, never from a suite name.
function protocolLabelFromId(id: number): string {
  const major = id >> 8;
  const minor = id & 0xff;

  if (major === 2 && minor === 0) return "SSL 2.0";
  if (major === 3 && minor === 0) return "SSL 3.0";
  if (major === 3 && minor >= 1 && minor <= 4) return `TLS 1.${minor - 1}`;
  return `protocol 0x${id.toString(16).toUpperCase().padStart(4, "0")}`;
}

function protocolLabels(protocols: unknown): Map<number, string> {
  const labels = new Map<number, string>();

  if (Array.isArray(protocols)) {
    protocols.forEach((protocol) => {
      const { id, name, version } = asObject(protocol);
      const protocolId = asNumber(id);
      const protocolName = normalizedString(name);
      const protocolVersion = normalizedString(version);

      if (protocolId !== null && protocolName && protocolVersion) {
        labels.set(protocolId, `${protocolName} ${protocolVersion}`);
      }
    });
  }

  return labels;
}

function normalizeCipherSuites(details: Record<string, unknown>): TlsCipherSuiteScanData[] {
  const labels = protocolLabels(details.protocols);
  const suites = Array.isArray(details.suites) ? details.suites : [];
  const byName = new Map<string, { suite: TlsCipherSuiteScanData; protocolIds: Set<number> }>();

  suites.forEach((suiteList) => {
    const list = asObject(suiteList);
    const protocolId = asNumber(list.protocol);

    normalizedStrings(list.list, (cipher) => cipher.name).forEach((name) => {
      const entry = byName.get(name) ?? { suite: { name, protocols: [] }, protocolIds: new Set<number>() };
      byName.set(name, entry);

      if (protocolId !== null && !entry.protocolIds.has(protocolId)) {
        entry.protocolIds.add(protocolId);
        entry.suite.protocols.push(labels.get(protocolId) ?? protocolLabelFromId(protocolId));
      }
    });
  });

  return [...byName.values()].map(({ suite, protocolIds }) => {
    const ids = [...protocolIds];
    const order = ids.map((_, index) => index).sort((first, second) => ids[first] - ids[second]);

    return { name: suite.name, protocols: order.map((index) => suite.protocols[index]) };
  });
}

function normalizeNamedGroups(details: Record<string, unknown>): TlsNamedGroupScanData[] | undefined {
  const groups = asObject(details.namedGroups).list;

  if (!Array.isArray(groups)) return undefined;

  return groups.flatMap((group) => {
    const { name, namedGroupType } = asObject(group);
    const groupName = normalizedString(name);
    const type = normalizedString(namedGroupType);

    return groupName ? [type ? { name: groupName, type } : { name: groupName }] : [];
  });
}

function normalizeTls(data: SslLabsResponse): TlsScanData {
  const endpoints = Array.isArray(data.endpoints) ? data.endpoints : [];

  return {
    provider: "ssl-labs",
    endpoints: endpoints.map((endpoint) => {
      const details = asObject(asObject(endpoint).details);
      const namedGroups = normalizeNamedGroups(details);

      return {
        protocolVersions: normalizedStrings(details.protocols, (protocol) => protocol.version),
        cipherSuites: normalizeCipherSuites(details),
        ...(namedGroups ? { namedGroups } : {}),
      };
    }),
  };
}

function normalizeCertificate(data: SslLabsResponse): CertificateScanData | null {
  const leafCertificate = Array.isArray(data.certs) ? asObject(data.certs[0]) : {};
  const signatureAlgorithm = normalizedString(leafCertificate.sigAlg);

  return signatureAlgorithm
    ? { provider: "ssl-labs", signatureAlgorithm }
    : null;
}

const unavailableResult = (message: string): TransportScanResult => ({
  tls: { data: null, meta: unavailableMeta(message) },
  certificate: { data: null, meta: unavailableMeta(message) },
});

export async function fetchTransportScan(
  target: ScanTarget,
  {
    fetchImpl = fetch,
    maxAttempts = TRANSPORT_SCAN.maxAttempts,
    pollDelayMs = TRANSPORT_SCAN.pollDelayMs,
    delayFn = delay,
  }: TransportScanOptions = {}
): Promise<TransportScanResult> {
  const apiUrl = `https://api.ssllabs.com/api/v3/analyze?host=${encodeURIComponent(target.hostname)}&fromCache=on&maxAge=24&all=done`;

  try {
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const response = await fetchImpl(apiUrl);

      if (!response.ok) {
        return unavailableResult(`SSL Labs returned HTTP ${response.status}.`);
      }

      const data = asObject(await response.json()) as SslLabsResponse;

      if (data.status === "READY") {
        const certificate = normalizeCertificate(data);
        const certificateResult: ScanAdapterResult<CertificateScanData | null> = target.protocol === "https:"
          ? certificate
            ? { data: certificate, meta: completeMeta() }
            : {
              data: null,
              meta: unavailableMeta("SSL Labs returned no usable leaf-certificate signature algorithm."),
            }
          : {
            data: null,
            meta: unavailableMeta("Certificate scan requires an HTTPS page."),
          };

        return {
          tls: { data: normalizeTls(data), meta: completeMeta() },
          certificate: certificateResult,
        };
      }

      if (data.status === "ERROR") {
        return unavailableResult(
          normalizedString(data.statusMessage) || "SSL Labs reported an error."
        );
      }

      await delayFn(pollDelayMs);
    }

    const message = "SSL Labs did not finish the transport scan before the polling limit.";
    return {
      tls: { data: null, meta: partialMeta(message) },
      certificate: { data: null, meta: partialMeta(message) },
    };
  } catch (error) {
    return unavailableResult(getErrorMessage(error));
  }
}
