import { HeaderSecurityCheck } from "./headerAnalysis";

test("returns an informational finding when TLS data is missing", () => {
  expect(HeaderSecurityCheck(null)[0]).toMatchObject({
    source: "SSL Header",
    severity: "Info",
  });
});

test("classifies post-quantum TLS cipher suites as safe", () => {
  const findings = HeaderSecurityCheck({
    provider: "ssl-labs",
    endpoints: [{
      protocolVersions: ["1.3"],
      cipherSuites: [{ name: "TLS_MLKEM768", protocols: ["TLS 1.3"] }],
    }],
  });

  expect(findings[0]).toMatchObject({
    ruleId: "tls-ml-kem-family",
    severity: "Safe",
    confidence: "Medium",
    standardStatus: "standardized",
  });
  expect(findings[0].rationale).toContain("ML-KEM");
  expect(findings[0].limitations).toContain("named group");
  expect(findings[0].references?.length).toBeGreaterThan(0);
});

test("classifies unlisted TLS cipher suites as review migration signals", () => {
  const findings = HeaderSecurityCheck({
    provider: "ssl-labs",
    endpoints: [{
      protocolVersions: ["1.3"],
      cipherSuites: [{ name: "TLS_SOMETHING_NEW", protocols: ["TLS 1.3"] }],
    }],
  });

  expect(findings[0]).toMatchObject({
    ruleId: "tls-classical-or-unclassified-cipher",
    severity: "Review",
    standardStatus: "unclassified",
  });
  expect(findings[0].rationale).toContain("migration inventory");
});

const suite = (name: string, ...protocols: string[]) => ({ name, protocols });
type Findings = ReturnType<typeof HeaderSecurityCheck>;
const titles = (findings: Findings) => findings.map((finding) => finding.title);
// The key exchange group finding is covered by its own tests below.
const suiteFindings = (findings: Findings) => findings.filter((finding) => !/key exchange group/i.test(finding.title));

describe("the protocol shown for a cipher suite", () => {
  test("is the protocol the suite was offered under, not the best protocol of the endpoint", () => {
    const findings = HeaderSecurityCheck({
      provider: "ssl-labs",
      endpoints: [{
        protocolVersions: ["1.2", "1.3"],
        cipherSuites: [
          suite("TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384", "TLS 1.2"),
          suite("TLS_RSA_WITH_AES_128_GCM_SHA256", "TLS 1.3"),
        ],
      }],
    });

    expect(titles(suiteFindings(findings))).toEqual([
      "TLS 1.2 cipher needs migration review: TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384",
      "TLS 1.3 cipher needs migration review: TLS_RSA_WITH_AES_128_GCM_SHA256",
    ]);
    expect(findings[0].details).toBe("Offered under TLS 1.2.");
  });

  test("lists every protocol a suite is offered under", () => {
    const [finding] = HeaderSecurityCheck({
      provider: "ssl-labs",
      endpoints: [{
        protocolVersions: ["1.0", "1.1", "1.2"],
        cipherSuites: [suite("TLS_RSA_WITH_AES_128_CBC_SHA", "TLS 1.0", "TLS 1.1", "TLS 1.2")],
      }],
    });

    expect(finding.title).toBe("TLS 1.0, TLS 1.1 and TLS 1.2 cipher needs migration review: TLS_RSA_WITH_AES_128_CBC_SHA");
    expect(finding.details).toBe("Offered under TLS 1.0, TLS 1.1 and TLS 1.2.");
  });

  test("says nothing about the protocol when the scan data does not carry it", () => {
    const [finding] = HeaderSecurityCheck({
      provider: "ssl-labs",
      endpoints: [{ protocolVersions: ["1.3"], cipherSuites: [suite("TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256")] }],
    });

    expect(finding.title).toBe("TLS cipher needs migration review: TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256");
    expect(finding.details).toBe("SSL Labs did not report the protocol for this suite.");
  });

  test("reports one finding for a suite that every endpoint of the host offers", () => {
    const endpoint = {
      protocolVersions: ["1.2"],
      cipherSuites: [suite("TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256", "TLS 1.2")],
    };
    const findings = HeaderSecurityCheck({ provider: "ssl-labs", endpoints: [endpoint, endpoint] });

    expect(suiteFindings(findings)).toHaveLength(1);
  });

  test("merges the protocols of the same suite across endpoints", () => {
    const findings = HeaderSecurityCheck({
      provider: "ssl-labs",
      endpoints: [
        { protocolVersions: ["1.2"], cipherSuites: [suite("TLS_RSA_WITH_AES_128_CBC_SHA", "TLS 1.2")] },
        { protocolVersions: ["1.1", "1.2"], cipherSuites: [suite("TLS_RSA_WITH_AES_128_CBC_SHA", "TLS 1.1", "TLS 1.2")] },
      ],
    });

    expect(suiteFindings(findings)).toHaveLength(1);
    expect(findings[0].details).toBe("Offered under TLS 1.1 and TLS 1.2.");
  });
});

