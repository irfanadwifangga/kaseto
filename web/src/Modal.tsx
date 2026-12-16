import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "./icons";
import { t } from "./i18n";

export function Modal({
  title,
  onClose,
  children,
  dismissible = true,
  className,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  dismissible?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      previous?.focus();
    };
  }, []);
  // Di body supaya gaya dan klik pemanggil (baris tabel, setelan) tidak terbawa.
  return createPortal(
    <dialog
      ref={ref}
      className={className ? `utility-modal ${className}` : "utility-modal"}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && dismissible) onClose();
      }}>
      <header className="sheet-head">
        <h2>{title}</h2>
        <button
          type="button"
          className="icon-btn"
          disabled={!dismissible}
          onClick={onClose}
          aria-label={t("settings.close")}>
          <CloseIcon />
        </button>
      </header>
      <div className="utility-body">{children}</div>
    </dialog>,
    document.body,
  );
}
