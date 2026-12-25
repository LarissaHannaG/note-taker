import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "small" };

export function Button({ variant = "primary", type = "button", className = "", ...rest }: Props) {
  return <button type={type} className={`button ${variant} ${className}`} {...rest} />;
}
