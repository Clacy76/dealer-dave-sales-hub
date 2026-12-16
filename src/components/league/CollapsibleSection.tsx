import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/** A league panel the reader can put away and reopen without losing any of its underlying data. */
export function CollapsibleSection({ id, title, label, className, bodyClassName, children }: {
  id: string;
  title: string;
  /** Keeps the panel's established accessible name when its visible title uses different capitalization. */
  label?: string;
  className: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <section className={className} aria-label={label ?? title}>
      <h2 className="league-collapse-title">
        <button type="button" aria-expanded={open} aria-controls={id} aria-label={`${open ? "Collapse" : "Expand"} ${title}`} onClick={() => setOpen((v) => !v)}>
          <span>{title}</span><ChevronDown aria-hidden />
        </button>
      </h2>
      {open && <div id={id} className={`league-collapse-body${bodyClassName ? ` ${bodyClassName}` : ""}`}>{children}</div>}
    </section>
  );
}
