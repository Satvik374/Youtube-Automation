import { ZodError } from "zod";

export class AppError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = "APP_ERROR") {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export function toErrorPayload(error: unknown): { message: string; code: string; status: number } {
  if (error instanceof AppError) {
    return {
      message: error.message,
      code: error.code,
      status: error.status
    };
  }

  if (error instanceof ZodError) {
    return {
      message: error.issues[0]?.message ?? "Invalid request.",
      code: "VALIDATION_ERROR",
      status: 400
    };
  }

  if (error instanceof Error) {
    return {
      message: error.message,
      code: "UNEXPECTED_ERROR",
      status: 500
    };
  }

  return {
    message: "Unexpected error.",
    code: "UNEXPECTED_ERROR",
    status: 500
  };
}
