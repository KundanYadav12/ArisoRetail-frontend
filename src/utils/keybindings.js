import { apiFetch } from './api';
import { db } from './offlineDb';
import { getTenantItem, setTenantItem } from './storageNamespace';

export const KEYBINDINGS_STORAGE_KEY = 'ariso_offline_keybindings';
export const CASHIER_OVERRIDE_STORAGE_KEY = 'ariso_cashier_keybindings_override';

export const DEFAULT_KEYBINDINGS = [
  {
    action_id: 'open_checkout',
    label: 'Open checkout',
    key_code: 'F8',
    key_label: 'F8',
    modifiers: { ctrl: false, alt: false, shift: false },
    sequence: null,
    context: 'pos',
    payment_mode: null,
    auto_complete: false,
    print: true,
    confirm: false,
    enabled: true
  },
  {
    action_id: 'pay_cash',
    label: 'Pay Cash',
    key_code: 'F9',
    key_label: 'F9',
    modifiers: { ctrl: false, alt: false, shift: false },
    sequence: null,
    context: 'both',
    payment_mode: 'cash',
    auto_complete: true,
    print: true,
    confirm: false,
    enabled: true
  },
  {
    action_id: 'pay_upi',
    label: 'Pay UPI',
    key_code: 'F10',
    key_label: 'F10',
    modifiers: { ctrl: false, alt: false, shift: false },
    sequence: null,
    context: 'both',
    payment_mode: 'upi',
    auto_complete: true,
    print: true,
    confirm: false,
    enabled: true
  },
  {
    action_id: 'pay_card',
    label: 'Pay Card',
    key_code: 'F11',
    key_label: 'F11',
    modifiers: { ctrl: false, alt: false, shift: false },
    sequence: null,
    context: 'both',
    payment_mode: 'card',
    auto_complete: true,
    print: true,
    confirm: false,
    enabled: true
  },
  {
    action_id: 'pay_credit',
    label: 'Pay Credit / Due',
    key_code: '',
    key_label: '',
    modifiers: { ctrl: false, alt: false, shift: false },
    sequence: null,
    context: 'both',
    payment_mode: 'credit',
    auto_complete: false,
    print: true,
    confirm: true,
    enabled: true
  },
  {
    action_id: 'complete_sale_print',
    label: 'Complete sale & print receipt',
    key_code: 'F12',
    key_label: 'F12',
    modifiers: { ctrl: false, alt: false, shift: false },
    sequence: null,
    context: 'both',
    payment_mode: null,
    auto_complete: true,
    print: true,
    confirm: false,
    enabled: true
  },
  {
    action_id: 'complete_sale_no_print',
    label: 'Complete sale without print',
    key_code: '',
    key_label: '',
    modifiers: { ctrl: false, alt: false, shift: false },
    sequence: null,
    context: 'checkout',
    payment_mode: null,
    auto_complete: true,
    print: false,
    confirm: false,
    enabled: true
  },
  {
    action_id: 'reprint_last_receipt',
    label: 'Reprint last receipt',
    key_code: '',
    key_label: '',
    modifiers: { ctrl: false, alt: false, shift: false },
    sequence: null,
    context: 'pos',
    payment_mode: null,
    auto_complete: false,
    print: true,
    confirm: false,
    enabled: true
  },
  {
    action_id: 'hold_receipt',
    label: 'Hold receipt',
    key_code: 'F7',
    key_label: 'F7',
    modifiers: { ctrl: false, alt: false, shift: false },
    sequence: null,
    context: 'pos',
    payment_mode: null,
    auto_complete: false,
    print: false,
    confirm: false,
    enabled: true
  },
  {
    action_id: 'focus_search',
    label: 'Focus search',
    key_code: 'F2',
    key_label: 'F2',
    modifiers: { ctrl: false, alt: false, shift: false },
    sequence: null,
    context: 'pos',
    payment_mode: null,
    auto_complete: false,
    print: false,
    confirm: false,
    enabled: true
  },
  {
    action_id: 'focus_cart',
    label: 'Focus cart',
    key_code: 'F3',
    key_label: 'F3',
    modifiers: { ctrl: false, alt: false, shift: false },
    sequence: null,
    context: 'pos',
    payment_mode: null,
    auto_complete: false,
    print: false,
    confirm: false,
    enabled: true
  },
  {
    action_id: 'clear_cart',
    label: 'Clear cart / Close modal',
    key_code: 'Escape',
    key_label: 'Esc',
    modifiers: { ctrl: false, alt: false, shift: false },
    sequence: null,
    context: 'both',
    payment_mode: null,
    auto_complete: false,
    print: false,
    confirm: false,
    enabled: true
  },
  {
    action_id: 'open_item',
    label: 'Open Item',
    key_code: 'F1',
    key_label: 'F1',
    modifiers: { ctrl: false, alt: false, shift: false },
    sequence: null,
    context: 'pos',
    payment_mode: null,
    auto_complete: false,
    print: false,
    confirm: false,
    enabled: true
  }
];

