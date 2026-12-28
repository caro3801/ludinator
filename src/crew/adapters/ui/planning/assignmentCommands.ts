import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import type { CrewView } from '../../../application/planning/CrewView'
import { conflictingVolunteerId } from '../../../domain/errors/ConflictError'
import { rawRefusal, refusalMessage } from './refusals'

export interface AssignmentDeps {
  send(action: string, payload: unknown): Promise<unknown>
  toast(options: ToastOptions): void
  view(): CrewView | null
}

/** Toasts why an assignment command was refused (never « forbidden », which the shell announces), without replacing an open « Annuler ». */
export function refuseAssignment(deps: AssignmentDeps, err: unknown, name: string): void {
  const conflicting = conflictingVolunteerId(rawRefusal(err))
  if (conflicting !== null) {
    const who = deps.view()?.volunteers.find(v => v.id === conflicting)?.name ?? name
    deps.toast({ message: `${who} est déjà pris sur un créneau qui chevauche.`, waitForAction: true })
    return
  }
  const shown = refusalMessage(err)
  if (shown !== null) deps.toast({ message: shown, waitForAction: true })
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
      // Replacing an open « Annuler » would send the deletion it can still cancel.
      waitForAction: true,
    }),
    err => refuseAssignment(deps, err, name))
}
