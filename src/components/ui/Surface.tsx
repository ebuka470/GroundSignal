import type { HTMLAttributes } from "react";
export interface SurfaceProps extends HTMLAttributes<HTMLElement> {
  as?: "section" | "article" | "div";
  padding?: "none" | "sm" | "md" | "lg";
}
export default function Surface({as:Element="section",padding="md",className="",...props}:SurfaceProps) {
  return <Element className={["gs-surface",`gs-surface--${padding}`,className].filter(Boolean).join(" ")} {...props}/>;
}
