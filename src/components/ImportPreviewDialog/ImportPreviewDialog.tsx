import { useRef, type ReactElement } from 'react'
import { MAPDATA_COLLECTION_VERSION, type MapDataImport } from '../../exchange/mapdata'
import { useDialogFocus } from '../../hooks/useDialogFocus'

interface Props {
  preview: MapDataImport
  error: string | null
  saving: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function ImportPreviewDialog({ preview, error, saving, onCancel, onConfirm }: Props): ReactElement {
  const dialogRef = useRef<HTMLElement>(null)
  useDialogFocus(dialogRef, onCancel)
  const isCollection: boolean = preview.version === MAPDATA_COLLECTION_VERSION
  let listName: string | null = null
  let listCount: number = 1
  let pointCount: number

  if (preview.version === MAPDATA_COLLECTION_VERSION) {
    listCount = preview.lists.length
    pointCount = preview.lists.reduce((total: number, entry): number => total + entry.points.length, 0)
  } else {
    listName = preview.list.name
    pointCount = preview.points.length
  }

  return <div className="panel-backdrop">
    <section ref={dialogRef} className="import-preview" role="dialog" aria-modal="true" aria-labelledby="import-title" aria-describedby="import-description" tabIndex={-1}>
      <h2 id="import-title">Import preview</h2>
      <dl>{isCollection ? <div><dt>Number of lists</dt><dd>{listCount}</dd></div> : <div><dt>List name</dt><dd>{listName}</dd></div>}<div><dt>Number of points</dt><dd>{pointCount}</dd></div></dl>
      <p id="import-description">{isCollection ? 'The lists and their points' : 'The list and its points'} will be added with new identifiers. Existing data will not be changed.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions"><span /><button data-dialog-initial-focus="" className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="primary-button" type="button" disabled={saving} onClick={onConfirm}>{saving ? 'Importing…' : 'Import'}</button></div>
    </section>
  </div>
}
