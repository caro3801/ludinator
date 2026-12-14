import { Post } from '../../domain/model/Post'
import { TimeWindow } from '../../domain/model/TimeWindow'
import { SlotAddedToPost } from '../../domain/events'
import { assertFestivalDay } from '../../../shared/edition/editionDays'
import { PostId, SlotId } from '../../../shared/types'

interface AddSlotToPostParams {
  post: { id: PostId, name: string, minVolunteers: number, slots: { id: SlotId, postId: PostId, window: { day: string, startTime: string, endTime: string } }[] }
  day: string
  startTime: string
  endTime: string
  editionDays: readonly string[]
}

export class AddSlotToPost {
  execute({ post: postData, day, startTime, endTime, editionDays }: AddSlotToPostParams): SlotAddedToPost {
    const post = Post.fromJSON(postData)
    const window = new TimeWindow(day, startTime, endTime)
    assertFestivalDay(editionDays, window.day)
    post.addSlot(window)
    return new SlotAddedToPost({ post: post.toJSON() })
  }
}
