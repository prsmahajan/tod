import assert from "node:assert/strict";
import test from "node:test";
import { loginUrl, safeAuthRedirect } from "../lib/auth-redirect";

test("sign-in preserves a nested admin destination and query parameters", () => {
  const target = "/admin/photos?state=approved&order=newest";
  const login = new URL(loginUrl(target, "oauth_failed"), "https://www.theopendraft.com");
  assert.equal(safeAuthRedirect(login.searchParams.get("redirect")), target);
  assert.equal(login.searchParams.get("error"), "oauth_failed");
});

test("sign-in ignores destinations outside the site", () => {
  for (const target of [null, "", "https://example.com", "//example.com", "/\\example.com", "/ /example.com", "/.//example.com"]) {
    assert.equal(safeAuthRedirect(target), null);
  }
});
