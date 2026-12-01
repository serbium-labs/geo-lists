import Dexie, { type EntityTable } from 'dexie'
import type { MapList, MapPoint, PointFields } from '../types/data'
import { validateListName, validatePointFields } from './validation'
import type { MapDataCollectionContent, MapDataContent, MapDataListContent } from '../exchange/mapdata'

export type ListsWithPointCounts = {
  lists: MapList[]
  pointCounts: Record<string, number>
}

export type ListsWithPoints = Array<{
  list: MapList
  points: MapPoint[]
}>

export class GeoListsDatabase extends Dexie {
  lists!: EntityTable<MapList, 'id'>
  points!: EntityTable<MapPoint, 'id'>

  constructor(name = 'GeoLists') {
    super(name)
    this.version(1).stores({
      lists: 'id, name, createdAt, updatedAt',
      points: 'id, listId, createdAt, updatedAt',
    })
  }
}

export class GeoListsRepository {
  constructor(readonly db: GeoListsDatabase) {}

  async getLists(): Promise<MapList[]> {
    return this.db.lists.orderBy('createdAt').toArray()
  }

  async getListsWithPointCounts(): Promise<ListsWithPointCounts> {
    return this.db.transaction('r', this.db.lists, this.db.points, async () => {
      const lists: MapList[] = await this.getLists()
      const pointCounts: Record<string, number> = Object.fromEntries(lists.map((list: MapList) => [list.id, 0]))

      await this.db.points.orderBy('listId').eachKey((listId) => {
        if (typeof listId === 'string' && Object.hasOwn(pointCounts, listId)) {
          pointCounts[listId] += 1
        }
      })

      return { lists, pointCounts }
    })
  }

  async getPoints(listId: string): Promise<MapPoint[]> {
    return this.db.points.where('listId').equals(listId).sortBy('createdAt')
  }

  async getAllListsWithPoints(): Promise<ListsWithPoints> {
    return this.db.transaction('r', this.db.lists, this.db.points, async (): Promise<ListsWithPoints> => {
      const lists: MapList[] = await this.getLists()

      return Promise.all(lists.map(async (list: MapList): Promise<ListsWithPoints[number]> => ({
        list,
        points: await this.getPoints(list.id),
      })))
    })
  }

  async createList(name: string): Promise<MapList> {
    const now: string = new Date().toISOString()
    const list: MapList = { id: crypto.randomUUID(), name: validateListName(name), createdAt: now, updatedAt: now }
    await this.db.lists.add(list)
    return list
  }

  async renameList(id: string, name: string): Promise<MapList> {
    const list: MapList | undefined = await this.db.lists.get(id)
    if (!list) {
      throw new Error('List not found.')
    }
    const updated: MapList = { ...list, name: validateListName(name), updatedAt: new Date().toISOString() }
    await this.db.lists.put(updated)
    return updated
  }

  async deleteList(id: string): Promise<void> {
    await this.db.transaction('rw', this.db.lists, this.db.points, async () => {
      if (!(await this.db.lists.get(id))) {
        throw new Error('List not found.')
      }
      await this.db.points.where('listId').equals(id).delete()
      await this.db.lists.delete(id)
    })
  }

  async createPoint(listId: string, input: PointFields): Promise<MapPoint> {
    const values: PointFields = validatePointFields(input)
    const now: string = new Date().toISOString()
    const point: MapPoint = { ...values, id: crypto.randomUUID(), listId, createdAt: now, updatedAt: now }
    await this.db.transaction('rw', this.db.lists, this.db.points, async () => {
      if (!(await this.db.lists.get(listId))) {
        throw new Error('The active list no longer exists.')
      }
      await this.db.points.add(point)
    })
    return point
  }

  async updatePoint(listId: string, id: string, input: PointFields): Promise<MapPoint> {
    const values: PointFields = validatePointFields(input)
    return this.db.transaction('rw', this.db.lists, this.db.points, async () => {
      if (!(await this.db.lists.get(listId))) {
        throw new Error('The active list no longer exists.')
      }
      const point: MapPoint | undefined = await this.db.points.get(id)
      if (!point || point.listId !== listId) {
        throw new Error('The point does not belong to the active list.')
      }
      const updated: MapPoint = { ...point, ...values, updatedAt: new Date().toISOString() }
      await this.db.points.put(updated)
      return updated
    })
  }

  async deletePoint(listId: string, id: string): Promise<void> {
    await this.db.transaction('rw', this.db.points, async () => {
      const point: MapPoint | undefined = await this.db.points.get(id)
      if (!point || point.listId !== listId) {
        throw new Error('The point does not belong to the active list.')
      }
      await this.db.points.delete(id)
    })
  }

  async importMapData(data: MapDataContent): Promise<MapList> {
    const [list]: MapList[] = await this.importMapDataLists([{ list: data.list, points: data.points }])

    return list
  }

  async importMapDataCollection(data: MapDataCollectionContent): Promise<MapList[]> {
    return this.importMapDataLists(data.lists)
  }

  private async importMapDataLists(entries: MapDataListContent[]): Promise<MapList[]> {
    const imports: Array<{ list: MapList, points: MapPoint[] }> = entries.map((entry: MapDataListContent): { list: MapList, points: MapPoint[] } => {
      const list: MapList = { ...entry.list, id: crypto.randomUUID(), name: validateListName(entry.list.name) }
      const points: MapPoint[] = entry.points.map((point: MapDataListContent['points'][number]): MapPoint => ({
        ...point,
        ...validatePointFields(point),
        id: crypto.randomUUID(),
        listId: list.id,
      }))

      return { list, points }
    })

    await this.db.transaction('rw', this.db.lists, this.db.points, async () => {
      await this.db.lists.bulkAdd(imports.map(({ list }: { list: MapList }): MapList => list))
      await this.db.points.bulkAdd(imports.flatMap(({ points }: { points: MapPoint[] }): MapPoint[] => points))
    })

    return imports.map(({ list }: { list: MapList }): MapList => list)
  }
}

export const database = new GeoListsDatabase()
export const repository = new GeoListsRepository(database)
