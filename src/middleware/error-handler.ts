import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "../lib/app-error";

// The one place where every error becomes a response.
// The 4th argument (next) must stay, Express uses it to recognise an error handler.
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({ error: "Invalid input", details: error.issues });
    return;
  }

  console.error(error);
  res.status(500).json({ error: "Something went wrong" });
}
