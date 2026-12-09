import { cn } from "@/lib/utils";
import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger";
};

export function Button({ className, variant = "primary", ...props }: Props) {
  return (
    <button
      data-variant={variant}
      className={cn(
        "nn-btn inline-flex min-h-11 items-center justify-center rounded-[8px] px-4 text-sm font-medium transition-opacity duration-[150ms] disabled:opacity-40",
        variant === "primary" && "bg-accent text-accent-fg",
        variant === "ghost" && "border border-line bg-raised text-fg",
        variant === "danger" && "bg-danger text-fg",
        className,
      )}
      {...props}
    />
  );
}
