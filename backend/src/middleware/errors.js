export function errors(err, req, res, next) {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  res
    .status(status)
    .json({
      success: false,
      error: status === 500 ? "Internal server error" : "Invalid request",
    });
}
