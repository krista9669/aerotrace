import {
  Activity,
  ArrowRight,
  Box,
  ClipboardList,
  Gauge,
  LayoutDashboard,
  Moon,
  Plane,
  ShieldCheck,
  Sun,
  Wrench,
} from 'lucide-react'
import './Home.css'

type Destination = 'overview' | 'fleet' | 'engines' | 'components' | 'installations' | 'lifecycle' | 'traceability'

interface HomePageProps {
  darkMode: boolean
  counts: {
    aircraft: number
    engines: number
    components: number
    installations: number
    lifecycleEvents: number
  }
  onNavigate: (view: Destination) => void
  onToggleTheme: () => void
}

const destinations = [
  {
    id: 'fleet' as const,
    title: 'Fleet',
    description: 'Register aircraft and inspect aircraft-level asset records.',
    icon: Plane,
    countKey: 'aircraft' as const,
    countLabel: 'aircraft registered',
  },
  {
    id: 'engines' as const,
    title: 'Engines',
    description: 'Manage engine records and their aircraft associations.',
    icon: Gauge,
    countKey: 'engines' as const,
    countLabel: 'engines tracked',
  },
  {
    id: 'components' as const,
    title: 'Components',
    description: 'Maintain component identities, part numbers and current status.',
    icon: Box,
    countKey: 'components' as const,
    countLabel: 'components recorded',
  },
  {
    id: 'installations' as const,
    title: 'Installations',
    description: 'Record component fitment and removal across engines.',
    icon: Wrench,
    countKey: 'installations' as const,
    countLabel: 'active installations',
  },
  {
    id: 'lifecycle' as const,
    title: 'Lifecycle Events',
    description: 'Capture maintenance, inspection and other lifecycle activity.',
    icon: Activity,
    countKey: 'lifecycleEvents' as const,
    countLabel: 'events recorded',
  },
  {
    id: 'traceability' as const,
    title: 'Traceability',
    description: 'Follow aircraft, engines, installed components and their history.',
    icon: ShieldCheck,
    countKey: null,
    countLabel: 'asset history',
  },
]

export default function HomePage({ counts, darkMode, onNavigate, onToggleTheme }: HomePageProps) {
  return (
    <section className="home-page">
      <header className="home-topbar">
        <div className="home-brand">
          <span className="home-brand-name">AEROTRACE</span>
          <span className="home-brand-divider" />
          <span className="home-brand-caption">AVIATION ASSET MANAGEMENT</span>
        </div>
        <div className="home-topbar-actions">
          <button
            className="icon-button"
            aria-label={`Switch to ${darkMode ? 'light' : 'dark'} theme`}
            aria-pressed={darkMode}
            onClick={onToggleTheme}
          >
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <div className="home-current-page">HOME</div>
        </div>
      </header>

      <div className="home-hero">
        <div className="home-hero-copy">
          <div className="eyebrow">AVIATION ASSET MANAGEMENT</div>
          <h1>Welcome to AeroTrace</h1>
          <p>
            A unified workspace for managing aircraft, engines, components and
            the records that connect their lifecycle.
          </p>
          <div className="home-hero-actions">
            <button className="home-primary-action" onClick={() => onNavigate('overview')}>
              Open operations overview <ArrowRight size={16} />
            </button>
          </div>
        </div>
        <div className="home-hero-mark" aria-hidden="true">
          <Plane size={78} strokeWidth={0.85} />
          <span>ASSET RECORDS / LIFECYCLE / TRACEABILITY</span>
        </div>
      </div>

      <div className="home-section-heading">
        <div>
          <div className="eyebrow">WORKSPACE MODULES</div>
          <h2>Go to a workspace</h2>
          <p>Choose a module to view, register or manage your aviation records.</p>
        </div>
      </div>

      <div className="home-module-grid">
        {destinations.map((destination, index) => {
          const Icon = destination.icon
          const count = destination.countKey ? counts[destination.countKey] : null
          return (
            <button
              className="home-module-card"
              key={destination.id}
              onClick={() => onNavigate(destination.id)}
            >
              <div className="home-module-card-top">
                <span className="home-module-icon"><Icon size={20} strokeWidth={1.7} /></span>
                <span className="home-module-index">0{index + 1}</span>
              </div>
              <div className="home-module-copy">
                <h3>{destination.title}</h3>
                <p>{destination.description}</p>
              </div>
              <div className="home-module-card-bottom">
                <span>{count === null ? destination.countLabel : `${count.toLocaleString('en-IN')} ${destination.countLabel}`}</span>
                <ArrowRight size={16} />
              </div>
            </button>
          )
        })}
      </div>

      <div className="home-footer-row">
        <button className="home-secondary-link" onClick={() => onNavigate('overview')}>
          <LayoutDashboard size={17} />
          <span><strong>Operations overview</strong><small>View live record totals and recent activity</small></span>
          <ArrowRight size={16} />
        </button>
        <div className="home-record-note">
          <ClipboardList size={17} />
          <span>Workspace data is loaded from your AeroTrace backend.</span>
        </div>
      </div>

      <footer className="home-bottom-bar">
        <div className="home-footer-brand">AEROTRACE <span>·</span> AVIATION ASSET MANAGEMENT</div>
        <div className="home-footer-meta">AIRCRAFT <i /> COMPONENTS <i /> LIFECYCLE TRACEABILITY</div>
        <div className="home-footer-version">v0.1.0</div>
      </footer>
    </section>
  )
}