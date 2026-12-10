import React, { useState, useEffect } from 'react';
import {
  Box, Paper, Typography, Button, Select, MenuItem, Switch, Chip, Alert,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  FormControlLabel, CircularProgress, Tooltip, IconButton, Divider
} from '@mui/material';
import { Keyboard, RotateCcw, Save, Trash2, CheckCircle, AlertTriangle, Plus } from 'lucide-react';
import {
  DEFAULT_KEYBINDINGS,
  KEYBINDING_PRESETS,
  QUICK_PAY_ACTION_IDS,
  captureKeyFromEvent,
  formatBindingDisplay,
  validateKeybindings,
  fetchKeybindingsFromServer,
  saveKeybindingsToServer,
  getDeviceOverrideKeybindings,
  saveDeviceOverrideKeybindings,
  matchSingleKeyEvent
} from '../utils/keybindings';

export default function KeyboardShortcutsSettings({ user, notify }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bindings, setBindings] = useState([]);
  const [presetName, setPresetName] = useState('classic');
  const [separateNumpadEnter, setSeparateNumpadEnter] = useState(false);
  const [recordingTarget, setRecordingTarget] = useState(null); // { action_id, step: 1 | 2 }
  const [testDetected, setTestDetected] = useState(null);
  const [deviceOverrideEnabled, setDeviceOverrideEnabled] = useState(false);

  const canManage = (() => {
    if (!user) return false;
    const role = String(user.role || '').toLowerCase();
    if (['admin', 'owner', 'manager', 'super_admin', 'superadmin'].includes(role)) return true;
    const perms = user.permissions;
    if (Array.isArray(perms) && perms.includes('manage_keybindings')) return true;
    if (perms && typeof perms === 'object' && perms.manage_keybindings) return true;
    return false;
  })();

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    fetchKeybindingsFromServer()
      .then(data => {
        if (!mounted) return;
        setBindings(data.bindings || DEFAULT_KEYBINDINGS);
        setPresetName(data.preset_name || 'classic');
        setSeparateNumpadEnter(Boolean(data.separate_numpad_enter));
        const devOv = getDeviceOverrideKeybindings();
        if (devOv?.enabled) {
          setDeviceOverrideEnabled(true);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, []);

  // Auto-refresh if shortcuts are updated from another device (Web, Windows, Mobile)
  useEffect(() => {
    const onRemoteChange = () => {
      fetchKeybindingsFromServer().then(data => {
        if (data?.bindings) {
          setBindings(data.bindings);
          setPresetName(data.preset_name || 'classic');
          setSeparateNumpadEnter(Boolean(data.separate_numpad_enter));
        }
      }).catch(() => {});
    };
    window.addEventListener('ariso_remote_keybindings_changed', onRemoteChange);
    return () => window.removeEventListener('ariso_remote_keybindings_changed', onRemoteChange);
  }, []);

  // Global listener when recording a key OR testing shortcuts
  useEffect(() => {
    const handleKey = (event) => {
      const captured = captureKeyFromEvent(event, separateNumpadEnter);
      if (!captured) return;

      if (recordingTarget) {
        event.preventDefault();
        event.stopPropagation();
        const { action_id, step } = recordingTarget;
        setBindings(prev => prev.map(b => {
          if (b.action_id !== action_id) return b;
          if (step === 2) {
            return { ...b, sequence: captured };
          }
          return {
            ...b,
            key_code: captured.key_code,
            key_label: captured.key_label,
            modifiers: captured.modifiers,
            sequence: null
          };
        }));
        setPresetName('custom');
        setRecordingTarget(null);
        return;
      }

      // Live Test Shortcuts detection
      const matched = bindings.find(b =>
        b.enabled && b.key_code && !b.sequence &&
        matchSingleKeyEvent(event, b.key_code, b.modifiers, separateNumpadEnter)
      );
      setTestDetected({
        key: captured.key_label,
        code: captured.key_code,
        action: matched ? `${matched.label} (${matched.context})` : 'No bound action'
      });
    };

    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [recordingTarget, separateNumpadEnter, bindings]);

  const validation = validateKeybindings(bindings, separateNumpadEnter);

  const handleApplyPreset = (presetId) => {
    const preset = KEYBINDING_PRESETS[presetId];
    if (!preset) return;
    setBindings(preset.bindings.map(b => ({ ...b })));
    setPresetName(presetId);
  };

  const handleUpdateBinding = (actionId, patch) => {
    setBindings(prev => prev.map(b => (b.action_id === actionId ? { ...b, ...patch } : b)));
    setPresetName('custom');
  };

  const handleResetOne = (actionId) => {
    const def = DEFAULT_KEYBINDINGS.find(d => d.action_id === actionId);
    if (!def) return;
    setBindings(prev => prev.map(b => (b.action_id === actionId ? { ...def } : b)));
    setPresetName('custom');
  };

  const handleResetAll = () => {
    setBindings(DEFAULT_KEYBINDINGS.map(b => ({ ...b })));
    setPresetName('classic');
    setSeparateNumpadEnter(false);
  };

  const handleSave = async () => {
    if (!validation.isValid) {
      notify?.error(validation.errors[0], 'Invalid Shortcuts');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveKeybindingsToServer({
        bindings,
        preset_name: presetName,
        separate_numpad_enter: separateNumpadEnter
      });
      setBindings(saved.bindings);
      setPresetName(saved.preset_name);
      if (deviceOverrideEnabled) {
        saveDeviceOverrideKeybindings({
          enabled: true,
          bindings: saved.bindings,
          preset_name: saved.preset_name,
          separate_numpad_enter: separateNumpadEnter
        });
      }
      notify?.success('POS keyboard shortcuts saved and synced.', 'Shortcuts Saved');
    } catch (err) {
      notify?.error(err.message || 'Failed to save shortcuts.', 'Save Error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 8, gap: 2 }}>
        <CircularProgress size={24} />
        <Typography color="text.secondary">Loading keyboard shortcuts...</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 900, display: 'flex', alignItems: 'center', gap: 1 }}>
            <Keyboard size={24} /> Keyboard Shortcuts
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Configure POS keys, quick-pay shortcuts, and receipt print bindings across Web, Windows, and Mobile.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            color="inherit"
            onClick={handleResetAll}
            disabled={!canManage || saving}
            startIcon={<RotateCcw size={16} />}
            sx={{ fontWeight: 700 }}
          >
            Reset All
          </Button>
          <Button
            variant="contained"
            color="primary"
            onClick={handleSave}
            disabled={!canManage || saving || !validation.isValid}
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <Save size={16} />}
            sx={{ fontWeight: 800 }}
          >
            {saving ? 'Saving...' : 'Save Shortcuts'}
          </Button>
        </Box>
      </Box>

      {!canManage && (
        <Alert severity="info">
          You have view-only access. Only roles with <strong>Manage Keyboard Shortcuts</strong> permission (Admin / Manager) can edit store-wide shortcuts.
        </Alert>
      )}

      {/* Presets & Options */}
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 3, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>Preset:</Typography>
          <Button
            size="small"
            variant={presetName === 'classic' ? 'contained' : 'outlined'}
            onClick={() => handleApplyPreset('classic')}
            disabled={!canManage}
          >
            Classic (F-keys)
          </Button>
          <Button
            size="small"
            variant={presetName === 'fast_billing' ? 'contained' : 'outlined'}
            onClick={() => handleApplyPreset('fast_billing')}
            disabled={!canManage}
          >
            Fast billing
          </Button>
          {presetName === 'custom' && <Chip size="small" label="Custom" color="warning" sx={{ fontWeight: 700 }} />}
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={separateNumpadEnter}
                onChange={(e) => { setSeparateNumpadEnter(e.target.checked); setPresetName('custom'); }}
                disabled={!canManage}
              />
            }
            label={<Typography variant="caption" sx={{ fontWeight: 700 }}>Separate NumpadEnter from Enter</Typography>}
          />
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={deviceOverrideEnabled}
                onChange={(e) => {
                  const on = e.target.checked;
                  setDeviceOverrideEnabled(on);
                  saveDeviceOverrideKeybindings(on ? { enabled: true, bindings, preset_name: presetName, separate_numpad_enter: separateNumpadEnter } : null);
                }}
              />
            }
            label={<Typography variant="caption" sx={{ fontWeight: 700 }}>Device cashier override (this device only)</Typography>}
          />
        </Box>
      </Paper>

      {/* Validation Errors & Warnings */}
      {validation.errors.length > 0 && (
        <Alert severity="error" sx={{ borderRadius: 2 }}>
          {validation.errors.map((err, i) => <div key={i}>• {err}</div>)}
        </Alert>
      )}
      {validation.warnings.length > 0 && (
        <Alert severity="warning" sx={{ borderRadius: 2 }}>
          {validation.warnings.map((w, i) => <div key={i}>• {w}</div>)}
        </Alert>
      )}

      {/* Bindings Table */}
      <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 3 }}>
        <Table size="small">
          <TableHead sx={{ bgcolor: 'action.hover' }}>
            <TableRow>
              <TableCell sx={{ fontWeight: 800 }}>Action</TableCell>
              <TableCell sx={{ fontWeight: 800, minWidth: 220 }}>Key (Click to Record)</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>Where it works</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>Quick-Pay / Print Options</TableCell>
              <TableCell sx={{ fontWeight: 800 }} align="center">Confirm</TableCell>
              <TableCell sx={{ fontWeight: 800 }} align="center">Enabled</TableCell>
              <TableCell sx={{ fontWeight: 800 }} align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {bindings.map((b) => {
              const isRecording1 = recordingTarget?.action_id === b.action_id && recordingTarget?.step === 1;
              const isRecording2 = recordingTarget?.action_id === b.action_id && recordingTarget?.step === 2;
              const isQuickPay = QUICK_PAY_ACTION_IDS.includes(b.action_id);
              const isSaleComplete = isQuickPay || b.action_id === 'complete_sale_print' || b.action_id === 'complete_sale_no_print';
              const displayKey = formatBindingDisplay(b, separateNumpadEnter);

              return (
                <TableRow key={b.action_id} hover>
                  <TableCell sx={{ fontWeight: 700 }}>
                    {b.label}
                    {b.payment_mode && (
                      <Chip size="small" label={b.payment_mode.toUpperCase()} sx={{ ml: 1, fontSize: '0.65rem', height: 18 }} />
                    )}
                  </TableCell>

                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                      <Button
                        size="small"
                        variant={isRecording1 ? 'contained' : 'outlined'}
                        color={isRecording1 ? 'warning' : (displayKey ? 'primary' : 'inherit')}
                        disabled={!canManage}
                        onClick={() => setRecordingTarget(isRecording1 ? null : { action_id: b.action_id, step: 1 })}
                        sx={{ fontFamily: 'monospace', fontWeight: 800, minWidth: 110, textTransform: 'none' }}
                      >
                        {isRecording1 ? 'Press any key...' : (displayKey || 'Click to set')}
                      </Button>

                      {b.key_code && canManage && (
                        <Tooltip title="Add 2nd key (two-key sequence, 1.5s window)">
                          <IconButton
                            size="small"
                            color={isRecording2 ? 'warning' : 'default'}
                            onClick={() => setRecordingTarget({ action_id: b.action_id, step: 2 })}
                          >
                            <Plus size={14} />
                          </IconButton>
                        </Tooltip>
                      )}
                      {b.key_code && canManage && (
                        <Tooltip title="Clear key">
                          <IconButton
                            size="small"
                            onClick={() => handleUpdateBinding(b.action_id, { key_code: '', key_label: '', modifiers: { ctrl: false, alt: false, shift: false }, sequence: null })}
                          >
                            <Trash2 size={14} />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Box>
                    {isRecording2 && (
                      <Typography variant="caption" color="warning.main" sx={{ display: 'block', mt: 0.5 }}>
                        Press 2nd key for sequence...
                      </Typography>
                    )}
                  </TableCell>

                  <TableCell>
                    <Select
                      size="small"
                      value={b.context || 'pos'}
                      disabled={!canManage}
                      onChange={(e) => handleUpdateBinding(b.action_id, { context: e.target.value })}
                      sx={{ minWidth: 130, fontSize: '0.8rem' }}
                    >
                      <MenuItem value="pos">POS screen</MenuItem>
                      <MenuItem value="checkout">Checkout popup</MenuItem>
                      <MenuItem value="both">Both</MenuItem>
                    </Select>
                  </TableCell>

                  <TableCell>
                    {isQuickPay ? (
                      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                        <FormControlLabel
                          control={
                            <Switch
                              size="small"
                              checked={Boolean(b.auto_complete)}
                              disabled={!canManage}
                              onChange={(e) => {
                                const auto = e.target.checked;
                                const defaultConfirm = ['upi', 'card', 'credit'].includes(b.payment_mode);
                                handleUpdateBinding(b.action_id, {
                                  auto_complete: auto,
                                  confirm: auto ? (b.confirm ?? defaultConfirm) : b.confirm
                                });
                              }}
                            />
                          }
                          label={<Typography variant="caption">Complete now</Typography>}
                        />
                        {b.auto_complete && (
                          <FormControlLabel
                            control={
                              <Switch
                                size="small"
                                checked={Boolean(b.print)}
                                disabled={!canManage}
                                onChange={(e) => handleUpdateBinding(b.action_id, { print: e.target.checked })}
                              />
                            }
                            label={<Typography variant="caption">Print</Typography>}
                          />
                        )}
                      </Box>
                    ) : b.action_id === 'open_checkout' ? (
                      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                        <Select
                          size="small"
                          displayEmpty
                          value={b.payment_mode || ''}
                          disabled={!canManage}
                          onChange={(e) => handleUpdateBinding(b.action_id, { payment_mode: e.target.value || null })}
                          sx={{ minWidth: 140, fontSize: '0.78rem' }}
                        >
                          <MenuItem value="">Default Mode (Last/Cash)</MenuItem>
                          <MenuItem value="cash">Cash</MenuItem>
                          <MenuItem value="upi">UPI</MenuItem>
                          <MenuItem value="card">Card</MenuItem>
                          <MenuItem value="bank">Bank</MenuItem>
                          <MenuItem value="credit">Credit / Due</MenuItem>
                        </Select>
                        <FormControlLabel
                          control={
                            <Switch
                              size="small"
                              checked={b.print !== false}
                              disabled={!canManage}
                              onChange={(e) => handleUpdateBinding(b.action_id, { print: e.target.checked })}
                            />
                          }
                          label={<Typography variant="caption">Print (when Stage 2 OFF)</Typography>}
                        />
                      </Box>
                    ) : isSaleComplete ? (
                      <Typography variant="caption" color="text.secondary">
                        {b.print ? 'Completes sale & prints receipt' : 'Completes sale (no print)'}
                      </Typography>
                    ) : (
                      <Typography variant="caption" color="text.secondary">—</Typography>
                    )}
                  </TableCell>

                  <TableCell align="center">
                    {isSaleComplete ? (
                      <Switch
                        size="small"
                        checked={Boolean(b.confirm)}
                        disabled={!canManage}
                        onChange={(e) => handleUpdateBinding(b.action_id, { confirm: e.target.checked })}
                      />
                    ) : '—'}
                  </TableCell>

                  <TableCell align="center">
                    <Switch
                      size="small"
                      checked={Boolean(b.enabled)}
                      disabled={!canManage}
                      onChange={(e) => handleUpdateBinding(b.action_id, { enabled: e.target.checked })}
                    />
                  </TableCell>

                  <TableCell align="right">
                    <Tooltip title="Reset to default">
                      <span>
                        <IconButton size="small" disabled={!canManage} onClick={() => handleResetOne(b.action_id)}>
                          <RotateCcw size={14} />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Test Shortcuts Panel */}
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>🧪 Test Shortcuts</Typography>
          <Typography variant="caption" color="text.secondary">
            Press any key right now to verify which key and POS action the app detects.
          </Typography>
        </Box>
        {testDetected ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Chip label={testDetected.key} color="primary" sx={{ fontFamily: 'monospace', fontWeight: 800 }} />
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{testDetected.action}</Typography>
          </Box>
        ) : (
          <Typography variant="caption" color="text.secondary">Waiting for keypress...</Typography>
        )}
      </Paper>
    </Box>
  );
}

