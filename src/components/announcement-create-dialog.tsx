"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function AnnouncementCreateDialog({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return <>
    <button className="announcement-create-trigger" type="button" onClick={() => setOpen(true)}>＋ 新增公告</button>
    {open && createPortal(
      <div className="announcement-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
        <section className="announcement-modal" role="dialog" aria-modal="true" aria-labelledby="announcement-modal-title">
          <button type="button" className="announcement-modal-close" onClick={() => setOpen(false)} aria-label="關閉">×</button>
          <h2 id="announcement-modal-title">新增公告</h2>
          {children}
        </section>
      </div>,
      document.body,
    )}
  </>;
}
