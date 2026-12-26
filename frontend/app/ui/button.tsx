import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
const styles = cva(
  "inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 font-medium transition disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-[#203f36] text-white hover:bg-[#326651]",
        outline: "border border-stone-300 hover:bg-stone-100",
      },
    },
    defaultVariants: { variant: "default" },
  },
);
export function Button({
  asChild,
  variant,
  className,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof styles> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp className={twMerge(styles({ variant }), className)} {...props} />
  );
}
