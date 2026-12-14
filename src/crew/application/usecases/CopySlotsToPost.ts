import { Post } from '../../domain/model/Post'
import { TimeWindow } from '../../domain/model/TimeWindow'
import { SlotsCopiedToPost } from '../../domain/events'
import { assertFestivalDay } from '../../../shared/edition/editionDays'
import { PostId, SlotId } from '../../../shared/types'

interface CopySlotsToPostParams {
  sourcePost: { id: PostId, name: string, minVolunteers: number, slots: { id: SlotId, postId: PostId, window: { day: string, startTime: string, endTime: string } }[] }
  targetPost: { id: PostId, name: string, minVolunteers: number, slots: { id: SlotId, postId: PostId, window: { day: string, startTime: string, endTime: string } }[] }
  editionDays: readonly string[]
}

export class CopySlotsToPost {
  execute({ sourcePost: sourcePostData, targetPost: targetPostData, editionDays }: CopySlotsToPostParams): SlotsCopiedToPost {
    const sourcePost = Post.fromJSON(sourcePostData)
    const targetPost = Post.fromJSON(targetPostData)

    for (const slot of sourcePost.slots) assertFestivalDay(editionDays, slot.window.day)

    let copiedSlotCount = 0

    for (const sourceSlot of sourcePost.slots) {
      const isDuplicate = targetPost.slots.some(targetSlot =>
        targetSlot.window.day === sourceSlot.window.day &&
        targetSlot.window.startTime === sourceSlot.window.startTime &&
        targetSlot.window.endTime === sourceSlot.window.endTime
      )

      if (!isDuplicate) {
        targetPost.addSlot(new TimeWindow(
          sourceSlot.window.day,
          sourceSlot.window.startTime,
          sourceSlot.window.endTime
        ))
        copiedSlotCount++
      }
    }

    return new SlotsCopiedToPost({
      sourcePost: sourcePost.toJSON(),
      targetPost: targetPost.toJSON(),
      copiedSlotCount
    })
  }
}
