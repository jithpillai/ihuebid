import { describe, expect, it } from "vitest";

import { validateHostnameFormat, verificationRecordFor } from "./domain-service";

describe("validateHostnameFormat", () => {
  it("normalizes case and trims whitespace", () => {
    expect(validateHostnameFormat("  Dealer-Example.com  ")).toEqual({ ok: true, hostname: "dealer-example.com" });
  });

  it("strips a pasted URL down to the bare hostname", () => {
    expect(validateHostnameFormat("https://dealer-example.com/inventory")).toEqual({
      ok: true,
      hostname: "dealer-example.com",
    });
  });

  it("strips a trailing port and dot", () => {
    expect(validateHostnameFormat("dealer-example.com:3000.")).toEqual({ ok: true, hostname: "dealer-example.com" });
  });

  it("rejects a bare hostname with no dot", () => {
    expect(validateHostnameFormat("dealer")).toMatchObject({ ok: false, code: "INVALID_HOSTNAME" });
  });

  it("rejects an IPv4 address", () => {
    expect(validateHostnameFormat("192.168.1.1")).toMatchObject({ ok: false, code: "INVALID_HOSTNAME" });
  });

  it("rejects labels with invalid characters or leading/trailing hyphens", () => {
    expect(validateHostnameFormat("dealer_example.com")).toMatchObject({ ok: false, code: "INVALID_HOSTNAME" });
    expect(validateHostnameFormat("-dealer.com")).toMatchObject({ ok: false, code: "INVALID_HOSTNAME" });
  });

  it("rejects non-string input", () => {
    expect(validateHostnameFormat(undefined)).toMatchObject({ ok: false, code: "INVALID_HOSTNAME" });
  });

  it("rejects iHue-owned hostnames regardless of subdomain", () => {
    expect(validateHostnameFormat("bid.ihue.in")).toMatchObject({ ok: false, code: "HOSTNAME_RESERVED" });
    expect(validateHostnameFormat("admin.bid.ihue.in")).toMatchObject({ ok: false, code: "HOSTNAME_RESERVED" });
    expect(validateHostnameFormat("ihue.in")).toMatchObject({ ok: false, code: "HOSTNAME_RESERVED" });
  });

  it("does not falsely deny a hostname that merely contains ihue.in as a substring", () => {
    expect(validateHostnameFormat("notihue.in.example.com")).toEqual({ ok: true, hostname: "notihue.in.example.com" });
  });
});

describe("verificationRecordFor", () => {
  it("builds the expected TXT record name and value", () => {
    expect(verificationRecordFor("dealer-example.com", "abc123")).toEqual({
      name: "_ihue-verify.dealer-example.com",
      type: "TXT",
      value: "abc123",
    });
  });
});
