import { afterEach, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { apiClient } from '../src/services/api/client';
import { billingKeyLabelsClient, billingKeyScope } from '../src/services/api/billingKeyLabels';

const servers: ReturnType<typeof Bun.serve>[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.stop(true);
  apiClient.setConfig({ apiBase: '', managementKey: '' });
});

test('matches host scopes by full key and reads/writes the shared plugin label', async () => {
  const key = 'fixture-client-key';
  const scope = createHash('sha256')
    .update('cli-proxy-api:caller-scope:v1\0' + key)
    .digest('hex');
  expect(billingKeyScope(key)).toBe(scope);
  let label = 'Dev VM';
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      expect(request.headers.get('Authorization')).toBe('Bearer management-fixture');
      const path = new URL(request.url).pathname;
      if (request.method === 'GET') {
        expect(path).toBe('/gateway/v0/management/plugins/cpa-key-billing/keys');
        return Response.json({ keys: [{ scope, label }] });
      }
      expect(path).toBe('/gateway/v0/management/plugins/cpa-key-billing/keys/label');
      const body = await request.json();
      expect(body.scope).toBe(scope);
      label = body.label;
      return Response.json({});
    },
  });
  servers.push(server);
  const base = server.url.origin + '/gateway';
  apiClient.setConfig({ apiBase: base, managementKey: 'management-fixture' });
  const labels = billingKeyLabelsClient(base);
  expect(await labels.list()).toEqual({ [scope]: 'Dev VM' });
  await labels.save(key, ' New name ');
  expect(await labels.list()).toEqual({ [scope]: 'New name' });
});

test('only a missing plugin enables local-name fallback', async () => {
  let status = 404;
  const server = Bun.serve({
    port: 0,
    fetch: () => Response.json({ error: 'fixture' }, { status }),
  });
  servers.push(server);
  const base = server.url.origin;
  apiClient.setConfig({ apiBase: base, managementKey: 'fixture' });
  const labels = billingKeyLabelsClient(base);
  expect(await labels.list()).toBeNull();
  status = 503;
  await expect(labels.list()).rejects.toThrow();
});
