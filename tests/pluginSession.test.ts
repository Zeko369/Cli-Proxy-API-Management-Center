import { expect, test } from 'bun:test';
import {
  acceptsPluginSessionRequest,
  pluginSessionResourceURL,
  PLUGIN_SESSION_REQUEST,
} from '../src/features/plugins/pluginSession';

test('accepts only the registered backend iframe, origin and plugin identity', () => {
  const frame = {} as Window;
  const resource = 'https://proxy.test/base/v0/resource/plugins/reset-manager/status';
  const event = {
    source: frame,
    origin: 'https://proxy.test',
    data: { type: PLUGIN_SESSION_REQUEST, pluginId: 'reset-manager' },
  };
  const accept = (value = event, url = resource, base = 'https://proxy.test/base') =>
    acceptsPluginSessionRequest(value, frame, url, base, 'reset-manager');
  expect(accept()).toBe(true);
  expect(accept({ ...event, source: {} as Window })).toBe(false);
  expect(accept({ ...event, origin: 'https://evil.test' })).toBe(false);
  expect(accept({ ...event, data: { ...event.data, pluginId: 'other' } })).toBe(false);
  expect(accept(event, 'https://evil.test/page')).toBe(false);
  expect(accept(event, 'data:text/html,fixture')).toBe(false);
  expect(accept(event, resource, 'https://new-server.test')).toBe(false);
});

test('resource URLs carry the parent origin and existing query, never credentials', () => {
  const url = new URL(
    pluginSessionResourceURL(
      'https://proxy.test/v0/resource/plugins/reset-manager/status?existing=1',
      'https://panel.test'
    )
  );
  expect(url.searchParams.get('existing')).toBe('1');
  expect(url.searchParams.get('parent_origin')).toBe('https://panel.test');
  expect([...url.searchParams.keys()]).toEqual(['existing', 'parent_origin']);
});
