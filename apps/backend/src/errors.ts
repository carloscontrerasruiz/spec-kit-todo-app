export type ErrorCode = "VALIDATION_ERROR" | "NOT_FOUND" | "INTERNAL_ERROR";

export interface ErrorEnvelope {
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusForCode(code);
    if (details !== undefined) this.details = details;
  }
}

export function statusForCode(code: ErrorCode): number {
  switch (code) {
    case "VALIDATION_ERROR":
      return 400;
    case "NOT_FOUND":
      return 404;
    case "INTERNAL_ERROR":
      return 500;
  }
}

export function toEnvelope(err: AppError): ErrorEnvelope {
  const envelope: ErrorEnvelope = {
    error: {
      code: err.code,
      message: err.message,
    },
  };
  if (err.details !== undefined) {
    envelope.error.details = err.details;
  }
  return envelope;
}
