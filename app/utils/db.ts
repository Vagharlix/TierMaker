/**
 * Browser storage (IndexedDB through Dexie). There are no accounts: a visitor's lists live
 * only in their browser, so export (JSON) is the way to back them up or move them.
 */
import Dexie, { type EntityTable } from 'dexie'
import type { MediaDetails } from '#shared/types/search'
import type { TierList } from '#shared/types/tierlist'

/** Cached work details (summary…) fetched for the preview panel. */
export interface StoredDetails {
  /** `${provider}:${id}` */
  key: string
  details: MediaDetails
  /** Epoch milliseconds */
  fetchedAt: number
}

export class TierMakerDb extends Dexie {
  lists!: EntityTable<TierList, 'id'>
  details!: EntityTable<StoredDetails, 'key'>

  constructor(name = 'tiermaker') {
    super(name)
    this.version(1).stores({
      lists: 'id, updatedAt, category',
      details: 'key, fetchedAt',
    })
  }
}

let instance: TierMakerDb | undefined

/** The app's database, opened lazily (client side only). */
export function useDb(): TierMakerDb {
  instance ??= new TierMakerDb()
  return instance
}

/** Plain copy of a (possibly reactive) list, as IndexedDB cannot store Vue proxies. */
export function plainList(list: TierList): TierList {
  return JSON.parse(JSON.stringify(list)) as TierList
}

/** Ask the browser not to evict our data under storage pressure. Best effort, silent. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  }
  catch {
    return false
  }
}