export const KEYBINDING_PRESETS = {
  classic: {
    id: 'classic',
    name: 'Classic (F-keys)',
    bindings: DEFAULT_KEYBINDINGS
  },
  fast_billing: {
    id: 'fast_billing',
    name: 'Fast billing (Space Cash / End UPI)',
    bindings: DEFAULT_KEYBINDINGS.map(b => {
      if (b.action_id === 'pay_cash') {
        return { ...b, key_code: 'Space', key_label: 'Space', context: 'pos', auto_complete: true, print: true, confirm: false };
      }
      if (b.action_id === 'pay_upi') {
        return { ...b, key_code: 'End', key_label: 'End', context: 'pos', auto_complete: true, print: true, confirm: true };
      }
      if (b.action_id === 'complete_sale_print') {
        return { ...b, key_code: 'Enter', key_label: 'Enter', context: 'checkout', auto_complete: true, print: true, confirm: false };
      }
      return { ...b };
    })
  }
};

export const QUICK_PAY_ACTION_IDS = ['pay_cash', 'pay_upi', 'pay_card', 'pay_credit'];

const RESERVED_COMBOS = [
  { ctrl: true, alt: false, shift: false, codes: ['KeyW', 'KeyT', 'KeyN'], label: 'Ctrl+W / Ctrl+T / Ctrl+N (Browser tab/window)' },
  { ctrl: false, alt: true, shift: false, codes: ['F4'], label: 'Alt+F4 (Close OS window)' },
  { ctrl: true, alt: true, shift: false, codes: ['Delete', 'NumpadDecimal'], label: 'Ctrl+Alt+Del (OS security)' }
];

const MODIFIER_ONLY_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight']);

export function isModifierOnlyEvent(event) {
  return MODIFIER_ONLY_KEYS.has(event.key) || MODIFIER_ONLY_KEYS.has(event.code);
}

export function readableCodeName(code, key, separateNumpadEnter = false) {
  if (!code) return '';
  if (code === 'Space' || key === ' ') return 'Space';
  if (code === 'Escape') return 'Esc';
  if (code === 'NumpadEnter') return separateNumpadEnter ? 'NumpadEnter' : 'Enter';
  if (code === 'Enter') return 'Enter';
  if (code === 'ArrowUp') return 'Up';
  if (code === 'ArrowDown') return 'Down';
  if (code === 'ArrowLeft') return 'Left';
  if (code === 'ArrowRight') return 'Right';
  if (code === 'PageUp') return 'PgUp';
  if (code === 'PageDown') return 'PgDn';
  if (code.startsWith('Key') && code.length === 4) return code.slice(3).toUpperCase();
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code.startsWith('Numpad')) return code;
  if (/^F(1[0-2]|[1-9])$/.test(code)) return code;
  return code;
}

export function formatComboLabel(keyCode, modifiers = {}, separateNumpadEnter = false, rawKey = '') {
  if (!keyCode) return '';
  const parts = [];
  if (modifiers?.ctrl) parts.push('Ctrl');
  if (modifiers?.alt) parts.push('Alt');
  if (modifiers?.shift) parts.push('Shift');
  parts.push(readableCodeName(keyCode, rawKey, separateNumpadEnter));
  return parts.join('+');
}

