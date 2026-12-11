/**
 * Handler for a rejected `ws.send`: shows the error in the page alert, except `forbidden`,
 * which the shell already reports as « Action refusée » (onCommandRejected).
 */
export function sendErrorHandler(showError: (message: string) => void): (err: unknown) => void {
  return (err: unknown) => {
    const message = err instanceof Error ? err.message : String(err)
    if (message === 'forbidden') return
    showError(message)
  }
}
