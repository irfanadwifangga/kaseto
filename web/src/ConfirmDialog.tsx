import type { ReactNode } from "react";
import { t } from "./i18n";
import { Modal } from "./Modal";

/** Dialog konfirmasi di tengah layar; "Batal" mendapat fokus awal. */
export function ConfirmDialog({
  title,
  icon,
  busy = false,
  onCancel,
  children,
  actions,
}: {
  title: string;
  icon: ReactNode;
  busy?: boolean;
  onCancel: () => void;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <Modal className="confirm-modal" title={title} onClose={onCancel} dismissible={!busy}>
      <span className="confirm-icon" aria-hidden="true">
        {icon}
      </span>
      <div className="confirm-message">{children}</div>
      <div className="confirm-actions">
        <button type="button" className="btn" disabled={busy} onClick={onCancel}>
          {t("history.confirmNo")}
        </button>
        {actions}
      </div>
    </Modal>
  );
}
