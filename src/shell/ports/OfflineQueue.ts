/** The signed-in account's offline queue, as the shell sees it at sign-out (the page's WsClient, or its StoredQueue on the no-role page). */
export interface OfflineQueue {
  /** Commands not yet acknowledged by the server. */
  pendingCommands(): ReadonlyArray<unknown>
  /** Forgets them: they will never be sent, and nothing of the queue stays in the browser. */
  discardQueue(): void
}
