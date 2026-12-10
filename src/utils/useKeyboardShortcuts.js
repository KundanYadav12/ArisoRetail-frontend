import { useEffect, useRef } from 'react';
import {
  isModifierOnlyEvent,
  isTextInputElement,
  matchSingleKeyEvent,
  formatComboLabel
} from './keybindings';

/**
 * Legacy-compatible hook + Configurable POS Hotkey Manager
 */
export function useKeyboardShortcuts(shortcuts = {}, deps = []) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.repeat) return;
      const key = event.key;
      const ctrlKey = event.ctrlKey || event.metaKey;

      let actionKey = null;

      if (/^F(1[0-2]|[1-9])$/.test(key)) {
        actionKey = key;
        event.preventDefault();
        event.stopPropagation();
      } else if (ctrlKey && key.toLowerCase() === 'f') {
        actionKey = 'Ctrl+F';
        event.preventDefault();
      } else if (ctrlKey && (key === '/' || key === '?')) {
        actionKey = 'Ctrl+/';
        event.preventDefault();
      } else if ((ctrlKey || event.altKey) && key.toLowerCase() === 'o') {
        actionKey = ctrlKey ? 'Ctrl+O' : 'Alt+O';
        event.preventDefault();
      } else if (key === '?') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
          actionKey = '?';
          event.preventDefault();
        }
      } else if (key === 'Escape') {
        actionKey = 'Esc';
        event.preventDefault();
      } else if (key === 'Delete') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'INPUT') {
          const inputEl = document.activeElement;
          if (inputEl && inputEl.classList.contains('pos-search-input') && !inputEl.value) {
            actionKey = 'Delete';
            event.preventDefault();
          }
        } else if (activeTag !== 'TEXTAREA' && activeTag !== 'SELECT') {
          actionKey = 'Delete';
          event.preventDefault();
        }
      } else if (key === '+' || key === '=' || key === '-' || event.code === 'NumpadAdd' || event.code === 'NumpadSubtract' || event.code === 'Equal' || event.code === 'Minus') {
        const isPlus = key === '+' || key === '=' || event.code === 'NumpadAdd' || (event.code === 'Equal' && !ctrlKey);
        const isMinus = key === '-' || event.code === 'NumpadSubtract' || (event.code === 'Minus' && !ctrlKey);
        const mappedKey = isMinus ? '-' : (isPlus ? '+' : null);

        if (mappedKey) {
          const activeTag = document.activeElement?.tagName;
          if (activeTag === 'INPUT') {
            const inputEl = document.activeElement;
            if (inputEl && inputEl.classList.contains('pos-search-input') && !inputEl.value) {
              actionKey = mappedKey;
              event.preventDefault();
            }
          } else if (activeTag !== 'TEXTAREA' && activeTag !== 'SELECT') {
            actionKey = mappedKey;
            event.preventDefault();
          }
        }
      } else if (key === 'ArrowUp' || key === 'ArrowDown') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'INPUT') {
          const inputEl = document.activeElement;
          if (inputEl && inputEl.classList.contains('pos-search-input') && !inputEl.value) {
            actionKey = key;
            event.preventDefault();
          }
        } else if (activeTag !== 'TEXTAREA' && activeTag !== 'SELECT') {
          actionKey = key;
          event.preventDefault();
        }
      } else if (key === 'Enter') {
        const targetTag = (event.target?.tagName || '').toUpperCase();
        const activeTag = (document.activeElement?.tagName || '').toUpperCase();
        const isTargetInput = targetTag === 'INPUT';
        const isActiveInput = activeTag === 'INPUT';

        if (isTargetInput || isActiveInput) {
          const inputEl = isTargetInput ? event.target : document.activeElement;
          if (inputEl && inputEl.classList?.contains('pos-search-input') && !inputEl.value) {
            actionKey = 'Enter';
            event.preventDefault();
          }
        } else if (
          activeTag !== 'TEXTAREA' && activeTag !== 'BUTTON' &&
          targetTag !== 'TEXTAREA' && targetTag !== 'BUTTON'
        ) {
          actionKey = 'Enter';
          event.preventDefault();
        }
      } else if (key === 'End') {
        actionKey = 'End';
        event.preventDefault();
      }

      if (actionKey && shortcuts[actionKey]) {
        shortcuts[actionKey](event);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [shortcuts, ...deps]);
}

