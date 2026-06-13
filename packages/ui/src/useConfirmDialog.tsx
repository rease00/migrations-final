
import { useState, useCallback } from "react";
import { ConfirmationDialog } from "./ConfirmationDialog";

interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary" | "ghost";
}

/**
 * Promise-based confirmation dialog hook.
 *
 * Usage:
 *   const { confirm, ConfirmDialog } = useConfirmDialog();
 *   if (await confirm({ title: "Delete?", variant: "danger" })) {
 *     // perform destructive action
 *   }
 *   return (<>{ConfirmDialog}<RestOfYourJSX /></>);
 */
export function useConfirmDialog() {
  const [state, setState] = useState<{
    open: boolean;
    resolve: (value: boolean) => void;
    options: ConfirmOptions;
  } | null>(null);

  const confirm = useCallback(async (options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setState({ open: true, resolve, options });
    });
  }, []);

  const handleClose = useCallback((result: boolean) => {
    if (state) {
      state.resolve(result);
      setState(null);
    }
  }, [state]);

  const dialog = state ? (
    <ConfirmationDialog
      open={state.open}
      onOpenChange={(open) => {
        if (!open) handleClose(false);
      }}
      title={state.options.title}
      description={state.options.description}
      confirmLabel={state.options.confirmLabel}
      cancelLabel={state.options.cancelLabel}
      variant={state.options.variant ?? "danger"}
      onConfirm={() => handleClose(true)}
    />
  ) : null;

  return { confirm, ConfirmDialog: dialog };
}
