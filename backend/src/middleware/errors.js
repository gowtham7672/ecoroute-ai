import { ZodError } from "zod";
export function errors(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof ZodError)
    return res.status(400).json({ success: false, error: "Invalid input" });
  if (err.code === "ER_DUP_ENTRY")
    return res
      .status(409)
      .json({ success: false, error: "Record already exists" });
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  res.status(status).json({
    success: false,
    error:
      status === 500
        ? "Internal server error"
        : err.publicMessage || "Invalid request",
  });
}
