import type { ButtonHTMLAttributes, ReactNode } from "react";
import { forwardRef } from "react";

type Variant = "primary" | "secondary" | "quiet" | "danger";
type Size = "sm" | "md" | "lg";
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}
const Button = forwardRef<HTMLButtonElement,ButtonProps>(function Button(
  {variant="primary",size="md",leadingIcon,trailingIcon,className="",children,...props},ref
) {
  return <button ref={ref} className={["gs-button",`gs-button--${variant}`,`gs-button--${size}`,className].filter(Boolean).join(" ")} {...props}>
    {leadingIcon && <span className="gs-button__icon" aria-hidden="true">{leadingIcon}</span>}
    <span>{children}</span>
    {trailingIcon && <span className="gs-button__icon" aria-hidden="true">{trailingIcon}</span>}
  </button>;
});
export default Button;
