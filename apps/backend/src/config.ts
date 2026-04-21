export interface Config {
  readonly DATABASE_URL: string;
  readonly PORT: number;
  readonly LOG_LEVEL: "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";
  readonly CORS_ORIGIN: string;
}

const VALID_LOG_LEVELS = new Set([
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
  "silent",
]);

function requireEnv(env: NodeJS.ProcessEnv, name: string): string {
  const raw = env[name];
  if (raw === undefined || raw === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return raw;
}

function parsePort(raw: string | undefined): number {
  if (raw === undefined || raw === "") return 3000;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0 || n > 65535) {
    throw new Error(`Invalid PORT value: ${raw}`);
  }
  return n;
}

function parseLogLevel(raw: string | undefined): Config["LOG_LEVEL"] {
  if (raw === undefined || raw === "") return "info";
  if (!VALID_LOG_LEVELS.has(raw)) {
    throw new Error(
      `Invalid LOG_LEVEL value: ${raw}. Expected one of ${[...VALID_LOG_LEVELS].join(", ")}.`,
    );
  }
  return raw as Config["LOG_LEVEL"];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    DATABASE_URL: requireEnv(env, "DATABASE_URL"),
    PORT: parsePort(env.PORT),
    LOG_LEVEL: parseLogLevel(env.LOG_LEVEL),
    CORS_ORIGIN: env.CORS_ORIGIN ?? "http://localhost:5173",
  };
}
