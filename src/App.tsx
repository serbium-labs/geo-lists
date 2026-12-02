import { useCallback, useEffect, useState } from 'react'
import { MapView, type MapViewProps } from './components/MapView'
import { PointPanel } from './components/PointPanel'
import { Sidebar, type SidebarProps } from './components/Sidebar'
import { ImportPreviewDialog } from './components/ImportPreviewDialog'
import { repository } from './storage/database'
import { ValidationError } from './storage/validation'
import type { MapList, MapPoint, PointFields } from './types/data'
import type { Coordinates, MapSourceMode, MapViewport, OfflineRegion } from './types/map'
import { initialMapSourceState, type MapSourceState } from './config/mapSourceSwitch'
import { createMapData, createMapDataCollection, MAPDATA_COLLECTION_VERSION, MAX_MAPDATA_BYTES, parseMapData, safeMapDataFilename, type MapDataImport } from './exchange/mapdata'
import { isNull } from './utils/nullish'

const MAPDATA_MIME_TYPE: string = 'application/json;charset=utf-8'

function downloadMapData(contents: string, requestedName: string): void {
  const url: string = URL.createObjectURL(new Blob([contents], { type: MAPDATA_MIME_TYPE }))

  try {
    const anchor: HTMLAnchorElement = document.createElement('a')

    anchor.href = url
    anchor.download = safeMapDataFilename(requestedName)
    anchor.click()
  } finally {
    URL.revokeObjectURL(url)
  }
}

function messageFrom(error: unknown): string {
  if (error instanceof ValidationError || error instanceof Error) {
    return error.message
  }
  return 'Failed to save changes.'
}

