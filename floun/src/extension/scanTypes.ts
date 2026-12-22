export type ScanAdapterStatus = "complete" | "partial" | "unavailable";

export interface ScanAdapterMeta {
  status: ScanAdapterStatus;
  message?: string;
}

export interface ScanMeta {
  page: ScanAdapterMeta;
  tls: ScanAdapterMeta;
  certificates: ScanAdapterMeta;
  warnings: string[];
}

export interface ScanTarget {
  tabId: number;
  protocol: string;
  hostname: string;
  pageOrigin: string;
  url: string;
}

export interface PageScanData {
  jsScripts: unknown[];
  headers: Record<string, string>;
  tokens: string[];
}

export interface TlsCipherSuiteScanData {
  name: string;
  /** Protocols the suite was offered under, as SSL Labs reports them ("TLS 1.2"). Empty when not reported. */
  protocols: string[];
}

export interface TlsNamedGroupScanData {
  name: string;
  /** SSL Labs' own classification, for example "EC" or "PQC". */
  type?: string;
}

export interface TlsEndpointScanData {
  protocolVersions: string[];
  cipherSuites: TlsCipherSuiteScanData[];
  /** Key exchange groups. Absent when SSL Labs did not report them. */
  namedGroups?: TlsNamedGroupScanData[];
}

export interface TlsScanData {
  provider: "ssl-labs";
  endpoints: TlsEndpointScanData[];
}

export interface CertificateScanData {
  provider: "ssl-labs";
  signatureAlgorithm: string;
}

export interface ScanPayload extends PageScanData {
  TLS: TlsScanData | null;
  certificates: CertificateScanData | null;
  scanMeta: ScanMeta;
}

export interface ScanAdapterResult<TData> {
  data: TData;
  meta: ScanAdapterMeta;
}

export const emptyScanMeta = (): ScanMeta => ({
  page: { status: "unavailable", message: "Page scan has not run." },
  tls: { status: "unavailable", message: "TLS scan has not run." },
  certificates: { status: "unavailable", message: "Certificate scan has not run." },
  warnings: [],
});
