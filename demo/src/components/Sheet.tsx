import type { ReactNode } from "react";

export function Sheet({
  id,
  eyebrow,
  children,
  className = "",
}: {
  id: string;
  eyebrow: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`sheet ${className}`} id={id}>
      <header className="sheet-head">
        <span>Northbound</span>
        <span>{eyebrow}</span>
        <span>Dossier 06</span>
      </header>
      <div className="sheet-body">{children}</div>
    </section>
  );
}
