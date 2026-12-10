// An error we throw on purpose. The error middleware turns it into a clean JSON response.
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Not found") {
    super(404, message);
  }
}

export class BadRequestError extends AppError {
  constructor(message = "The request is not valid") {
    super(400, message);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Please log in") {
    super(401, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You are not allowed to do this") {
    super(403, message);
  }
}

export class ConflictError extends AppError {
  constructor(message = "This already exists") {
    super(409, message);
  }
}
