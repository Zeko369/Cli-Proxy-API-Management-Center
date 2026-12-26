import { expect, test } from 'bun:test';
import { parse } from 'yaml';
import { runVisualConfig } from './helpers/visualConfig';
import { billingKeyScope } from '../src/services/api/billingKeyLabels';
import { buildConfigPatch } from '../src/services/api/configPatch';

test('route edits preserve other accounts and settings, including a blocked key', () => {
  const scope = billingKeyScope('fixture');
  const ref = 'sha256:' + '1'.repeat(64);
  const raw = `routing:\n  strategy: round-robin\n  key-credentials:\n    allow:\n      ${scope}: [${ref}]\n`;
  expect(runVisualConfig(raw).visualValues.keyCredentials).toEqual({ [scope]: [ref] });
  const next = runVisualConfig(raw, [{ keyCredentials: { [scope]: [] } }]).applyVisualChangesToYaml(
    raw
  );
  expect(parse(next).routing).toEqual({
    strategy: 'round-robin',
    'key-credentials': { allow: { [scope]: [] } },
  });
  expect(JSON.stringify(buildConfigPatch(raw, next))).toContain(scope);
  expect(runVisualConfig('routing: {}\n').visualValues.keyCredentials).toBeNull();
});
