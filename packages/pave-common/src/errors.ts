/** Mã lỗi nghiệp vụ. Thêm mã mới ở đây, không ném Error trơn trong lõi. */
export type CalcErrorCode =
  | "NOT_IMPLEMENTED"
  | "MISSING_DATA"
  | "OUT_OF_RANGE"
  | "INVALID_INPUT"
  | "DATA_SCHEMA";

export class CalcError extends Error {
  readonly code: CalcErrorCode;
  readonly details: Readonly<Record<string, unknown>>;

  constructor(code: CalcErrorCode, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "CalcError";
    this.code = code;
    this.details = details;
  }
}
