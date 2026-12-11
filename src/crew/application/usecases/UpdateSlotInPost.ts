import { Post } from '../../domain/model/Post'
import { TimeWindow } from '../../domain/model/TimeWindow'
import { findOverlap, windowsOfPosts } from '../../domain/model/overlap'
import { ConflictError } from '../../domain/errors/ConflictError'
import { SlotUpdatedInPost } from '../../domain/events'
import { PostId, SlotId, VolunteerId } from '../../../shared/types'

type SlotJSON = { id: SlotId, postId: PostId, window: { day: string, startTime: string, endTime: string } }

interface UpdateSlotInPostParams {
  post: { id: PostId, name: string, minVolunteers: number, slots: SlotJSON[] }
  slotId: SlotId
  day: string
  startTime: string
  endTime: string
  schedule: { assignments: { volunteerId: VolunteerId, slotId: SlotId }[] } | null
  posts: { slots: { id: SlotId, window: { day: string, startTime: string, endTime: string } }[] }[]
}

export class UpdateSlotInPost {
  execute({ post: postData, slotId, day, startTime, endTime, schedule, posts }: UpdateSlotInPostParams): SlotUpdatedInPost {
    const post = Post.fromJSON(postData)
    const newWindow = new TimeWindow(day, startTime, endTime)
    post.updateSlotWindow(slotId, newWindow)

    const assignments = schedule?.assignments ?? []
    const windows = windowsOfPosts(posts)
    for (const { volunteerId } of assignments.filter(a => a.slotId === slotId)) {
      if (findOverlap(volunteerId, newWindow, assignments, windows, slotId) !== null) {
        throw new ConflictError(volunteerId, newWindow)
      }
    }
    return new SlotUpdatedInPost({ post: post.toJSON() })
  }
}
