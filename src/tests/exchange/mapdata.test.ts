import { describe, expect, it } from 'vitest'
import type { MapList, MapPoint } from '../../types/data'
import { buildTwoGisUrl, createMapData, createMapDataCollection, MAPDATA_COLLECTION_VERSION, MAX_MAPDATA_BYTES, MAX_MAPDATA_POINTS, parseMapData } from '../../exchange/mapdata'

const list: MapList = { id: 'list-source', name: 'Поставщики', createdAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-02T10:00:00.000Z' }
const point: MapPoint = {
  id: 'point-source', listId: list.id, name: 'Склад', organization: 'Организация', address: 'Адрес',
  latitude: 59.934312345, longitude: 30.335112345, workingHours: '09:00–18:00', website: 'https://example.com/path',
  comment: 'Комментарий', createdAt: '2026-01-01T11:00:00.000Z', updatedAt: '2026-01-02T11:00:00.000Z',
}

describe('.mapdata', () => {
  it('exports and imports the same data', async () => {
    const parsed = await parseMapData(await createMapData(list, [point]))
    if (parsed.version === MAPDATA_COLLECTION_VERSION) {
      throw new Error('Expected a single-list document.')
    }
    expect(parsed.list.name).toBe(list.name)
    expect(parsed.points).toHaveLength(1)
  })

  it('preserves metadata and coordinate precision', async () => {
    const parsed = await parseMapData(await createMapData(list, [point]))
    if (parsed.version === MAPDATA_COLLECTION_VERSION) {
      throw new Error('Expected a single-list document.')
    }
    const { listId: _listId, ...expected } = point
    expect(parsed.points[0]).toEqual(expected)
  })

  it('exports and imports multiple lists in one document', async () => {
    const secondList: MapList = { ...list, id: 'list-second', name: 'Customers' }
    const secondPoint: MapPoint = { ...point, id: 'point-second', listId: secondList.id, name: 'Office' }
    const parsed: Awaited<ReturnType<typeof parseMapData>> = await parseMapData(await createMapDataCollection([
      { list, points: [point] },
      { list: secondList, points: [secondPoint] },
    ]))

    expect(parsed.version).toBe(MAPDATA_COLLECTION_VERSION)
    if (parsed.version !== MAPDATA_COLLECTION_VERSION) {
      throw new Error('Expected a multi-list document.')
    }
    expect(parsed.lists.map((entry): string => entry.list.name)).toEqual(['Поставщики', 'Customers'])
    expect(parsed.lists.map((entry): string | undefined => entry.points[0]?.name)).toEqual(['Склад', 'Office'])
  })

  it('rejects duplicate IDs across lists in a collection', async () => {
    const secondList: MapList = { ...list, id: 'list-second', name: 'Customers' }
    const duplicatePoint: MapPoint = { ...point, listId: secondList.id }

    await expect(parseMapData(await createMapDataCollection([
      { list, points: [point] },
      { list: secondList, points: [duplicatePoint] },
    ]))).rejects.toThrow('duplicate IDs')
  })

  it('does not create an empty collection that cannot be imported', async () => {
    await expect(createMapDataCollection([])).rejects.toThrow('no lists to export')
  })

  it('does not create a collection that exceeds the import point limit', async () => {
    const points: MapPoint[] = Array.from({ length: MAX_MAPDATA_POINTS + 1 }, (_value: unknown, index: number): MapPoint => ({
      ...point,
      id: `point-${index}`,
    }))

    await expect(createMapDataCollection([{ list, points }])).rejects.toThrow(`more than ${MAX_MAPDATA_POINTS} points`)
  })

  it('rejects a modified collection checksum', async () => {
    const exported: string = await createMapDataCollection([{ list, points: [point] }])

    await expect(parseMapData(exported.replace('Поставщики', 'Customers'))).rejects.toThrow('Checksum mismatch')
  })

  it('rejects malformed JSON', async () => {
    await expect(parseMapData('{broken')).rejects.toThrow('valid JSON')
  })

  it('rejects an invalid checksum', async () => {
    const exported = await createMapData(list, [point])
    await expect(parseMapData(exported.replace('Поставщики', 'Получатели'))).rejects.toThrow('Checksum mismatch')
  })

  it('rejects duplicate IDs', async () => {
    const duplicate = { ...point, name: 'Вторая точка' }
    await expect(parseMapData(await createMapData(list, [point, duplicate]))).rejects.toThrow('duplicate IDs')
  })

  it('rejects oversized input', async () => {
    await expect(parseMapData(' '.repeat(MAX_MAPDATA_BYTES + 1))).rejects.toThrow('10 MB')
  })

  it('rejects an unsafe URL', async () => {
    const unsafe = { ...point, website: 'javascript:alert(1)' }
    await expect(parseMapData(await createMapData(list, [unsafe]))).rejects.toThrow('http or https')
  })

  it('creates a documented 2GIS URL in longitude-latitude order', () => {
    expect(buildTwoGisUrl(30.335112345, 59.934312345)).toBe('https://2gis.ru/geo/30.335112345%2C59.934312345')
  })
})
