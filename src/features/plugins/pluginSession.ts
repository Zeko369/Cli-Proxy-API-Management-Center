import { isRecord } from '@/utils/helpers';

export const PLUGIN_SESSION_REQUEST = 'cliproxy-plugin-session-request';
export const PLUGIN_SESSION_RESPONSE = 'cliproxy-plugin-session';

export function pluginSessionResourceURL(resourceURL: string, parentOrigin: string): string {
  if (!resourceURL) return '';
  const url = new URL(resourceURL, parentOrigin);
  if (!['http:', 'https:'].includes(url.protocol)) return resourceURL;
  url.searchParams.set('parent_origin', parentOrigin);
  return url.href;
}

export function acceptsPluginSessionRequest(
  event: Pick<MessageEvent, 'source' | 'origin' | 'data'>,
  frame: Window | null,
  resourceURL: string,
  apiBase: string,
  pluginID: string
): boolean {
  if (!frame || event.source !== frame || !isRecord(event.data)) return false;
  if (event.data.type !== PLUGIN_SESSION_REQUEST || event.data.pluginId !== pluginID) return false;
  try {
    const resource = new URL(resourceURL);
    const backend = new URL(apiBase);
    return (
      ['http:', 'https:'].includes(resource.protocol) &&
      resource.origin === backend.origin &&
      event.origin === resource.origin
    );
  } catch {
    return false;
  }
}
