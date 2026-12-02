import Dexie, { type Table } from 'dexie'
import type { Settings, Transaction } from './types'

export const DB_NAME = 'thailand-wallet'

export class WalletDB extends Dexie {
  transactions!: Table<Transaction, string>
  settings!: Table<Settings, string>

  constructor(name = DB_NAME) {
    super(name)
    // Schema versions must only ever be ADDED (never edited) so that existing
    // data on the phone is upgraded in place when a new app version ships.
    this.version(1).stores({
      transactions: 'id, date, type, category, method',
      settings: 'id',
    })
  }
}

let current = new WalletDB()

export function getDb(): WalletDB {
  return current
}

/** Used by tests to simulate closing and reopening the app. */
export function setDb(db: WalletDB): void {
  current = db
}

/** Ask the browser to keep our storage from being evicted. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true
    if (navigator.storage?.persist) return await navigator.storage.persist()
  } catch {
    /* not supported */
  }
  return false
}
