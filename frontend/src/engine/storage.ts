/**
 * Thin promise wrapper over IndexedDB for the engine. One database per app,
 * stores declared in a schema, and a `transact` helper that runs several
 * reads and writes in one transaction so a decision is saved all or nothing.
 */

export type StoreSchema = {
  name: string;
  keyPath: string;
  indexes?: { name: string; keyPath: string | string[]; unique?: boolean }[];
};

export type DbSchema = { name: string; version: number; stores: StoreSchema[] };

/** Versioned records carry a version that increases by one on every write. */
export type Versioned = { version: number };

export class VersionConflictError extends Error {
  readonly code = 'version_conflict';
  constructor(
    readonly store: string,
    readonly key: IDBValidKey,
    readonly expected: number,
    readonly actual: number | null,
  ) {
    super(`${store}/${String(key)} is at version ${actual ?? 'none'}, expected ${expected}`);
    this.name = 'VersionConflictError';
  }
}

export function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function openDatabase(schema: DbSchema, factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = factory.open(schema.name, schema.version);
    open.onupgradeneeded = () => {
      const db = open.result;
      const tx = open.transaction!;
      for (const store of schema.stores) {
        const os = db.objectStoreNames.contains(store.name)
          ? tx.objectStore(store.name)
          : db.createObjectStore(store.name, { keyPath: store.keyPath });
        for (const index of store.indexes ?? []) {
          if (!os.indexNames.contains(index.name)) os.createIndex(index.name, index.keyPath, { unique: index.unique });
        }
      }
    };
    open.onsuccess = () => {
      const db = open.result;
      // Another tab upgraded the schema: close so its upgrade can proceed.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new Error('Database upgrade blocked by another open tab'));
  });
}

/** Store access inside one transaction. */
export class Tx {
  constructor(readonly raw: IDBTransaction) {}

  get<T>(store: string, key: IDBValidKey): Promise<T | undefined> {
    return request(this.raw.objectStore(store).get(key)) as Promise<T | undefined>;
  }

  getAll<T>(store: string, query?: IDBKeyRange | IDBValidKey): Promise<T[]> {
    return request(this.raw.objectStore(store).getAll(query)) as Promise<T[]>;
  }

  getAllByIndex<T>(store: string, index: string, query?: IDBKeyRange | IDBValidKey): Promise<T[]> {
    return request(this.raw.objectStore(store).index(index).getAll(query)) as Promise<T[]>;
  }

  async put<T>(store: string, value: T): Promise<void> {
    await request(this.raw.objectStore(store).put(value));
  }

  async clear(store: string): Promise<void> {
    await request(this.raw.objectStore(store).clear());
  }

  async delete(store: string, key: IDBValidKey): Promise<void> {
    await request(this.raw.objectStore(store).delete(key));
  }

  /**
   * Optimistic concurrency: writes `value` only if the stored record is still
   * at `expectedVersion` (0 means "must not exist yet"). The written record's
   * version must be expectedVersion + 1.
   */
  async putIfVersion<T extends Versioned>(
    store: string,
    key: IDBValidKey,
    value: T,
    expectedVersion: number,
  ): Promise<void> {
    const current = await this.get<Versioned>(store, key);
    const actual = current ? current.version : 0;
    if (actual !== expectedVersion)
      throw new VersionConflictError(store, key, expectedVersion, current ? actual : null);
    if (value.version !== expectedVersion + 1) {
      throw new Error(`New version must be ${expectedVersion + 1}, got ${value.version}`);
    }
    await this.put(store, value);
  }
}

/**
 * Runs `work` inside one transaction. If `work` throws, the transaction is
 * aborted and nothing it wrote is kept. Resolves after the commit.
 *
 * Rule: `work` may await only Tx calls (and synchronous code such as the WASM
 * core). IndexedDB commits a transaction as soon as it has no pending request,
 * so awaiting anything else (PBKDF2 hashing, fetch, timers) ends it early and
 * the next Tx call fails. Do slow async work before opening the transaction.
 */
export function transact<T>(
  db: IDBDatabase,
  stores: string | string[],
  mode: IDBTransactionMode,
  work: (tx: Tx) => Promise<T>,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const raw = db.transaction(stores, mode);
    let result: T;
    let failure: unknown;
    raw.oncomplete = () => (failure === undefined ? resolve(result) : reject(failure));
    raw.onabort = () => reject(failure ?? raw.error ?? new Error('Transaction aborted'));
    raw.onerror = (event) => event.preventDefault();
    work(new Tx(raw)).then(
      (value) => {
        result = value;
      },
      (error: unknown) => {
        failure = error;
        try {
          raw.abort();
        } catch {
          /* already finished */
        }
      },
    );
  });
}
