import { escapeHtml } from '../../../shared/escapeHtml'
interface UseCase<T, R> {
  execute(params: T): Promise<R>
}

interface Volunteer {
  id: string
  name: { value: string }
}

interface Post {
  id: string
  name: { value: string }
  slots: { id: string, window: { day: string, startTime: string, endTime: string } }[]
}

interface AssignmentParams {
  volunteerId: string
  slotId: string
  editionId: string | null
}

interface Assignment {
  id: string
}

export class CrewAssignForm extends HTMLElement {
  #useCase: UseCase<AssignmentParams, Assignment> | null = null
  #volunteers: Volunteer[] = []
  #posts: Post[] = []
  #editionId: string | null = null
  #formData: { volunteerId: string; postId: string; slotId: string } = { volunteerId: '', postId: '', slotId: '' }

  set assignVolunteerUseCase(uc: UseCase<AssignmentParams, Assignment> | null) { this.#useCase = uc }
  set editionId(id: string | null) { this.#editionId = id }

  set volunteers(list: Volunteer[]) {
    this.#volunteers = list
    this.#render()
    this.#restoreFormData()
  }

  set posts(list: Post[]) {
    this.#posts = list
    this.#render()
    this.#restoreFormData()
  }

  connectedCallback() { this.#render() }

  #saveFormData(): void {
    const volunteerSelect = this.querySelector<HTMLSelectElement>('[name="volunteerId"]')
    const postSelect = this.querySelector<HTMLSelectElement>('[name="postId"]')
    const slotSelect = this.querySelector<HTMLSelectElement>('[name="slotId"]')
    
    if (volunteerSelect && postSelect && slotSelect) {
      this.#formData = {
        volunteerId: volunteerSelect.value,
        postId: postSelect.value,
        slotId: slotSelect.value,
      }
    }
  }

  #restoreFormData(): void {
    const volunteerSelect = this.querySelector<HTMLSelectElement>('[name="volunteerId"]')
    const postSelect = this.querySelector<HTMLSelectElement>('[name="postId"]')
    const slotSelect = this.querySelector<HTMLSelectElement>('[name="slotId"]')
    
    if (volunteerSelect && postSelect && slotSelect) {
      volunteerSelect.value = this.#formData.volunteerId
      postSelect.value = this.#formData.postId
      slotSelect.value = this.#formData.slotId
      // Recharger les slots pour le post sélectionné
      if (this.#formData.postId) {
        postSelect.dispatchEvent(new Event('change'))
      }
    }
  }

  #render() {
    const firstPost = this.#posts[0]
    const sortedVolunteers = [...this.#volunteers].sort((a, b) => a.name.value.localeCompare(b.name.value))
    const sortedPosts = [...this.#posts].sort((a, b) => a.name.value.localeCompare(b.name.value))
    this.innerHTML = `
      <form>
        <select name="volunteerId" required>
          ${sortedVolunteers.map(v => `<option value="${escapeHtml(v.id)}">${escapeHtml(v.name.value)}</option>`).join('')}
        </select>
        <select name="postId" required>
          ${sortedPosts.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name.value)}</option>`).join('')}
        </select>
        <select name="slotId" required>
          ${this.#slotsFor(firstPost?.id)}
        </select>
        <button type="submit">Affecter</button>
        <button type="reset" class="btn btn-outline-secondary ms-2">Effacer</button>
      </form>
    `
    const postSelect = this.querySelector<HTMLSelectElement>('select[name="postId"]')
    const slotSelect = this.querySelector<HTMLSelectElement>('select[name="slotId"]')
    const form = this.querySelector<HTMLFormElement>('form')
    
    if (postSelect && slotSelect) {
      postSelect.addEventListener('change', (e: Event) => {
        const target = e.target as HTMLSelectElement
        if (slotSelect) {
          slotSelect.innerHTML = this.#slotsFor(target.value)
        }
      })
    }
    if (form) {
      form.addEventListener('submit', (e: Event) => this.#onSubmit(e))
    }
  }

  #slotsFor(postId: string | undefined): string {
    const post = this.#posts.find(p => p.id === postId)
    if (!post?.slots?.length) return ''
    return post.slots.map(s =>
      `<option value="${escapeHtml(s.id)}">${escapeHtml(s.window.day)} ${escapeHtml(s.window.startTime)}–${escapeHtml(s.window.endTime)}</option>`
    ).join('')
  }

  selectSlot({ postId, slotId }: { postId: string, slotId: string }): void {
    const postSelect = this.querySelector<HTMLSelectElement>('select[name="postId"]')
    if (postSelect) {
      postSelect.value = postId
      postSelect.dispatchEvent(new Event('change'))
    }
    const slotSelect = this.querySelector<HTMLSelectElement>('select[name="slotId"]')
    if (slotSelect) {
      slotSelect.value = slotId
    }
  }

  async #onSubmit(e: Event) {
    e.preventDefault()
    const volunteerSelect = this.querySelector<HTMLSelectElement>('[name="volunteerId"]')
    const slotSelect = this.querySelector<HTMLSelectElement>('[name="slotId"]')
    
    if (!volunteerSelect || !slotSelect) return
    
    const volunteerId = volunteerSelect.value
    const slotId = slotSelect.value
    
    if (!this.#useCase) return
    
    // Sauvegarder les données du formulaire avant soumission
    this.#saveFormData()
    
    try {
      await this.#useCase.execute({ volunteerId, slotId, editionId: this.#editionId })
      this.dispatchEvent(new CustomEvent('volunteer-assigned', {
        detail: { volunteerId, slotId },
        bubbles: true
      }))
    } catch (err) {
      const error = err as Error
      this.dispatchEvent(new CustomEvent<{ message: string }>('crew-error', { detail: { message: error.message }, bubbles: true }))
    }
  }
}

customElements.define('crew-assign-form', CrewAssignForm)
