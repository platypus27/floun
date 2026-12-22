import { fetchTransportScan } from "./transportScanAdapter";
import type { ScanTarget } from "../scanTypes";

const target: ScanTarget = {
  tabId: 7,
  protocol: "https:",
  hostname: "example.com",
  pageOrigin: "https://example.com",
  url: "https://example.com",
};

const jsonResponse = (body: unknown) => ({
  ok: true,
  status: 200,
  json: vi.fn().mockResolvedValue(body),
}) as unknown as Response;

test("returns usable TLS and leaf-certificate evidence from one SSL Labs assessment", async () => {
  const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
    status: "READY",
    certs: [
      { id: "leaf", sigAlg: "SHA256withRSA" },
      { id: "intermediate", sigAlg: "SHA384withRSA" },
    ],
    endpoints: [{
      statusMessage: "Ready",
      details: {
        protocols: [{ name: "TLS", version: "1.3" }],
        suites: [{ list: [{ name: "TLS_AES_128_GCM_SHA256" }] }],
      },
    }],
  }));

  await expect(fetchTransportScan(target, {
    fetchImpl: fetchMock as unknown as typeof fetch,
  })).resolves.toMatchObject({
    tls: {
      data: {
        provider: "ssl-labs",
        endpoints: [{
          protocolVersions: ["1.3"],
          cipherSuites: [{ name: "TLS_AES_128_GCM_SHA256", protocols: [] }],
        }],
      },
      meta: { status: "complete" },
    },
    certificate: {
      data: {
        provider: "ssl-labs",
        signatureAlgorithm: "SHA256withRSA",
      },
      meta: { status: "complete" },
    },
  });

  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith(
    "https://api.ssllabs.com/api/v3/analyze?host=example.com&fromCache=on&maxAge=24&all=done",
    { signal: expect.any(AbortSignal) }
  );
});

