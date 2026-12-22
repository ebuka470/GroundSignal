import type { HTMLAttributes } from "react";
type StatusTone = "neutral" | "info" | "success" | "warning" | "danger";
export default function StatusBadge({tone="neutral",children,className="",...props}:HTMLAttributes<HTMLSpanElement>&{tone?:StatusTone}) {
  return <span className={[`gs-status-badge`,`gs-status-badge--${tone}`,className].filter(Boolean).join(" ")} {...props}>{children}</span>;
}
