import { classifyCertificateSignature, classifyTlsCipher } from "./cryptoRules";
import { HeaderSecurityCheck } from "./headerAnalysis";
import { analyzeTokens } from "./tokenAnalysis";
import { analyzeCryptoInJavascript } from "./javascriptanalysis";

// Names are taken from the IANA TLS Cipher Suite registry (RFC 8446 appendix B.4 for TLS 1.3, RFC 5246 for TLS 1.2).
const tls13Suites = [
  "TLS_AES_128_GCM_SHA256",
  "TLS_AES_256_GCM_SHA384",
  "TLS_CHACHA20_POLY1305_SHA256",
  "TLS_AES_128_CCM_SHA256",
  "TLS_AES_128_CCM_8_SHA256",
];

describe("TLS 1.3 suites hold no public-key algorithm", () => {
  test.each(tls13Suites)("%s is informational, not a migration review item", (name) => {
    const rule = classifyTlsCipher(name);

    expect(rule.id).toBe("tls13-aead-suite");
    expect(rule.severity).toBe("Info");
    expect(rule.rationale).toMatch(/no public-key algorithm/i);
    expect(rule.rationale).toMatch(/named group/i);
  });
});

describe("TLS 1.2 suites with a public-key key exchange", () => {
  test.each([
    "TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384",
    "TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256",
    "TLS_DHE_RSA_WITH_AES_128_GCM_SHA256",
    "TLS_RSA_WITH_AES_256_CBC_SHA",
  ])("%s stays a migration review item with the right reason", (name) => {
    const rule = classifyTlsCipher(name);

    expect(rule.id).toBe("tls-classical-key-exchange-suite");
    expect(rule.severity).toBe("Review");
    expect(rule.rationale).toMatch(/Shor/);
  });
});

describe("deprecated TLS suites", () => {
  test.each([
    "TLS_RSA_WITH_RC4_128_SHA",
    "TLS_RSA_WITH_3DES_EDE_CBC_SHA",
    "TLS_ECDHE_RSA_WITH_3DES_EDE_CBC_SHA",
    "TLS_RSA_WITH_DES_CBC_SHA",
    "TLS_RSA_WITH_NULL_SHA256",
    "TLS_RSA_EXPORT_WITH_RC4_40_MD5",
    "TLS_DH_anon_WITH_AES_128_CBC_SHA",
  ])("%s is a concrete weak-crypto finding", (name) => {
    const rule = classifyTlsCipher(name);

    expect(rule.id).toBe("tls-deprecated-cipher-suite");
    expect(rule.severity).toBe("Vulnerable");
    expect(rule.standardStatus).toBe("deprecated");
  });

  test("a suite is judged on its whole name, not on a fragment of a longer word", () => {
    expect(classifyTlsCipher("TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256").id).toBe("tls-classical-key-exchange-suite");
    expect(classifyTlsCipher("TLS_ECDHE_ECDSA_WITH_AES_128_CCM_8").severity).toBe("Review");
  });
});

describe("post-quantum suite names", () => {
  test("only ML-KEM names are standardized", () => {
    expect(classifyTlsCipher("TLS_MLKEM768")).toMatchObject({ id: "tls-ml-kem-family", severity: "Safe", standardStatus: "standardized" });
  });

  test.each([
    "TLS_KYBER768",
    "ECDHE_KYBER768_ECDSA_WITH_AES_256_GCM_SHA384",
    "ECDHE_SABER_ECDSA_WITH_AES_256_GCM_SHA384",
    "ECDHE_NTRU_HPS2048509_ECDSA_WITH_AES_256_GCM_SHA384",
    "ECDHE_BIKE1_L1_ECDSA_WITH_CHACHA20_POLY1305_SHA256",
    "ECDHE_HQC_128_ECDSA_WITH_AES_256_GCM_SHA384",
  ])("%s is a pre-standard or unselected candidate, not a standard", (name) => {
    const rule = classifyTlsCipher(name);

    expect(rule.id).toBe("tls-pre-standard-post-quantum-name");
    expect(rule.severity).toBe("Review");
    expect(rule.standardStatus).not.toBe("standardized");
  });

  test("the limitation says a suite list cannot show key exchange groups", () => {
    expect(classifyTlsCipher("TLS_SOMETHING_NEW").limitations).toMatch(/does not list key exchange groups/i);
  });
});

describe("what the report says about suites", () => {
  test("a TLS 1.3 suite is titled as an offered suite, never as needing review", () => {
    const [finding] = HeaderSecurityCheck({
      provider: "ssl-labs",
      endpoints: [{ protocolVersions: ["1.3"], cipherSuites: [{ name: "TLS_AES_128_GCM_SHA256", protocols: ["TLS 1.3"] }] }],
    });

    expect(finding).toMatchObject({ severity: "Info", title: "TLS 1.3 offers cipher suite TLS_AES_128_GCM_SHA256" });
  });

  test("a deprecated suite is titled as deprecated and lists its protocols", () => {
    const [finding] = HeaderSecurityCheck({
      provider: "ssl-labs",
      endpoints: [{ protocolVersions: ["1.0", "1.2"], cipherSuites: [{ name: "TLS_RSA_WITH_RC4_128_SHA", protocols: ["TLS 1.0", "TLS 1.2"] }] }],
    });

    expect(finding).toMatchObject({ severity: "Vulnerable", title: "TLS 1.0 and TLS 1.2 offer deprecated cipher suite TLS_RSA_WITH_RC4_128_SHA" });
  });
});

describe("certificate signature wording", () => {
  test("does not call every algorithm in the draft or legacy group a draft", () => {
    const rule = classifyCertificateSignature("Falcon");

    expect(rule.rationale).toMatch(/FN-DSA/);
    expect(rule.rationale).toMatch(/XMSS/);
    expect(rule.rationale).toMatch(/SP 800-208/);
    expect(rule.rationale).toMatch(/Rainbow and SIDH were broken/);
    expect(rule.rationale).not.toMatch(/^Some post-quantum signature names are selected, draft/);
  });
});

describe("absence of findings is stated with what was checked", () => {
  test("no session tokens means none that a page script can read", () => {
    const [finding] = analyzeTokens([]);

    expect(finding.title).toBe("No browser-visible session tokens found");
    expect(finding.details).toMatch(/HttpOnly/);
  });

  test("no JavaScript patterns means none of Floun's patterns matched", () => {
    const [finding] = analyzeCryptoInJavascript([{ type: "inline", content: "const a = 1;" }]);

    expect(finding.title).toBe("No known cryptographic patterns found");
    expect(finding.details).toMatch(/obfuscated|bundled/i);
  });
});