export default function App() {
  const [requestedMode, setRequestedMode] = useState<MapSourceMode>(() => localStorage.getItem('geolists.mapMode') === 'local' ? 'local' : 'online')
  const [mapSourceState, setMapSourceState] = useState<MapSourceState>(() => initialMapSourceState(requestedMode, ''))
  const [mapRevision, setMapRevision] = useState('')
  const [activeRegion, setActiveRegion] = useState<OfflineRegion | null>(null)
  const [mapViewport, setMapViewport] = useState<MapViewport | null>(null)
  const requestMapMode = (next: MapSourceMode): void => setRequestedMode(next)
  const handleMapSourceState = useCallback((next: MapSourceState) => {
    setMapSourceState(next)
    if (next.phase === 'active' && next.activeMode) {
      localStorage.setItem('geolists.mapMode', next.activeMode)
    }
  }, [])
  const handleActiveRegion = useCallback((region: OfflineRegion | null): void => {
    setActiveRegion(region)
    setMapRevision(region?.revision ?? '')
  }, [])
  const handleRegionActivated = useCallback((region: OfflineRegion): void => {
    setActiveRegion(region)
    setMapRevision(region.revision)
    requestMapMode('local')
  }, [])
  const [lists, setLists] = useState<MapList[]>([])
  const [points, setPoints] = useState<MapPoint[]>([])
  const [pointCounts, setPointCounts] = useState<Record<string, number>>({})
  const [activeListId, setActiveListId] = useState<string | null>(null)
  const [draftCoordinates, setDraftCoordinates] = useState<Coordinates | null>(null)
  const [editingPoint, setEditingPoint] = useState<MapPoint | null>(null)
  const [focusedPoint, setFocusedPoint] = useState<MapPoint | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [importPreview, setImportPreview] = useState<MapDataImport | null>(null)

  const refreshLists = useCallback(async (): Promise<void> => {
    const result: { lists: MapList[]; pointCounts: Record<string, number> } = await repository.getListsWithPointCounts()
    const { lists: nextLists, pointCounts: nextPointCounts } = result

    setLists(nextLists)
    setPointCounts(nextPointCounts)
    setActiveListId((current) => current && nextLists.some((list: MapList) => list.id === current) ? current : nextLists[0]?.id ?? null)
  }, [])

  useEffect(() => {
    void refreshLists().catch((reason: unknown) => setError(messageFrom(reason))).finally(() => setLoading(false))
  }, [refreshLists])

  useEffect(() => {
    setDraftCoordinates(null)
    setEditingPoint(null)
    setFocusedPoint(null)
    if (!activeListId) {
      setPoints([])
      return
    }
    void repository.getPoints(activeListId).then(setPoints).catch((reason: unknown) => setError(messageFrom(reason)))
  }, [activeListId])

  const createList = async (): Promise<void> => {
    const name: string | null = window.prompt('New list name')
    if (isNull(name)) {
      return
    }
    try {
      setError(null)
      const list: MapList = await repository.createList(name)
      await refreshLists()
      setActiveListId(list.id)
    } catch (reason) {
      setError(messageFrom(reason))
    }
  }

  const renameList = async (list: MapList): Promise<void> => {
    const name: string | null = window.prompt('New list name', list.name)
    if (isNull(name)) {
      return
    }
    try {
      setError(null)
      await repository.renameList(list.id, name)
      await refreshLists()
    } catch (reason) {
      setError(messageFrom(reason))
    }
  }

  const deleteList = async (list: MapList): Promise<void> => {
    if (!window.confirm(`Delete the list “${list.name}” and all its points?`)) {
      return
    }
    try {
      setError(null)
      await repository.deleteList(list.id)
      await refreshLists()
    } catch (reason) {
      setError(messageFrom(reason))
    }
  }

  const savePoint = async (fields: PointFields): Promise<void> => {
    if (!activeListId) {
      return
    }
    setSaving(true)
    setError(null)
    try {
      if (editingPoint) {
        const updatedPoint: MapPoint = await repository.updatePoint(activeListId, editingPoint.id, fields)
        setPoints((current) => current.map((point) => point.id === updatedPoint.id ? updatedPoint : point))
        setFocusedPoint((current) => current?.id === updatedPoint.id ? updatedPoint : current)
      } else {
        const createdPoint: MapPoint = await repository.createPoint(activeListId, fields)
        setPoints((current) => [...current, createdPoint])
        setPointCounts((current) => ({ ...current, [activeListId]: (current[activeListId] ?? 0) + 1 }))
      }

      setDraftCoordinates(null)
      setEditingPoint(null)
    } catch (reason) {
      setError(messageFrom(reason))
    } finally {
      setSaving(false)
    }
  }

  const deletePoint = async (): Promise<void> => {
    if (!activeListId || !editingPoint || !window.confirm(`Delete the point “${editingPoint.name}”?`)) {
      return
    }
    try {
      setError(null)
      await repository.deletePoint(activeListId, editingPoint.id)
      setPoints((current) => current.filter((point) => point.id !== editingPoint.id))
      setPointCounts((current) => ({ ...current, [activeListId]: Math.max(0, (current[activeListId] ?? 0) - 1) }))
      setEditingPoint(null)
      setFocusedPoint(null)
    } catch (reason) {
      setError(messageFrom(reason))
    }
  }

  const openPoint = (point: MapPoint): void => {
    setError(null)
    setDraftCoordinates(null)
    setEditingPoint(point)
    setFocusedPoint(point)
  }

  const exportList = async (): Promise<void> => {
    const list: MapList | undefined = lists.find((candidate: MapList): boolean => candidate.id === activeListId)
    if (!list) {
      return
    }
    const requestedName: string | null = window.prompt('Export file name', list.name)
    if (isNull(requestedName)) {
      return
    }
    try {
      setError(null)
      const contents: string = await createMapData(list, await repository.getPoints(list.id))

      downloadMapData(contents, requestedName)
    } catch (reason) {
      setError(messageFrom(reason))
    }
  }

  const exportAllLists = async (): Promise<void> => {
    if (lists.length === 0) {
      return
    }
    const requestedName: string | null = window.prompt('Export file name', 'geolists-all-lists')
    if (isNull(requestedName)) {
      return
    }
    try {
      setError(null)
      const entries: Array<{ list: MapList, points: MapPoint[] }> = await repository.getAllListsWithPoints()
      const contents: string = await createMapDataCollection(entries)

      downloadMapData(contents, requestedName)
    } catch (reason) {
      setError(messageFrom(reason))
    }
  }

  const prepareImport = async (file: File): Promise<void> => {
    try {
      setError(null)
      if (file.size > MAX_MAPDATA_BYTES) {
        throw new Error('File size exceeds 10 MB.')
      }
      setImportPreview(await parseMapData(await file.text()))
    } catch (reason) {
      setImportPreview(null)
      setError(messageFrom(reason))
    }
  }

  const confirmImport = async (): Promise<void> => {
    if (!importPreview) {
      return
    }
    setSaving(true)
    try {
      setError(null)
      const imported: MapList[] = importPreview.version === MAPDATA_COLLECTION_VERSION
        ? await repository.importMapDataCollection(importPreview)
        : [await repository.importMapData(importPreview)]
      setImportPreview(null)
      await refreshLists()
      setActiveListId(imported[0]?.id ?? null)
    } catch (reason) {
      setError(messageFrom(reason))
    } finally {
      setSaving(false)
    }
  }

  const panelCoordinates: Coordinates | null = editingPoint ?? draftCoordinates
  const sidebarProps: SidebarProps = {
    requestedMode,
    mapSourceState,
    lists,
    pointCounts,
    activeListId,
    points,
    selectedPointId: focusedPoint?.id ?? null,
    loading,
    onModeChange: requestMapMode,
    onCreateList: (): void => void createList(),
    onSelectList: setActiveListId,
    onRenameList: (list: MapList): void => void renameList(list),
    onDeleteList: (list: MapList): void => void deleteList(list),
    onOpenPoint: openPoint,
    onExport: (): void => void exportList(),
    onExportAll: (): void => void exportAllLists(),
    onImport: (file: File): void => void prepareImport(file),
    onMapInstalled: (version: string): void => { setActiveRegion(null); setMapRevision(version); requestMapMode('local') },
    viewport: mapViewport,
    onActiveRegion: handleActiveRegion,
    onRegionActivated: handleRegionActivated,
  }
  const mapViewProps: MapViewProps = {
    requestedMode,
    mapRevision,
    activeRegion,
    points,
    activeListId,
    focusedPoint,
    onMapClick: (coordinates: Coordinates): void => { setError(null); setEditingPoint(null); setFocusedPoint(null); setDraftCoordinates(coordinates) },
    onPointOpen: openPoint,
    onRequestOnline: (): void => requestMapMode('online'),
    onSourceStateChange: handleMapSourceState,
    onViewportChange: setMapViewport,
  }
  return <div className="app-shell">
    <Sidebar {...sidebarProps} />
    <MapView {...mapViewProps} />
    {error && !panelCoordinates && <div className="app-error" role="alert">{error}<button type="button" aria-label="Dismiss error" onClick={() => setError(null)}>×</button></div>}
    {panelCoordinates && <PointPanel point={editingPoint} coordinates={panelCoordinates} error={error} saving={saving} onClose={() => { setDraftCoordinates(null); setEditingPoint(null); setFocusedPoint(null); setError(null) }} onSave={(fields) => void savePoint(fields)} onDelete={editingPoint ? () => void deletePoint() : null} />}
    {importPreview && <ImportPreviewDialog preview={importPreview} error={error} saving={saving} onCancel={() => setImportPreview(null)} onConfirm={() => void confirmImport()} />}
  </div>
}
