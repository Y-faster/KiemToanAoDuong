/*
 * Nhận diện của hồ sơ xuất (Word, Excel) theo brand guideline kỹ sư cung cấp 27/12/2026. Bản in PDF dùng cùng trị số ở
 * packages/ui/src/styles/tokens.css (--print-*), test đối chiếu hai nơi. Mã màu dạng RRGGBB.
 * Chỉ có màu, phông, bố cục; tên và logo đơn vị do người dùng nhập, không nằm trong repo.
 */
export const BRAND = {
  /** Tiêu đề, đầu bảng, chân trang. */
  navy: "17406C",
  /** Vạch đầu trang; chữ chỉ dùng cho KHÔNG ĐẠT. */
  red: "DB2028",
  /** Chữ phụ, đường kẻ. */
  steel: "6D6F71",
  /** Chữ nội dung. */
  ink: "231F20",
  /** Nền phụ. */
  mist: "E6EAF0",
  /** Dùng rất ít: chữ của ô nhập trong Excel. */
  blue: "0071BC",
  white: "FFFFFF"
} as const;

export const FONT = "Be Vietnam Pro";
/** Phông thay thế theo guideline; cũng dùng cho Excel (không nhúng được phông) và ký hiệu Be Vietnam Pro không có. */
export const FALLBACK_FONT = "Arial";

/** Cỡ chữ tài liệu in (pt). Bảng dùng cỡ chú thích để đủ 5 cột trên A4 đứng. */
export const PT = { title: 20, heading: 14, body: 10.5, small: 9 } as const;

/** Khung đặt logo ở đầu trang (mm): vừa cả logo ngang (tối thiểu 40 mm) và logo đứng (tối thiểu 30 mm). */
export const LOGO_BOX_MM = { width: 60, height: 12 } as const;

/** Chữ Hy Lạp và ký hiệu toán không có trong Be Vietnam Pro. */
const SYMBOLS = /([\p{Script=Greek}√∑→↔⁻⌈⌉]+)/u;

/** Tách chuỗi thành đoạn chữ thường và đoạn ký hiệu cần phông thay thế. */
export function splitSymbols(text: string): Array<{ text: string; symbol: boolean }> {
  // split có nhóm bắt: phần lẻ là đoạn ký hiệu.
  return text.split(SYMBOLS).flatMap((part, i) => (part === "" ? [] : [{ text: part, symbol: i % 2 === 1 }]));
}

export interface Logo {
  bytes: Uint8Array;
  base64: string;
  width: number;
  height: number;
}

const PNG_PREFIX = "data:image/png;base64,";
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Đọc logo PNG dạng data URL; "" hoặc không phải PNG hợp lệ → null (hồ sơ không có logo). */
export function readLogo(dataUrl: string): Logo | null {
  if (!dataUrl.startsWith(PNG_PREFIX)) return null;
  const base64 = dataUrl.slice(PNG_PREFIX.length);
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
  if (bytes.length < 24 || PNG_SIGNATURE.some((b, i) => bytes[i] !== b)) return null;
  // Khối IHDR đứng đầu file: bề rộng, chiều cao ở byte 16 và 20.
  const view = new DataView(bytes.buffer);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  return width === 0 || height === 0 ? null : { bytes, base64, width, height };
}

/** Kích thước logo (px, 96 dpi) nằm vừa khung, giữ tỷ lệ. */
export function logoSize(logo: Logo): { width: number; height: number } {
  const px = (mm: number): number => (mm / 25.4) * 96;
  const scale = Math.min(px(LOGO_BOX_MM.width) / logo.width, px(LOGO_BOX_MM.height) / logo.height);
  return { width: Math.round(logo.width * scale), height: Math.round(logo.height * scale) };
}
