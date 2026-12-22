import type { ReactNode } from "react";
export default function SectionHeading({eyebrow,title,description,action}:{eyebrow?:string;title:string;description?:string;action?:ReactNode}) {
  return <div className="gs-section-heading">
    <div className="gs-section-heading__copy">
      {eyebrow && <span className="gs-eyebrow">{eyebrow}</span>}
      <h2>{title}</h2>
      {description && <p>{description}</p>}
    </div>
    {action && <div className="gs-section-heading__action">{action}</div>}
  </div>;
}
