import { afterEach, describe, expect, it } from 'vitest';
import { createRpcClient, exposeRpc, RemoteError } from './rpc';

type Api = {
  add(a: number, b: number): Promise<number>;
  fail(): Promise<never>;
  echo<T>(value: T): Promise<T>;
};

const channels: MessageChannel[] = [];
afterEach(() => {
  for (const c of channels.splice(0)) {
    c.port1.close();
    c.port2.close();
  }
});

function connect(impl: Record<string, (...a: never[]) => Promise<unknown>>) {
  const channel = new MessageChannel();
  channels.push(channel);
  exposeRpc(impl, channel.port1);
  return createRpcClient<Api>(channel.port2);
}

describe('rpc', () => {
  it('forwards calls and returns results', async () => {
    const client = connect({ add: async (a: number, b: number) => a + b });
    await expect(client.add(2, 3)).resolves.toBe(5);
  });

  it('keeps concurrent calls apart', async () => {
    const client = connect({
      echo: (value: unknown) => new Promise((r) => setTimeout(() => r(value), Math.random() * 10)),
    });
    const results = await Promise.all([1, 2, 3, 4, 5].map((n) => client.echo(n)));
    expect(results).toEqual([1, 2, 3, 4, 5]);
  });

  it('rejects with the remote error name, message and code', async () => {
    const client = connect({
      fail: async () => {
        throw Object.assign(new Error('nope'), { code: 'forbidden', data: { field: 'x' } });
      },
    });
    const error = await client.fail().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RemoteError);
    expect(error).toMatchObject({ message: 'nope', code: 'forbidden', data: { field: 'x' } });
  });

  it('refuses methods the server does not expose', async () => {
    const client = connect({});
    await expect(client.add(1, 1)).rejects.toMatchObject({ code: 'unknown_method' });
  });

  it('does not expose inherited properties as methods', async () => {
    const client = connect({}) as unknown as { toString(): Promise<string> };
    await expect(client.toString()).rejects.toMatchObject({ code: 'unknown_method' });
  });

  it('is not a thenable, so it can be returned from async functions', async () => {
    const client = connect({ add: async (a: number, b: number) => a + b });
    const returned = await (async () => client)();
    await expect(returned.add(1, 1)).resolves.toBe(2);
  });

  it('rejects pending calls on dispose', async () => {
    const client = connect({ echo: () => new Promise(() => {}) });
    const pending = client.echo(1);
    client.dispose();
    await expect(pending).rejects.toThrow('disposed');
  });
});
