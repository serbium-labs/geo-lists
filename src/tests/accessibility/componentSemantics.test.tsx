import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ImportPreviewDialog } from '../../components/ImportPreviewDialog'
import { PointPanel } from '../../components/PointPanel'
import { Sidebar } from '../../components/Sidebar'
import { MAPDATA_COLLECTION_VERSION, type MapDataCollectionContent, type MapDataContent } from '../../exchange/mapdata'
import type { MapPoint } from '../../types/data'

const PREVIEW: MapDataContent = {
  format: 'geolists.mapdata',
  version: 1,
  list: { id: 'list', name: 'Places', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  points: [],
}

const COLLECTION_PREVIEW: MapDataCollectionContent = {
  format: 'geolists.mapdata',
  version: MAPDATA_COLLECTION_VERSION,
  lists: [
    { list: PREVIEW.list, points: [] },
    { list: { ...PREVIEW.list, id: 'list-2', name: 'Work' }, points: [] },
  ],
}

const POINT: MapPoint = {
  id: 'point-1',
  listId: 'list',
  name: 'Central Library',
  organization: '',
  address: '',
  latitude: 52.52,
  longitude: 13.405,
  workingHours: '',
  website: '',
  comment: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

describe('component accessibility semantics', () => {
  it('provides names and focus targets for the point dialog', () => {
    const markup = renderToStaticMarkup(<PointPanel point={null} coordinates={{ latitude: 0, longitude: 0 }} error={null} saving={false} onClose={vi.fn()} onSave={vi.fn()} onDelete={null} />)

    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('aria-label="Close point details"')
    expect(markup).toContain('data-dialog-initial-focus=""')
  })

  it('connects the import dialog title and description and exposes an initial focus target', () => {
    const markup = renderToStaticMarkup(<ImportPreviewDialog preview={PREVIEW} error={null} saving={false} onCancel={vi.fn()} onConfirm={vi.fn()} />)

    expect(markup).toContain('aria-labelledby="import-title"')
    expect(markup).toContain('aria-describedby="import-description"')
    expect(markup).toContain('data-dialog-initial-focus=""')
  })

  it('summarizes a multi-list import', () => {
    const markup: string = renderToStaticMarkup(<ImportPreviewDialog preview={COLLECTION_PREVIEW} error={null} saving={false} onCancel={vi.fn()} onConfirm={vi.fn()} />)

    expect(markup).toContain('<dt>Number of lists</dt><dd>2</dd>')
    expect(markup).toContain('The lists and their points')
  })

  it('announces list loading and exposes a roving map-source radio group', () => {
    const mapSourceState = {
      requestId: 1,
      requestedMode: 'online' as const,
      requestedRevision: '',
      activeMode: 'online' as const,
      activeRevision: '',
      phase: 'active' as const,
      error: null,
    }
    const markup = renderToStaticMarkup(<Sidebar requestedMode="online" mapSourceState={mapSourceState} lists={[]} pointCounts={{}} activeListId={null} points={[]} selectedPointId={null} loading viewport={null} onModeChange={vi.fn()} onCreateList={vi.fn()} onSelectList={vi.fn()} onRenameList={vi.fn()} onDeleteList={vi.fn()} onOpenPoint={vi.fn()} onExport={vi.fn()} onExportAll={vi.fn()} onImport={vi.fn()} onMapInstalled={vi.fn()} onActiveRegion={vi.fn()} onRegionActivated={vi.fn()} />)

    expect(markup).toContain('aria-label="Loading lists"')
    expect(markup).toContain('role="radiogroup"')
    expect(markup).toContain('id="map-source-online"')
    expect(markup).toContain('aria-checked="true"')
    expect(markup).toContain('tabindex="0"')
    expect(markup).toContain('id="map-source-local"')
    expect(markup).toContain('aria-checked="false"')
    expect(markup).toContain('tabindex="-1"')
  })

  it('exposes the selected point in the sidebar', () => {
    const mapSourceState = {
      requestId: 1,
      requestedMode: 'online' as const,
      requestedRevision: '',
      activeMode: 'online' as const,
      activeRevision: '',
      phase: 'active' as const,
      error: null,
    }
    const markup = renderToStaticMarkup(<Sidebar requestedMode="online" mapSourceState={mapSourceState} lists={[]} pointCounts={{}} activeListId="list" points={[POINT]} selectedPointId={POINT.id} loading={false} viewport={null} onModeChange={vi.fn()} onCreateList={vi.fn()} onSelectList={vi.fn()} onRenameList={vi.fn()} onDeleteList={vi.fn()} onOpenPoint={vi.fn()} onExport={vi.fn()} onExportAll={vi.fn()} onImport={vi.fn()} onMapInstalled={vi.fn()} onActiveRegion={vi.fn()} onRegionActivated={vi.fn()} />)

    expect(markup).toContain('id="point-entry-point-1"')
    expect(markup).toContain('class="selected"')
    expect(markup).toContain('aria-current="true"')
  })

  it('offers bulk export when lists are available', () => {
    const mapSourceState: Parameters<typeof Sidebar>[0]['mapSourceState'] = {
      requestId: 1,
      requestedMode: 'online' as const,
      requestedRevision: '',
      activeMode: 'online' as const,
      activeRevision: '',
      phase: 'active' as const,
      error: null,
    }
    const list: MapDataContent['list'] = PREVIEW.list
    const markup: string = renderToStaticMarkup(<Sidebar requestedMode="online" mapSourceState={mapSourceState} lists={[list]} pointCounts={{ [list.id]: 0 }} activeListId={list.id} points={[]} selectedPointId={null} loading={false} viewport={null} onModeChange={vi.fn()} onCreateList={vi.fn()} onSelectList={vi.fn()} onRenameList={vi.fn()} onDeleteList={vi.fn()} onOpenPoint={vi.fn()} onExport={vi.fn()} onExportAll={vi.fn()} onImport={vi.fn()} onMapInstalled={vi.fn()} onActiveRegion={vi.fn()} onRegionActivated={vi.fn()} />)

    expect(markup).toContain('>Export all lists</button>')
    expect(markup).not.toContain('disabled="">Export all lists</button>')
  })
})
