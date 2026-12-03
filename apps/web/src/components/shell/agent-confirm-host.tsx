import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  createConfirm,
} from "@ui-sdk/react/alert-dialog"
import { useEffect, useState, type ReactNode } from "react"

import { setAgentConfirm } from "@/lib/ui-sdk-agent"

export function AgentConfirmHost({ children }: { children: ReactNode }) {
  const [confirm] = useState(() => createConfirm<{ message: string }>())

  useEffect(() => {
    setAgentConfirm(async (message, signal) => {
      const result = await confirm.controller.open({
        payload: { message },
        signal,
      })
      return result.returnValue === "confirm"
    })
    return () => setAgentConfirm(null)
  }, [confirm])

  return (
    <>
      {children}
      <div data-agent-hidden="">
        <AlertDialog controller={confirm.controller}>
          <AlertDialogBackdrop className="fixed inset-0 z-50 bg-black/50" />
          <AlertDialogContent<{ message: string }> className="fixed top-1/2 left-1/2 z-50 w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-4 shadow-lg">
            {(state) => (
              <>
                <div className="flex flex-col gap-2">
                  <AlertDialogTitle className="text-sm font-medium">
                    Confirm agent action
                  </AlertDialogTitle>
                  <AlertDialogDescription className="text-sm text-muted-foreground">
                    {state.payload?.message ?? "Allow this change?"}
                  </AlertDialogDescription>
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  <AlertDialogClose className="inline-flex h-8 items-center rounded-md border px-3 text-xs">
                    Cancel
                  </AlertDialogClose>
                  <AlertDialogClose
                    className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs text-primary-foreground"
                    value="confirm"
                  >
                    Confirm
                  </AlertDialogClose>
                </div>
              </>
            )}
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </>
  )
}
