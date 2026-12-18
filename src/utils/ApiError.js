
class ApiError extends Error {
  constructor(
    statusCode,
    code,
    message = "Something went wrong"
  ) {
    super(message);

    this.statusCode = statusCode;
    this.code = code;

    Error.captureStackTrace(this, this.constructor);
  }
}

export { ApiError };