/**
 * Shared Configurable POS Hotkey Manager
 * - Supports dynamic bindings, two-key sequences (1.5s window), physical key codes
 * - Protects text/qty/amount/search inputs for plain keys
 * - Detects barcode scanner bursts (<50ms inter-key) and ignores them
 * - Ignores event.repeat and debounces actions
 */
export function usePosHotkeys({
  bindings = [],
  separateNumpadEnter = false,
  activeContext = 'pos', // 'pos' | 'checkout'
  isModalBlocking = false,
  legacyShortcuts = {},
  onTriggerAction,
  onSequenceHint
}) {
  const pendingSeqRef = useRef(null);
  const seqTimerRef = useRef(null);
  const lastFiredRef = useRef({});
  const scannerStateRef = useRef({ lastTime: 0, fastCount: 0 });

  useEffect(() => {
    const clearSeq = () => {
      pendingSeqRef.current = null;
      if (seqTimerRef.current) {
        clearTimeout(seqTimerRef.current);
        seqTimerRef.current = null;
      }
      if (onSequenceHint) onSequenceHint(null);
    };

    const handleKeyDown = (event) => {
      if (event.repeat) return;
      if (isModifierOnlyEvent(event)) return;

      const now = performance.now();
      const isPrintable = event.key && event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey;

      // Barcode scanner burst detector: keys arriving <50ms apart
      if (isPrintable) {
        const delta = now - scannerStateRef.current.lastTime;
        if (delta > 0 && delta < 55) {
          scannerStateRef.current.fastCount += 1;
        } else {
          scannerStateRef.current.fastCount = 0;
        }
        scannerStateRef.current.lastTime = now;
      } else if (event.key === 'Enter' || event.code === 'NumpadEnter') {
        const delta = now - scannerStateRef.current.lastTime;
        if (scannerStateRef.current.fastCount >= 3 && delta < 80) {
          scannerStateRef.current.fastCount = 0;
          return; // Barcode scanner trailing Enter — never trigger shortcut
        }
        scannerStateRef.current.fastCount = 0;
      } else {
        scannerStateRef.current.fastCount = 0;
      }

      // If fast burst in progress, never trigger letter/digit shortcuts
      if (scannerStateRef.current.fastCount >= 2) {
        return;
      }

      const activeEl = document.activeElement;
      const targetEl = event.target;
      const inInput = isTextInputElement(activeEl) || isTextInputElement(targetEl);
      const searchEl = activeEl?.classList?.contains('pos-search-input')
        ? activeEl
        : (targetEl?.classList?.contains('pos-search-input') ? targetEl : null);
      const isEmptySearchInput = Boolean(searchEl && !searchEl.value);

      const isAllowedInInput = (b) => {
        const mod = b.modifiers || {};
        if (mod.ctrl || mod.alt) return true;
        if (/^F(1[0-2]|[1-9])$/.test(b.key_code)) return true;
        if (b.key_code === 'Escape') return true;
        if (isEmptySearchInput && ['Space', 'Enter', 'NumpadEnter'].includes(b.key_code)) return true;
        return false;
      };

      const contextMatches = (b) => {
        if (!b.enabled || !b.key_code) return false;
        if (b.context === 'both') return true;
        if (activeContext === 'checkout' && b.action_id === 'open_checkout') return true;
        return b.context === activeContext;
      };

      // 1. Check pending two-key sequence first
      if (pendingSeqRef.current) {
        const firstInfo = pendingSeqRef.current;
        clearSeq();
        const seqMatch = (bindings || []).find(b =>
          contextMatches(b) &&
          b.sequence &&
          b.sequence.key_code &&
          matchSingleKeyEvent(event, b.sequence.key_code, b.sequence.modifiers, separateNumpadEnter) &&
          b.key_code === firstInfo.key_code
        );
        if (seqMatch) {
          event.preventDefault();
          event.stopPropagation();
          const lastAt = lastFiredRef.current[seqMatch.action_id] || 0;
          if (now - lastAt < 250) return;
          lastFiredRef.current[seqMatch.action_id] = now;
          onTriggerAction?.(seqMatch, event);
          return;
        }
      }

      // 2. Check if this key starts a two-key sequence
      const seqStarters = (bindings || []).filter(b =>
        contextMatches(b) &&
        b.sequence &&
        b.sequence.key_code &&
        matchSingleKeyEvent(event, b.key_code, b.modifiers, separateNumpadEnter) &&
        (!inInput || isAllowedInInput(b))
      );

      if (seqStarters.length > 0 && !isModalBlocking) {
        event.preventDefault();
        event.stopPropagation();
        const firstLabel = seqStarters[0].key_label || formatComboLabel(seqStarters[0].key_code, seqStarters[0].modifiers, separateNumpadEnter);
        pendingSeqRef.current = { key_code: seqStarters[0].key_code, key_label: firstLabel };
        if (onSequenceHint) {
          const nextKeys = seqStarters.map(s => `${s.sequence.key_label || s.sequence.key_code} (${s.label})`).join(' / ');
          onSequenceHint(`Sequence: ${firstLabel} → press ${nextKeys}`);
        }
        seqTimerRef.current = setTimeout(clearSeq, 1500);
        return;
      }

      // 3. Check single-key bindings
      const matched = (bindings || []).find(b => {
        if (!contextMatches(b)) return false;
        if (b.sequence && b.sequence.key_code) return false;
        if (inInput && !isAllowedInInput(b)) return false;
        if (isModalBlocking && b.action_id !== 'clear_cart' && activeContext !== 'checkout') return false;
        return matchSingleKeyEvent(event, b.key_code, b.modifiers, separateNumpadEnter);
      });

      if (matched) {
        event.preventDefault();
        event.stopPropagation();
        const lastAt = lastFiredRef.current[matched.action_id] || 0;
        if (now - lastAt < 250) return;
        lastFiredRef.current[matched.action_id] = now;
        onTriggerAction?.(matched, event);
        return;
      }

      // 4. Fallback to non-configurable navigation/helper keys (Ctrl+F, Ctrl+/, ?, Delete, +/-, Arrows, F4/F5/F6)
      if (legacyShortcuts) {
        const key = event.key;
        const ctrlKey = event.ctrlKey || event.metaKey;
        let legacyKey = null;

        if (ctrlKey && key.toLowerCase() === 'f') legacyKey = 'Ctrl+F';
        else if (ctrlKey && (key === '/' || key === '?')) legacyKey = 'Ctrl+/';
        else if ((ctrlKey || event.altKey) && key.toLowerCase() === 'o') legacyKey = ctrlKey ? 'Ctrl+O' : 'Alt+O';
        else if (ctrlKey && key.toLowerCase() === 'e') legacyKey = 'Ctrl+E';
        else if (key === '?' && !inInput) legacyKey = '?';
        else if (key === 'Delete' && (!inInput || (document.activeElement?.classList?.contains('pos-search-input') && !document.activeElement.value))) legacyKey = 'Delete';
        else if ((key === '+' || key === '=' || key === '-' || event.code === 'NumpadAdd' || event.code === 'NumpadSubtract') && (!inInput || (document.activeElement?.classList?.contains('pos-search-input') && !document.activeElement.value))) {
          legacyKey = (key === '-' || event.code === 'NumpadSubtract') ? '-' : '+';
        } else if ((key === 'ArrowUp' || key === 'ArrowDown') && (!inInput || (document.activeElement?.classList?.contains('pos-search-input') && !document.activeElement.value))) {
          legacyKey = key;
        } else if (key === 'Enter' && !inInput && document.activeElement?.tagName !== 'BUTTON') {
          legacyKey = 'Enter';
        } else if (/^F(4|5|6)$/.test(key)) {
          legacyKey = key;
        }

        if (legacyKey && legacyShortcuts[legacyKey]) {
          event.preventDefault();
          legacyShortcuts[legacyKey](event);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      clearSeq();
    };
  }, [bindings, separateNumpadEnter, activeContext, isModalBlocking, legacyShortcuts, onTriggerAction, onSequenceHint]);
}