describe("hybrid post-quantum key exchange", () => {
  const classicalSuite = suite("TLS_AES_128_GCM_SHA256", "TLS 1.3");

  test("is reported as offered when SSL Labs lists a post-quantum named group", () => {
    const findings = HeaderSecurityCheck({
      provider: "ssl-labs",
      endpoints: [{
        protocolVersions: ["1.3"],
        cipherSuites: [classicalSuite],
        namedGroups: [{ name: "X25519MLKEM768", type: "PQC" }, { name: "x25519", type: "EC" }],
      }],
    });
    const group = findings.find((finding) => finding.title.includes("X25519MLKEM768"));

    expect(group).toMatchObject({ severity: "Safe", location: "SSL Header" });
    expect(group!.title).toBe("Hybrid post-quantum key exchange group offered: X25519MLKEM768");
    expect(group!.limitations).toMatch(/offered.*not.*negotiated/i);
    expect(findings.some((finding) => finding.ruleId === "tls-ml-kem-family")).toBe(false);
  });

  test("is not called missing when SSL Labs lists groups without one", () => {
    const findings = HeaderSecurityCheck({
      provider: "ssl-labs",
      endpoints: [{
        protocolVersions: ["1.3"],
        cipherSuites: [classicalSuite],
        namedGroups: [{ name: "x25519", type: "EC" }, { name: "secp256r1", type: "EC" }],
      }],
    });
    const group = findings.find((finding) => finding.title.startsWith("No hybrid"));

    expect(group).toMatchObject({ severity: "Info" });
    expect(group!.details).toBe("SSL Labs reported these key exchange groups: x25519, secp256r1. None of them is a hybrid post-quantum group that SSL Labs knows of.");
  });

  test("is neither claimed nor denied when SSL Labs reports no named groups", () => {
    const findings = HeaderSecurityCheck({
      provider: "ssl-labs",
      endpoints: [{ protocolVersions: ["1.3"], cipherSuites: [classicalSuite] }],
    });
    const group = findings.find((finding) => finding.title.startsWith("Key exchange groups"));

    expect(group).toMatchObject({ severity: "Info", title: "Key exchange groups were not reported" });
    expect(group!.details).toContain("cannot tell");
    expect(titles(findings).join("\n")).not.toMatch(/hybrid.*(offered|missing)|No hybrid/i);
  });

  test("a cipher suite name alone never counts as post-quantum key exchange", () => {
    const [finding] = HeaderSecurityCheck({
      provider: "ssl-labs",
      endpoints: [{ protocolVersions: ["1.3"], cipherSuites: [suite("X25519MLKEM768", "TLS 1.3")] }],
    });

    expect(finding.severity).toBe("Review");
    expect(finding.ruleId).toBe("tls-classical-or-unclassified-cipher");
  });
});
