
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Activity, AlertCircle, CalendarClock, Plus, RefreshCw,
  Search, X, Clock3,
} from 'lucide-react'

interface ComponentRecord {
  id: string
  part_number: string
  serial_number: string
  manufacturer: string
  component_type: string
  status: string
  created_at: string
}

interface Organisation {
  id: string
  name: string
  organisation_type: string
  code: string
  created_at: string
}

interface LifecycleEvent {
  id: string
  component_id: string
  organisation_id: string
  event_type: string
  description: string | null
  performed_by: string
  occurred_at: string
  recorded_at: string
}

const EVENT_TYPES = [
  'INSPECTION',
  'MAINTENANCE',
  'REPAIR',
  'OVERHAUL',
  'CERTIFICATION',
  'REPLACEMENT',
  'TEST',
  'OTHER',
]

async function apiRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  })

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const body = await response.json()
      message = body.detail || message
    } catch {
      // Use fallback message.
    }
    throw new Error(message)
  }

  return response.json() as Promise<T>
}

function localDateTime() {
  const date = new Date()
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

function displayDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong.'
}

export default function LifecycleEvents() {
  const [events, setEvents] = useState<LifecycleEvent[]>([])
  const [components, setComponents] = useState<ComponentRecord[]>([])
  const [organisations, setOrganisations] = useState<Organisation[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [eventFilter, setEventFilter] = useState('ALL')
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const [form, setForm] = useState({
    component_id: '',
    organisation_id: '',
    event_type: 'INSPECTION',
    description: '',
    performed_by: '',
    occurred_at: localDateTime(),
  })

  // Initial loading: state updates happen after the asynchronous requests.
  useEffect(() => {
    let active = true

    async function initialLoad() {
      const results = await Promise.allSettled([
        apiRequest<LifecycleEvent[]>('/lifecycle-events?limit=500'),
        apiRequest<ComponentRecord[]>('/components?limit=500'),
        apiRequest<Organisation[]>('/organisations?limit=500'),
      ])

      if (!active) return

      if (results[0].status === 'fulfilled') {
        setEvents(results[0].value)
      }
      if (results[1].status === 'fulfilled') {
        setComponents(results[1].value)
      }
      if (results[2].status === 'fulfilled') {
        setOrganisations(results[2].value)
      }

      const failed = results.find(
        (result): result is PromiseRejectedResult => result.status === 'rejected',
      )

      if (failed) setError(errorMessage(failed.reason))
      setLoading(false)
    }

    void initialLoad()

    return () => {
      active = false
    }
  }, [])

  // Manual refresh.
  const refreshData = useCallback(async () => {
    setRefreshing(true)
    setError('')

    const results = await Promise.allSettled([
      apiRequest<LifecycleEvent[]>('/lifecycle-events?limit=500'),
      apiRequest<ComponentRecord[]>('/components?limit=500'),
      apiRequest<Organisation[]>('/organisations?limit=500'),
    ])

    if (results[0].status === 'fulfilled') setEvents(results[0].value)
    if (results[1].status === 'fulfilled') setComponents(results[1].value)
    if (results[2].status === 'fulfilled') setOrganisations(results[2].value)

    const failed = results.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    )

    if (failed) setError(errorMessage(failed.reason))
    setRefreshing(false)
  }, [])

  const filteredEvents = useMemo(() => {
    const term = search.trim().toLowerCase()

    return events.filter((event) => {
      const component = components.find((item) => item.id === event.component_id)
      const organisation = organisations.find((item) => item.id === event.organisation_id)

      const matchesSearch = !term || [
        event.event_type,
        event.description || '',
        event.performed_by,
        component?.part_number || '',
        component?.serial_number || '',
        organisation?.name || '',
        organisation?.code || '',
      ].join(' ').toLowerCase().includes(term)

      const matchesType = eventFilter === 'ALL' || event.event_type === eventFilter

      return matchesSearch && matchesType
    })
  }, [events, components, organisations, search, eventFilter])

  async function submitEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setFormError('')

    try {
      const created = await apiRequest<LifecycleEvent>('/lifecycle-events', {
        method: 'POST',
        body: JSON.stringify({
          component_id: form.component_id,
          organisation_id: form.organisation_id,
          event_type: form.event_type,
          description: form.description.trim() || null,
          performed_by: form.performed_by.trim(),
          occurred_at: new Date(form.occurred_at).toISOString(),
        }),
      })

      setEvents((current) => [created, ...current])
      setShowForm(false)
      setForm({
        component_id: '',
        organisation_id: '',
        event_type: 'INSPECTION',
        description: '',
        performed_by: '',
        occurred_at: localDateTime(),
      })
    } catch (submitError) {
      setFormError(errorMessage(submitError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="lifecycle-workspace">
      {error && (
        <div className="error-banner">
          <AlertCircle size={17} />
          <span>{error}</span>
          <button onClick={() => setError('')} aria-label="Dismiss error">
            <X size={16} />
          </button>
        </div>
      )}

      <div className="page-heading">
        <div>
          <div className="eyebrow">COMPONENT HISTORY</div>
          <h1>Lifecycle Events</h1>
          <p className="page-description">
            Record and review maintenance, inspections and other component events.
          </p>
        </div>
        <button
          className="primary-button"
          onClick={() => {
            setFormError('')
            setForm((current) => ({ ...current, occurred_at: localDateTime() }))
            setShowForm(true)
          }}
        >
          <Plus size={17} /> Record event
        </button>
      </div>

      <div className="metric-grid">
        <div className="metric-card">
          <div className="metric-top"><span className="metric-icon"><Activity size={18} /></span></div>
          <div className="metric-value">{events.length}</div>
          <div className="metric-label">Total events</div>
          <div className="metric-note">Recorded lifecycle events</div>
        </div>
        <div className="metric-card">
          <div className="metric-top"><span className="metric-icon"><CalendarClock size={18} /></span></div>
          <div className="metric-value">{events.filter((item) => item.event_type === 'INSPECTION').length}</div>
          <div className="metric-label">Inspections</div>
          <div className="metric-note">Recorded inspection events</div>
        </div>
        <div className="metric-card">
          <div className="metric-top"><span className="metric-icon"><Clock3 size={18} /></span></div>
          <div className="metric-value">{components.length}</div>
          <div className="metric-label">Components</div>
          <div className="metric-note">Available component records</div>
        </div>
        <div className="metric-card">
          <div className="metric-top"><span className="metric-icon"><Activity size={18} /></span></div>
          <div className="metric-value">{organisations.length}</div>
          <div className="metric-label">Organisations</div>
          <div className="metric-note">Available event organisations</div>
        </div>
      </div>

      <div className="fleet-toolbar">
        <div className="fleet-count">
          <strong>{filteredEvents.length}</strong>
          <span>matching events</span>
        </div>
        <div className="component-filters">
          <div className="search-field">
            <Search size={17} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search component, event, organisation..."
            />
            {search && (
              <button onClick={() => setSearch('')} aria-label="Clear search">
                <X size={15} />
              </button>
            )}
          </div>
          <select
            value={eventFilter}
            onChange={(event) => setEventFilter(event.target.value)}
            aria-label="Filter event type"
          >
            <option value="ALL">All event types</option>
            {EVENT_TYPES.map((type) => (
              <option value={type} key={type}>{type}</option>
            ))}
          </select>
          <button
            className="icon-button"
            onClick={() => void refreshData()}
            disabled={refreshing}
            aria-label="Refresh lifecycle events"
          >
            <RefreshCw size={16} className={refreshing ? 'spin' : ''} />
          </button>
        </div>
      </div>

      <div className="table-panel">
        {loading ? (
          <div className="table-loading">Loading lifecycle events...</div>
        ) : filteredEvents.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon"><Activity size={19} /></span>
            <strong>
              {search || eventFilter !== 'ALL' ? 'No matching events' : 'No lifecycle events recorded'}
            </strong>
            <p>Record an event to start building component history.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>EVENT TYPE</th>
                  <th>COMPONENT</th>
                  <th>ORGANISATION</th>
                  <th>PERFORMED BY</th>
                  <th>OCCURRED AT</th>
                  <th>DESCRIPTION</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.map((event) => {
                  const component = components.find((item) => item.id === event.component_id)
                  const organisation = organisations.find((item) => item.id === event.organisation_id)

                  return (
                    <tr key={event.id}>
                      <td><span className="event-type-pill">{event.event_type}</span></td>
                      <td>
                        <div className="table-primary">{component?.part_number || 'Unknown component'}</div>
                        <div className="table-secondary">{component?.serial_number || event.component_id.slice(0, 8)}</div>
                      </td>
                      <td>
                        <div className="table-primary">{organisation?.name || 'Unknown organisation'}</div>
                        <div className="table-secondary">{organisation?.code || '—'}</div>
                      </td>
                      <td>{event.performed_by}</td>
                      <td>{displayDate(event.occurred_at)}</td>
                      <td className="event-description-cell">{event.description || '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowForm(false)
          }}
        >
          <div className="modal-card">
            <div className="modal-heading">
              <div>
                <div className="eyebrow">COMPONENT HISTORY</div>
                <h2>Record lifecycle event</h2>
                <p>Create a permanent event record for a component.</p>
              </div>
              <button className="icon-button" onClick={() => setShowForm(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={submitEvent}>
              <label className="form-field">
                <span>Component <b>*</b></span>
                <select
                  value={form.component_id}
                  onChange={(event) => setForm({ ...form, component_id: event.target.value })}
                  required
                >
                  <option value="">Select a component</option>
                  {components.map((component) => (
                    <option key={component.id} value={component.id}>
                      {component.part_number} — {component.serial_number}
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-field">
                <span>Organisation <b>*</b></span>
                <select
                  value={form.organisation_id}
                  onChange={(event) => setForm({ ...form, organisation_id: event.target.value })}
                  required
                >
                  <option value="">Select an organisation</option>
                  {organisations.map((organisation) => (
                    <option key={organisation.id} value={organisation.id}>
                      {organisation.name} ({organisation.code})
                    </option>
                  ))}
                </select>
              </label>

              <div className="form-two-columns">
                <label className="form-field">
                  <span>Event type <b>*</b></span>
                  <select
                    value={form.event_type}
                    onChange={(event) => setForm({ ...form, event_type: event.target.value })}
                    required
                  >
                    {EVENT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                  </select>
                </label>
                <label className="form-field">
                  <span>Performed by <b>*</b></span>
                  <input
                    value={form.performed_by}
                    onChange={(event) => setForm({ ...form, performed_by: event.target.value })}
                    placeholder="Technician or engineer"
                    required
                  />
                </label>
              </div>

              <label className="form-field">
                <span>Date and time occurred <b>*</b></span>
                <input
                  type="datetime-local"
                  value={form.occurred_at}
                  onChange={(event) => setForm({ ...form, occurred_at: event.target.value })}
                  required
                />
              </label>

              <label className="form-field">
                <span>Description</span>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                  placeholder="Describe the work performed or event details..."
                />
              </label>

              {formError && (
                <div className="form-error"><AlertCircle size={15} />{formError}</div>
              )}

              {(components.length === 0 || organisations.length === 0) && (
                <div className="form-error">
                  <AlertCircle size={15} />
                  {components.length === 0
                    ? 'Register a component before recording an event.'
                    : 'Register an organisation before recording an event.'}
                </div>
              )}

              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={() => setShowForm(false)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={saving || components.length === 0 || organisations.length === 0}
                >
                  {saving ? 'Saving...' : 'Save event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}