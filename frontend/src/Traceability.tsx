
import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle, ChevronDown, ChevronRight, Clock3, Component,
  Gauge, Plane, RefreshCw, Search, ShieldCheck, Wrench, X,
} from 'lucide-react'

interface Aircraft {
  id: string
  registration: string
  manufacturer: string
  model: string
  serial_number: string
  created_at: string
}

interface Engine {
  id: string
  serial_number: string
  manufacturer: string
  model: string
  aircraft_id: string | null
  created_at: string
}

interface ComponentRecord {
  id: string
  part_number: string
  serial_number: string
  manufacturer: string
  component_type: string
  status: string
  created_at: string
}

interface Installation {
  id: string
  component_id: string
  engine_id: string
  installed_at: string
  removed_at: string | null
  installation_notes: string | null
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

interface Organisation {
  id: string
  name: string
  organisation_type: string
  code: string
  created_at: string
}

interface TraceabilityEvent {
  event: LifecycleEvent
  organisation: Organisation
}

interface TraceabilityComponent {
  component: ComponentRecord
  lifecycle_events: TraceabilityEvent[]
}

interface TraceabilityInstallation {
  installation: Installation
  component: TraceabilityComponent
}

interface TraceabilityEngine {
  engine: Engine
  installations: TraceabilityInstallation[]
}

interface AircraftTraceability {
  aircraft: Aircraft
  engines: TraceabilityEngine[]
}

async function apiRequest<T>(path: string): Promise<T> {
  const response = await fetch(`/api${path}`)

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const body = await response.json()
      message = body.detail || message
    } catch {
      // Keep fallback message.
    }
    throw new Error(message)
  }

  return response.json() as Promise<T>
}

