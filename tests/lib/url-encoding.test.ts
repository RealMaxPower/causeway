import { describe, expect, it } from "vitest";
import { base64UrlDecode, base64UrlEncode } from "@/lib/url-encoding";

describe("shared state encoding", () => {
  it("keeps the empty string round trip; state parsers decide whether it is valid JSON", () => {
    expect(base64UrlDecode(base64UrlEncode(""))).toBe("");
  });
  it("preserves UTF-8 notes without changing the existing URL format", () => {
    const text = JSON.stringify({ notes: "Synthetic note · café 🌱" });
    expect(base64UrlEncode(text)).toBe(Buffer.from(text).toString("base64url"));
    expect(base64UrlDecode(base64UrlEncode(text))).toBe(text);
  });

  it.each(["!", "A", "Zg==", "Zh", " Zg", "Zg\n"])("rejects malformed encoding %j", (encoded) => {
    expect(() => base64UrlDecode(encoded)).toThrow("Invalid encoded state");
  });

  it("rejects invalid UTF-8 instead of changing a shared note", () => {
    const bytes = Buffer.concat([Buffer.from('{"notes":"'), Buffer.from([0xff]), Buffer.from('"}')]);
    expect(() => base64UrlDecode(bytes.toString("base64url"))).toThrow();
  });
});
