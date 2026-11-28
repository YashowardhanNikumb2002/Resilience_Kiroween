import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Slot } from "radix-ui";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center border border-transparent bg-clip-padding text-sm whitespace-nowrap transition-all duration-200 ease-out hover:-translate-y-0.5 outline-none select-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-urgent aria-invalid:ring-3 aria-invalid:ring-urgent/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // The shared look from globals.css (task 0.17), the same as the sign-in button.
        default: "btn-primary",
        outline:
          "rounded-xl font-semibold shadow-sm hover:shadow-md border-primary/70 bg-primary/10 text-primary hover:bg-primary/20 aria-expanded:bg-primary/20",
        secondary:
          "rounded-xl font-semibold shadow-sm hover:shadow-md bg-primary/15 text-primary hover:bg-primary/25 aria-expanded:bg-primary/25",
        ghost:
          "rounded-xl font-semibold shadow-sm hover:shadow-md text-primary hover:bg-primary/15 aria-expanded:bg-primary/15",
        destructive:
          "rounded-xl font-semibold shadow-sm hover:shadow-md bg-urgentbg text-urgent hover:bg-urgentbg/70 focus-visible:border-urgent/40 focus-visible:ring-urgent/20",
        link: "font-semibold text-primary shadow-none underline-offset-4 hover:translate-y-0 hover:shadow-none hover:underline",
      },
      size: {
        default:
          "h-11 gap-2 px-5 text-base has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-11 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-11 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-11",
        "icon-xs":
          "size-11 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-11 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
