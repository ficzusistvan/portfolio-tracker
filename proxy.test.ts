import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

const ORIGINAL_PASSWORD = process.env.APP_PASSWORD;

afterEach(() => {
  if (ORIGINAL_PASSWORD === undefined) {
    delete process.env.APP_PASSWORD;
  } else {
    process.env.APP_PASSWORD = ORIGINAL_PASSWORD;
  }
});

describe("proxy", () => {
  it("sets x-pathname and allows /login even when APP_PASSWORD is set", () => {
    process.env.APP_PASSWORD = "secret";
    const res = proxy(new NextRequest("http://localhost:3000/login"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-request-x-pathname")).toBe("/login");
  });

  it("blocks /api/auth/google and /api/auth/google/logout without APP_PASSWORD", () => {
    process.env.APP_PASSWORD = "secret";
    const startRes = proxy(
      new NextRequest("http://localhost:3000/api/auth/google"),
    );
    expect(startRes.status).toBe(401);

    const logoutRes = proxy(
      new NextRequest("http://localhost:3000/api/auth/google/logout", {
        method: "POST",
      }),
    );
    expect(logoutRes.status).toBe(401);
  });

  it("allows /api/auth/google/callback without APP_PASSWORD", () => {
    process.env.APP_PASSWORD = "secret";
    const res = proxy(
      new NextRequest("http://localhost:3000/api/auth/google/callback?code=1"),
    );
    expect(res.status).toBe(200);
  });

  it("allows authenticated API requests with matching x-app-password", () => {
    process.env.APP_PASSWORD = "secret";
    const res = proxy(
      new NextRequest("http://localhost:3000/api/auth/google", {
        headers: { "x-app-password": "secret" },
      }),
    );
    expect(res.status).toBe(200);
  });
});