function displayDate(value: string | null | undefined) {
  if (!value) return '—'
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

export default function Traceability() {
  const [aircraft, setAircraft] = useState<Aircraft[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [trace, setTrace] = useState<AircraftTraceability | null>(null)
  const [loadingAircraft, setLoadingAircraft] = useState(true)
  const [loadingTrace, setLoadingTrace] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [expandedEngines, setExpandedEngines] = useState<string[]>([])
  const [expandedComponents, setExpandedComponents] = useState<string[]>([])

  useEffect(() => {
    let active = true

    async function loadAircraft() {
      try {
        const result = await apiRequest<Aircraft[]>('/aircraft?limit=500')

        if (!active) return

        setAircraft(result)

        if (result.length > 0) {
          setSelectedId(result[0].id)
        }
      } catch (requestError) {
        if (active) setError(errorMessage(requestError))
      } finally {
        if (active) setLoadingAircraft(false)
      }
    }

    void loadAircraft()

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    // No selected aircraft: the render logic displays the empty state.
    // Avoid a synchronous setState call inside this effect.
    if (!selectedId) return

    let active = true

    async function loadTraceability() {
      setLoadingTrace(true)
      setError('')
      setTrace(null)
      setExpandedEngines([])
      setExpandedComponents([])

      try {
        const result = await apiRequest<AircraftTraceability>(
          `/aircraft/${selectedId}/traceability`,
        )

        if (active) {
          setTrace(result)
          setExpandedEngines(result.engines.map((item) => item.engine.id))
        }
      } catch (requestError) {
        if (active) setError(errorMessage(requestError))
      } finally {
        if (active) setLoadingTrace(false)
      }
    }

    void loadTraceability()

    return () => {
      active = false
    }
  }, [selectedId])

  const filteredAircraft = useMemo(() => {
    const term = search.trim().toLowerCase()

    if (!term) return aircraft

    return aircraft.filter((item) =>
      [
        item.registration,
        item.manufacturer,
        item.model,
        item.serial_number,
      ].join(' ').toLowerCase().includes(term),
    )
  }, [aircraft, search])

  const summary = useMemo(() => {
    const engines = trace?.engines || []
    const installations = engines.flatMap((item) => item.installations)
    const components = installations.map((item) => item.component)
    const events = components.flatMap((item) => item.lifecycle_events)

    return {
      engines: engines.length,
      installations: installations.length,
      components: components.length,
      events: events.length,
      activeInstallations: installations.filter(
        (item) => !item.installation.removed_at,
      ).length,
    }
  }, [trace])

  async function refreshAircraft() {
    setRefreshing(true)
    setError('')

    try {
      const result = await apiRequest<Aircraft[]>('/aircraft?limit=500')
      setAircraft(result)

      if (selectedId && !result.some((item) => item.id === selectedId)) {
        setSelectedId(result[0]?.id || '')
      }
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setRefreshing(false)
    }
  }

  function toggleEngine(id: string) {
    setExpandedEngines((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    )
  }

  function toggleComponent(id: string) {
    setExpandedComponents((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    )
  }

  return (
    <section className="traceability-workspace">
      <div className="page-heading">
        <div>
          <div className="eyebrow">ASSET HISTORY AND LINEAGE</div>
          <h1>Traceability</h1>
          <p className="page-description">
            Follow aircraft assets from registration through component lifecycle history.
          </p>
        </div>

        <button
          className="secondary-button trace-refresh"
          onClick={() => void refreshAircraft()}
          disabled={refreshing}
        >
          <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
          Refresh records
        </button>
      </div>

      {error && (
        <div className="error-banner">
          <AlertCircle size={17} />
          <span>{error}</span>
          <button onClick={() => setError('')} aria-label="Dismiss error">
            <X size={16} />
          </button>
        </div>
      )}

      <div className="traceability-layout">
        <aside className="trace-aircraft-panel">
          <div className="trace-panel-heading">
            <div>
              <div className="eyebrow">AIRCRAFT REGISTER</div>
              <h3>Select aircraft</h3>
            </div>
            <span className="section-count">{aircraft.length}</span>
          </div>

          <div className="search-field trace-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search aircraft..."
            />
            {search && (
              <button onClick={() => setSearch('')} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </div>

          {loadingAircraft ? (
            <div className="trace-sidebar-message">Loading aircraft...</div>
          ) : filteredAircraft.length === 0 ? (
            <div className="trace-sidebar-message">No aircraft found.</div>
          ) : (
            <div className="trace-aircraft-list">
              {filteredAircraft.map((item) => (
                <button
                  key={item.id}
                  className={`trace-aircraft-item ${selectedId === item.id ? 'selected' : ''}`}
                  onClick={() => setSelectedId(item.id)}
                >
                  <span className="trace-aircraft-icon"><Plane size={17} /></span>
                  <span className="trace-aircraft-copy">
                    <strong>{item.registration}</strong>
                    <small>{item.manufacturer} {item.model}</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
          )}
        </aside>

        <div className="trace-main-panel">
          {!selectedId && !loadingAircraft ? (
            <div className="empty-panel">
              <Plane size={25} />
              <h3>No aircraft available</h3>
              <p>Register an aircraft in the Fleet workspace to start tracing its assets.</p>
            </div>
          ) : loadingTrace || loadingAircraft ? (
            <div className="table-panel">
              <div className="table-loading">Loading asset traceability...</div>
            </div>
          ) : trace ? (
            <>
              <div className="trace-aircraft-header">
                <div className="trace-aircraft-header-icon"><Plane size={23} /></div>
                <div className="trace-aircraft-header-copy">
                  <div className="eyebrow">SELECTED AIRCRAFT</div>
                  <h2>{trace.aircraft.registration}</h2>
                  <p>{trace.aircraft.manufacturer} {trace.aircraft.model}</p>
                </div>
                <div className="trace-header-serial">
                  <span>AIRCRAFT SERIAL NUMBER</span>
                  <strong>{trace.aircraft.serial_number}</strong>
                </div>
              </div>

              <div className="trace-metrics">
                <div className="trace-metric">
                  <Gauge size={17} />
                  <strong>{summary.engines}</strong>
                  <span>Engines</span>
                </div>
                <div className="trace-metric">
                  <Wrench size={17} />
                  <strong>{summary.installations}</strong>
                  <span>Installations</span>
                </div>
                <div className="trace-metric">
                  <Component size={17} />
                  <strong>{summary.components}</strong>
                  <span>Components</span>
                </div>
                <div className="trace-metric">
                  <Clock3 size={17} />
                  <strong>{summary.events}</strong>
                  <span>Lifecycle events</span>
                </div>
              </div>

              <div className="trace-tree-heading">
                <div>
                  <div className="eyebrow">ASSET HIERARCHY</div>
                  <h3>Aircraft traceability chain</h3>
                </div>
                <span className="section-count">
                  {summary.activeInstallations} active installations
                </span>
              </div>

              {trace.engines.length === 0 ? (
                <div className="empty-panel compact-empty">
                  <Gauge size={23} />
                  <h3>No engines associated</h3>
                  <p>There are no engines linked to this aircraft yet.</p>
                </div>
              ) : (
                <div className="trace-tree">
                  {trace.engines.map(({ engine, installations }) => {
                    const engineExpanded = expandedEngines.includes(engine.id)

                    return (
                      <div className="trace-engine-node" key={engine.id}>
                        <button
                          className="trace-node-header engine-node-header"
                          onClick={() => toggleEngine(engine.id)}
                        >
                          <span className="trace-node-toggle">
                            {engineExpanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                          </span>
                          <span className="trace-node-icon"><Gauge size={18} /></span>
                          <span className="trace-node-copy">
                            <strong>{engine.serial_number}</strong>
                            <small>{engine.manufacturer} · {engine.model}</small>
                          </span>
                          <span className="trace-node-count">{installations.length} installations</span>
                        </button>

                        {engineExpanded && (
                          <div className="trace-engine-children">
                            {installations.length === 0 ? (
                              <div className="trace-empty-child">No installation records for this engine.</div>
                            ) : installations.map(({ installation, component }) => {
                              const record = component.component
                              const componentExpanded = expandedComponents.includes(record.id)
                              const active = !installation.removed_at

                              return (
                                <div className="trace-component-node" key={installation.id}>
                                  <div className="trace-branch-line" />

                                  <button
                                    className="trace-node-header component-node-header"
                                    onClick={() => toggleComponent(record.id)}
                                  >
                                    <span className="trace-node-toggle">
                                      {componentExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                    </span>
                                    <span className="trace-node-icon"><Component size={17} /></span>
                                    <span className="trace-node-copy">
                                      <strong>{record.part_number}</strong>
                                      <small>{record.component_type} · {record.serial_number}</small>
                                    </span>
                                    <span className={`status-pill ${active ? 'installed' : 'registered'}`}>
                                      {active ? 'INSTALLED' : 'REMOVED'}
                                    </span>
                                  </button>

                                  <div className="trace-installation-meta">
                                    <span>Installed: {displayDate(installation.installed_at)}</span>
                                    <span>Removed: {displayDate(installation.removed_at)}</span>
                                  </div>

                                  {componentExpanded && (
                                    <div className="trace-component-details">
                                      <div className="trace-detail-grid">
                                        <div>
                                          <span>MANUFACTURER</span>
                                          <strong>{record.manufacturer}</strong>
                                        </div>
                                        <div>
                                          <span>COMPONENT STATUS</span>
                                          <strong>{record.status}</strong>
                                        </div>
                                        <div>
                                          <span>INSTALLATION NOTES</span>
                                          <strong>{installation.installation_notes || '—'}</strong>
                                        </div>
                                      </div>

                                      <div className="trace-events-heading">
                                        <Clock3 size={15} />
                                        <strong>Lifecycle history</strong>
                                        <span>{component.lifecycle_events.length} events</span>
                                      </div>

                                      {component.lifecycle_events.length === 0 ? (
                                        <div className="trace-empty-child">
                                          No lifecycle events recorded for this component.
                                        </div>
                                      ) : (
                                        <div className="trace-event-list">
                                          {component.lifecycle_events.map(({ event, organisation }) => (
                                            <div className="trace-event-row" key={event.id}>
                                              <span className="trace-event-marker" />
                                              <div className="trace-event-content">
                                                <div className="trace-event-title">
                                                  <strong>{event.event_type}</strong>
                                                  <time>{displayDate(event.occurred_at)}</time>
                                                </div>
                                                <p>{event.description || 'No description provided.'}</p>
                                                <div className="trace-event-meta">
                                                  <span>Performed by: {event.performed_by}</span>
                                                  <span>Organisation: {organisation.name} ({organisation.code})</span>
                                                </div>
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="empty-panel">
              <ShieldCheck size={25} />
              <h3>Traceability unavailable</h3>
              <p>Unable to load the selected aircraft's traceability record.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}