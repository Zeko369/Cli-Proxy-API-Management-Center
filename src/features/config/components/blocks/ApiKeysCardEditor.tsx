import { memo, useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { useAuthStore, useNotificationStore } from '@/stores';
import { apiKeyNameFingerprint, readApiKeyNames, saveApiKeyName } from '../../apiKeyNames';
import { copyToClipboard } from '@/utils/clipboard';
import { makeClientId } from '@/types/visualConfig';
import { generateSecureApiKey } from '@/utils/apiKey';
import { maskApiKey } from '@/utils/format';
import { isValidApiKeyCharset } from '@/utils/validation';
import { ApiKeyStrengthMeter } from './ApiKeyStrengthMeter';
import styles from './Blocks.module.scss';
import { billingKeyLabelsClient, billingKeyScope } from '@/services/api/billingKeyLabels';
import { getErrorMessage } from '@/utils/helpers';

interface ApiKeysCardEditorProps {
  value: string;
  disabled?: boolean;
  routes: Record<string, string[]> | null;
  onChange: (nextValue: string, routes: Record<string, string[]> | null) => void;
}

export const ApiKeysCardEditor = memo(function ApiKeysCardEditor(props: ApiKeysCardEditorProps) {
  const apiBase = useAuthStore((state) => state.apiBase);
  return <ScopedApiKeysCardEditor key={apiBase} {...props} apiBase={apiBase} />;
});

function ScopedApiKeysCardEditor({
  value,
  routes,
  disabled,
  onChange,
  apiBase,
}: ApiKeysCardEditorProps & { apiBase: string }) {
  const [names, setNames] = useState(() => readApiKeyNames(apiBase));
  const [nameValue, setNameValue] = useState('');
  const managementKey = useAuthStore((state) => state.managementKey);
  const [billingLabels, setBillingLabels] = useState<Record<string, string> | null>();
  const [labelsLoadError, setLabelsLoadError] = useState('');
  const [accounts, setAccounts] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const nativeRouting = routes != null;
  useEffect(() => {
    if (!managementKey || !nativeRouting) return;
    let active = true;
    void billingKeyLabelsClient(apiBase)
      .credentials()
      .then((labels) => {
        if (active) setAccounts(labels);
      })
      .catch((err: unknown) => {
        if (active) setLabelsLoadError(getErrorMessage(err));
      });
    return () => {
      active = false;
    };
  }, [apiBase, managementKey, nativeRouting]);
  const accountLabel = (id: string) => accounts[id] ?? id.slice(0, 15) + '…';
  const [savingName, setSavingName] = useState(false);
  const { t } = useTranslation();
  const showNotification = useNotificationStore((state) => state.showNotification);
  useEffect(() => {
    if (!managementKey) return;
    let active = true;
    void billingKeyLabelsClient(apiBase)
      .list()
      .then((labels) => {
        if (active) setBillingLabels(labels);
      })
      .catch((error: unknown) => {
        if (active) setLabelsLoadError(getErrorMessage(error));
      });
    return () => {
      active = false;
    };
  }, [apiBase, managementKey]);
  const apiKeys = useMemo(
    () =>
      value
        .split('\n')
        .map((key) => key.trim())
        .filter(Boolean),
    [value]
  );
  const nameFingerprints = useMemo(
    () => apiKeys.map((key) => apiKeyNameFingerprint(apiBase, key)),
    [apiBase, apiKeys]
  );
  const [apiKeyIds, setApiKeyIds] = useState(() => apiKeys.map(() => makeClientId()));
  const renderApiKeyIds = useMemo(() => {
    if (apiKeyIds.length === apiKeys.length) return apiKeyIds;
    if (apiKeyIds.length > apiKeys.length) return apiKeyIds.slice(0, apiKeys.length);
    return [
      ...apiKeyIds,
      ...Array.from({ length: apiKeys.length - apiKeyIds.length }, () => makeClientId()),
    ];
  }, [apiKeyIds, apiKeys.length]);

  const apiKeyInputId = useId();
  const apiKeyHintId = `${apiKeyInputId}-hint`;
  const apiKeyErrorId = `${apiKeyInputId}-error`;
  const [modalOpen, setModalOpen] = useState(false);
  const [editingApiKeyId, setEditingApiKeyId] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [formError, setFormError] = useState('');

  const openAddModal = () => {
    setSelected([]);
    setNameValue('');
    setEditingApiKeyId(null);
    setInputValue('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (apiKeyId: string) => {
    const editingIndex = renderApiKeyIds.findIndex((id) => id === apiKeyId);
    const latestNames = readApiKeyNames(apiBase);
    setNames(latestNames);
    setNameValue(
      billingLabels != null
        ? (billingLabels[billingKeyScope(apiKeys[editingIndex])] ?? '')
        : (latestNames[nameFingerprints[editingIndex]] ?? '')
    );
    setSelected(routes?.[billingKeyScope(apiKeys[editingIndex])] ?? []);
    setEditingApiKeyId(apiKeyId);
    setInputValue(apiKeys[editingIndex] ?? '');
    setFormError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setInputValue('');
    setEditingApiKeyId(null);
    setFormError('');
  };

  const updateApiKeys = (nextKeys: string[], oldKey?: string, nextKey?: string) => {
    const next = routes ? { ...routes } : null;
    if (next && oldKey && !nextKeys.includes(oldKey)) delete next[billingKeyScope(oldKey)];
    if (next && nextKey) next[billingKeyScope(nextKey)] = selected;
    onChange(nextKeys.join('\n'), next);
  };

  const handleDelete = (apiKeyId: string) => {
    const index = renderApiKeyIds.findIndex((id) => id === apiKeyId);
    if (index < 0) return;
    setApiKeyIds(renderApiKeyIds.filter((id) => id !== apiKeyId));
    updateApiKeys(
      apiKeys.filter((_, i) => i !== index),
      apiKeys[index]
    );
  };

  const handleSave = async () => {
    const trimmed = inputValue.trim();
    if (!trimmed) {
      setFormError(t('config_management.visual.api_keys.error_empty'));
      return;
    }
    if (!isValidApiKeyCharset(trimmed)) {
      setFormError(t('config_management.visual.api_keys.error_invalid'));
      return;
    }

    const editingIndex = editingApiKeyId
      ? renderApiKeyIds.findIndex((id) => id === editingApiKeyId)
      : -1;
    if (nativeRouting && apiKeys.some((key, i) => i !== editingIndex && key === trimmed)) {
      setFormError(t('config_management.visual.api_keys.duplicate'));
      return;
    }
    const nextKeys =
      editingApiKeyId === null
        ? [...apiKeys, trimmed]
        : apiKeys.map((key, idx) => (idx === editingIndex ? trimmed : key));
    setSavingName(true);
    try {
      if (billingLabels != null) {
        await billingKeyLabelsClient(apiBase).save(trimmed, nameValue);
        setBillingLabels((labels) => ({ ...labels, [billingKeyScope(trimmed)]: nameValue.trim() }));
      } else if (!saveApiKeyName(apiBase, trimmed, nameValue)) {
        throw new Error('Unable to save key name');
      }
    } catch {
      setFormError(
        t(
          billingLabels != null
            ? 'config_management.visual.api_keys.name_save_error_shared'
            : 'config_management.visual.api_keys.name_save_error'
        )
      );
      return;
    } finally {
      setSavingName(false);
    }
    setNames(readApiKeyNames(apiBase));
    // Retain old fingerprints: configuration edits can still be discarded or fail to save.
    if (editingApiKeyId === null) {
      setApiKeyIds([...renderApiKeyIds, makeClientId()]);
    }
    if (nativeRouting || nextKeys.join('\n') !== apiKeys.join('\n'))
      updateApiKeys(nextKeys, apiKeys[editingIndex], trimmed);
    closeModal();
  };

  const handleCopy = async (apiKey: string) => {
    const copied = await copyToClipboard(apiKey);
    showNotification(
      t(copied ? 'notification.link_copied' : 'notification.copy_failed'),
      copied ? 'success' : 'error'
    );
  };

  const handleGenerate = () => {
    setInputValue(generateSecureApiKey());
    setFormError('');
  };

  return (
    <div className={styles.apiKeys}>
      {labelsLoadError && (
        <div className="error-box" role="alert">
          {labelsLoadError}
        </div>
      )}
      <div className={styles.apiKeysHeader}>
        <span className={styles.apiKeysTitle}>{t('config_management.visual.api_keys.label')}</span>
        <Button size="sm" onClick={openAddModal} disabled={disabled}>
          {t('config_management.visual.api_keys.add')}
        </Button>
      </div>

      {apiKeys.length === 0 ? (
        <div className={styles.emptyState}>{t('config_management.visual.api_keys.empty')}</div>
      ) : (
        <ol className={styles.apiKeyList}>
          {apiKeys.map((key, index) => (
            <li key={renderApiKeyIds[index] ?? `${key}-${index}`} className={styles.apiKeyRow}>
              <span className={styles.apiKeyIndex}>#{index + 1}</span>
              <span className={styles.keyDetails}>
                <span className={styles.apiKeyMeta}>
                  <span className={styles.apiKeyName}>
                    {(billingLabels != null
                      ? billingLabels[billingKeyScope(key)] || undefined
                      : names[nameFingerprints[index]]) ??
                      t('config_management.visual.api_keys.input_label')}
                  </span>
                  <span className={styles.apiKeyValue}>{maskApiKey(String(key || ''))}</span>
                </span>
                {routes && (
                  <span className={styles.routeSummary}>
                    {routes[billingKeyScope(key)]?.map(accountLabel).join(' · ') ||
                      t('config_management.visual.api_keys.blocked')}
                  </span>
                )}
              </span>
              <span className={styles.apiKeyActions}>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleCopy(key)}
                  disabled={disabled}
                >
                  {t('common.copy')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openEditModal(renderApiKeyIds[index] ?? '')}
                  disabled={disabled || billingLabels === undefined}
                >
                  {t('config_management.visual.common.edit')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className={styles.apiKeyDelete}
                  onClick={() => handleDelete(renderApiKeyIds[index] ?? '')}
                  disabled={disabled}
                >
                  {t('config_management.visual.common.delete')}
                </Button>
              </span>
            </li>
          ))}
        </ol>
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={
          editingApiKeyId !== null
            ? t('config_management.visual.api_keys.edit_title')
            : t('config_management.visual.api_keys.add_title')
        }
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={disabled || savingName}>
              {t('config_management.visual.common.cancel')}
            </Button>
            <Button
              onClick={handleSave}
              disabled={disabled || savingName || billingLabels === undefined}
            >
              {editingApiKeyId !== null
                ? t('config_management.visual.common.update')
                : t('config_management.visual.common.add')}
            </Button>
          </>
        }
      >
        {/* 两条说明都收进标签后的 InfoTip，并以视觉隐藏副本留给 aria-describedby。 */}
        <Input
          label={t('config_management.visual.api_keys.name_label')}
          hint={t(
            billingLabels != null
              ? 'config_management.visual.api_keys.name_hint_shared'
              : 'config_management.visual.api_keys.name_hint'
          )}
          value={nameValue}
          onChange={(event) => setNameValue(event.target.value)}
          placeholder={t('config_management.visual.api_keys.name_placeholder')}
          disabled={disabled}
        />
        <div className="form-group">
          <FieldLabel
            htmlFor={apiKeyInputId}
            label={t('config_management.visual.api_keys.input_label')}
            hint={t('config_management.visual.api_keys.input_hint')}
            hintId={apiKeyHintId}
          />
          <div className={styles.apiKeyModalInputRow}>
            <input
              id={apiKeyInputId}
              className="input"
              placeholder={t('config_management.visual.api_keys.input_placeholder')}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              disabled={disabled}
              aria-describedby={formError ? `${apiKeyErrorId} ${apiKeyHintId}` : apiKeyHintId}
              aria-invalid={Boolean(formError)}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleGenerate}
              disabled={disabled}
            >
              {t('config_management.visual.api_keys.generate')}
            </Button>
          </div>
          <ApiKeyStrengthMeter value={inputValue} />
          {nativeRouting && (
            <fieldset className={styles.accountRoutes} disabled={disabled || savingName}>
              <legend>{t('config_management.visual.api_keys.accounts')}</legend>
              {Array.from(new Set([...Object.keys(accounts), ...selected])).map((id) => (
                <label key={id}>
                  <input
                    type="checkbox"
                    checked={selected.includes(id)}
                    onChange={(event) =>
                      setSelected(
                        event.target.checked ? [...selected, id] : selected.filter((x) => x !== id)
                      )
                    }
                  />
                  {accountLabel(id)}
                </label>
              ))}
              <small>{t('config_management.visual.api_keys.routing_hint')}</small>
            </fieldset>
          )}
          {formError && (
            <div id={apiKeyErrorId} className="error-box">
              {formError}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
