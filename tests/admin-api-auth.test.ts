import assert from "node:assert/strict";
import test from "node:test";
import { AdminAuthError, requireAdminRequest } from "../lib/admin/admin-api-auth";

const request = (authorization?: string) =>
  new Request("http://localhost/api/admin/subscriptions", {
    headers: authorization ? { authorization } : {},
  });

test("admin API rejects a missing session", async () => {
  await assert.rejects(
    requireAdminRequest(request(), {
      verifySession: async () => null,
      findRoleByEmail: async () => "ADMIN",
    }),
    (error: unknown) => error instanceof AdminAuthError && error.status === 401,
  );
});

test("admin API rejects an invalid session", async () => {
  await assert.rejects(
    requireAdminRequest(request("Bearer bad-token"), {
      verifySession: async () => { throw new Error("invalid token"); },
      findRoleByEmail: async () => "ADMIN",
    }),
    (error: unknown) => error instanceof AdminAuthError && error.status === 401,
  );
});

test("admin API rejects an authenticated non-admin", async () => {
  await assert.rejects(
    requireAdminRequest(request("Bearer valid-token"), {
      verifySession: async () => ({ $id: "user-1", email: "member@example.com" }),
      findRoleByEmail: async () => "SUBSCRIBER",
    }),
    (error: unknown) => error instanceof AdminAuthError && error.status === 403,
  );
});

test("admin API returns the verified ADMIN identity", async () => {
  const identity = await requireAdminRequest(request("Bearer valid-token"), {
    verifySession: async (req) => {
      assert.equal(req.headers.get("authorization"), "Bearer valid-token");
      return { $id: "admin-1", email: "admin@example.com" };
    },
    findRoleByEmail: async () => "ADMIN",
  });
  assert.deepEqual(identity, { id: "admin-1", email: "admin@example.com", role: "ADMIN" });
});