test("does not attribute an HTTPS certificate to an HTTP page on the same host", async () => {
  const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
    status: "READY",
    certs: [{ id: "leaf", sigAlg: "SHA256withRSA" }],
    endpoints: [{
      details: {
        protocols: [{ name: "TLS", version: "1.3" }],
        suites: [{ list: [{ name: "TLS_AES_128_GCM_SHA256" }] }],
      },
    }],
  }));

  const result = await fetchTransportScan({
    ...target,
    protocol: "http:",
    pageOrigin: "http://example.com",
    url: "http://example.com",
  }, {
    fetchImpl: fetchMock as unknown as typeof fetch,
  });

  expect(result.tls.meta.status).toBe("complete");
  expect(result.certificate).toEqual({
    data: null,
    meta: {
      status: "unavailable",
      message: "Certificate scan requires an HTTPS page.",
    },
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

describe("protocol of each cipher suite list", () => {
  const recorded = async () => {
    const answer = (await import("../../testing/ssllabs-www-wikipedia-org.json")).default;
    const result = await fetchTransportScan(target, {
      fetchImpl: vi.fn().mockResolvedValue(jsonResponse(answer)) as unknown as typeof fetch,
    });
    return result.tls.data!;
  };

  test("keeps the real protocol of every suite from a recorded SSL Labs answer", async () => {
    const [endpoint] = (await recorded()).endpoints;
    const protocolsOf = (name: string) => endpoint.cipherSuites.find((suite) => suite.name === name)?.protocols;

    expect(protocolsOf("TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384")).toEqual(["TLS 1.2"]);
    expect(protocolsOf("TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256")).toEqual(["TLS 1.2"]);
    expect(protocolsOf("TLS_AES_128_GCM_SHA256")).toEqual(["TLS 1.3"]);
    expect(protocolsOf("TLS_CHACHA20_POLY1305_SHA256")).toEqual(["TLS 1.3"]);
  });

  test("carries the named groups SSL Labs reports, including the hybrid post-quantum group", async () => {
    const [endpoint] = (await recorded()).endpoints;

    expect(endpoint.namedGroups).toContainEqual({ name: "X25519MLKEM768", type: "PQC" });
    expect(endpoint.namedGroups).toContainEqual({ name: "x25519", type: "EC" });
  });

  test("lists a suite once with every protocol it is offered under", async () => {
    const result = await fetchTransportScan(target, {
      fetchImpl: vi.fn().mockResolvedValue(jsonResponse({
        status: "READY",
        endpoints: [{
          details: {
            protocols: [
              { id: 769, name: "TLS", version: "1.0" },
              { id: 770, name: "TLS", version: "1.1" },
              { id: 771, name: "TLS", version: "1.2" },
            ],
            suites: [
              { protocol: 771, list: [{ name: "TLS_RSA_WITH_AES_128_CBC_SHA" }, { name: "TLS_RSA_WITH_AES_128_GCM_SHA256" }] },
              { protocol: 769, list: [{ name: "TLS_RSA_WITH_AES_128_CBC_SHA" }] },
              { protocol: 770, list: [{ name: "TLS_RSA_WITH_AES_128_CBC_SHA" }] },
            ],
          },
        }],
      })) as unknown as typeof fetch,
    });

    expect(result.tls.data!.endpoints[0].cipherSuites).toEqual([
      { name: "TLS_RSA_WITH_AES_128_CBC_SHA", protocols: ["TLS 1.0", "TLS 1.1", "TLS 1.2"] },
      { name: "TLS_RSA_WITH_AES_128_GCM_SHA256", protocols: ["TLS 1.2"] },
    ]);
  });

  test("reads the protocol from its numeric id and never from the suite name", async () => {
    const result = await fetchTransportScan(target, {
      fetchImpl: vi.fn().mockResolvedValue(jsonResponse({
        status: "READY",
        endpoints: [{
          details: {
            protocols: [],
            suites: [
              { protocol: 772, list: [{ name: "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256" }] },
              { protocol: 768, list: [{ name: "TLS_AES_128_GCM_SHA256" }] },
              { list: [{ name: "TLS_AES_256_GCM_SHA384" }] },
              { protocol: 9999, list: [{ name: "TLS_CHACHA20_POLY1305_SHA256" }] },
            ],
          },
        }],
      })) as unknown as typeof fetch,
    });
    const suites = result.tls.data!.endpoints[0].cipherSuites;

    expect(suites).toEqual([
      { name: "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256", protocols: ["TLS 1.3"] },
      { name: "TLS_AES_128_GCM_SHA256", protocols: ["SSL 3.0"] },
      { name: "TLS_AES_256_GCM_SHA384", protocols: [] },
      { name: "TLS_CHACHA20_POLY1305_SHA256", protocols: ["protocol 0x270F"] },
    ]);
  });

  test("leaves the named groups out when SSL Labs does not report them", async () => {
    const result = await fetchTransportScan(target, {
      fetchImpl: vi.fn().mockResolvedValue(jsonResponse({
        status: "READY",
        endpoints: [{ details: { protocols: [], suites: [] } }],
      })) as unknown as typeof fetch,
    });

    expect(result.tls.data!.endpoints[0].namedGroups).toBeUndefined();
  });
});

describe("when SSL Labs cannot be reached", () => {
  const readyAnswer = {
    status: "READY",
    certs: [{ sigAlg: "SHA256withRSA" }],
    endpoints: [{ details: { protocols: [], suites: [] } }],
  };
  const statusResponse = (status: number) => ({ ok: false, status, json: vi.fn() }) as unknown as Response;
  const run = (fetchMock: unknown, delayFn = vi.fn().mockResolvedValue(undefined)) => ({
    delayFn,
    result: fetchTransportScan(target, {
      fetchImpl: fetchMock as typeof fetch,
      delayFn,
      requestTimeoutMs: 20,
    }),
  });

  test("retries a short network failure after a pause and then uses the answer", async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(jsonResponse(readyAnswer));
    const { result, delayFn } = run(fetchMock);

    await expect(result).resolves.toMatchObject({
      tls: { meta: { status: "complete" } },
      certificate: { data: { signatureAlgorithm: "SHA256withRSA" }, meta: { status: "complete" } },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(delayFn).toHaveBeenCalledWith(2000);
  });

  test("gives up after three tries with growing pauses and says so in plain words", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    const { result, delayFn } = run(fetchMock);
    const { tls, certificate } = await result;

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(delayFn.mock.calls.map(([ms]) => ms)).toEqual([2000, 4000]);
    expect(tls.meta).toEqual({
      status: "unavailable",
      message: "The TLS check could not be reached. Floun could not connect to SSL Labs, so TLS and certificate results are missing. Check your network connection and run the scan again.",
    });
    expect(tls.meta.message).not.toContain("Failed to fetch");
    expect(certificate.meta.message).toBe(tls.meta.message);
  });

  test("treats a request that never answers as a network failure", async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    }));
    const { result } = run(fetchMock);

    await expect(result).resolves.toMatchObject({ tls: { meta: { status: "unavailable" } } });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  test("retries a network failure that happens in the middle of polling", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ status: "IN_PROGRESS" }))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(jsonResponse(readyAnswer));
    const { result } = run(fetchMock);

    await expect(result).resolves.toMatchObject({ tls: { meta: { status: "complete" } } });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  test.each([
    [429, /SSL Labs is limiting requests \(HTTP 429\).*Try the scan again in a few minutes\./],
    [503, /SSL Labs is down for maintenance or overloaded \(HTTP 503\).*wait 15 to 30 minutes/],
    [529, /SSL Labs is down for maintenance or overloaded \(HTTP 529\).*wait 15 to 30 minutes/],
  ])("does not retry the rate limit answer %i, which the vendor asks clients to respect", async (status, message) => {
    const fetchMock = vi.fn().mockResolvedValue(statusResponse(status));
    const { result, delayFn } = run(fetchMock);
    const { tls } = await result;

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(delayFn).not.toHaveBeenCalled();
    expect(tls.meta.status).toBe("unavailable");
    expect(tls.meta.message).toMatch(message);
  });

  test("keeps the status code for other error answers and does not retry them", async () => {
    const fetchMock = vi.fn().mockResolvedValue(statusResponse(500));
    const { result } = run(fetchMock);
    const { tls } = await result;

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(tls.meta.message).toBe("SSL Labs returned HTTP 500. Try the scan again later.");
  });
});
