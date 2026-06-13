
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { type ReactNode } from "react";

export interface ConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary" | "ghost";
  children?: ReactNode;
  onConfirm: () => void;
  loading?: boolean;
}

/**
 * Styled confirmation dialog that replaces native `window.confirm()`.
 * Uses the design-system Dialog + Button primitives for consistent UX,
 * accessibility, and undo-friendly patterns.
 */
export function ConfirmationDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  children,
  onConfirm,
  loading = false,
}: ConfirmationDialogProps) {
  const handleConfirm = async () => {
    try {
      await Promise.resolve(onConfirm());
    } finally {
      onOpenChange(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            onClick={handleConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}
