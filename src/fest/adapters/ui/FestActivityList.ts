import { escapeHtml } from '../../../shared/escapeHtml'
export class FestActivityList extends HTMLElement {
  connectedCallback() {
    this.addEventListener('click', (e: Event) => {
      const btn = (e.target as HTMLElement | null)?.closest('button[data-action]')
      if (!btn) return
      const { action, activityId, slotId, name } = (btn as HTMLElement).dataset
      if (action === 'rename-activity') {
        this.dispatchEvent(new CustomEvent('activity-rename-requested', {
          detail: { activityId, name },
          bubbles: true,
        }))
      }
      if (action === 'delete-activity') {
        this.dispatchEvent(new CustomEvent('activity-delete-requested', {
          detail: { activityId },
          bubbles: true,
        }))
      }
      if (action === 'add-entry') {
        const registrations = JSON.parse(decodeURIComponent((btn as HTMLElement).dataset.registrations ?? '[]'))
        this.dispatchEvent(new CustomEvent('add-entry-requested', {
          detail: { activityId, slotId, registrations },
          bubbles: true,
        }))
      }
    })
  }

  async refresh(repo: { findAll(): Promise<{ id: string; name: { value: string }; location: string | null; slots: { id: string; window: { day: string; startTime: string; endTime: string }; maxParticipants: number | null; isOverCapacity: boolean; registrationCount: number; registrations: { id: string; personName: string | null; waitlisted: boolean }[] }[] }[]> }): Promise<void> {
    const activities = await repo.findAll()
    if (!activities.length) {
      this.innerHTML = '<p class="text-muted">Aucune activité enregistrée.</p>'
      return
    }
    this.innerHTML = activities.map(a => `
      <div class="card mb-3" data-activity-item data-activity-id="${escapeHtml(a.id)}">
        <div class="card-header d-flex align-items-center gap-2">
          <strong>${escapeHtml(a.name.value)}</strong>
          ${a.location ? `<span class="text-muted small">· ${escapeHtml(a.location)}</span>` : ''}
          <div class="ms-auto d-flex gap-1">
            <button class="btn btn-outline-secondary btn-sm py-0 px-1"
              data-action="rename-activity"
              data-activity-id="${escapeHtml(a.id)}"
              data-name="${escapeHtml(a.name.value)}">✏️</button>
            <button class="btn btn-outline-danger btn-sm py-0 px-1"
              data-action="delete-activity"
              data-activity-id="${escapeHtml(a.id)}">🗑</button>
          </div>
        </div>
        ${a.slots.length ? `
          <ul class="list-group list-group-flush">
            ${a.slots.map(s => `
              <li class="list-group-item small d-flex align-items-center gap-2">
                <span class="badge bg-secondary">${escapeHtml(s.window.day)}</span>
                <span>${escapeHtml(s.window.startTime)}–${escapeHtml(s.window.endTime)}</span>
                ${s.maxParticipants ? `<span class="text-muted">max ${escapeHtml(s.maxParticipants)}</span>` : ''}
                <span class="ms-auto d-flex align-items-center gap-3">
                  <span class="${s.isOverCapacity ? 'text-danger fw-bold' : ''}">${s.registrationCount} inscrit${s.registrationCount > 1 ? 's' : ''}${s.maxParticipants ? ` / ${escapeHtml(s.maxParticipants)}` : ''}${s.isOverCapacity ? ' ⚠' : ''}</span>
                  <button class="btn btn-outline-primary btn-sm py-0 px-2"
                    data-action="add-entry"
                    data-activity-id="${escapeHtml(a.id)}"
                    data-slot-id="${escapeHtml(s.id)}"
                    data-registrations="${encodeURIComponent(JSON.stringify(s.registrations.map(r => ({ id: r.id, personName: r.personName, waitlisted: r.waitlisted }))))}">+ Entrées</button>
                </span>
              </li>
            `).join('')}
          </ul>
        ` : '<div class="card-body text-muted small">Aucun créneau.</div>'}
      </div>
    `).join('')
  }
}

customElements.define('fest-activity-list', FestActivityList)
