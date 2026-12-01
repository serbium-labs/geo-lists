import { useEffect, useRef, useState } from 'react'
import { APP_CONFIG, MeasurementUnit } from '../config/appConfig'
import { isUndefined } from '../utils/nullish'

export const MAP_UPDATE_POLL_INTERVAL_MS: number = 1_000

export type MapUpdateStatus = {
  phase: 'idle' | 'downloading' | 'verifying' | 'complete' | 'failed'
  received: number
  total: number
  error: string
  active: { version: string; size?: number } | null
  updatesConfigured: boolean
  available: { version: string; size: number; updateAvailable: boolean } | null
}

export const formatMapSize = (bytes?: number): string => {
  if (!bytes) {
    return ''
  }
  const units: MeasurementUnit[] = [
    MeasurementUnit.Byte,
    MeasurementUnit.Kilobyte,
    MeasurementUnit.Megabyte,
    MeasurementUnit.Gigabyte,
  ]
  let value: number = bytes
  let unit: number = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(unit < 2 ? 0 : 1)} ${units[unit]}`
}

interface Props {
  onInstalled: (version: string) => void
}

export function MapUpdates({ onInstalled }: Props) {
  const [status, setStatus] = useState<MapUpdateStatus | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const knownVersion = useRef<string | null | undefined>(undefined)

  const refresh = async (): Promise<MapUpdateStatus> => {
    const response: Response = await fetch(APP_CONFIG.api.mapStatus, { cache: 'no-store' })
    if (!response.ok) {
      throw new Error('Map management is available when running npm run serve')
    }
    const next: MapUpdateStatus = await response.json() as MapUpdateStatus
    setStatus(next)
    const version: string | null = next.active?.version ?? null
    if (isUndefined(knownVersion.current)) {
      knownVersion.current = version
      return next
    }
    if (version && version !== knownVersion.current) {
      knownVersion.current = version
      onInstalled(version)
    }
    return next
  }

  const check = async (): Promise<void> => {
    setBusy(true)
    setMessage('')
    try {
      const response: Response = await fetch(APP_CONFIG.api.mapCheck, { method: 'POST', headers: APP_CONFIG.mutationHeaders })
      const value: { version?: string; updateAvailable?: boolean; error?: string } = await response.json()
      if (!response.ok) {
        throw new Error(value.error || 'Failed to check the map')
      }
      setMessage(value.updateAvailable ? `Version ${value.version} is available` : 'The latest version is installed')
      await refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Update check failed')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    let cancelled: boolean = false
    void refresh().catch((error: unknown) => {
      if (!cancelled) {
        setMessage(error instanceof Error ? error.message : 'Local server is unavailable')
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!status || !['downloading', 'verifying'].includes(status.phase)) {
      return
    }
    const timer: number = window.setInterval(() => void refresh().catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : 'Failed to get progress')
    }), MAP_UPDATE_POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [status?.phase])

  const update = async (): Promise<void> => {
    setBusy(true)
    setMessage('')
    try {
      const response: Response = await fetch(APP_CONFIG.api.mapUpdate, { method: 'POST', headers: APP_CONFIG.mutationHeaders })
      const value: { error?: string } = await response.json()
      if (!response.ok) {
        throw new Error(value.error || 'Failed to start download')
      }
      await refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Download failed')
    } finally {
      setBusy(false)
    }
  }

  if (!status) {
    return <div className="map-updates"><p className="map-update-note" role="status" aria-live="polite">{message || 'Checking offline map…'}</p></div>
  }
  const percent: number = status.total ? Math.min(100, Math.round(status.received / status.total * 100)) : 0
  const working: boolean = status.phase === 'downloading' || status.phase === 'verifying'
  const downloadSize: number | undefined = status.total || status.available?.size
  return <div className="map-updates" aria-live="polite" aria-busy={busy || working}>
    <p>{status.active ? `Map installed: ${status.active.version}${status.active.size ? ` · ${formatMapSize(status.active.size)}` : ''}` : 'Offline map is not installed'}</p>
    {!status.active && status.available?.updateAvailable && <p className="map-update-available">Map available: {status.available.version} · {formatMapSize(status.available.size)}</p>}
    {status.active && status.available?.updateAvailable && <p className="map-update-available">Update available: {status.available.version} · {formatMapSize(status.available.size)}</p>}
    {working && <><progress aria-label="Offline map download progress" max={100} value={status.phase === 'verifying' ? 100 : percent} /><small>{status.phase === 'verifying' ? 'Verifying SHA-256 and format…' : `Downloading: ${percent}%${downloadSize ? ` · ${formatMapSize(status.received)} of ${formatMapSize(downloadSize)}` : ''}`}</small></>}
    {status.phase === 'complete' && <p className="map-update-success">Map installed and ready to use.</p>}
    {status.phase === 'failed' && <p className="form-error" role="alert">Error: {status.error}</p>}
    {message && <p className="map-update-note" role="status">{message}</p>}
    <div className="map-update-actions">
      <button type="button" disabled={busy || working || !status.updatesConfigured} onClick={() => void check()}>{busy && !working ? 'Checking…' : 'Check for updates'}</button>
      <button type="button" disabled={busy || working || !status.available?.updateAvailable} onClick={() => void update()}>{status.active ? 'Download update' : 'Download map'}</button>
    </div>
    {!status.updatesConfigured && <small>The map source has not been published yet or is not configured in this distribution.</small>}
  </div>
}