export function captureKeyFromEvent(event, separateNumpadEnter = false) {
  if (!event || isModifierOnlyEvent(event)) return null;
  let code = event.code || event.key;
  if (!separateNumpadEnter && code === 'NumpadEnter') {
    code = 'Enter';
  }
  const modifiers = {
    ctrl: Boolean(event.ctrlKey || event.metaKey),
    alt: Boolean(event.altKey),
    shift: Boolean(event.shiftKey)
  };
  const key_label = formatComboLabel(code, modifiers, separateNumpadEnter, event.key);
  return { key_code: code, key_label, modifiers };
}

export function formatBindingDisplay(binding, separateNumpadEnter = false) {
  if (!binding || !binding.enabled || !binding.key_code) return '';
  const first = binding.key_label || formatComboLabel(binding.key_code, binding.modifiers, separateNumpadEnter);
  if (binding.sequence && binding.sequence.key_code) {
    const second = binding.sequence.key_label || formatComboLabel(binding.sequence.key_code, binding.sequence.modifiers, separateNumpadEnter);
    return `${first}, then ${second}`;
  }
  return first;
}

export function getBindingLabelForAction(bindings = [], actionId, fallback = '') {
  const list = Array.isArray(bindings) ? bindings : DEFAULT_KEYBINDINGS;
  const found = list.find(b => b.action_id === actionId);
  if (!found || !found.enabled || !found.key_code) return fallback;
  return formatBindingDisplay(found);
}

function contextsOverlap(c1, c2) {
  if (c1 === 'both' || c2 === 'both') return true;
  return c1 === c2;
}

function comboSig(keyCode, modifiers, sequence, separateNumpadEnter = false) {
  let c = keyCode;
  if (!separateNumpadEnter && c === 'NumpadEnter') c = 'Enter';
  const m = modifiers || {};
  const base = `${m.ctrl ? 'C' : ''}${m.alt ? 'A' : ''}${m.shift ? 'S' : ''}:${c}`;
  if (sequence && sequence.key_code) {
    let sc = sequence.key_code;
    if (!separateNumpadEnter && sc === 'NumpadEnter') sc = 'Enter';
    const sm = sequence.modifiers || {};
    return `${base}|${sm.ctrl ? 'C' : ''}${sm.alt ? 'A' : ''}${sm.shift ? 'S' : ''}:${sc}`;
  }
  return `${base}|`;
}

export function validateKeybindings(bindings = [], separateNumpadEnter = false) {
  const errors = [];
  const warnings = [];
  const seen = [];

  for (const b of bindings) {
    if (!b || !b.enabled || !b.key_code) continue;
    const mod = b.modifiers || {};

    for (const res of RESERVED_COMBOS) {
      if (Boolean(mod.ctrl) === res.ctrl && Boolean(mod.alt) === res.alt && Boolean(mod.shift) === res.shift && res.codes.includes(b.key_code)) {
        errors.push(`"${b.label}": ${b.key_label || b.key_code} is reserved by the browser/OS (${res.label}).`);
      }
    }

    const sig = comboSig(b.key_code, mod, b.sequence, separateNumpadEnter);
    for (const prev of seen) {
      if (prev.sig === sig && contextsOverlap(prev.context, b.context || 'pos')) {
        errors.push(`Duplicate key "${formatBindingDisplay(b, separateNumpadEnter)}" on "${b.label}" conflicts with "${prev.label}" (both active in ${b.context === prev.context ? b.context : 'overlapping context'}).`);
      }
    }
    seen.push({ action_id: b.action_id, label: b.label, context: b.context || 'pos', sig });

    if (!mod.ctrl && !mod.alt && ['F5', 'F11', 'F12'].includes(b.key_code)) {
      warnings.push(`${b.key_code} on "${b.label}" acts as Reload / Fullscreen / DevTools outside the POS screen.`);
    }
    if (!mod.ctrl && !mod.alt && ['Space', 'Enter', 'NumpadEnter'].includes(b.key_code)) {
      warnings.push(`Plain ${b.key_label || b.key_code} on "${b.label}" types normally while text is in Search or any input, and triggers the shortcut when Search is empty.`);
    }
  }

  return { errors, warnings, isValid: errors.length === 0 };
}

