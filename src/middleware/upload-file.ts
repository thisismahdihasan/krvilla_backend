import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { BadRequestError } from "../lib/app-error";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

// Keeps the file in memory so it can be checked and shrunk before it goes to storage
const readOneFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
}).single("file");

// Reads one file from the form field named "file" and puts it on req.file.
// Upload problems (too big, wrong field) become a clean 400 error.
export function uploadOneFile(req: Request, res: Response, next: NextFunction) {
  readOneFile(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      next(new BadRequestError(uploadErrorMessage(error)));
      return;
    }
    next(error);
  });
}

function uploadErrorMessage(error: multer.MulterError) {
  if (error.code === "LIMIT_FILE_SIZE") {
    return "The file is bigger than 5 MB";
  }
  return "Send exactly one file, in the form field named file";
}
