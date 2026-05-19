import type { ComponentPropsWithoutRef } from "react";
import clsx from "clsx";

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  variant?: "primary" | "secondary";
};

const controlClassName =
  "w-full rounded-[12px] border border-(--line-strong) bg-(--control) px-3.5 py-2.5 text-base text-(--ink) transition outline-none focus:border-(--dock) focus:ring-2 focus:ring-[rgba(20,56,72,0.14)] sm:text-sm";
const primaryButtonClassName =
  "inline-flex w-full items-center justify-center rounded-[10px] bg-(--dock) px-4 py-2.5 text-sm font-medium text-(--paper-strong) transition hover:bg-(--dock-deep) disabled:cursor-not-allowed disabled:bg-[rgba(20,56,72,0.32)] disabled:opacity-60 sm:w-auto";
const secondaryButtonClassName =
  "inline-flex w-full items-center justify-center rounded-[10px] border border-(--line-soft) bg-[rgba(255,255,255,0.92)] px-4 py-2.5 text-sm text-(--ink) transition hover:bg-(--panel-subtle) disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto";

export function Input({ className, type = "text", ...props }: ComponentPropsWithoutRef<"input">) {
  return <input {...props} type={type} className={clsx(controlClassName, className)} />;
}

export function Select({ className, ...props }: ComponentPropsWithoutRef<"select">) {
  return <select {...props} className={clsx(controlClassName, className)} />;
}

export function Button({ className, variant = "primary", ...props }: ButtonProps) {
  return (
    <button
      {...props}
      className={clsx(
        variant === "primary" ? primaryButtonClassName : secondaryButtonClassName,
        className,
      )}
    />
  );
}
