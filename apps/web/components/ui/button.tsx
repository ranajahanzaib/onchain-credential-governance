"use client";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/utils";
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2",
  {
    variants: { variant: { default: "primary", outline: "", ghost: "icon" } },
    defaultVariants: { variant: "default" },
  },
);
type Props = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;
export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant, className, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      data-slot="button"
      className={cn(buttonVariants({ variant }), className)}
      {...props}
    />
  );
});
