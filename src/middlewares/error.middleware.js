export const errorMiddleware = (err, req, res, next) => {
  const allowedCodes = [
    "forbidden",
    "not_found",
    "invalid_request",
    "needs_clarification",
  ];

  const isKnownError = allowedCodes.includes(err.code);

  const statusCode = err.statusCode || 500;

  const code = isKnownError ? err.code : "invalid_request";

  const message = isKnownError
    ? err.message
    : "Internal server error";

  // Log unexpected errors for debugging.
  if (statusCode >= 500) {
    console.error(err);
  }

  return res.status(statusCode).json({
    ok: false,
    error: {
      code,
      message,
    },
  });
};