import { describe, it, expect } from "vitest";

/**
 * Post-deploy check (issue #2 AC #5) — run against the real staging URL once
 * deployed. Skipped until STAGING_URL is set (there's nothing deployed yet).
 */
const stagingUrl = process.env.STAGING_URL;

describe.skipIf(!stagingUrl)("HTTPS enforcement", () => {
  it("staging URL uses https", () => {
    expect(stagingUrl!.startsWith("https://")).toBe(true);
  });

  it("plain HTTP is not served (redirects to https or refuses)", async () => {
    const httpUrl = stagingUrl!.replace("https://", "http://");
    const res = await fetch(httpUrl, { redirect: "manual" }).catch(() => null);
    if (res === null) {
      // Connection refused on plain HTTP is an acceptable pass too.
      return;
    }
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    expect(res.headers.get("location")).toMatch(/^https:\/\//);
  });
});
