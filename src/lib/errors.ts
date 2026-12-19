export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(status: number, message: string, options: { code?: string; details?: unknown } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = options.code;
    this.details = options.details;
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new ApiError(400, message, { code: "BAD_REQUEST", details });
export const unauthorized = (message = "Anda harus masuk terlebih dahulu.") =>
  new ApiError(401, message, { code: "UNAUTHORIZED" });
export const forbidden = (message = "Anda tidak memiliki akses ke data ini.") =>
  new ApiError(403, message, { code: "FORBIDDEN" });
export const notFound = (message = "Data tidak ditemukan.") => new ApiError(404, message, { code: "NOT_FOUND" });
export const conflict = (message: string) => new ApiError(409, message, { code: "CONFLICT" });
export const serviceUnavailable = (message: string, code = "SERVICE_UNAVAILABLE") =>
  new ApiError(503, message, { code });
