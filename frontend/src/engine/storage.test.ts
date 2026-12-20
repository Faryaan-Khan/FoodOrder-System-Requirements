import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, transact, VersionConflictError, type DbSchema } from './storage';

const schema: DbSchema = {
  name: 'test',
  version: 1,
  stores: [{ name: 'orders', keyPath: 'id', indexes: [{ name: 'by_status', keyPath: 'status' }] }],
};

type Row = { id: string; status: string; version: number };

let db: IDBDatabase;
beforeEach(async () => {
  db = await openDatabase(schema, new IDBFactory());
});

describe('CT-ENG-01 storage', () => {
  it('writes and reads inside one transaction', async () => {
    await transact(db, 'orders', 'readwrite', (tx) => tx.put('orders', { id: 'a', status: 'placed', version: 1 }));
    const row = await transact(db, 'orders', 'readonly', (tx) => tx.get<Row>('orders', 'a'));
    expect(row).toEqual({ id: 'a', status: 'placed', version: 1 });
  });

  it('queries by index', async () => {
    await transact(db, 'orders', 'readwrite', async (tx) => {
      await tx.put('orders', { id: 'a', status: 'placed', version: 1 });
      await tx.put('orders', { id: 'b', status: 'ready', version: 1 });
    });
    const ready = await transact(db, 'orders', 'readonly', (tx) =>
      tx.getAllByIndex<Row>('orders', 'by_status', 'ready'),
    );
    expect(ready.map((r) => r.id)).toEqual(['b']);
  });

  it('keeps nothing when the work throws', async () => {
    await expect(
      transact(db, 'orders', 'readwrite', async (tx) => {
        await tx.put('orders', { id: 'a', status: 'placed', version: 1 });
        throw new Error('decision failed');
      }),
    ).rejects.toThrow('decision failed');
    const rows = await transact(db, 'orders', 'readonly', (tx) => tx.getAll('orders'));
    expect(rows).toEqual([]);
  });

  it('accepts a write at the expected version', async () => {
    await transact(db, 'orders', 'readwrite', (tx) =>
      tx.putIfVersion('orders', 'a', { id: 'a', status: 'placed', version: 1 }, 0),
    );
    await transact(db, 'orders', 'readwrite', (tx) =>
      tx.putIfVersion('orders', 'a', { id: 'a', status: 'accepted', version: 2 }, 1),
    );
    const row = await transact(db, 'orders', 'readonly', (tx) => tx.get<Row>('orders', 'a'));
    expect(row?.status).toBe('accepted');
  });

  it('refuses a stale write so the losing tab can refresh', async () => {
    await transact(db, 'orders', 'readwrite', (tx) =>
      tx.putIfVersion('orders', 'a', { id: 'a', status: 'placed', version: 1 }, 0),
    );
    const error = await transact(db, 'orders', 'readwrite', (tx) =>
      tx.putIfVersion('orders', 'a', { id: 'a', status: 'cancelled', version: 1 }, 0),
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(VersionConflictError);
    expect(error).toMatchObject({ code: 'version_conflict', expected: 0, actual: 1 });
  });

  it('refuses a write that skips a version', async () => {
    await expect(
      transact(db, 'orders', 'readwrite', (tx) =>
        tx.putIfVersion('orders', 'a', { id: 'a', status: 'x', version: 3 }, 0),
      ),
    ).rejects.toThrow('must be 1');
  });
});
