import type { ButtonHTMLAttributes } from "react";
import { cn } from "../cn.js";

export type ButtonVariant = "primary" | "secondary" | "ghost";

const VARIANT: Record<ButtonVariant, string> = {
  // Cam chỉ dùng cho thao tác (design system).
  primary: "bg-primary text-on-primary hover:bg-primary-hover",
  secondary: "glass-2 text-ink hover:text-primary-text",
  ghost: "text-ink-2 hover:text-ink hover:bg-line"
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

export function Button({ variant = "secondary", className, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex h-row items-center justify-center gap-2 rounded-control px-4 text-body font-medium",
        "transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        VARIANT[variant],
        className
      )}
      {...rest}
    />
  );
}
