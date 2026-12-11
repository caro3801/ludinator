import { Post } from '../../domain/model/Post'
import { PostMinVolunteersUpdated } from '../../domain/events'
import { PostId, SlotId } from '../../../shared/types'

interface UpdatePostMinVolunteersParams {
  post: { id: PostId, name: string, minVolunteers: number, location?: string, slots: { id: SlotId, postId: PostId, window: { day: string, startTime: string, endTime: string } }[] }
  minVolunteers: number
}

export class UpdatePostMinVolunteers {
  execute({ post: postData, minVolunteers }: UpdatePostMinVolunteersParams): PostMinVolunteersUpdated {
    const post = Post.fromJSON(postData)
    post.updateMinVolunteers(minVolunteers)
    return new PostMinVolunteersUpdated({ postId: post.id, minVolunteers: post.minVolunteers })
  }
}
