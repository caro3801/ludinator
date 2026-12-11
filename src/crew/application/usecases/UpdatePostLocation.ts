import { Post } from '../../domain/model/Post'
import { PostLocationUpdated } from '../../domain/events'
import { PostId, SlotId } from '../../../shared/types'

interface UpdatePostLocationParams {
  post: { id: PostId, name: string, minVolunteers: number, location?: string, slots: { id: SlotId, postId: PostId, window: { day: string, startTime: string, endTime: string } }[] }
  location: string
}

export class UpdatePostLocation {
  execute({ post: postData, location }: UpdatePostLocationParams): PostLocationUpdated {
    const post = Post.fromJSON(postData)
    post.updateLocation(location)
    return new PostLocationUpdated({ postId: post.id, location: post.location })
  }
}
