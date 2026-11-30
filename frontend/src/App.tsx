import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Activity, AlertCircle, ArrowLeft, ArrowUpRight, ChevronRight,
  Clock3, Component, Gauge, LayoutDashboard, Moon, Plane, Plus,
  RefreshCw, Search, Settings, ShieldCheck, Sun, Wrench, X, Pencil,
} from 'lucide-react'
import LifecycleEvents from './LifecycleEvents'
import Traceability from './Traceability'
import SettingsPage from './Settings'
import HomePage from './Home'
import './App.css'

type View = 'home' | 'overview' | 'fleet' | 'engines' | 'components' | 'installations' | 'lifecycle' | 'traceability' | 'settings'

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

interface DashboardData {
  aircraft: Aircraft[]
  engines: Engine[]
  components: ComponentRecord[]
  installations: Installation[]
  lifecycleEvents: LifecycleEvent[]
}

const emptyDashboard: DashboardData = {
  aircraft: [],
  engines: [],
  components: [],
  installations: [],
  lifecycleEvents: [],
}

const navigation = [
  { id: 'overview' as View, label: 'Overview', icon: LayoutDashboard },
  { id: 'fleet' as View, label: 'Fleet', icon: Plane },
  { id: 'engines' as View, label: 'Engines', icon: Gauge },
  { id: 'components' as View, label: 'Components', icon: Component },
  { id: 'installations' as View, label: 'Installations', icon: Wrench },
  { id: 'lifecycle' as View, label: 'Lifecycle Events', icon: Clock3 },
  { id: 'traceability' as View, label: 'Traceability', icon: ShieldCheck },
]

const componentStatuses = ['REGISTERED', 'INSTALLED']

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

  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
  })
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

function toLocalInputValue(value?: string) {
  const date = value ? new Date(value) : new Date()
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong.'
}

