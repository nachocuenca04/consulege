import { ButtonHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary" | "danger";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-on-primary hover:bg-primary-container disabled:hover:bg-primary",
  secondary:
    "bg-transparent text-primary border border-primary hover:bg-primary-fixed disabled:hover:bg-transparent",
  danger: "bg-error text-on-error hover:opacity-90 disabled:hover:opacity-100",
};

export const BUTTON_BASE_CLASSES =
  "inline-flex items-center justify-center gap-sm px-lg py-sm rounded-lg text-label-md transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  return (
    <button
      className={`${BUTTON_BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    />
  );
}
