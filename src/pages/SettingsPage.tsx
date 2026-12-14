import React, { useCallback, useEffect, useState } from 'react';
import { DatabaseBackup, FileSpreadsheet, FolderOpen, RotateCcw } from 'lucide-react';
import type {
  AppearanceMode,
  AppSettings,
  BackupInfo,
  ThemeName
} from '../shared/types';
import { Button, Card, ConfirmDialog, Input, Select } from '../components/ui';
import { BenchLogo, PerduraLogo } from '../components/BrandLogos';
import { formatDateTime } from '../utils/format';

const THEME_OPTIONS: Array<{ id: ThemeName; label: string; swatch: string }> = [
  { id: 'blue', label: 'Bench Blue (#315CE8)', swatch: '#315CE8' },
  { id: 'red', label: 'Red (Oxblood & Crimson)', swatch: '#9f1239' },
  { id: 'green', label: 'Green (Forest & Emerald)', swatch: '#047857' },
  { id: 'monochrome', label: 'Monochrome (Graphite & Ivory)', swatch: '#18181b' }
];

export function SettingsPage({
  settings,
  onSettingsUpdated,
  onNotifySuccess,
  onNotifyError
}: {
  settings: AppSettings;
  onSettingsUpdated: (next: AppSettings) => void;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}) {
  const [shopName, setShopName] = useState(settings.shopName);
  const [shopPhone, setShopPhone] = useState(settings.shopPhone);
  const [shopAddress, setShopAddress] = useState(settings.shopAddress);
  const [currencyDisplay, setCurrencyDisplay] = useState(settings.currencyDisplay);

  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [restoreTarget, setRestoreTarget] = useState<BackupInfo | null>(null);
  const [backingUp, setBackingUp] = useState(false);

  const loadBackups = useCallback(async () => {
    try {
      setBackups(await window.posApi.listBackups());
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to list backups.');
    }
  }, [onNotifyError]);

  useEffect(() => {
    setShopName(settings.shopName);
    setShopPhone(settings.shopPhone);
    setShopAddress(settings.shopAddress);
    setCurrencyDisplay(settings.currencyDisplay);
  }, [settings]);

  useEffect(() => {
    void loadBackups();
  }, [loadBackups]);

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const updated = await window.posApi.updateSettings({
        shopName,
        shopPhone,
        shopAddress,
        currencyDisplay
      });
      onSettingsUpdated(updated);
      onNotifySuccess('Shop settings saved.');
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const handleThemeChange = async (theme: ThemeName) => {
    try {
      const updated = await window.posApi.updateSettings({ theme });
      onSettingsUpdated(updated);
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to update theme.');
    }
  };

  const handleAppearanceChange = async (appearance: AppearanceMode) => {
    try {
      const updated = await window.posApi.updateSettings({ appearance });
      onSettingsUpdated(updated);
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to update appearance.');
    }
  };

  const handleReducedMotionToggle = async (reducedMotion: boolean) => {
    try {
      const updated = await window.posApi.updateSettings({ reducedMotion });
      onSettingsUpdated(updated);
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to update motion preference.');
    }
  };

  const handleChooseBackupDir = async () => {
    try {
      const updated = await window.posApi.chooseBackupDir();
      if (updated) {
        onSettingsUpdated(updated);
        onNotifySuccess('Backup folder updated.');
        await loadBackups();
      }
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Failed to update backup folder.');
    }
  };

  const handleBackupNow = async () => {
    setBackingUp(true);
    try {
      await window.posApi.createBackupNow();
      const updated = await window.posApi.getSettings();
      onSettingsUpdated(updated);
      await loadBackups();
      onNotifySuccess('Backup created successfully.');
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Backup failed.');
    } finally {
      setBackingUp(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    try {
      await window.posApi.restoreBackup(restoreTarget.filePath);
      setRestoreTarget(null);
      const updated = await window.posApi.getSettings();
      onSettingsUpdated(updated);
      onNotifySuccess('Backup restored successfully.');
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Restore failed.');
    }
  };

  const handlePickAndRestore = async () => {
    try {
      const res = await window.posApi.pickAndRestoreBackup();
      if (res) {
        const updated = await window.posApi.getSettings();
        onSettingsUpdated(updated);
        onNotifySuccess('Selected backup restored successfully.');
      }
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Restore failed.');
    }
  };

  const handleExportAll = async () => {
    try {
      const res = await window.posApi.exportAllExcel();
      if (res) onNotifySuccess('Complete 13-sheet Excel workbook exported.');
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Shop Info */}
      <Card className="p-5">
        <h2 className="mb-3.5 text-sm font-semibold">Shop Information</h2>
        <form onSubmit={handleSaveShop} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Shop Name *"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              required
            />
            <Input
              label="Shop Phone Number"
              value={shopPhone}
              onChange={(e) => setShopPhone(e.target.value)}
              placeholder="e.g. 0300-1234567"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                label="Shop Address (Optional)"
                value={shopAddress}
                onChange={(e) => setShopAddress(e.target.value)}
                placeholder="Shop #, Plaza, City"
              />
            </div>
            <Input
              label="Currency Prefix"
              value={currencyDisplay}
              onChange={(e) => setCurrencyDisplay(e.target.value)}
              placeholder="Rs."
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit">Save Shop Info</Button>
          </div>
        </form>
      </Card>

      {/* Theme, Appearance & Motion */}
      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold">Theme, Appearance & Motion</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Color Theme
            </div>
            <div className="grid grid-cols-2 gap-2">
              {THEME_OPTIONS.map((t) => {
                const active = settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleThemeChange(t.id)}
                    style={{
                      borderColor: active ? 'var(--accent)' : 'var(--border-strong)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)'
                    }}
                    className="kl-interactive flex items-center gap-2 rounded-md border px-3 py-2 text-left text-xs font-medium"
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <Select
              label="Appearance Mode"
              value={settings.appearance}
              onChange={(e) => handleAppearanceChange(e.target.value as AppearanceMode)}
            >
              <option value="light">Light Mode</option>
              <option value="dark">Dark Mode</option>
            </Select>

            <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={settings.reducedMotion}
                onChange={(e) => handleReducedMotionToggle(e.target.checked)}
              />
              Reduce decorative motion & animations
            </label>
          </div>
        </div>
      </Card>

      {/* Backup & Restore */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Backup & Restore</h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              Daily automatic backups (latest 30 kept). Last backup:{' '}
              <strong>{settings.lastBackupAt ? formatDateTime(settings.lastBackupAt) : 'Never'}</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={handleExportAll}>
              <FileSpreadsheet className="h-4 w-4" />
              Export All Business Data
            </Button>
            <Button variant="secondary" onClick={handlePickAndRestore}>
              <RotateCcw className="h-4 w-4" />
              Restore From File...
            </Button>
            <Button onClick={handleBackupNow} disabled={backingUp}>
              <DatabaseBackup className="h-4 w-4" />
              {backingUp ? 'Backing up...' : 'Backup Now'}
            </Button>
          </div>
        </div>

        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Input label="Backup Folder" value={settings.backupDir} readOnly />
          </div>
          <Button variant="secondary" onClick={handleChooseBackupDir}>
            <FolderOpen className="h-4 w-4" />
            Change Folder
          </Button>
        </div>

        {backups.length > 0 && (
          <div style={{ borderColor: 'var(--border-color)' }} className="divide-y rounded-md border">
            {backups.slice(0, 8).map((b) => (
              <div
                key={b.filePath}
                style={{ borderColor: 'var(--border-color)' }}
                className="flex items-center justify-between px-3.5 py-2 text-xs"
              >
                <div>
                  <div className="font-medium">{b.fileName}</div>
                  <div style={{ color: 'var(--text-muted)' }}>
                    {formatDateTime(b.createdAt)} • {(b.sizeBytes / 1024).toFixed(1)} KB
                  </div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setRestoreTarget(b)}>
                  Restore
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* About */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--border-color)' }}>
          <BenchLogo variant={settings.appearance === 'dark' ? 'dark' : 'light'} />
          <PerduraLogo variant={settings.appearance === 'dark' ? 'dark' : 'light'} size="sm" />
        </div>
        <div className="mt-4 space-y-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          <p>
            <strong>BENCH</strong> is offline-first repair shop management software built for
            independent mobile phone repair shops and technicians.
          </p>
          <p style={{ color: 'var(--text-muted)' }}>
            Developed by <strong>PERDURA LABS</strong> — Software engineering, AI integrations,
            automation, and full-stack product development.
          </p>
        </div>
      </Card>

      <ConfirmDialog
        open={restoreTarget !== null}
        title="Restore Database Backup"
        message={`Are you sure you want to restore "${restoreTarget?.fileName}"? Any changes made after this backup was created will be replaced.`}
        confirmLabel="Restore Backup"
        danger
        onConfirm={handleConfirmRestore}
        onCancel={() => setRestoreTarget(null)}
      />
    </div>
  );
}
