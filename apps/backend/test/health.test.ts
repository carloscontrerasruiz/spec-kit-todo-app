import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/server.js";
import type { Config } from "../src/config.js";

const testConfig: Config = {
  DATABASE_URL: "postgres://todo:todo@localhost:5432/todo",
  PORT: 0,
  LOG_LEVEL: "silent",
  CORS_ORIGIN: "http://localhost:5173",
};

describe("GET /api/v1/health", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ config: testConfig, skipDbBootstrap: true });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns 200 with status=ok and a non-negative uptimeSeconds", async () => {
    const res = await app.inject({ method: "GET", url: "/api/v1/health" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { status: string; uptimeSeconds: number };
    expect(body.status).toBe("ok");
    expect(typeof body.uptimeSeconds).toBe("number");
    expect(body.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it("returns NOT_FOUND envelope for unknown routes", async () => {
    const res = await app.inject({ method: "GET", url: "/does-not-exist" });
    expect(res.statusCode).toBe(404);
    const body = res.json() as { error: { code: string; message: string } };
    expect(body.error.code).toBe("NOT_FOUND");
    expect(typeof body.error.message).toBe("string");
  });
});
