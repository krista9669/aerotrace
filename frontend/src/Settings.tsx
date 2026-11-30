import { useState } from 'react'
import {
  CheckCircle2, CircleAlert, Monitor, Moon, RefreshCw, Server,
  ShieldCheck, Sun, Info,
} from 'lucide-react'
import './Settings.css'

interface SettingsPageProps {
  darkMode: boolean
  onToggleTheme: () => void
  onRefreshData: () => void
  refreshing: boolean
}

type ConnectionState = 'idle' | 'checking' | 'online' | 'offline'

export default function SettingsPage({
  darkMode,
  onToggleTheme,
  onRefreshData,
  refreshing,
}: SettingsPageProps) {
  const [connection, setConnection] = useState<ConnectionState>('idle')
  const [checkedAt, setCheckedAt] = useState('')

  async function checkConnection() {
    setConnection('checking')
    try {
      const response = await fetch('/api/aircraft?limit=1')
      if (!response.ok) throw new Error(`API returned ${response.status}`)
      await response.json()
      setConnection('online')
    } catch {
      setConnection('offline')
    } finally {
      setCheckedAt(new Date().toLocaleString('en-IN', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      }))
    }
  }

  return (
    <section className="settings-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">APPLICATION CONFIGURATION</div>
          <h1>Settings</h1>
          <p className="page-description">
            Configure your workspace appearance and inspect AeroTrace system connectivity.
          </p>
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-section-heading">
          <div className="settings-section-icon"><Monitor size={18} /></div>
          <div>
            <h2>Appearance</h2>
            <p>Choose how AeroTrace is displayed on this device.</p>
          </div>
        </div>
        <div className="settings-theme-options">
          <button
            type="button"
            className={`settings-theme-option ${!darkMode ? 'selected' : ''}`}
            onClick={() => { if (darkMode) onToggleTheme() }}
            aria-pressed={!darkMode}
          >
            <span className="settings-theme-preview light-preview">
              <span /><span /><span />
            </span>
            <span className="settings-theme-label"><Sun size={16} /> Light</span>
            <small>Warm cream surfaces and teal accents</small>
            {!darkMode && <CheckCircle2 className="settings-selected-icon" size={17} />}
          </button>
          <button
            type="button"
            className={`settings-theme-option ${darkMode ? 'selected' : ''}`}
            onClick={() => { if (!darkMode) onToggleTheme() }}
            aria-pressed={darkMode}
          >
            <span className="settings-theme-preview dark-preview">
              <span /><span /><span />
            </span>
            <span className="settings-theme-label"><Moon size={16} /> Dark</span>
            <small>Charcoal surfaces and sage highlights</small>
            {darkMode && <CheckCircle2 className="settings-selected-icon" size={17} />}
          </button>
        </div>
        <p className="settings-footnote">Your appearance preference is saved automatically on this device.</p>
      </div>

      <div className="settings-section">
        <div className="settings-section-heading">
          <div className="settings-section-icon"><Server size={18} /></div>
          <div>
            <h2>System connectivity</h2>
            <p>Check whether the AeroTrace API can retrieve records from the database.</p>
          </div>
        </div>
        <div className="settings-status-row">
          <div className="settings-status-copy">
            <strong>Backend API and database</strong>
            <span>
              {connection === 'online' ? 'Connection successful. Aircraft records were retrieved.' :
                connection === 'offline' ? 'Connection failed. Check that the backend and database are running.' :
                  connection === 'checking' ? 'Checking API connection…' :
                    'Connection has not been tested in this session.'}
            </span>
            {checkedAt && <small>Last checked: {checkedAt}</small>}
          </div>
          <div className={`settings-connection-state ${connection}`}>
            {connection === 'online' ? <CheckCircle2 size={15} /> :
              connection === 'offline' ? <CircleAlert size={15} /> :
                <span className="settings-state-dot" />}
            {connection === 'online' ? 'Operational' :
              connection === 'offline' ? 'Unavailable' :
                connection === 'checking' ? 'Checking' : 'Not checked'}
          </div>
          <button className="secondary-button settings-check-button" onClick={() => void checkConnection()} disabled={connection === 'checking'}>
            <RefreshCw size={14} className={connection === 'checking' ? 'spin' : ''} />
            Test connection
          </button>
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-section-heading">
          <div className="settings-section-icon"><RefreshCw size={18} /></div>
          <div>
            <h2>Data</h2>
            <p>Refresh the records used by the Overview and operational workspaces.</p>
          </div>
        </div>
        <div className="settings-status-row">
          <div className="settings-status-copy">
            <strong>Refresh application data</strong>
            <span>Reload aircraft, engines, components, installations and lifecycle events.</span>
          </div>
          <button className="secondary-button settings-check-button" onClick={onRefreshData} disabled={refreshing}>
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
            {refreshing ? 'Refreshing…' : 'Refresh data'}
          </button>
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-section-heading">
          <div className="settings-section-icon"><Info size={18} /></div>
          <div>
            <h2>About AeroTrace</h2>
            <p>Application information for this local development workspace.</p>
          </div>
        </div>
        <div className="settings-info-grid">
          <div><span>APPLICATION</span><strong>AeroTrace</strong></div>
          <div><span>VERSION</span><strong>0.1.0 · Development</strong></div>
          <div><span>FRONTEND</span><strong>React + TypeScript + Vite</strong></div>
          <div><span>BACKEND</span><strong>FastAPI + PostgreSQL</strong></div>
          <div><span>ENVIRONMENT</span><strong>Local development</strong></div>
          <div><span>THEME</span><strong>{darkMode ? 'Dark' : 'Light'}</strong></div>
        </div>
      </div>
      <div className="settings-disclaimer">
        <ShieldCheck size={15} />
        <span>Settings currently control local appearance and connection checks. No server configuration or operational records are modified here.</span>
      </div>
    </section>
  )
}