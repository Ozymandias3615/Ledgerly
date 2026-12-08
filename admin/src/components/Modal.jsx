import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "@phosphor-icons/react";

// Open dialogs, topmost last, so Escape closes a confirmation without also
// closing the panel underneath it.
const openDialogs = [];

export default function Modal({ title, onClose, children, variant = "dialog" }) {
  const onCloseRef = useRef(onClose);
  const panelRef = useRef(null);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const id = {};
    const previousFocus = document.activeElement;
    openDialogs.push(id);
    panelRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape" && openDialogs[openDialogs.length - 1] === id) {
        e.stopImmediatePropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      openDialogs.splice(openDialogs.indexOf(id), 1);
      previousFocus?.focus?.();
    };
  }, []);

  // Portalled so a confirmation opened from a panel covers the whole page.
  return createPortal(
    <div className={`modal-overlay${variant === "panel" ? " is-panel" : ""}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panelRef}>
        <div className="modal-head">
          <h2 className="modal-title">{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body
  );
}