function App() {
  const [view, setView] = useState<View>('home')
  const [dashboard, setDashboard] = useState<DashboardData>(emptyDashboard)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem('aerotrace-theme') === 'dark',
  )
  const [search, setSearch] = useState('')
  const [selectedAircraft, setSelectedAircraft] = useState<Aircraft | null>(null)
  const [traceability, setTraceability] = useState<AircraftTraceability | null>(null)
  const [traceLoading, setTraceLoading] = useState(false)

  const [showAircraftForm, setShowAircraftForm] = useState(false)
  const [showEngineForm, setShowEngineForm] = useState(false)
  const [showComponentForm, setShowComponentForm] = useState(false)
  const [showInstallationForm, setShowInstallationForm] = useState(false)
  const [editingComponent, setEditingComponent] = useState<ComponentRecord | null>(null)
  const [removingInstallation, setRemovingInstallation] = useState<Installation | null>(null)
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const [componentStatusFilter, setComponentStatusFilter] = useState('ALL')
  const [installationFilter, setInstallationFilter] = useState('ACTIVE')

  const [aircraftForm, setAircraftForm] = useState({
    registration: '', manufacturer: '', model: '', serial_number: '',
  })
  const [engineForm, setEngineForm] = useState({
    serial_number: '', manufacturer: '', model: '', aircraft_id: '',
  })
  const [componentForm, setComponentForm] = useState({
    part_number: '', serial_number: '', manufacturer: '',
    component_type: '', status: 'REGISTERED',
  })
  const [installationForm, setInstallationForm] = useState({
    component_id: '', engine_id: '', installed_at: toLocalInputValue(), installation_notes: '',
  })
  const [removalDate, setRemovalDate] = useState(toLocalInputValue())

  const loadDashboard = useCallback(async () => {
    setRefreshing(true)
    setError('')
    const endpoints = await Promise.allSettled([
      apiRequest<Aircraft[]>('/aircraft?limit=500'),
      apiRequest<Engine[]>('/engines?limit=500'),
      apiRequest<ComponentRecord[]>('/components?limit=500'),
      apiRequest<Installation[]>('/installations?limit=500'),
      apiRequest<LifecycleEvent[]>('/lifecycle-events?limit=500'),
    ])

    const failed = endpoints.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    )

    setDashboard({
      aircraft: endpoints[0].status === 'fulfilled' ? endpoints[0].value : [],
      engines: endpoints[1].status === 'fulfilled' ? endpoints[1].value : [],
      components: endpoints[2].status === 'fulfilled' ? endpoints[2].value : [],
      installations: endpoints[3].status === 'fulfilled' ? endpoints[3].value : [],
      lifecycleEvents: endpoints[4].status === 'fulfilled' ? endpoints[4].value : [],
    })

    if (failed) setError(getErrorMessage(failed.reason))
    setLoading(false)
    setRefreshing(false)
  }, [])

  useEffect(() => {
    let active = true

    async function initialLoad() {
      const endpoints = await Promise.allSettled([
        apiRequest<Aircraft[]>('/aircraft?limit=500'),
        apiRequest<Engine[]>('/engines?limit=500'),
        apiRequest<ComponentRecord[]>('/components?limit=500'),
        apiRequest<Installation[]>('/installations?limit=500'),
        apiRequest<LifecycleEvent[]>('/lifecycle-events?limit=500'),
      ])

      if (!active) return

      const failed = endpoints.find(
        (result): result is PromiseRejectedResult => result.status === 'rejected',
      )

      setDashboard({
        aircraft: endpoints[0].status === 'fulfilled' ? endpoints[0].value : [],
        engines: endpoints[1].status === 'fulfilled' ? endpoints[1].value : [],
        components: endpoints[2].status === 'fulfilled' ? endpoints[2].value : [],
        installations: endpoints[3].status === 'fulfilled' ? endpoints[3].value : [],
        lifecycleEvents: endpoints[4].status === 'fulfilled' ? endpoints[4].value : [],
      })

      if (failed) setError(getErrorMessage(failed.reason))
      setLoading(false)
    }

    void initialLoad()
    return () => { active = false }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light'
    localStorage.setItem('aerotrace-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  const activeInstallations = useMemo(
    () => dashboard.installations.filter((item) => !item.removed_at),
    [dashboard.installations],
  )

  const filteredAircraft = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return dashboard.aircraft
    return dashboard.aircraft.filter((item) =>
      [item.registration, item.manufacturer, item.model, item.serial_number]
        .join(' ').toLowerCase().includes(term),
    )
  }, [dashboard.aircraft, search])

  const filteredEngines = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return dashboard.engines
    return dashboard.engines.filter((engine) => {
      const aircraft = dashboard.aircraft.find((item) => item.id === engine.aircraft_id)
      return [engine.serial_number, engine.manufacturer, engine.model, aircraft?.registration || '']
        .join(' ').toLowerCase().includes(term)
    })
  }, [dashboard.engines, dashboard.aircraft, search])

  const filteredComponents = useMemo(() => {
    const term = search.trim().toLowerCase()
    return dashboard.components.filter((item) => {
      const matchesSearch = !term || [
        item.part_number, item.serial_number, item.manufacturer, item.component_type, item.status,
      ].join(' ').toLowerCase().includes(term)
      const matchesStatus = componentStatusFilter === 'ALL' || item.status === componentStatusFilter
      return matchesSearch && matchesStatus
    })
  }, [dashboard.components, search, componentStatusFilter])

  const filteredInstallations = useMemo(() => {
    const term = search.trim().toLowerCase()
    return dashboard.installations.filter((installation) => {
      const component = dashboard.components.find((item) => item.id === installation.component_id)
      const engine = dashboard.engines.find((item) => item.id === installation.engine_id)
      const matchesSearch = !term || [
        component?.part_number || '',
        component?.serial_number || '',
        engine?.serial_number || '',
        engine?.model || '',
        installation.installation_notes || '',
      ].join(' ').toLowerCase().includes(term)

      const matchesStatus =
        installationFilter === 'ALL' ||
        (installationFilter === 'ACTIVE' && !installation.removed_at) ||
        (installationFilter === 'REMOVED' && Boolean(installation.removed_at))

      return matchesSearch && matchesStatus
    })
  }, [dashboard.installations, dashboard.components, dashboard.engines, search, installationFilter])

  async function openAircraft(aircraft: Aircraft) {
    setSelectedAircraft(aircraft)
    setTraceability(null)
    setTraceLoading(true)
    setView('fleet')

    try {
      const result = await apiRequest<AircraftTraceability>(
        `/aircraft/${aircraft.id}/traceability`,
      )
      setTraceability(result)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setTraceLoading(false)
    }
  }

  function navigateTo(nextView: View) {
    setSelectedAircraft(null)
    setTraceability(null)
    setView(nextView)
    setSearch('')
    setComponentStatusFilter('ALL')
    if (nextView === 'installations') setInstallationFilter('ACTIVE')
  }

  async function submitAircraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormLoading(true)
    setFormError('')
    try {
      const created = await apiRequest<Aircraft>('/aircraft', {
        method: 'POST',
        body: JSON.stringify({
          registration: aircraftForm.registration.trim().toUpperCase(),
          manufacturer: aircraftForm.manufacturer.trim(),
          model: aircraftForm.model.trim(),
          serial_number: aircraftForm.serial_number.trim(),
        }),
      })
      setDashboard((current) => ({ ...current, aircraft: [created, ...current.aircraft] }))
      setAircraftForm({ registration: '', manufacturer: '', model: '', serial_number: '' })
      setShowAircraftForm(false)
    } catch (requestError) {
      setFormError(getErrorMessage(requestError))
    } finally {
      setFormLoading(false)
    }
  }

  async function submitEngine(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormLoading(true)
    setFormError('')
    const payload: {
      serial_number: string
      manufacturer: string
      model: string
      aircraft_id?: string
    } = {
      serial_number: engineForm.serial_number.trim(),
      manufacturer: engineForm.manufacturer.trim(),
      model: engineForm.model.trim(),
    }
    if (engineForm.aircraft_id) payload.aircraft_id = engineForm.aircraft_id

    try {
      const created = await apiRequest<Engine>('/engines', {
        method: 'POST', body: JSON.stringify(payload),
      })
      setDashboard((current) => ({ ...current, engines: [created, ...current.engines] }))
      setEngineForm({ serial_number: '', manufacturer: '', model: '', aircraft_id: '' })
      setShowEngineForm(false)
    } catch (requestError) {
      setFormError(getErrorMessage(requestError))
    } finally {
      setFormLoading(false)
    }
  }

  function openNewComponentForm() {
    setEditingComponent(null)
    setComponentForm({
      part_number: '', serial_number: '', manufacturer: '',
      component_type: '', status: 'REGISTERED',
    })
    setFormError('')
    setShowComponentForm(true)
  }

  function openEditComponentForm(component: ComponentRecord) {
    setEditingComponent(component)
    setComponentForm({
      part_number: component.part_number,
      serial_number: component.serial_number,
      manufacturer: component.manufacturer,
      component_type: component.component_type,
      status: component.status,
    })
    setFormError('')
    setShowComponentForm(true)
  }

  async function submitComponent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormLoading(true)
    setFormError('')
    const payload = {
      part_number: componentForm.part_number.trim(),
      serial_number: componentForm.serial_number.trim(),
      manufacturer: componentForm.manufacturer.trim(),
      component_type: componentForm.component_type.trim(),
      status: componentForm.status,
    }

    try {
      if (editingComponent) {
        const updated = await apiRequest<ComponentRecord>(
          `/components/${editingComponent.id}`,
          { method: 'PUT', body: JSON.stringify(payload) },
        )
        setDashboard((current) => ({
          ...current,
          components: current.components.map((item) => item.id === updated.id ? updated : item),
        }))
      } else {
        const created = await apiRequest<ComponentRecord>('/components', {
          method: 'POST', body: JSON.stringify(payload),
        })
        setDashboard((current) => ({ ...current, components: [created, ...current.components] }))
      }
      setShowComponentForm(false)
      setEditingComponent(null)
    } catch (requestError) {
      setFormError(getErrorMessage(requestError))
    } finally {
      setFormLoading(false)
    }
  }

  function openInstallationForm() {
    setInstallationForm({
      component_id: '',
      engine_id: '',
      installed_at: toLocalInputValue(),
      installation_notes: '',
    })
    setFormError('')
    setShowInstallationForm(true)
  }

  async function submitInstallation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormLoading(true)
    setFormError('')

    try {
      const created = await apiRequest<Installation>('/installations', {
        method: 'POST',
        body: JSON.stringify({
          component_id: installationForm.component_id,
          engine_id: installationForm.engine_id,
          installed_at: new Date(installationForm.installed_at).toISOString(),
          installation_notes: installationForm.installation_notes.trim() || null,
        }),
      })

      setDashboard((current) => ({
        ...current,
        installations: [created, ...current.installations],
        components: current.components.map((item) =>
          item.id === created.component_id ? { ...item, status: 'INSTALLED' } : item,
        ),
      }))
      setShowInstallationForm(false)
    } catch (requestError) {
      setFormError(getErrorMessage(requestError))
    } finally {
      setFormLoading(false)
    }
  }

  async function submitRemoval(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!removingInstallation) return

    setFormLoading(true)
    setFormError('')

    try {
      const updated = await apiRequest<Installation>(
        `/installations/${removingInstallation.id}/remove`,
        {
          method: 'POST',
          body: JSON.stringify({
            removed_at: new Date(removalDate).toISOString(),
          }),
        },
      )

      setDashboard((current) => ({
        ...current,
        installations: current.installations.map((item) =>
          item.id === updated.id ? updated : item,
        ),
        components: current.components.map((item) =>
          item.id === updated.component_id ? { ...item, status: 'REGISTERED' } : item,
        ),
      }))
      setRemovingInstallation(null)
    } catch (requestError) {
      setFormError(getErrorMessage(requestError))
    } finally {
      setFormLoading(false)
    }
  }

  const pageTitle = selectedAircraft && view === 'fleet'
    ? selectedAircraft.registration
    : navigation.find((item) => item.id === view)?.label || 'Settings'

  const availableComponents = dashboard.components.filter(
    (item) => item.status === 'REGISTERED',
  )

  return (
    <div className={`app-shell ${darkMode ? 'dark' : 'light'}`}>
      {view !== 'home' && <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">AEROTRACE</div>
          <div className="brand-caption">AVIATION ASSET INTELLIGENCE</div>
        </div>
        <div className="sidebar-section-label">WORKSPACE</div>
        <nav className="main-navigation">
          {navigation.map((item) => {
            const Icon = item.icon
            return (
              <button
                className={`nav-item ${view === item.id ? 'active' : ''}`}
                key={item.id}
                onClick={() => navigateTo(item.id)}
              >
                <Icon size={17} strokeWidth={1.8} />
                <span>{item.label}</span>
                {item.id === 'fleet' && <span className="nav-count">{dashboard.aircraft.length}</span>}
                {item.id === 'engines' && <span className="nav-count">{dashboard.engines.length}</span>}
                {item.id === 'components' && <span className="nav-count">{dashboard.components.length}</span>}
                {item.id === 'installations' && <span className="nav-count">{activeInstallations.length}</span>}
              </button>
            )
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-status">
            <span className="status-dot" />
            <div><strong>System operational</strong><small>API connection available</small></div>
          </div>
          <button className={`nav-item ${view === 'settings' ? 'active' : ''}`} onClick={() => navigateTo('settings')}>
            <Settings size={17} strokeWidth={1.8} /><span>Settings</span>
          </button>
          <div className="sidebar-version">AEROTRACE</div>
        </div>
      </aside>}

      <main className={`main-area ${view === 'home' ? 'home-main-area' : ''}`}>
        {view !== 'home' && <header className="topbar">
          <div className="breadcrumb">
            <button className="home-return-button" onClick={() => navigateTo('home')}>HOME</button>
            <ChevronRight size={14} /><strong>{pageTitle}</strong>
          </div>
          <div className="topbar-actions">
            <span className="environment-label">DEVELOPMENT</span>
            <button className="icon-button" aria-label="Toggle colour theme" onClick={() => setDarkMode((current) => !current)}>
              {darkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button className="icon-button" aria-label="Refresh dashboard data" onClick={() => void loadDashboard()} disabled={refreshing}>
              <RefreshCw size={17} className={refreshing ? 'spin' : ''} />
            </button>
          </div>
        </header>}

        <div className={`page-content ${view === 'home' ? 'home-page-content' : ''}`}>
          {error && (
            <div className="error-banner">
              <AlertCircle size={17} /><span>{error}</span>
              <button onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button>
            </div>
          )}

          {view === 'home' && (
            <HomePage
              darkMode={darkMode}
              counts={{
                aircraft: dashboard.aircraft.length,
                engines: dashboard.engines.length,
                components: dashboard.components.length,
                installations: activeInstallations.length,
                lifecycleEvents: dashboard.lifecycleEvents.length,
              }}
              onNavigate={navigateTo}
              onToggleTheme={() => setDarkMode((current) => !current)}
            />
          )}

          {view === 'overview' && (
            <section>
              <div className="page-heading">
                <div><div className="eyebrow">OPERATIONS OVERVIEW</div><h1>Overview</h1><p className="page-description">A consolidated view of your aviation asset records and lifecycle activity.</p></div>
                <button className="primary-button" onClick={() => navigateTo('fleet')}><Plane size={16} /> View fleet</button>
              </div>
              <div className="metric-grid">
                <MetricCard icon={<Plane size={18} />} label="Aircraft registered" value={dashboard.aircraft.length} note="Aircraft in register" />
                <MetricCard icon={<Gauge size={18} />} label="Engines tracked" value={dashboard.engines.length} note="Registered engine records" />
                <MetricCard icon={<Component size={18} />} label="Components" value={dashboard.components.length} note="Tracked component records" />
                <MetricCard icon={<Wrench size={18} />} label="Active installations" value={activeInstallations.length} note="Currently installed" />
              </div>
              <div className="section-heading"><div><h2>Fleet register</h2><p>Recently added aircraft</p></div><button className="text-button" onClick={() => navigateTo('fleet')}>View all <ArrowUpRight size={15} /></button></div>
              <AircraftTable aircraft={dashboard.aircraft.slice(0, 5)} engines={dashboard.engines} onSelect={openAircraft} loading={loading} />
              <div className="overview-bottom-grid">
                <div className="panel">
                  <div className="panel-heading"><div><h3>Lifecycle activity</h3><p>Latest recorded events</p></div><Activity size={18} /></div>
                  {dashboard.lifecycleEvents.length === 0 ? <EmptyState title="No lifecycle events yet" description="Recorded component events will appear here." /> : (
                    <div className="activity-list">{dashboard.lifecycleEvents.slice(0, 5).map((event) => (
                      <div className="activity-row" key={event.id}><span className="activity-marker" /><div className="activity-copy"><strong>{event.event_type}</strong><span>{event.description || `Component ${event.component_id.slice(0, 8)}`}</span></div><time>{formatDateTime(event.occurred_at)}</time></div>
                    ))}</div>
                  )}
                </div>
                <div className="panel">
                  <div className="panel-heading"><div><h3>Record summary</h3><p>Current database totals</p></div><ShieldCheck size={18} /></div>
                  <div className="summary-list">
                    <SummaryRow label="Lifecycle events" value={dashboard.lifecycleEvents.length} />
                    <SummaryRow label="Total installations" value={dashboard.installations.length} />
                    <SummaryRow label="Active installations" value={activeInstallations.length} />
                    <SummaryRow label="Registered components" value={dashboard.components.filter((item) => item.status === 'REGISTERED').length} />
                  </div>
                </div>
              </div>
            </section>
          )}

          {view === 'fleet' && (
            <section>
              {selectedAircraft ? (
                <AircraftDetail aircraft={selectedAircraft} traceability={traceability} loading={traceLoading} onBack={() => { setSelectedAircraft(null); setTraceability(null) }} />
              ) : (
                <>
                  <div className="page-heading">
                    <div><div className="eyebrow">ASSET MANAGEMENT</div><h1>Fleet</h1><p className="page-description">Manage aircraft records and inspect their associated assets.</p></div>
                    <button className="primary-button" onClick={() => { setFormError(''); setShowAircraftForm(true) }}><Plus size={17} /> Register aircraft</button>
                  </div>
                  <div className="fleet-toolbar"><div className="fleet-count"><strong>{dashboard.aircraft.length}</strong><span>aircraft records</span></div><SearchField value={search} onChange={setSearch} placeholder="Search registration, manufacturer, model..." /></div>
                  <AircraftTable aircraft={filteredAircraft} engines={dashboard.engines} onSelect={openAircraft} loading={loading} />
                  {!loading && filteredAircraft.length === 0 && <EmptyPanel title="No matching aircraft" description="Register an aircraft to begin building the fleet register." />}
                </>
              )}
            </section>
          )}

          {view === 'engines' && (
            <section>
              <div className="page-heading">
                <div><div className="eyebrow">POWERPLANT MANAGEMENT</div><h1>Engines</h1><p className="page-description">Register and track engines and their aircraft associations.</p></div>
                <button className="primary-button" onClick={() => { setFormError(''); setShowEngineForm(true) }}><Plus size={17} /> Register engine</button>
              </div>
              <div className="metric-grid">
                <MetricCard icon={<Gauge size={18} />} label="Total engines" value={dashboard.engines.length} note="Registered engine records" />
                <MetricCard icon={<Plane size={18} />} label="Aircraft-linked" value={dashboard.engines.filter((item) => item.aircraft_id).length} note="Associated with an aircraft" />
                <MetricCard icon={<AlertCircle size={18} />} label="Unassigned" value={dashboard.engines.filter((item) => !item.aircraft_id).length} note="Not linked to an aircraft" />
                <MetricCard icon={<Wrench size={18} />} label="Installations" value={activeInstallations.length} note="Active component installations" />
              </div>
              <div className="fleet-toolbar"><div className="fleet-count"><strong>{dashboard.engines.length}</strong><span>engine records</span></div><SearchField value={search} onChange={setSearch} placeholder="Search serial number, manufacturer, model..." /></div>
              <EngineTable engines={filteredEngines} aircraft={dashboard.aircraft} loading={loading} onSelectAircraft={openAircraft} />
              {!loading && filteredEngines.length === 0 && <EmptyPanel title="No matching engines" description="Register an engine to begin tracking its aircraft association." />}
            </section>
          )}

          {view === 'components' && (
            <section>
              <div className="page-heading">
                <div><div className="eyebrow">COMPONENT MANAGEMENT</div><h1>Components</h1><p className="page-description">Maintain component identity, inventory records and installation status.</p></div>
                <button className="primary-button" onClick={openNewComponentForm}><Plus size={17} /> Register component</button>
              </div>
              <div className="metric-grid">
                <MetricCard icon={<Component size={18} />} label="Total components" value={dashboard.components.length} note="Component records in inventory" />
                <MetricCard icon={<ShieldCheck size={18} />} label="Registered" value={dashboard.components.filter((item) => item.status === 'REGISTERED').length} note="Available for installation" />
                <MetricCard icon={<Wrench size={18} />} label="Installed" value={dashboard.components.filter((item) => item.status === 'INSTALLED').length} note="Currently installed components" />
                <MetricCard icon={<Activity size={18} />} label="Lifecycle events" value={dashboard.lifecycleEvents.length} note="Recorded component events" />
              </div>
              <div className="fleet-toolbar component-toolbar">
                <div className="fleet-count"><strong>{filteredComponents.length}</strong><span>matching components</span></div>
                <div className="component-filters">
                  <SearchField value={search} onChange={setSearch} placeholder="Search part number, serial, manufacturer..." />
                  <select value={componentStatusFilter} onChange={(event) => setComponentStatusFilter(event.target.value)} aria-label="Filter by component status">
                    <option value="ALL">All statuses</option>
                    {componentStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                  </select>
                </div>
              </div>
              <ComponentTable components={filteredComponents} loading={loading} onEdit={openEditComponentForm} />
              {!loading && filteredComponents.length === 0 && <EmptyPanel title="No matching components" description="Register a component to begin tracking its identity and lifecycle." />}
            </section>
          )}

          {view === 'installations' && (
            <section>
              <div className="page-heading">
                <div><div className="eyebrow">COMPONENT CONFIGURATION</div><h1>Installations</h1><p className="page-description">Track component fitment, removal and installation history across engines.</p></div>
                <button className="primary-button" onClick={openInstallationForm}><Plus size={17} /> New installation</button>
              </div>

              <div className="metric-grid">
                <MetricCard icon={<Wrench size={18} />} label="Active installations" value={activeInstallations.length} note="Components currently installed" />
                <MetricCard icon={<Clock3 size={18} />} label="Historical records" value={dashboard.installations.length - activeInstallations.length} note="Previously removed installations" />
                <MetricCard icon={<Component size={18} />} label="Available components" value={availableComponents.length} note="Registered and ready to install" />
                <MetricCard icon={<Gauge size={18} />} label="Engines" value={dashboard.engines.length} note="Available engine records" />
              </div>

              <div className="fleet-toolbar component-toolbar">
                <div className="fleet-count"><strong>{filteredInstallations.length}</strong><span>matching records</span></div>
                <div className="component-filters">
                  <SearchField value={search} onChange={setSearch} placeholder="Search component, engine or notes..." />
                  <select value={installationFilter} onChange={(event) => setInstallationFilter(event.target.value)} aria-label="Filter installations">
                    <option value="ACTIVE">Active only</option>
                    <option value="REMOVED">Removed</option>
                    <option value="ALL">All records</option>
                  </select>
                </div>
              </div>

              <InstallationTable
                installations={filteredInstallations}
                components={dashboard.components}
                engines={dashboard.engines}
                loading={loading}
                onRemove={(installation) => {
                  setRemovingInstallation(installation)
                  setRemovalDate(toLocalInputValue())
                  setFormError('')
                }}
              />

              {!loading && filteredInstallations.length === 0 && (
                <EmptyPanel
                  title={search ? 'No matching installations' : 'No installation records'}
                  description={search ? 'Try a different search term.' : 'Create an installation to associate a registered component with an engine.'}
                />
              )}

              {availableComponents.length === 0 && dashboard.components.length > 0 && (
                <p className="form-help installation-note">There are currently no REGISTERED components available for installation.</p>
              )}
            </section>
          )}

          {view === 'lifecycle' && <LifecycleEvents />}
          {view === 'traceability' && <Traceability />}

          {view === 'settings' && (
            <SettingsPage
              darkMode={darkMode}
              onToggleTheme={() => setDarkMode((current) => !current)}
              onRefreshData={() => void loadDashboard()}
              refreshing={refreshing}
            />
          )}
        </div>
      </main>

      {showAircraftForm && (
        <Modal title="Register aircraft" eyebrow="FLEET REGISTER" subtitle="Add a new aircraft to the asset register." onClose={() => setShowAircraftForm(false)}>
          <form onSubmit={submitAircraft}>
            <FormField label="Registration" required><input value={aircraftForm.registration} onChange={(event) => setAircraftForm({ ...aircraftForm, registration: event.target.value })} placeholder="e.g. VT-ABC" required /></FormField>
            <div className="form-two-columns">
              <FormField label="Manufacturer" required><input value={aircraftForm.manufacturer} onChange={(event) => setAircraftForm({ ...aircraftForm, manufacturer: event.target.value })} placeholder="e.g. Airbus" required /></FormField>
              <FormField label="Model" required><input value={aircraftForm.model} onChange={(event) => setAircraftForm({ ...aircraftForm, model: event.target.value })} placeholder="e.g. A320" required /></FormField>
            </div>
            <FormField label="Aircraft serial number" required><input value={aircraftForm.serial_number} onChange={(event) => setAircraftForm({ ...aircraftForm, serial_number: event.target.value })} placeholder="Manufacturer serial number" required /></FormField>
            <FormActions loading={formLoading} error={formError} onCancel={() => setShowAircraftForm(false)} label="Register aircraft" />
          </form>
        </Modal>
      )}

      {showEngineForm && (
        <Modal title="Register engine" eyebrow="ENGINE REGISTER" subtitle="Add an engine and optionally associate it with an aircraft." onClose={() => setShowEngineForm(false)}>
          <form onSubmit={submitEngine}>
            <FormField label="Engine serial number" required><input value={engineForm.serial_number} onChange={(event) => setEngineForm({ ...engineForm, serial_number: event.target.value })} placeholder="Engine serial number" required /></FormField>
            <div className="form-two-columns">
              <FormField label="Manufacturer" required><input value={engineForm.manufacturer} onChange={(event) => setEngineForm({ ...engineForm, manufacturer: event.target.value })} placeholder="e.g. CFM International" required /></FormField>
              <FormField label="Model" required><input value={engineForm.model} onChange={(event) => setEngineForm({ ...engineForm, model: event.target.value })} placeholder="e.g. LEAP-1A" required /></FormField>
            </div>
            <FormField label="Assign to aircraft">
              <select value={engineForm.aircraft_id} onChange={(event) => setEngineForm({ ...engineForm, aircraft_id: event.target.value })}>
                <option value="">No aircraft association</option>
                {dashboard.aircraft.map((aircraft) => <option key={aircraft.id} value={aircraft.id}>{aircraft.registration} — {aircraft.manufacturer} {aircraft.model}</option>)}
              </select>
            </FormField>
            <p className="form-help">You can register an engine without assigning it to an aircraft.</p>
            <FormActions loading={formLoading} error={formError} onCancel={() => setShowEngineForm(false)} label="Register engine" />
          </form>
        </Modal>
      )}

      {showComponentForm && (
        <Modal title={editingComponent ? 'Edit component' : 'Register component'} eyebrow="COMPONENT INVENTORY" subtitle={editingComponent ? 'Update component details and status.' : 'Create a new component identity record.'} onClose={() => { setShowComponentForm(false); setEditingComponent(null) }}>
          <form onSubmit={submitComponent}>
            <FormField label="Part number" required><input value={componentForm.part_number} onChange={(event) => setComponentForm({ ...componentForm, part_number: event.target.value })} placeholder="e.g. PN-10025" required /></FormField>
            <FormField label="Serial number" required><input value={componentForm.serial_number} onChange={(event) => setComponentForm({ ...componentForm, serial_number: event.target.value })} placeholder="Component serial number" required /></FormField>
            <div className="form-two-columns">
              <FormField label="Manufacturer" required><input value={componentForm.manufacturer} onChange={(event) => setComponentForm({ ...componentForm, manufacturer: event.target.value })} placeholder="Manufacturer" required /></FormField>
              <FormField label="Component type" required><input value={componentForm.component_type} onChange={(event) => setComponentForm({ ...componentForm, component_type: event.target.value })} placeholder="e.g. Pump" required /></FormField>
            </div>
            <FormField label="Status" required>
              <select value={componentForm.status} onChange={(event) => setComponentForm({ ...componentForm, status: event.target.value })} required>
                {componentStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </FormField>
            {editingComponent && <p className="form-help">Installation workflows should manage status transitions for installed components.</p>}
            <FormActions loading={formLoading} error={formError} onCancel={() => { setShowComponentForm(false); setEditingComponent(null) }} label={editingComponent ? 'Save changes' : 'Register component'} />
          </form>
        </Modal>
      )}

      {showInstallationForm && (
        <Modal title="Create installation" eyebrow="COMPONENT INSTALLATION" subtitle="Fit a registered component to an engine." onClose={() => setShowInstallationForm(false)}>
          <form onSubmit={submitInstallation}>
            <FormField label="Component" required>
              <select value={installationForm.component_id} onChange={(event) => setInstallationForm({ ...installationForm, component_id: event.target.value })} required>
                <option value="">Select a registered component</option>
                {availableComponents.map((component) => (
                  <option key={component.id} value={component.id}>
                    {component.part_number} — {component.serial_number} ({component.component_type})
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Engine" required>
              <select value={installationForm.engine_id} onChange={(event) => setInstallationForm({ ...installationForm, engine_id: event.target.value })} required>
                <option value="">Select an engine</option>
                {dashboard.engines.map((engine) => (
                  <option key={engine.id} value={engine.id}>
                    {engine.serial_number} — {engine.manufacturer} {engine.model}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Installation date and time" required>
              <input type="datetime-local" value={installationForm.installed_at} onChange={(event) => setInstallationForm({ ...installationForm, installed_at: event.target.value })} required />
            </FormField>
            <FormField label="Installation notes">
              <textarea value={installationForm.installation_notes} onChange={(event) => setInstallationForm({ ...installationForm, installation_notes: event.target.value })} placeholder="Optional installation notes" rows={3} />
            </FormField>
            {dashboard.engines.length === 0 && <p className="form-help">Register an engine before creating an installation.</p>}
            {availableComponents.length === 0 && <p className="form-help">There are no REGISTERED components available to install.</p>}
            <FormActions loading={formLoading} error={formError} onCancel={() => setShowInstallationForm(false)} label="Create installation" />
          </form>
        </Modal>
      )}

      {removingInstallation && (
        <Modal title="Remove component" eyebrow="INSTALLATION REMOVAL" subtitle="Record the removal time for this installation." onClose={() => setRemovingInstallation(null)}>
          <form onSubmit={submitRemoval}>
            <div className="removal-summary">
              <span>COMPONENT</span>
              <strong>{dashboard.components.find((item) => item.id === removingInstallation.component_id)?.part_number || 'Unknown component'}</strong>
              <span>ENGINE</span>
              <strong>{dashboard.engines.find((item) => item.id === removingInstallation.engine_id)?.serial_number || 'Unknown engine'}</strong>
            </div>
            <FormField label="Removal date and time" required>
              <input type="datetime-local" value={removalDate} onChange={(event) => setRemovalDate(event.target.value)} required />
            </FormField>
            <p className="form-help">The backend will mark this installation as removed and return the component status to REGISTERED. The installation history remains in the database.</p>
            <FormActions loading={formLoading} error={formError} onCancel={() => setRemovingInstallation(null)} label="Confirm removal" />
          </form>
        </Modal>
      )}
    </div>
  )
}

function MetricCard({ icon, label, value, note }: {
  icon: React.ReactNode; label: string; value: number; note: string
}) {
  return (
    <div className="metric-card">
      <div className="metric-top"><span className="metric-icon">{icon}</span><ArrowUpRight size={15} className="metric-arrow" /></div>
      <div className="metric-value">{value.toLocaleString('en-IN')}</div>
      <div className="metric-label">{label}</div>
      <div className="metric-note">{note}</div>
    </div>
  )
}

function SearchField({ value, onChange, placeholder }: {
  value: string; onChange: (value: string) => void; placeholder: string
}) {
  return (
    <div className="search-field">
      <Search size={17} />
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
      {value && <button onClick={() => onChange('')} aria-label="Clear search"><X size={15} /></button>}
    </div>
  )
}

function AircraftTable({ aircraft, engines, onSelect, loading }: {
  aircraft: Aircraft[]; engines: Engine[]; onSelect: (aircraft: Aircraft) => void; loading: boolean
}) {
  if (loading) return <div className="table-panel"><div className="table-loading">Loading aircraft records...</div></div>
  if (aircraft.length === 0) return <div className="table-panel"><EmptyState title="No aircraft records" description="Aircraft registered in AeroTrace will appear here." /></div>
  return (
    <div className="table-panel"><div className="table-scroll"><table>
      <thead><tr><th>REGISTRATION</th><th>MANUFACTURER / MODEL</th><th>SERIAL NUMBER</th><th>ENGINES</th><th>REGISTERED</th><th /></tr></thead>
      <tbody>{aircraft.map((item) => (
        <tr key={item.id} onClick={() => onSelect(item)} className="clickable-row">
          <td><span className="registration-cell">{item.registration}</span></td>
          <td><div className="table-primary">{item.manufacturer}</div><div className="table-secondary">{item.model}</div></td>
          <td className="mono-cell">{item.serial_number}</td>
          <td>{engines.filter((engine) => engine.aircraft_id === item.id).length}</td>
          <td>{formatDate(item.created_at)}</td>
          <td><button className="row-action" aria-label={`View ${item.registration}`}><ChevronRight size={17} /></button></td>
        </tr>
      ))}</tbody>
    </table></div></div>
  )
}

function EngineTable({ engines, aircraft, loading, onSelectAircraft }: {
  engines: Engine[]; aircraft: Aircraft[]; loading: boolean; onSelectAircraft: (aircraft: Aircraft) => void
}) {
  if (loading) return <div className="table-panel"><div className="table-loading">Loading engine records...</div></div>
  if (engines.length === 0) return <div className="table-panel"><EmptyState title="No engine records" description="Registered engines will appear here." /></div>
  return (
    <div className="table-panel"><div className="table-scroll"><table>
      <thead><tr><th>ENGINE SERIAL NUMBER</th><th>MANUFACTURER</th><th>MODEL</th><th>AIRCRAFT ASSOCIATION</th><th>REGISTERED</th><th /></tr></thead>
      <tbody>{engines.map((engine) => {
        const linkedAircraft = aircraft.find((item) => item.id === engine.aircraft_id)
        return (
          <tr key={engine.id}>
            <td><span className="registration-cell">{engine.serial_number}</span></td>
            <td><span className="table-primary">{engine.manufacturer}</span></td>
            <td>{engine.model}</td>
            <td>{linkedAircraft ? <button className="inline-link" onClick={() => onSelectAircraft(linkedAircraft)}>{linkedAircraft.registration}<ArrowUpRight size={13} /></button> : <span className="unassigned-label">Unassigned</span>}</td>
            <td>{formatDate(engine.created_at)}</td>
            <td><span className="record-pill">{linkedAircraft ? 'Linked' : 'Standalone'}</span></td>
          </tr>
        )
      })}</tbody>
    </table></div></div>
  )
}

function ComponentTable({ components, loading, onEdit }: {
  components: ComponentRecord[]; loading: boolean; onEdit: (component: ComponentRecord) => void
}) {
  if (loading) return <div className="table-panel"><div className="table-loading">Loading component inventory...</div></div>
  if (components.length === 0) return <div className="table-panel"><EmptyState title="No component records" description="Registered components will appear here." /></div>
  return (
    <div className="table-panel"><div className="table-scroll"><table>
      <thead><tr><th>PART NUMBER</th><th>SERIAL NUMBER</th><th>MANUFACTURER</th><th>COMPONENT TYPE</th><th>STATUS</th><th>REGISTERED</th><th>ACTION</th></tr></thead>
      <tbody>{components.map((item) => (
        <tr key={item.id}>
          <td><span className="registration-cell">{item.part_number}</span></td>
          <td className="mono-cell">{item.serial_number}</td>
          <td>{item.manufacturer}</td>
          <td>{item.component_type}</td>
          <td><span className={`status-pill ${item.status.toLowerCase()}`}>{item.status}</span></td>
          <td>{formatDate(item.created_at)}</td>
          <td><button className="row-action" onClick={() => onEdit(item)} aria-label={`Edit ${item.part_number}`} title="Edit component"><Pencil size={14} /></button></td>
        </tr>
      ))}</tbody>
    </table></div></div>
  )
}

function InstallationTable({ installations, components, engines, loading, onRemove }: {
  installations: Installation[]
  components: ComponentRecord[]
  engines: Engine[]
  loading: boolean
  onRemove: (installation: Installation) => void
}) {
  if (loading) return <div className="table-panel"><div className="table-loading">Loading installation records...</div></div>
  if (installations.length === 0) return <div className="table-panel"><EmptyState title="No installation records" description="Component installations will appear here." /></div>
  return (
    <div className="table-panel"><div className="table-scroll"><table>
      <thead><tr><th>COMPONENT</th><th>COMPONENT SERIAL</th><th>ENGINE</th><th>INSTALLED AT</th><th>REMOVED AT</th><th>STATUS</th><th>ACTION</th></tr></thead>
      <tbody>{installations.map((installation) => {
        const component = components.find((item) => item.id === installation.component_id)
        const engine = engines.find((item) => item.id === installation.engine_id)
        const active = !installation.removed_at
        return (
          <tr key={installation.id}>
            <td><div className="table-primary">{component?.part_number || 'Unknown component'}</div><div className="table-secondary">{component?.component_type || '—'}</div></td>
            <td className="mono-cell">{component?.serial_number || '—'}</td>
            <td><div className="table-primary">{engine?.serial_number || 'Unknown engine'}</div><div className="table-secondary">{engine ? `${engine.manufacturer} ${engine.model}` : '—'}</div></td>
            <td>{formatDateTime(installation.installed_at)}</td>
            <td>{installation.removed_at ? formatDateTime(installation.removed_at) : '—'}</td>
            <td><span className={`status-pill ${active ? 'installed' : 'registered'}`}>{active ? 'ACTIVE' : 'REMOVED'}</span></td>
            <td>{active ? <button className="remove-button" onClick={() => onRemove(installation)}><Wrench size={13} /> Remove</button> : <span className="unassigned-label">Completed</span>}</td>
          </tr>
        )
      })}</tbody>
    </table></div></div>
  )
}

function AircraftDetail({ aircraft, traceability, loading, onBack }: {
  aircraft: Aircraft; traceability: AircraftTraceability | null; loading: boolean; onBack: () => void
}) {
  const engines = traceability?.engines || []
  return (
    <div className="aircraft-detail">
      <button className="back-button" onClick={onBack}><ArrowLeft size={16} /> Back to fleet</button>
      <div className="detail-hero">
        <div className="detail-hero-icon"><Plane size={25} strokeWidth={1.6} /></div>
        <div className="detail-hero-copy"><div className="eyebrow">AIRCRAFT RECORD</div><h1>{aircraft.registration}</h1><p>{aircraft.manufacturer} {aircraft.model}</p></div>
        <div className="detail-record-id"><span>RECORD ID</span><code>{aircraft.id}</code></div>
      </div>
      <div className="detail-info-grid">
        <InfoCard label="Registration" value={aircraft.registration} /><InfoCard label="Manufacturer" value={aircraft.manufacturer} /><InfoCard label="Model" value={aircraft.model} /><InfoCard label="Serial number" value={aircraft.serial_number} /><InfoCard label="Date registered" value={formatDate(aircraft.created_at)} />
      </div>
      <div className="section-heading detail-section-heading"><div><h2>Associated engines</h2><p>Engines linked to this aircraft record</p></div><span className="section-count">{loading ? 'Loading' : `${engines.length} engines`}</span></div>
      {loading ? <div className="table-panel"><div className="table-loading">Loading aircraft traceability...</div></div> : engines.length === 0 ? <div className="empty-panel compact-empty"><Gauge size={22} /><h3>No engines associated</h3><p>Engines assigned to this aircraft will appear here.</p></div> : (
        <div className="engine-detail-list">{engines.map(({ engine, installations }) => (
          <div className="engine-detail-card" key={engine.id}>
            <div className="engine-card-heading"><div className="engine-icon"><Gauge size={19} /></div><div><strong>{engine.serial_number}</strong><span>{engine.manufacturer} · {engine.model}</span></div><span className="record-pill">{installations.length} installations</span></div>
            <div className="engine-card-meta"><span>ENGINE SERIAL NUMBER</span><code>{engine.serial_number}</code></div>
            {installations.length > 0 && <div className="installation-mini-list">{installations.map(({ installation, component }) => (
              <div className="installation-mini-row" key={installation.id}><div><strong>{component.component.part_number}</strong><span>{component.component.component_type} · {component.component.serial_number}</span></div><div className="installation-mini-date"><span>{installation.removed_at ? 'REMOVED' : 'INSTALLED'}</span><time>{formatDate(installation.installed_at)}</time></div></div>
            ))}</div>}
          </div>
        ))}</div>
      )}
      <div className="section-heading detail-section-heading"><div><h2>Traceability summary</h2><p>Component and lifecycle records across this aircraft</p></div></div>
      <div className="trace-summary-grid">
        <InfoCard label="Engines" value={String(engines.length)} />
        <InfoCard label="Installations" value={String(engines.reduce((total, item) => total + item.installations.length, 0))} />
        <InfoCard label="Components" value={String(engines.reduce((total, item) => total + item.installations.length, 0))} />
        <InfoCard label="Lifecycle events" value={String(engines.reduce((total, item) => total + item.installations.reduce((sum, install) => sum + install.component.lifecycle_events.length, 0), 0))} />
      </div>
    </div>
  )
}

function Modal({ title, eyebrow, subtitle, onClose, children }: {
  title: string; eyebrow: string; subtitle: string; onClose: () => void; children: React.ReactNode
}) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="modal-card">
        <div className="modal-heading">
          <div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2><p>{subtitle}</p></div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function FormActions({ loading, error, onCancel, label }: {
  loading: boolean; error: string; onCancel: () => void; label: string
}) {
  return (
    <>
      {error && <div className="form-error"><AlertCircle size={15} />{error}</div>}
      <div className="modal-actions">
        <button type="button" className="secondary-button" onClick={onCancel}>Cancel</button>
        <button type="submit" className="primary-button" disabled={loading}>{loading ? 'Saving...' : label}</button>
      </div>
    </>
  )
}

function FormField({ label, required, children }: {
  label: string; required?: boolean; children: React.ReactNode
}) {
  return <label className="form-field"><span>{label}{required && <b> *</b>}</span>{children}</label>
}

function InfoCard({ label, value }: { label: string; value: string }) {
  return <div className="info-card"><span>{label}</span><strong>{value || '—'}</strong></div>
}

function SummaryRow({ label, value }: { label: string; value: number }) {
  return <div className="summary-row"><span>{label}</span><strong>{value.toLocaleString('en-IN')}</strong></div>
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="empty-state"><span className="empty-state-icon"><Plane size={19} /></span><strong>{title}</strong><p>{description}</p></div>
}

function EmptyPanel({ title, description }: { title: string; description: string }) {
  return <div className="empty-panel"><Component size={24} /><h3>{title}</h3><p>{description}</p></div>
}

export default App