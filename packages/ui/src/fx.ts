/** Khóa localStorage của lựa chọn "Giảm hiệu ứng" ("reduced" | "full"; không có = theo hệ thống). */
export const FX_STORAGE_KEY = "kiemtoan:fx";

/**
 * Script nhỏ đặt trong <head> để áp lựa chọn "Giảm hiệu ứng" trước khi vẽ trang,
 * kể cả trang không có công tắc. Không có dữ liệu người dùng trong chuỗi.
 */
export const FX_INIT_SCRIPT = `try{var v=localStorage.getItem(${JSON.stringify(FX_STORAGE_KEY)});if(v==="reduced"||v==="full")document.documentElement.dataset.fx=v}catch(e){}`;
