import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { apiClient } from './client';
import { isRecord } from '@/utils/helpers';

// The plugin uses the host caller-scope digest, never the masked display value.
export const billingKeyScope = (key: string): string =>
  bytesToHex(sha256(new TextEncoder().encode(`cli-proxy-api:caller-scope:v1\0${key}`)));

export function billingKeyLabelsClient(apiBase: string) {
  const client = apiClient.captureConnection();
  const base = `${apiBase.replace(/\/+$/, '')}/v0/management/plugins/cpa-key-billing`;
  return {
    async list(): Promise<Record<string, string> | null> {
      try {
        const response = await client.get<unknown>(`${base}/keys`);
        if (!isRecord(response) || !Array.isArray(response.keys)) {
          throw new Error('Invalid key-label response');
        }
        return Object.fromEntries(
          response.keys
            .filter((key) => isRecord(key) && typeof key.scope === 'string')
            .map((key) => [key.scope, typeof key.label === 'string' ? key.label : ''])
        );
      } catch (error) {
        if (isRecord(error) && error.status === 404) return null;
        throw error;
      }
    },
    async save(key: string, label: string): Promise<void> {
      await client.post(`${base}/keys/label`, { scope: billingKeyScope(key), label: label.trim() });
    },
  };
}
