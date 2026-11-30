import { useCallback, useRef, useState } from 'react'

export interface ConfirmOptions {
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
}

interface ConfirmState extends ConfirmOptions {
  open: boolean
}

const defaults: ConfirmState = {
  open: false,
  title: '',
  description: '',
  confirmLabel: 'Confirm',
  cancelLabel: 'Cancel',
  destructive: false,
}

export function useConfirmDialog() {
  const [state, setState] = useState<ConfirmState>(defaults)
  const [busy, setBusy] = useState(false)
  const resolverRef = useRef<((value: boolean) => void) | null>(null)

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve
      setBusy(false)
      setState({
        open: true,
        title: options.title,
        description: options.description,
        confirmLabel: options.confirmLabel ?? 'Confirm',
        cancelLabel: options.cancelLabel ?? 'Cancel',
        destructive: options.destructive ?? false,
      })
    })
  }, [])

  const handleOpenChange = useCallback((open: boolean) => {
    if (!open) {
      resolverRef.current?.(false)
      resolverRef.current = null
      setState((s) => ({ ...s, open: false }))
      setBusy(false)
    }
  }, [])

  const handleConfirm = useCallback(() => {
    resolverRef.current?.(true)
    resolverRef.current = null
    setState((s) => ({ ...s, open: false }))
    setBusy(false)
  }, [])

  return {
    confirm,
    busy,
    setBusy,
    dialogProps: {
      open: state.open,
      title: state.title,
      description: state.description,
      confirmLabel: state.confirmLabel,
      cancelLabel: state.cancelLabel,
      destructive: state.destructive,
      busy,
      onConfirm: handleConfirm,
      onOpenChange: handleOpenChange,
    },
  }
}
