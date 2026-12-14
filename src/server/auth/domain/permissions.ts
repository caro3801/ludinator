import type { Role } from '../../../shared/auth/role'

const ADMIN: readonly Role[] = ['admin']
const BOTH: readonly Role[] = ['admin', 'staff']

export const PERMISSIONS: Readonly<Record<string, Readonly<Record<string, readonly Role[]>>>> = {
  crew: {
    CreateVolunteer: ADMIN,
    UpdateVolunteerName: ADMIN,
    DeleteVolunteer: ADMIN,
    CreatePost: ADMIN,
    UpdatePostName: ADMIN,
    DeletePost: ADMIN,
    AddSlotToPost: ADMIN,
    RemoveSlotFromPost: ADMIN,
    UpdateSlotInPost: ADMIN,
    AssignVolunteer: ADMIN,
    UnassignVolunteer: ADMIN,
    CopySlotsToPost: ADMIN,
    LinkAccount: ADMIN,
    UnlinkAccount: ADMIN,
    SetVolunteerPresence: BOTH,
    TakeSlot: BOTH,
    LeaveSlot: BOTH,
    MoveToSlot: BOTH,
    SetEditionDays: ADMIN,
    UpdatePostLocation: ADMIN,
    UpdatePostMinVolunteers: ADMIN,
  },
  fest: {
    CreateActivity: ADMIN,
    UpdateActivityName: ADMIN,
    DeleteActivity: ADMIN,
    AddSlotToActivity: ADMIN,
    UpdateActivityLocation: ADMIN,
    UpdateSlotInActivity: ADMIN,
    RemoveSlotFromActivity: ADMIN,
    ErasePersonNames: ADMIN,
    AddSubCounter: ADMIN,
    RemoveSubCounter: ADMIN,
    RegisterToActivity: BOTH,
    CancelRegistration: BOTH,
    UpdateRegistration: BOTH,
    RecordSubCounterEntries: BOTH,
    UpdateSubCounterBatch: BOTH,
    DeleteSubCounterBatch: BOTH,
    RecordEntry: BOTH,
    CorrectEntry: BOTH,
    DeleteEntry: BOTH,
  },
  admin: {
    ResetModule: ADMIN,
  },
}

/** Default deny: unknown module or action is refused. Own keys only. */
export function canExecute(role: Role, module: string, action: string): boolean {
  if (!Object.hasOwn(PERMISSIONS, module)) return false
  const actions = PERMISSIONS[module]
  if (!Object.hasOwn(actions, action)) return false
  return actions[action].includes(role)
}
