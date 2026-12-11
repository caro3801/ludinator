import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import type { CrewView } from '../../../application/planning/CrewView'
import { conflictingVolunteerId } from '../../../domain/errors/ConflictError'
import { refusalMessage } from './dom'

export interface AssignmentDeps {
  send(action: string, payload: unknown): Promise<unknown>
  toast(options: ToastOptions): void
  view(): CrewView | null
}

/** Toasts why an assignment command was refused (never « forbidden », which the shell announces). */
export function refuseAssignment(deps: AssignmentDeps, err: unknown, name: string): void {
  const message = err instanceof Error ? err.message : String(err)
  const conflicting = conflictingVolunteerId(message)
  if (conflicting !== null) {
    const who = deps.view()?.volunteers.find(v => v.id === conflicting)?.name ?? name
    deps.toast({ message: `${who} est déjà pris sur un créneau qui chevauche.` })
    return
  }
  const shown = refusalMessage(err)
  if (shown !== null) deps.toast({ message: shown })
}

/** Removes someone from a slot at once; the « Annuler » toast assigns them back (R3). */
export function unassignWithUndo(
  deps: AssignmentDeps,
  { assignmentId, volunteerId, slotId, name }: { assignmentId: string; volunteerId: string; slotId: string; name: string },
): void {
  deps.send('UnassignVolunteer', { assignmentId }).then(
    () => deps.toast({
      message: `${name} retiré·e`,
      actionLabel: 'Annuler',
      onAction: () => { deps.send('AssignVolunteer', { volunteerId, slotId }).catch(err => refuseAssignment(deps, err, name)) },
    }),
    err => refuseAssignment(deps, err, name))
}