export function isTextInputElement(el) {
  if (!el) return false;
  const tag = (el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  if (tag === 'INPUT') {
    const type = (el.type || 'text').toLowerCase();
    return !['button', 'submit', 'reset', 'checkbox', 'radio'].includes(type);
  }
  return false;
}

export function matchSingleKeyEvent(event, keyCode, modifiers = {}, separateNumpadEnter = false) {
  if (!keyCode) return false;
  let evCode = event.code || event.key;
  let targetCode = keyCode;
  if (!separateNumpadEnter) {
    if (evCode === 'NumpadEnter') evCode = 'Enter';
    if (targetCode === 'NumpadEnter') targetCode = 'Enter';
  }
  if (evCode !== targetCode) return false;
  const mod = modifiers || {};
  return (
    Boolean(event.ctrlKey || event.metaKey) === Boolean(mod.ctrl) &&
    Boolean(event.altKey) === Boolean(mod.alt) &&
    Boolean(event.shiftKey) === Boolean(mod.shift)
  );
}

export function normalizeKeybindingsPayload(data) {
  if (!data || !Array.isArray(data.bindings)) {
    return {
      bindings: DEFAULT_KEYBINDINGS.map(b => ({ ...b })),
      preset_name: 'classic',
      separate_numpad_enter: false,
      updated_at: null
    };
  }
  const map = new Map(data.bindings.map(b => [b.action_id, b]));
  return {
    bindings: DEFAULT_KEYBINDINGS.map(def => {
      const b = map.get(def.action_id);
      return b ? { ...def, ...b } : { ...def };
    }),
    preset_name: data.preset_name || 'classic',
    separate_numpad_enter: Boolean(data.separate_numpad_enter),
    updated_at: data.updated_at || null
  };
}

export function getCachedKeybindings() {
  try {
    const raw = getTenantItem(KEYBINDINGS_STORAGE_KEY);
    if (raw) return normalizeKeybindingsPayload(JSON.parse(raw));
  } catch (_) {}
  return normalizeKeybindingsPayload(null);
}

export async function cacheKeybindings(payload) {
  const normalized = normalizeKeybindingsPayload(payload);
  try {
    setTenantItem(KEYBINDINGS_STORAGE_KEY, JSON.stringify(normalized));
  } catch (_) {}
  try {
    await db.settings.put({ key: 'pos_key_bindings', value: normalized });
  } catch (_) {}
  return normalized;
}

export function getDeviceOverrideKeybindings() {
  try {
    const raw = getTenantItem(CASHIER_OVERRIDE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.enabled && Array.isArray(parsed.bindings)) {
        return normalizeKeybindingsPayload(parsed);
      }
    }
  } catch (_) {}
  return null;
}

export function saveDeviceOverrideKeybindings(overrideObj) {
  try {
    if (!overrideObj || !overrideObj.enabled) {
      setTenantItem(CASHIER_OVERRIDE_STORAGE_KEY, JSON.stringify({ enabled: false }));
    } else {
      setTenantItem(CASHIER_OVERRIDE_STORAGE_KEY, JSON.stringify(overrideObj));
    }
  } catch (_) {}
}

export async function fetchKeybindingsFromServer() {
  try {
    const res = await apiFetch('/api/settings/keybindings');
    if (res && res.ok) {
      const data = await res.json();
      return await cacheKeybindings(data);
    }
  } catch (_) {}
  try {
    const local = await db.settings.get('pos_key_bindings');
    if (local?.value) return normalizeKeybindingsPayload(local.value);
  } catch (_) {}
  return getCachedKeybindings();
}

export async function saveKeybindingsToServer(payload) {
  let res = await apiFetch('/api/settings/keybindings', {
    method: 'PUT',
    body: payload
  });
  if (res && (res.status === 404 || res.status === 405)) {
    res = await apiFetch('/api/settings/keybindings', {
      method: 'POST',
      body: payload
    });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Failed to save keyboard shortcuts (HTTP ${res.status}).`);
  }
  const normalized = await cacheKeybindings(data);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('keybindings_updated', { detail: normalized }));
  }
  return normalized;
}

