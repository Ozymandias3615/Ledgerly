import { useEffect, useState } from "react";
import { CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { subscribeToasts } from "../lib/toast";

export default function Toaster() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    return subscribeToasts((toastItem) => {
      setItems((prev) => [...prev, toastItem]);
      setTimeout(() => {
        setItems((prev) => prev.filter((t) => t.id !== toastItem.id));
      }, 3200);
    });
  }, []);

  return (
    <div className="toaster" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast${t.type === "error" ? " is-error" : ""}`}>
          {t.type === "error" ? <WarningCircle size={18} weight="fill" /> : <CheckCircle size={18} weight="fill" />}
          {t.message}
        </div>
      ))}
    </div>
  );
}
