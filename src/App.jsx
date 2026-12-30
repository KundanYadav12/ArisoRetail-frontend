import React, { useState, useEffect, useRef } from 'react';
import {
  ThemeProvider, createTheme, CssBaseline, Box, AppBar, Toolbar,
  Typography, Button, IconButton, useMediaQuery, Menu, MenuItem, Chip,
  Tooltip, Drawer, List, ListItem, ListItemButton, ListItemIcon, ListItemText, Divider,
  Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress
} from '@mui/material';
// Clean Vite HMR trigger
import MenuIcon from '@mui/icons-material/Menu';
import Brightness4Icon from '@mui/icons-material/Brightness4';
import Brightness7Icon from '@mui/icons-material/Brightness7';
import LogOutIcon from '@mui/icons-material/Logout';
import StorefrontIcon from '@mui/icons-material/Storefront';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import PointOfSaleOutlinedIcon from '@mui/icons-material/PointOfSaleOutlined';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import KeyboardOutlinedIcon from '@mui/icons-material/KeyboardOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import ElectricBoltOutlinedIcon from '@mui/icons-material/ElectricBoltOutlined';
import VerifiedIcon from '@mui/icons-material/Verified';

import Login from './pages/Login';
import POSScreen from './pages/POS';
import { ArrowRightLeft, Tag, ChevronDown, MoreHorizontal, X, ShieldAlert, AlertTriangle, Rocket } from 'lucide-react';
import AppUpdateModal from './components/AppUpdateModal';
import { checkAppVersionUpdate } from './utils/updateService';
import { ADMIN_NAV_GROUPS } from './components/AdminSidebar';

// Auto-recover from stale Vite chunk hashes after a new production deployment
const lazyWithRetry = (importFn) =>
  React.lazy(async () => {
    try {
      return await importFn();
    } catch (err) {
      const msg = String(err?.message || err || '');
      const isChunkError =
        msg.includes('Failed to fetch dynamically imported module') ||
        msg.includes('Importing a module script failed') ||
        msg.includes('Loading chunk') ||
        msg.includes('error loading dynamically imported module');

      if (isChunkError && typeof window !== 'undefined') {
        const lastReload = Number(sessionStorage.getItem('ariso_chunk_reload_at') || 0);
        if (Date.now() - lastReload > 10000) {
          sessionStorage.setItem('ariso_chunk_reload_at', String(Date.now()));
          window.location.reload();
          return new Promise(() => { }); // Wait for reload
        }
      }
      throw err;
    }
  });

// Code-split heavy views to prevent network congestion & ERR_INSUFFICIENT_RESOURCES
const AdminPanel = lazyWithRetry(() => import('./pages/AdminPanel'));
const SuperAdminPanel = lazyWithRetry(() => import('./pages/SuperAdminPanel'));
const StorefrontApp = lazyWithRetry(() => import('./storefront/StorefrontApp'));
const CashierDashboard = lazyWithRetry(() => import('./pages/CashierDashboard'));
const DayEndDashboard = lazyWithRetry(() => import('./components/day_end/DayEndDashboard'));
const PaymentReconciliationSuite = lazyWithRetry(() => import('./components/finance/PaymentReconciliationSuite'));
const SuperBillBilling = lazyWithRetry(() => import('./pages/SuperBillBilling'));
const SuperBillItems = lazyWithRetry(() => import('./pages/SuperBillItems'));
import ChangePasswordModal from './components/ChangePasswordModal';
import LanguageSelectorModal from './components/LanguageSelectorModal';
import KeyboardHelpModal from './components/KeyboardHelpModal';
import { NotificationProvider } from './context/NotificationContext';
import { DataRefreshProvider } from './context/DataRefreshContext';
import { apiFetch, resolveImageUrl, resetForceLogoutFlag } from './utils/api';
import { applyThemeToCssVariables } from './utils/themePresets';

import { LanguageProvider } from './locales/LanguageContext';
import { SyncService } from './utils/syncService';
import { db } from './utils/offlineDb';
import { runCacheIsolationMigration, getTenantItem, setTenantItem } from './utils/storageNamespace';
import { fetchKeybindingsFromServer, getCachedKeybindings } from './utils/keybindings';
import retailLogo from './assets/retail-logo.png';

const VALID_VIEWS = [
  'pos',
  'inventory',
  'admin',
  'warehouse',
  'cashier',
  'superbill_billing',
  'superbill_items',
  'day_end',
  'payment_reconciliation',
  'serial_numbers',
  'superadmin'
];

const RESERVED_PLATFORM_SUBDOMAINS = new Set([
  'www', 'api', 'admin', 'superadmin', 'app', 'pos', 'retail', 'mail', 'smtp',
  'console', 'dashboard', 'staff', 'billing', 'inventory'
]);

const RESERVED_PLATFORM_ROOTS = [
  'arisopos.in',
  'arisotechnologies.com',
  'duckdns.org',
  'ngrok-free.app',
  'ngrok.io',
  'loca.lt',
  'trycloudflare.com'
];

const detectStoreSubdomain = () => {
  if (typeof window === 'undefined') return null;

  // 1. Explicit query parameter (for local testing e.g. http://localhost:5173/?store=rampal or https://arisoretail.duckdns.org/?store=rampal)
  const sp = new URLSearchParams(window.location.search);
  const qpStore = sp.get('store') || sp.get('subdomain');
  if (qpStore && qpStore.trim()) {
    return qpStore.trim().toLowerCase();
  }

  // 2. Hash routing (e.g. #/store/rampal)
  if (window.location.hash) {
    const hashMatch = window.location.hash.match(/^#\/?store\/([a-zA-Z0-9_-]+)/i);
    if (hashMatch && hashMatch[1]) {
      return hashMatch[1].trim().toLowerCase();
    }
  }

  // 3. Subdomain extraction from hostname (e.g. rampal.arisopos.in or rampal.localhost)
  const hostname = window.location.hostname.toLowerCase();
  if (!hostname || /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname) || hostname === 'localhost') {
    return null;
  }

  // 4. Check for merchant subdomain on arisoretail.duckdns.org (e.g. rampal.arisoretail.duckdns.org)
  if (hostname.endsWith('.arisoretail.duckdns.org')) {
    const sub = hostname.slice(0, -'.arisoretail.duckdns.org'.length).split('.')[0];
    if (sub && !RESERVED_PLATFORM_SUBDOMAINS.has(sub)) {
      return sub;
    }
    return null;
  }

  // 5. Check for merchant subdomain on arisopos.in (e.g. rampal.arisopos.in)
  if (hostname.endsWith('.arisopos.in')) {
    const sub = hostname.slice(0, -'.arisopos.in'.length).split('.')[0];
    if (sub && !RESERVED_PLATFORM_SUBDOMAINS.has(sub)) {
      return sub;
    }
    return null;
  }

  // 6. Check for local dev subdomains (e.g. rampal.localhost)
  if (hostname.endsWith('.localhost')) {
    const parts = hostname.split('.');
    if (parts.length >= 2 && parts[0] !== 'localhost' && !RESERVED_PLATFORM_SUBDOMAINS.has(parts[0])) {
      return parts[0];
    }
    return null;
  }

  // 7. Check if hostname belongs to platform roots (e.g. arisoretail.duckdns.org, retail.arisotechnologies.com)
  const isPlatformHost = RESERVED_PLATFORM_ROOTS.some(
    root => hostname === root || hostname.endsWith('.' + root)
  );

  if (isPlatformHost) {
    // Platform host (POS, Admin, DDNS tunnel, etc.) -> not a merchant custom storefront
    return null;
  }

  // 8. Custom merchant domain support (e.g. parkashstore.com, www.parkashstore.com, nimal.in, sham.store)
  if (hostname.includes('.')) {
    return hostname;
  }

  return null;
};

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('ARISO_RETAIL_USER') || localStorage.getItem('pos_user');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('ARISO_RETAIL_TOKEN') || localStorage.getItem('pos_token') || '');
  const [currentView, setCurrentView] = useState(() => {
    try {
      const savedUserStr = localStorage.getItem('ARISO_RETAIL_USER') || localStorage.getItem('pos_user');
      let parsedUser = null;
      if (savedUserStr) {
        try { parsedUser = JSON.parse(savedUserStr); } catch (_) { }
      }
      const isSuper = parsedUser && (parsedUser.role === 'super_admin' || parsedUser.role === 'superadmin');

      // 1. Check URL hash (e.g. #/inventory, #/admin, #pos, #superadmin)
      if (typeof window !== 'undefined' && window.location.hash) {
        const cleanHash = window.location.hash.replace(/^#\/?/, '').split('?')[0].split('/')[0].trim().toLowerCase();
        if (cleanHash && VALID_VIEWS.includes(cleanHash)) {
          if (isSuper && (cleanHash === 'pos' || cleanHash === 'cashier')) {
            return 'superadmin';
          }
          return cleanHash;
        }
      }
      // 2. Check query params (?view=admin or ?page=inventory)
      if (typeof window !== 'undefined' && window.location.search) {
        const sp = new URLSearchParams(window.location.search);
        const qp = (sp.get('view') || sp.get('page') || '').toLowerCase().trim();
        if (qp && VALID_VIEWS.includes(qp)) {
          if (isSuper && (qp === 'pos' || qp === 'cashier')) {
            return 'superadmin';
          }
          return qp;
        }
      }

      // 3. Superadmin always opens Superadmin Dashboard by default
      if (isSuper) {
        return 'superadmin';
      }

      // 4. Warehouse Manager check
      if (parsedUser && parsedUser.role === 'warehouse_manager') {
        const savedView = localStorage.getItem('ARISO_RETAIL_CURRENT_VIEW') || localStorage.getItem('ariso_current_view');
        if (savedView && VALID_VIEWS.includes(savedView) && savedView !== 'pos') {
          return savedView;
        }
        return 'warehouse';
      }

      // 5. Check localStorage for previously viewed screen for store staff
      const savedView = localStorage.getItem('ARISO_RETAIL_CURRENT_VIEW') || localStorage.getItem('ariso_current_view');
      if (savedView && VALID_VIEWS.includes(savedView)) {
        return savedView;
      }
    } catch (e) { }
    return 'pos';
  });
  const [storeSubdomain, setStoreSubdomain] = useState(() => detectStoreSubdomain());
  const [isStaffLoginMode, setIsStaffLoginMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('staff') === '1' || sp.get('staff') === 'true') return true;
      if (window.location.hash.startsWith('#/login')) return true;
    }
    return false;
  });

  useEffect(() => {
    const handleUrlChange = () => {
      setStoreSubdomain(detectStoreSubdomain());
    };
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, []);

  useEffect(() => {
    try {
      runCacheIsolationMigration();
    } catch (migErr) {
      console.warn('[Cache Isolation Migration Error]:', migErr);
    }
  }, []);

  const [themeMode, setThemeMode] = useState('light');
  const [posFocusMode, setPosFocusMode] = useState(() => localStorage.getItem('pos_focus_mode') === 'true');
  const [languageModalVisible, setLanguageModalVisible] = useState(false);
  const [keyboardHelpVisible, setKeyboardHelpVisible] = useState(false);

  // Application Version Management & Auto-Update States
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState(null);

  const triggerManualUpdateCheck = async () => {
    try {
      const res = await checkAppVersionUpdate('windows');
      if (res?.update_available) {
        setUpdateInfo(res);
        setUpdateModalOpen(true);
      } else {
        alert(res?.message || 'You are on the latest version of Ariso Retail POS.');
      }
    } catch (err) {
      console.warn('[Manual Update Check Failed]', err);
    }
  };

  useEffect(() => {
    const startupTimer = setTimeout(async () => {
      try {
        const res = await checkAppVersionUpdate('windows');
        if (res?.update_available) {
          setUpdateInfo(res);
          setUpdateModalOpen(true);
        }
      } catch (_) { }
    }, 3500);

    const intervalTimer = setInterval(async () => {
      try {
        const res = await checkAppVersionUpdate('windows');
        if (res?.update_available) {
          setUpdateInfo(res);
          setUpdateModalOpen(true);
        }
      } catch (_) { }
    }, 60 * 60 * 1000);

    const handleRemoteUpdateNotice = async () => {
      try {
        const res = await checkAppVersionUpdate('windows');
        if (res?.update_available) {
          setUpdateInfo(res);
          setUpdateModalOpen(true);
        }
      } catch (_) { }
    };

    window.addEventListener('ariso_check_update', handleRemoteUpdateNotice);

    return () => {
      clearTimeout(startupTimer);
      clearInterval(intervalTimer);
      window.removeEventListener('ariso_check_update', handleRemoteUpdateNotice);
    };
  }, []);

  // Shared POS / SuperBill Cart & Checkout States (restored on refresh)
  const [cart, setCart] = useState(() => {
    try {
      const saved = localStorage.getItem('ariso_pos_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      if (Array.isArray(cart) && cart.length > 0) {
        localStorage.setItem('ariso_pos_cart', JSON.stringify(cart));
      } else {
        localStorage.removeItem('ariso_pos_cart');
      }
    } catch (_) { }
  }, [cart]);
  const [discountType, setDiscountType] = useState('percentage');
  const [discountValue, setDiscountValue] = useState('0');
  const [paymentMode, setPaymentMode] = useState('cash');
  const [taxType, setTaxType] = useState('intra');
  const [receiptSettings, setReceiptSettings] = useState(null);
  const [keybindings, setKeybindings] = useState(() => getCachedKeybindings());

  // Forced logout / session conflict modal state and guard ref
  const [sessionConflictModal, setSessionConflictModal] = useState({
    open: false,
    message: '',
    reason: null
  });
  const isHandlingSessionExpiryRef = useRef(false);
  const tokenRef = useRef(token);
  const userRef = useRef(user);

  useEffect(() => {
    tokenRef.current = token;
    userRef.current = user;
  }, [token, user]);

  const handleDismissSessionConflict = () => {
    isHandlingSessionExpiryRef.current = false;
    resetForceLogoutFlag();
    setSessionConflictModal({ open: false, message: '', reason: null });
    try {
      window.history.replaceState(null, '', '#/login');
      window.location.hash = '#/login';
    } catch (_) { }
  };

  // Global Session Pricing Mode: 'retail' | 'wholesale'
  const [pricingMode, setPricingMode] = useState(() => {
    try {
      return localStorage.getItem('ariso_pricing_mode') || 'retail';
    } catch {
      return 'retail';
    }
  });

  const handleGlobalPricingModeChange = (newMode) => {
    if (newMode === pricingMode) return;
    if (cart && cart.length > 0) {
      const confirmChange = window.confirm(
        `Switch pricing mode to ${newMode === 'wholesale' ? 'Wholesale' : 'Retail'}? Items currently in the cart will be repriced to the ${newMode} rates.`
      );
      if (!confirmChange) return;
    }
    setPricingMode(newMode);
    try {
      localStorage.setItem('ariso_pricing_mode', newMode);
      window.dispatchEvent(new CustomEvent('ariso_pricing_mode_change', { detail: { mode: newMode } }));
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    const handleModeEvent = (e) => {
      if (e.detail?.mode && e.detail.mode !== pricingMode) {
        setPricingMode(e.detail.mode);
      }
    };
    window.addEventListener('ariso_pricing_mode_change', handleModeEvent);
    return () => window.removeEventListener('ariso_pricing_mode_change', handleModeEvent);
  }, [pricingMode]);

  const [anchorElUserMenu, setAnchorElUserMenu] = useState(null);
  const [anchorElMore, setAnchorElMore] = useState(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const isMobile = useMediaQuery('(max-width:899px)');
  const isNarrowDesktop = useMediaQuery('(min-width:900px) and (max-width:1180px)');
  const isMidScreen = useMediaQuery('(min-width:900px) and (max-width:1439px)');

  const [netStatus, setNetStatus] = useState({
    isOnline: true,
    pendingCount: 0,
    isSyncing: false
  });

  useEffect(() => {
    if (token) {
      SyncService.startAutoSync(token, (status) => {
        setNetStatus(status);
      });
    }
    return () => {
      SyncService.stopAutoSync();
    };
  }, [token]);

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {
      console.warn('Logout warning:', e);
    } finally {
      localStorage.removeItem('ARISO_RETAIL_TOKEN');
      localStorage.removeItem('ARISO_RETAIL_REFRESH_TOKEN');
      localStorage.removeItem('ARISO_RETAIL_USER');
      localStorage.removeItem('pos_token');
      localStorage.removeItem('pos_refresh_token');
      localStorage.removeItem('pos_user');
      localStorage.removeItem('ARISO_RETAIL_CURRENT_VIEW');
      localStorage.removeItem('ariso_current_view');
      localStorage.removeItem('ariso_admin_active_tab');
      localStorage.removeItem('ariso_admin_inventory_subtab');
      localStorage.removeItem('ariso_admin_gst_subtab');
      localStorage.removeItem('ariso_pos_cart');
      try {
        window.history.replaceState(null, '', window.location.pathname);
      } catch (_) { }
      setUser(null);
      setToken('');
    }
  };

  // Persist currentView and sync URL hash on view change
  useEffect(() => {
    if (currentView) {
      try {
        localStorage.setItem('ARISO_RETAIL_CURRENT_VIEW', currentView);
        localStorage.setItem('ariso_current_view', currentView);
        const currentHashBase = window.location.hash.split('?')[0].replace(/^#\/?/, '').trim().toLowerCase();
        if (currentHashBase !== currentView) {
          const searchPart = window.location.hash.includes('?') ? `?${window.location.hash.split('?')[1]}` : '';
          window.history.replaceState(null, '', `#/${currentView}${searchPart}`);
        }
      } catch (e) { }
    }
  }, [currentView]);

  // Handle browser back/forward buttons
  useEffect(() => {
    const handleHashChange = () => {
      try {
        const cleanHash = window.location.hash.replace(/^#\/?/, '').split('?')[0].split('/')[0].trim().toLowerCase();
        if (cleanHash && VALID_VIEWS.includes(cleanHash)) {
          setCurrentView(cleanHash);
        }
      } catch (e) { }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    const syncSessionAndCatalog = async () => {
      const savedToken = localStorage.getItem('ARISO_RETAIL_TOKEN') || localStorage.getItem('pos_token');
      const savedUser = localStorage.getItem('ARISO_RETAIL_USER') || localStorage.getItem('pos_user');
      if (!savedToken || !savedUser) {
        return;
      }
      if (savedToken.startsWith('OFFLINE_TOKEN_')) {
        return;
      }

      try {
        const parsedUser = JSON.parse(savedUser);
        if (parsedUser.role === 'super_admin' || parsedUser.role === 'superadmin') {
          setCurrentView('superadmin');
        } else if (parsedUser.role === 'warehouse_manager') {
          setCurrentView(prev => prev === 'pos' ? 'warehouse' : prev);
        }

        // Validate session with backend server in background if online
        try {
          const res = await apiFetch('/api/auth/me');
          if (res && res.ok) {
            const data = await res.json();
            if (data.user) {
              setUser(data.user);
              localStorage.setItem('ARISO_RETAIL_USER', JSON.stringify(data.user));
              localStorage.setItem('pos_user', JSON.stringify(data.user));
            }
            // Background preload / sync catalog (store tenants only)
            if (!['super_admin', 'superadmin'].includes(data.user?.role)) {
              SyncService.downloadLatestCatalog(savedToken).catch(() => { });
            }
          } else if (res && (res.status === 401 || res.status === 403)) {
            console.warn('[Session Sync] Server returned status', res.status, '- session is expired or invalid. Resetting to login.');
            handleLogout();
          } else {
            console.warn('[Session Sync] Server status:', res?.status, '- maintaining persistent session.');
          }
        } catch (netErr) {
          console.warn('[Session Sync] Offline or server unreachable, maintaining local offline session:', netErr.message);
        }
      } catch (e) {
        console.error('Session sync error:', e);
      }
    };

    syncSessionAndCatalog();

    const handleSessionExpired = (e) => {
      // Guard: strictly ensure the forced-logout flow executes only ONCE
      if (isHandlingSessionExpiryRef.current) return;

      const reason = e?.detail?.reason;
      let msg = 'You have been logged out because your account was logged in from another device.';
      if (reason === 'USER_INACTIVE') {
        msg = 'Your account is currently inactive. Please contact the administrator.';
      } else if (reason === 'TOKEN_EXPIRED') {
        msg = 'Your session has expired. Please sign in again.';
      }

      const wasLoggedIn = Boolean(tokenRef.current && userRef.current);

      // 1. Cancel background auto-sync and intervals immediately
      try {
        SyncService.stopAutoSync();
      } catch (_) { }

      // 2. Clear credentials and session tokens from storage immediately
      try {
        localStorage.removeItem('ARISO_RETAIL_TOKEN');
        localStorage.removeItem('ARISO_RETAIL_REFRESH_TOKEN');
        localStorage.removeItem('ARISO_RETAIL_USER');
        localStorage.removeItem('pos_token');
        localStorage.removeItem('pos_refresh_token');
        localStorage.removeItem('pos_user');
        localStorage.removeItem('ARISO_RETAIL_CURRENT_VIEW');
        localStorage.removeItem('ariso_current_view');
        localStorage.removeItem('ariso_admin_active_tab');
        localStorage.removeItem('ariso_admin_inventory_subtab');
        localStorage.removeItem('ariso_admin_gst_subtab');
        localStorage.removeItem('ariso_pos_cart');
        sessionStorage.clear();
      } catch (_) { }

      // 3. Update router hash to #/login with replaceState so Back cannot re-enter protected routes
      try {
        window.history.replaceState(null, '', '#/login');
      } catch (_) { }

      // 4. Immediately clear React auth state to switch directly to the Login page
      setUser(null);
      setToken('');
      setCurrentView('pos');

      // 5. Present modal ONLY if user was actively logged in
      if (wasLoggedIn) {
        isHandlingSessionExpiryRef.current = true;
        setSessionConflictModal({
          open: true,
          message: msg,
          reason
        });
      }
    };

    const handleTokenRefreshed = (e) => {
      if (e.detail?.token) {
        setToken(e.detail.token);
      }
      if (e.detail?.user) {
        setUser(e.detail.user);
      }
    };

    window.addEventListener('auth_session_expired', handleSessionExpired);
    window.addEventListener('auth_token_refreshed', handleTokenRefreshed);

    return () => {
      window.removeEventListener('auth_session_expired', handleSessionExpired);
      window.removeEventListener('auth_token_refreshed', handleTokenRefreshed);
    };
  }, []);

  useEffect(() => {
    if (!token) return;

    const checkTenantStatus = async () => {
      try {
        const res = await apiFetch('/api/auth/me');
        if (res && res.ok) {
          const data = await res.json();
          if (data.user) {
            setUser(prev => {
              if (!prev) return data.user;
              if (
                prev.subscription_status !== data.user.subscription_status ||
                prev.is_subscription_expired !== data.user.is_subscription_expired ||
                String(prev.subscription_expires_at || '') !== String(data.user.subscription_expires_at || '') ||
                prev.feature_serial_numbers !== data.user.feature_serial_numbers ||
                prev.reconciliation_enabled !== data.user.reconciliation_enabled ||
                String(prev.support_contact_number || '') !== String(data.user.support_contact_number || '')
              ) {
                const updated = { ...prev, ...data.user };
                localStorage.setItem('ARISO_RETAIL_USER', JSON.stringify(updated));
                localStorage.setItem('pos_user', JSON.stringify(updated));
                return updated;
              }
              return prev;
            });
          }
        }
      } catch (e) {
        // network or offline, ignore
      }
    };

    checkTenantStatus();
    const interval = setInterval(checkTenantStatus, 15000);
    window.addEventListener('focus', checkTenantStatus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', checkTenantStatus);
    };
  }, [token]);

  useEffect(() => {
    if (!token) {
      setReceiptSettings(null);
      return;
    }

    const hydrateCachedReceipt = async () => {
      try {
        const cached = await db.settings.get('receipt_settings').catch(() => null);
        if (cached?.value) {
          setReceiptSettings(prev => prev || cached.value);
          return;
        }
        const lsRaw = getTenantItem('ariso_offline_receipt_settings');
        if (lsRaw) {
          const parsed = JSON.parse(lsRaw);
          if (parsed && typeof parsed === 'object') {
            setReceiptSettings(prev => prev || parsed);
          }
        }
      } catch (_) { }
    };

    const fetchReceipt = async () => {
      try {
        const res = await apiFetch('/api/settings/receipt');
        if (res.ok) {
          const data = await res.json();
          setReceiptSettings(data);
          await db.settings.put({ key: 'receipt_settings', value: data }).catch(() => { });
          try {
            setTenantItem('ariso_offline_receipt_settings', JSON.stringify(data));
          } catch (_) { }
        }
      } catch (err) {
        console.warn('[App] Failed to fetch receipt settings:', err);
      }
    };

    hydrateCachedReceipt().then(fetchReceipt);

    const fetchKeys = async () => {
      try {
        const kb = await fetchKeybindingsFromServer();
        if (kb) setKeybindings(kb);
      } catch (_) { }
    };
    fetchKeys();

    const handleReceiptUpdated = (e) => {
      if (e.detail && typeof e.detail === 'object') {
        setReceiptSettings(e.detail);
      }
    };
    const handleKeybindingsUpdated = (e) => {
      if (e.detail && typeof e.detail === 'object') {
        setKeybindings(e.detail);
      }
    };
    const handleRemoteKeybindingsChanged = () => {
      fetchKeys();
    };
    const handleFocusRefresh = () => {
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        fetchReceipt();
        fetchKeys();
      }
    };
    const handleVisibilityRefresh = () => {
      if (document.visibilityState === 'visible') {
        handleFocusRefresh();
      }
    };

    window.addEventListener('receipt_settings_updated', handleReceiptUpdated);
    window.addEventListener('keybindings_updated', handleKeybindingsUpdated);
    window.addEventListener('ariso_remote_keybindings_changed', handleRemoteKeybindingsChanged);
    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleVisibilityRefresh);
    return () => {
      window.removeEventListener('receipt_settings_updated', handleReceiptUpdated);
      window.removeEventListener('keybindings_updated', handleKeybindingsUpdated);
      window.removeEventListener('ariso_remote_keybindings_changed', handleRemoteKeybindingsChanged);
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
    };
  }, [token]);

  const [primaryColor, setPrimaryColor] = useState('#f97316');
  const [secondaryColor, setSecondaryColor] = useState('#10b981');
  const [dangerColor, setDangerColor] = useState('#ef4444');
  const [infoColor, setInfoColor] = useState('#3b82f6');

  useEffect(() => {
    fetchGlobalTheme();
    const handleThemeChanged = (e) => {
      if (e.detail?.primary_color) {
        setPrimaryColor(e.detail.primary_color);
        setSecondaryColor(e.detail.secondary_color || '#10b981');
        setDangerColor(e.detail.danger_color || '#ef4444');
        setInfoColor(e.detail.info_color || '#3b82f6');
        applyThemeToCssVariables(e.detail.primary_color, e.detail.secondary_color || '#10b981');
      }
    };
    window.addEventListener('theme_changed', handleThemeChanged);
    return () => window.removeEventListener('theme_changed', handleThemeChanged);
  }, []);

  const fetchGlobalTheme = async () => {
    try {
      const res = await apiFetch('/api/theme/config');
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.primary_color) {
        setPrimaryColor(data.primary_color);
        setSecondaryColor(data.secondary_color || '#10b981');
        setDangerColor(data.danger_color || '#ef4444');
        setInfoColor(data.info_color || '#3b82f6');
        applyThemeToCssVariables(data.primary_color, data.secondary_color || '#10b981');
      }
    } catch (err) {
      console.warn('[App] Failed to fetch dynamic theme:', err);
    }
  };

  const muiTheme = createTheme({
    palette: {
      mode: themeMode,
      primary: {
        main: primaryColor,
        contrastText: '#ffffff'
      },
      secondary: {
        main: secondaryColor
      },
      error: {
        main: dangerColor
      },
      info: {
        main: infoColor
      },
      background: {
        default: themeMode === 'light' ? '#f8fafc' : '#0f172a',
        paper: themeMode === 'light' ? '#ffffff' : '#1e293b'
      }
    },
    typography: {
      fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    }
  });

  const toggleTheme = () => {
    setThemeMode(prev => (prev === 'light' ? 'dark' : 'light'));
  };


  const handleFocusModeChange = (isFocus) => {
    setPosFocusMode(isFocus);
    localStorage.setItem('pos_focus_mode', isFocus ? 'true' : 'false');
  };

  const userRole = (user?.role || '').toLowerCase();
  const isSuperAdmin = userRole === 'super_admin' || userRole === 'superadmin';
  const isAdminOrManager = userRole === 'admin' || userRole === 'manager';
  const isSalesman = userRole === 'salesman';
  const isWarehouseManager = userRole === 'warehouse_manager';

  const userPerms = React.useMemo(() => {
    if (Array.isArray(user?.permissions) && user.permissions.length > 0) return user.permissions;
    if (isSuperAdmin || userRole === 'admin') return ['all'];
    if (userRole === 'manager') return [
      'pos_billing', 'order_history', 'sales_orders', 'customers',
      'menu_items', 'categories', 'inventory', 'warehouse_dashboard', 'inventory_catalog',
      'warehouses', 'rack_management', 'stock_transfer', 'stock_receiving', 'stock_count',
      'stock_adjustment', 'stock_requests', 'stock_ledger', 'warehouse_reports',
      'reports', 'item_sales_report', 'bank_accounts', 'expenses', 'day_end',
      'payment_reconciliation', 'suppliers', 'printers', 'gst', 'settings'
    ];
    if (userRole === 'salesman') return ['pos_billing', 'sales_orders', 'customers', 'inventory', 'order_history'];
    if (userRole === 'warehouse_manager') return [
      'inventory', 'warehouse_dashboard', 'inventory_catalog', 'warehouses',
      'rack_management', 'stock_transfer', 'stock_receiving', 'stock_count',
      'stock_adjustment', 'stock_requests', 'stock_ledger', 'warehouse_reports',
      'suppliers', 'item_sales_report', 'sales_orders', 'customers'
    ];
    return ['pos_billing', 'order_history', 'day_end', 'customers'];
  }, [user?.permissions, userRole, isSuperAdmin]);

  const hasPosPermission = !isSuperAdmin && (userPerms.includes('pos_billing') || userPerms.includes('all'));
  const hasDayEndPermission = !isSuperAdmin && (isAdminOrManager || userPerms.includes('day_end') || userPerms.includes('all'));
  const hasReconciliationPermission = !isSuperAdmin && Boolean(user?.reconciliation_enabled) && (isAdminOrManager || userPerms.includes('payment_reconciliation') || userPerms.includes('all'));
  const hasAdminPanelPermission = !isSuperAdmin && (isAdminOrManager || userPerms.some(p => [
    'menu_items', 'categories', 'printers', 'reports', 'item_sales_report', 'inventory',
    'gst', 'settings', 'profile', 'staff', 'order_history', 'sales_orders', 'customers',
    'bank_accounts', 'expenses', 'day_end', 'payment_reconciliation', 'suppliers', 'serial_numbers'
  ].includes(p)));
  const hasSerialNumbersPermission = !isSuperAdmin && (user?.feature_serial_numbers !== false) && (userRole === 'admin' || userPerms.includes('serial_numbers') || userPerms.includes('all'));
  const hasCashierShiftPermission = !isSuperAdmin && !isSalesman && !isWarehouseManager;

  const navItems = React.useMemo(() => {
    return [
      isSuperAdmin && {
        id: 'superadmin',
        label: 'Super Admin',
        icon: <SecurityOutlinedIcon fontSize="small" />,
        onClick: () => setCurrentView('superadmin')
      },
      isWarehouseManager && {
        id: 'warehouse',
        label: 'Warehouse Suite',
        icon: <Inventory2OutlinedIcon fontSize="small" />,
        onClick: () => setCurrentView('warehouse')
      },
      hasPosPermission && {
        id: 'pos',
        label: 'POS Screen',
        icon: <ShoppingCartOutlinedIcon fontSize="small" />,
        onClick: () => setCurrentView('pos')
      },
      isSalesman && {
        id: 'inventory',
        label: 'Stock Inventory',
        icon: <Inventory2OutlinedIcon fontSize="small" />,
        onClick: () => setCurrentView('inventory')
      },
      (!isSuperAdmin && user?.feature_superbill && !isSalesman && !isWarehouseManager) && {
        id: 'superbill_billing',
        label: 'SuperBill Billing',
        icon: <ElectricBoltOutlinedIcon fontSize="small" />,
        onClick: () => setCurrentView('superbill_billing')
      },
      (!isSuperAdmin && user?.feature_superbill && !isSalesman && !isWarehouseManager) && {
        id: 'superbill_items',
        label: 'SuperBill Items',
        icon: <Inventory2OutlinedIcon fontSize="small" />,
        onClick: () => setCurrentView('superbill_items')
      },
      hasCashierShiftPermission && {
        id: 'cashier',
        label: 'Cashier Shift',
        icon: <PointOfSaleOutlinedIcon fontSize="small" />,
        onClick: () => setCurrentView('cashier')
      },
      hasAdminPanelPermission && {
        id: 'admin',
        label: 'Admin Panel',
        icon: <AdminPanelSettingsOutlinedIcon fontSize="small" />,
        onClick: () => setCurrentView('admin')
      },
      hasDayEndPermission && {
        id: 'day_end',
        label: 'Day End',
        icon: <VerifiedIcon fontSize="small" />,
        onClick: () => setCurrentView('day_end')
      },
      hasReconciliationPermission && {
        id: 'payment_reconciliation',
        label: 'Reconciliation',
        icon: <ArrowRightLeft size={16} />,
        onClick: () => setCurrentView('payment_reconciliation')
      },
      hasSerialNumbersPermission && {
        id: 'serial_numbers',
        label: 'Serial Numbers',
        icon: <Tag size={16} />,
        onClick: () => setCurrentView('serial_numbers')
      }
    ].filter(Boolean);
  }, [
    isSuperAdmin, isWarehouseManager, hasPosPermission, isSalesman,
    user?.feature_superbill, hasCashierShiftPermission, hasAdminPanelPermission,
    hasDayEndPermission, hasReconciliationPermission, hasSerialNumbersPermission
  ]);

  const { visibleNavItems, overflowNavItems } = React.useMemo(() => {
    const maxVisible = isNarrowDesktop ? 2 : (isMidScreen ? 3 : 4);
    if (navItems.length <= maxVisible) {
      return { visibleNavItems: navItems, overflowNavItems: [] };
    }
    const activeIndex = navItems.findIndex(i => i.id === currentView);
    if (activeIndex >= maxVisible) {
      const visible = [...navItems.slice(0, maxVisible - 1), navItems[activeIndex]];
      const overflow = navItems.filter(item => !visible.some(v => v.id === item.id));
      return { visibleNavItems: visible, overflowNavItems: overflow };
    }
    return {
      visibleNavItems: navItems.slice(0, maxVisible),
      overflowNavItems: navItems.slice(maxVisible)
    };
  }, [navItems, isNarrowDesktop, isMidScreen, currentView]);

  const parseDateNormalized = (d) => {
    if (!d) return null;
    if (d instanceof Date) return isNaN(d.getTime()) ? null : d;
    const str = String(d).trim();
    const isoStr = str.includes(' ') && !str.includes('T') ? str.replace(' ', 'T') : str;
    const date = new Date(isoStr);
    return isNaN(date.getTime()) ? null : date;
  };

  const isAccountExpired = React.useMemo(() => {
    if (isSuperAdmin) return false;
    if (user?.subscription_status === 'expired') return true;
    if (user?.is_subscription_expired) return true;
    if (user?.subscription_expires_at) {
      const exp = parseDateNormalized(user.subscription_expires_at);
      if (exp && exp.getTime() < Date.now()) {
        return true;
      }
    }
    return false;
  }, [isSuperAdmin, user?.subscription_status, user?.is_subscription_expired, user?.subscription_expires_at]);

  const preExpiryInfo = React.useMemo(() => {
    if (isSuperAdmin || isAccountExpired) return null;
    if (!user?.subscription_expires_at) return null;

    const exp = parseDateNormalized(user.subscription_expires_at);
    if (!exp) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(exp);
    target.setHours(0, 0, 0, 0);

    const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays >= 0 && diffDays <= 10) {
      const isUrgentFinalDay = diffDays <= 1;
      const message = diffDays === 0
        ? 'Your subscription will expire today'
        : (diffDays === 1
          ? 'Your subscription will expire in 1 day'
          : `Your subscription will expire in ${diffDays} days`);

      return {
        daysRemaining: diffDays,
        isUrgentFinalDay,
        message
      };
    }

    return null;
  }, [isSuperAdmin, isAccountExpired, user?.subscription_expires_at]);

  const expiredBannerText = React.useMemo(() => {
    const base = 'Your account has expired. Please contact support to renew.';
    const phone = String(user?.support_contact_number || '').trim();
    if (!phone) return base;
    return `${base} Mouse and keyboard will not work until you renew. Call ${phone} to renew.`;
  }, [user?.support_contact_number]);

  const contentLockRef = React.useRef(null);

  // Hard lock: when expired, make the page content inert (no focus/clicks) and swallow
  // all keyboard / pointer events that do not originate from the header or banner.
  useEffect(() => {
    const el = contentLockRef.current;
    if (!isAccountExpired) {
      if (el) el.removeAttribute('inert');
      return undefined;
    }
    if (el) el.setAttribute('inert', '');
    try {
      const active = document.activeElement;
      if (active && active !== document.body && el && el.contains(active)) active.blur();
    } catch (_) { }

    const isAllowedTarget = (target) =>
      target && target.closest && target.closest('header, [role="presentation"], [data-expiry-allow]');

    const block = (e) => {
      if (isAllowedTarget(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };
    const events = ['keydown', 'keyup', 'keypress', 'click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'wheel', 'paste', 'input'];
    events.forEach(ev => window.addEventListener(ev, block, true));
    return () => {
      events.forEach(ev => window.removeEventListener(ev, block, true));
      if (contentLockRef.current) contentLockRef.current.removeAttribute('inert');
    };
  }, [isAccountExpired]);
  const renderSessionConflictDialog = () => (
    <Dialog
      open={Boolean(sessionConflictModal.open)}
      onClose={(e, reason) => {
        if (reason !== 'backdropClick') {
          handleDismissSessionConflict();
        }
      }}
      maxWidth="xs"
      fullWidth
      disableEscapeKeyDown={false}
      PaperProps={{
        sx: {
          borderRadius: 3,
          p: 1.5,
          textAlign: 'center',
          boxShadow: '0 24px 48px -12px rgba(0,0,0,0.4)',
          border: '1px solid #fde68a'
        }
      }}
    >
      <DialogTitle sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5, pt: 2, pb: 1 }}>
        <Box sx={{
          width: 56,
          height: 56,
          borderRadius: '50%',
          bgcolor: '#fffbeb',
          color: '#d97706',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: '2px solid #fde68a'
        }}>
          <AlertTriangle size={32} />
        </Box>
        <Typography variant="h6" fontWeight={700} color="text.primary">
          Session Expired
        </Typography>
      </DialogTitle>
      <DialogContent sx={{ pb: 2 }}>
        <Typography variant="body1" color="text.secondary" sx={{ fontSize: '0.95rem', lineHeight: 1.5 }}>
          {sessionConflictModal.message}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'center', pb: 2, px: 3 }}>
        <Button
          id="session-conflict-ok-btn"
          variant="contained"
          fullWidth
          size="large"
          onClick={handleDismissSessionConflict}
          sx={{
            bgcolor: '#f59e0b',
            '&:hover': { bgcolor: '#d97706' },
            color: '#ffffff',
            fontWeight: 700,
            borderRadius: 2,
            py: 1.2,
            fontSize: '1rem',
            textTransform: 'none',
            boxShadow: '0 4px 12px rgba(245, 158, 11, 0.35)'
          }}
        >
          OK
        </Button>
      </DialogActions>
    </Dialog>
  );

  // 0. Public Customer Storefront (Subdomain or ?store= query param)
  if (storeSubdomain && !isStaffLoginMode) {
    return (
      <NotificationProvider>
        <ThemeProvider theme={muiTheme}>
          <CssBaseline />
          <React.Suspense fallback={
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', gap: 2, bgcolor: '#f8fafc' }}>
              <CircularProgress color="primary" />
              <Typography variant="body2" color="text.secondary">Loading store...</Typography>
            </Box>
          }>
            <StorefrontApp
              subdomain={storeSubdomain}
              onOpenStaffLogin={() => setIsStaffLoginMode(true)}
            />
          </React.Suspense>
        </ThemeProvider>
      </NotificationProvider>
    );
  }

  if (!token || !user) {
    return (
      <NotificationProvider>
        <ThemeProvider theme={muiTheme}>
          <CssBaseline />
          {storeSubdomain && (
            <Box sx={{ bgcolor: '#0f172a', py: 1, px: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="caption" sx={{ color: '#94a3b8', fontWeight: 600 }}>
                Staff Terminal &middot; {storeSubdomain}.arisopos.in
              </Typography>
              <Button
                size="small"
                variant="text"
                onClick={() => setIsStaffLoginMode(false)}
                sx={{ color: '#38bdf8', textTransform: 'none', fontWeight: 700, fontSize: '0.78rem' }}
              >
                &larr; Back to Online Store
              </Button>
            </Box>
          )}
          <Login onLoginSuccess={(u, t) => {
            isHandlingSessionExpiryRef.current = false;
            resetForceLogoutFlag();
            setUser(u);
            setToken(t);
            let targetView = 'pos';
            const cleanHash = window.location.hash.replace(/^#\/?/, '').split('?')[0].split('/')[0].trim().toLowerCase();
            const savedV = localStorage.getItem('ARISO_RETAIL_CURRENT_VIEW') || localStorage.getItem('ariso_current_view');
            const candidate = (cleanHash && VALID_VIEWS.includes(cleanHash)) ? cleanHash : (savedV && VALID_VIEWS.includes(savedV) ? savedV : null);
            if (candidate) {
              targetView = candidate;
            } else if (u.role === 'super_admin' || u.role === 'superadmin') {
              targetView = 'superadmin';
            } else if (u.role === 'warehouse_manager') {
              targetView = 'warehouse';
            }
            setCurrentView(targetView);
          }} />
          {renderSessionConflictDialog()}
        </ThemeProvider>
      </NotificationProvider>
    );
  }

  return (
    <LanguageProvider>
      <NotificationProvider>
        <DataRefreshProvider token={token}>
          <ThemeProvider theme={muiTheme}>
            <CssBaseline />

            <ChangePasswordModal
              open={Boolean(user?.must_change_password)}
              onPasswordChanged={(updatedUser) => setUser(updatedUser)}
            />
            <LanguageSelectorModal
              isOpen={languageModalVisible}
              onClose={() => setLanguageModalVisible(false)}
            />
            <KeyboardHelpModal
              isOpen={keyboardHelpVisible}
              onClose={() => setKeyboardHelpVisible(false)}
              keybindings={keybindings}
            />

            <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh', width: '100vw', overflow: 'hidden' }}>
              {/* Header Bar */}
              {!posFocusMode && (
                <AppBar
                  position="static"
                  color="default"
                  elevation={0}
                  sx={{
                    bgcolor: 'background.paper',
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                    position: isAccountExpired ? 'relative' : undefined,
                    zIndex: (theme) => theme.zIndex.appBar
                  }}
                >
                  <Toolbar
                    variant="dense"
                    disableGutters
                    sx={{
                      height: { xs: 52, md: 56 },
                      minHeight: { xs: 52, md: 56 },
                      maxHeight: { xs: 52, md: 56 },
                      px: { xs: 1.5, sm: 2, lg: 3 },
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: { xs: 1, sm: 1.5, lg: 2 }
                    }}
                  >
                    {/* 1. Left Side: Brand Logo & Full Business Name */}
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        flexShrink: 0,
                        minWidth: 0,
                        maxWidth: { xs: 190, sm: 230, md: 220, lg: 250 },
                        cursor: 'pointer',
                        userSelect: 'none'
                      }}
                      onClick={() => {
                        if (hasPosPermission) setCurrentView('pos');
                        else if (isSuperAdmin) setCurrentView('superadmin');
                      }}
                    >
                      <Box
                        component="img"
                        src={isSuperAdmin ? retailLogo : (resolveImageUrl(user?.restaurant_logo_url) || retailLogo)}
                        alt="Ariso Retail"
                        sx={{
                          width: { xs: 28, md: 32 },
                          height: { xs: 28, md: 32 },
                          borderRadius: 1.5,
                          objectFit: 'contain',
                          border: '1px solid',
                          borderColor: 'divider',
                          p: 0.25,
                          bgcolor: '#ffffff'
                        }}
                        onError={(e) => { e.target.src = retailLogo; }}
                      />
                      <Typography
                        variant="subtitle1"
                        sx={{
                          fontWeight: 800,
                          fontSize: { xs: '0.88rem', sm: '0.96rem' },
                          color: 'text.primary',
                          whiteSpace: 'nowrap',
                          letterSpacing: '-0.02em',
                          maxWidth: { xs: 140, sm: 180, md: 175, lg: 210 },
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        {isSuperAdmin ? 'Ariso Retail Enterprise' : (user?.restaurant_name || 'Ariso Retail Flagship')}
                      </Typography>
                      {isSuperAdmin && (
                        <Chip
                          label="SUPER ADMIN"
                          color="secondary"
                          size="small"
                          icon={<SecurityOutlinedIcon fontSize="small" />}
                          sx={{ fontWeight: 800, fontSize: '0.65rem', height: 22, ml: 0.5, display: { xs: 'none', sm: 'inline-flex' } }}
                        />
                      )}
                      {isAccountExpired && (
                        <Chip
                          label="EXPIRED"
                          color="error"
                          size="small"
                          sx={{ fontWeight: 900, fontSize: '0.65rem', height: 22, ml: 0.5 }}
                        />
                      )}
                      {preExpiryInfo && (
                        <Chip
                          label={preExpiryInfo.daysRemaining === 0 ? 'EXPIRES TODAY' : `EXPIRES IN ${preExpiryInfo.daysRemaining}D`}
                          color="error"
                          size="small"
                          sx={{
                            fontWeight: 900,
                            fontSize: '0.65rem',
                            height: 22,
                            ml: 0.5,
                            animation: preExpiryInfo.isUrgentFinalDay ? 'bannerPulse 1.5s infinite ease-in-out' : 'none'
                          }}
                        />
                      )}
                    </Box>

                    {/* 2. Center: Desktop Navigation Bar (nowrap, compact, never clips left edge) */}
                    {!isMobile && (
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: { md: 0.5, lg: 0.75 },
                          flex: 1,
                          justifyContent: 'flex-start',
                          minWidth: 0,
                          overflowX: 'auto',
                          overflowY: 'hidden',
                          '&::-webkit-scrollbar': { display: 'none' },
                          scrollbarWidth: 'none'
                        }}
                      >
                        {visibleNavItems.map(item => {
                          const isActive = currentView === item.id;
                          return (
                            <Button
                              key={item.id}
                              onClick={item.onClick}
                              startIcon={item.icon}
                              sx={{
                                height: 34,
                                minHeight: 34,
                                px: { md: 1.2, lg: 1.6 },
                                borderRadius: '8px',
                                textTransform: 'none',
                                whiteSpace: 'nowrap',
                                fontSize: '0.84rem',
                                fontWeight: isActive ? 700 : 500,
                                color: isActive
                                  ? '#ea580c'
                                  : (themeMode === 'dark' ? '#94a3b8' : '#475569'),
                                bgcolor: isActive
                                  ? (themeMode === 'dark' ? 'rgba(234, 88, 12, 0.16)' : 'rgba(234, 88, 12, 0.08)')
                                  : 'transparent',
                                border: '1px solid',
                                borderColor: isActive
                                  ? (themeMode === 'dark' ? 'rgba(234, 88, 12, 0.35)' : 'rgba(234, 88, 12, 0.22)')
                                  : 'transparent',
                                boxShadow: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 0.75,
                                flexShrink: 0,
                                transition: 'all 0.15s ease-in-out',
                                '&:hover': {
                                  bgcolor: isActive
                                    ? (themeMode === 'dark' ? 'rgba(234, 88, 12, 0.22)' : 'rgba(234, 88, 12, 0.14)')
                                    : (themeMode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)'),
                                  color: isActive ? '#ea580c' : (themeMode === 'dark' ? '#f8fafc' : '#0f172a'),
                                  borderColor: isActive
                                    ? (themeMode === 'dark' ? 'rgba(234, 88, 12, 0.45)' : 'rgba(234, 88, 12, 0.32)')
                                    : 'transparent'
                                },
                                '& .MuiButton-startIcon': {
                                  mr: 0.25,
                                  ml: 0,
                                  color: isActive ? '#ea580c' : (themeMode === 'dark' ? '#94a3b8' : '#64748b'),
                                  display: 'flex',
                                  alignItems: 'center'
                                }
                              }}
                            >
                              {item.label}
                            </Button>
                          );
                        })}

                        {/* Responsive "More" Dropdown on mid-size screens */}
                        {overflowNavItems.length > 0 && (
                          <>
                            <Button
                              onClick={(e) => setAnchorElMore(e.currentTarget)}
                              endIcon={<ChevronDown size={14} />}
                              sx={{
                                height: 34,
                                minHeight: 34,
                                px: 1.25,
                                borderRadius: '8px',
                                textTransform: 'none',
                                whiteSpace: 'nowrap',
                                fontSize: '0.84rem',
                                fontWeight: 600,
                                color: overflowNavItems.some(i => i.id === currentView) ? '#ea580c' : 'text.secondary',
                                bgcolor: overflowNavItems.some(i => i.id === currentView) ? 'rgba(234, 88, 12, 0.08)' : 'transparent',
                                border: '1px solid',
                                borderColor: overflowNavItems.some(i => i.id === currentView) ? 'rgba(234, 88, 12, 0.22)' : 'transparent',
                                flexShrink: 0,
                                '&:hover': { bgcolor: 'action.hover' }
                              }}
                            >
                              More
                            </Button>
                            <Menu
                              anchorEl={anchorElMore}
                              open={Boolean(anchorElMore)}
                              onClose={() => setAnchorElMore(null)}
                              anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                              transformOrigin={{ vertical: 'top', horizontal: 'left' }}
                              slotProps={{
                                paper: {
                                  elevation: 4,
                                  sx: { minWidth: 180, borderRadius: 2, mt: 0.5, p: 0.5 }
                                }
                              }}
                            >
                              {overflowNavItems.map(item => (
                                <MenuItem
                                  key={item.id}
                                  onClick={() => { item.onClick(); setAnchorElMore(null); }}
                                  sx={{
                                    borderRadius: 1.5,
                                    py: 1,
                                    px: 1.5,
                                    fontWeight: currentView === item.id ? 700 : 500,
                                    fontSize: '0.85rem',
                                    color: currentView === item.id ? '#ea580c' : 'text.primary',
                                    bgcolor: currentView === item.id ? 'rgba(234, 88, 12, 0.08)' : 'transparent',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 1.25,
                                    '&:hover': {
                                      bgcolor: currentView === item.id ? 'rgba(234, 88, 12, 0.14)' : 'action.hover'
                                    }
                                  }}
                                >
                                  {item.icon} {item.label}
                                </MenuItem>
                              ))}
                            </Menu>
                          </>
                        )}
                      </Box>
                    )}

                    {/* 3. Right Side: Desktop (Status, User Menu, Theme, Logout) */}
                    <Box sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', gap: 1.5, flexShrink: 0 }}>
                      {/* Pricing Mode Toggle: Retail vs Wholesale */}
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          bgcolor: themeMode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
                          p: '3px',
                          borderRadius: '10px',
                          border: '1px solid',
                          borderColor: themeMode === 'dark' ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)'
                        }}
                        title="Pricing Mode for POS Billing and Sales Orders"
                      >
                        <Button
                          size="small"
                          onClick={() => handleGlobalPricingModeChange('retail')}
                          sx={{
                            px: 1.2,
                            py: 0.25,
                            minWidth: 'auto',
                            height: 26,
                            borderRadius: '8px',
                            fontSize: '0.72rem',
                            fontWeight: pricingMode === 'retail' ? 800 : 600,
                            textTransform: 'none',
                            bgcolor: pricingMode === 'retail' ? (themeMode === 'dark' ? 'primary.main' : '#ea580c') : 'transparent',
                            color: pricingMode === 'retail' ? '#fff' : 'text.secondary',
                            boxShadow: pricingMode === 'retail' ? '0 1px 3px rgba(234, 88, 12, 0.35)' : 'none',
                            '&:hover': {
                              bgcolor: pricingMode === 'retail' ? (themeMode === 'dark' ? 'primary.dark' : '#c2410c') : 'action.hover'
                            }
                          }}
                        >
                          Retail
                        </Button>
                        <Button
                          size="small"
                          onClick={() => handleGlobalPricingModeChange('wholesale')}
                          sx={{
                            px: 1.2,
                            py: 0.25,
                            minWidth: 'auto',
                            height: 26,
                            borderRadius: '8px',
                            fontSize: '0.72rem',
                            fontWeight: pricingMode === 'wholesale' ? 800 : 600,
                            textTransform: 'none',
                            bgcolor: pricingMode === 'wholesale' ? '#9333ea' : 'transparent',
                            color: pricingMode === 'wholesale' ? '#fff' : 'text.secondary',
                            boxShadow: pricingMode === 'wholesale' ? '0 1px 3px rgba(147, 51, 234, 0.35)' : 'none',
                            '&:hover': {
                              bgcolor: pricingMode === 'wholesale' ? '#7e22ce' : 'action.hover'
                            }
                          }}
                        >
                          Wholesale
                        </Button>
                      </Box>

                      {/* Network / Offline Sync Status */}
                      <Box
                        onClick={() => { if (netStatus.pendingCount > 0) SyncService.syncPendingOrders(token); }}
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.75,
                          px: 1.2,
                          py: 0.4,
                          borderRadius: 4,
                          bgcolor: netStatus.isOnline
                            ? (netStatus.pendingCount > 0 ? 'warning.light' : (themeMode === 'dark' ? 'rgba(34, 197, 94, 0.15)' : '#ecfdf5'))
                            : (themeMode === 'dark' ? 'rgba(239, 68, 68, 0.15)' : '#fef2f2'),
                          border: '1px solid',
                          borderColor: netStatus.isOnline
                            ? (netStatus.pendingCount > 0 ? 'warning.main' : (themeMode === 'dark' ? 'rgba(34, 197, 94, 0.3)' : '#bbf7d0'))
                            : (themeMode === 'dark' ? 'rgba(239, 68, 68, 0.3)' : '#fecaca'),
                          cursor: netStatus.pendingCount > 0 ? 'pointer' : 'default',
                          userSelect: 'none'
                        }}
                        title={netStatus.isOnline ? (netStatus.pendingCount > 0 ? 'Click to sync pending orders' : 'System Online') : 'System Offline (Local DB)'}
                      >
                        <Box
                          sx={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            bgcolor: netStatus.isOnline ? (netStatus.pendingCount > 0 ? '#f59e0b' : '#16a34a') : '#dc2626'
                          }}
                        />
                        <Typography
                          variant="caption"
                          sx={{
                            fontWeight: 700,
                            fontSize: '0.74rem',
                            color: netStatus.isOnline ? (netStatus.pendingCount > 0 ? '#b45309' : '#15803d') : '#b91c1c'
                          }}
                        >
                          {netStatus.isSyncing ? 'Syncing...' : (netStatus.pendingCount > 0 ? `${netStatus.pendingCount} P` : (netStatus.isOnline ? 'Online' : 'Offline'))}
                        </Typography>
                      </Box>

                      {/* User Profile trigger with dropdown */}
                      <Box
                        onClick={(e) => setAnchorElUserMenu(e.currentTarget)}
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.75,
                          cursor: 'pointer',
                          px: 1,
                          py: 0.4,
                          borderRadius: 1.5,
                          border: '1px solid transparent',
                          transition: 'all 0.15s ease',
                          '&:hover': { bgcolor: 'action.hover', borderColor: 'divider' }
                        }}
                      >
                        <Box sx={{ textAlign: 'right', display: 'flex', flexDirection: 'column' }}>
                          <Typography variant="body2" sx={{ fontWeight: 700, fontSize: '0.82rem', lineHeight: 1.2, color: 'text.primary', whiteSpace: 'nowrap' }}>
                            {user?.name || (isSuperAdmin ? 'Super Administrator' : 'User')}
                          </Typography>
                          <Typography variant="caption" sx={{ fontWeight: 600, fontSize: '0.68rem', textTransform: 'uppercase', color: isSuperAdmin ? 'secondary.main' : 'text.secondary', whiteSpace: 'nowrap' }}>
                            {isSuperAdmin ? 'Super Admin' : (user?.role === 'warehouse_manager' ? 'Warehouse Manager' : (user?.role || 'Staff'))}
                          </Typography>
                        </Box>
                        <ChevronDown size={14} color="#64748b" />
                      </Box>

                      {/* User Settings Dropdown */}
                      <Menu
                        anchorEl={anchorElUserMenu}
                        open={Boolean(anchorElUserMenu)}
                        onClose={() => setAnchorElUserMenu(null)}
                        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                        slotProps={{
                          paper: {
                            elevation: 4,
                            sx: { minWidth: 220, borderRadius: 2, mt: 0.5, p: 0.5 }
                          }
                        }}
                      >
                        <Box sx={{ px: 2, py: 1.25, bgcolor: 'action.hover', borderRadius: 1.5, mb: 0.5 }}>
                          <Typography variant="body2" sx={{ fontWeight: 800 }}>
                            {user?.name || (isSuperAdmin ? 'Super Administrator' : 'User')}
                          </Typography>
                          <Typography variant="caption" sx={{ color: isSuperAdmin ? 'secondary.main' : '#ea580c', fontWeight: 700, textTransform: 'uppercase' }}>
                            {isSuperAdmin ? 'Super Admin Console' : (user?.role === 'warehouse_manager' ? 'Warehouse Manager' : (user?.role || 'Staff'))}
                          </Typography>
                          {!isSuperAdmin && user?.assigned_warehouse_name && (
                            <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontSize: '0.72rem', mt: 0.25 }}>
                              🏬 {user.assigned_warehouse_name}
                            </Typography>
                          )}
                        </Box>
                        <MenuItem onClick={() => { setAnchorElUserMenu(null); setLanguageModalVisible(true); }} sx={{ borderRadius: 1.5, py: 0.9, gap: 1.25, fontSize: '0.85rem' }}>
                          <LanguageOutlinedIcon fontSize="small" /> Language
                        </MenuItem>
                        <MenuItem onClick={() => { setAnchorElUserMenu(null); setKeyboardHelpVisible(true); }} sx={{ borderRadius: 1.5, py: 0.9, gap: 1.25, fontSize: '0.85rem' }}>
                          <KeyboardOutlinedIcon fontSize="small" /> Keyboard Shortcuts
                        </MenuItem>
                        <MenuItem onClick={() => { toggleTheme(); setAnchorElUserMenu(null); }} sx={{ borderRadius: 1.5, py: 0.9, gap: 1.25, fontSize: '0.85rem' }}>
                          {themeMode === 'light' ? <Brightness4Icon fontSize="small" /> : <Brightness7Icon fontSize="small" />}
                          {themeMode === 'light' ? 'Dark Mode' : 'Light Mode'}
                        </MenuItem>
                        <MenuItem onClick={() => { setAnchorElUserMenu(null); triggerManualUpdateCheck(); }} sx={{ borderRadius: 1.5, py: 0.9, gap: 1.25, fontSize: '0.85rem' }}>
                          <Rocket size={18} color="#ea580c" /> Check for Updates
                        </MenuItem>
                        <Divider sx={{ my: 0.5 }} />
                        <MenuItem onClick={() => { setAnchorElUserMenu(null); handleLogout(); }} sx={{ borderRadius: 1.5, py: 0.9, gap: 1.25, fontSize: '0.85rem', color: 'error.main', fontWeight: 600 }}>
                          <LogOutIcon fontSize="small" /> Logout
                        </MenuItem>
                      </Menu>

                      {/* Dark Mode Toggle Quick Icon */}
                      <Tooltip title={themeMode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'} arrow>
                        <IconButton
                          onClick={toggleTheme}
                          size="small"
                          sx={{
                            width: 34,
                            height: 34,
                            borderRadius: '8px',
                            border: '1px solid',
                            borderColor: 'divider',
                            color: 'text.secondary',
                            '&:hover': { bgcolor: 'action.hover', color: 'text.primary' }
                          }}
                        >
                          {themeMode === 'light' ? <Brightness4Icon fontSize="small" /> : <Brightness7Icon fontSize="small" />}
                        </IconButton>
                      </Tooltip>

                      {/* Direct Logout Icon Button */}
                      <Tooltip title="Logout / End Session" arrow>
                        <IconButton
                          onClick={handleLogout}
                          size="small"
                          sx={{
                            width: 34,
                            height: 34,
                            borderRadius: '8px',
                            color: '#ef4444',
                            border: '1px solid',
                            borderColor: 'divider',
                            '&:hover': { bgcolor: '#fef2f2', borderColor: '#fca5a5' }
                          }}
                        >
                          <LogOutIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Box>

                    {/* 4. Right Side: Mobile (Only Essentials: Online Badge + 44px Hamburger Button) */}
                    <Box sx={{ display: { xs: 'flex', md: 'none' }, alignItems: 'center', gap: 1 }}>
                      {/* Compact Status Dot */}
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.5,
                          px: 0.9,
                          py: 0.35,
                          borderRadius: 4,
                          bgcolor: netStatus.isOnline
                            ? (netStatus.pendingCount > 0 ? 'warning.light' : (themeMode === 'dark' ? 'rgba(34, 197, 94, 0.15)' : '#ecfdf5'))
                            : (themeMode === 'dark' ? 'rgba(239, 68, 68, 0.15)' : '#fef2f2'),
                          border: '1px solid',
                          borderColor: netStatus.isOnline
                            ? (netStatus.pendingCount > 0 ? 'warning.main' : (themeMode === 'dark' ? 'rgba(34, 197, 94, 0.3)' : '#bbf7d0'))
                            : (themeMode === 'dark' ? 'rgba(239, 68, 68, 0.3)' : '#fecaca')
                        }}
                      >
                        <Box
                          sx={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            bgcolor: netStatus.isOnline ? (netStatus.pendingCount > 0 ? '#f59e0b' : '#16a34a') : '#dc2626'
                          }}
                        />
                        <Typography
                          variant="caption"
                          sx={{
                            fontWeight: 700,
                            fontSize: '0.68rem',
                            color: netStatus.isOnline ? (netStatus.pendingCount > 0 ? '#b45309' : '#15803d') : '#b91c1c'
                          }}
                        >
                          {netStatus.isOnline ? 'Online' : 'Offline'}
                        </Typography>
                      </Box>

                      {/* 44px Hamburger Touch Target Button */}
                      <IconButton
                        onClick={() => setMobileDrawerOpen(true)}
                        sx={{
                          width: 44,
                          height: 44,
                          borderRadius: '10px',
                          border: '1px solid',
                          borderColor: 'divider',
                          bgcolor: 'background.paper',
                          color: 'text.primary',
                          '&:hover': { bgcolor: 'action.hover' }
                        }}
                      >
                        <MenuIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  </Toolbar>
                  {/* Pre-Expiry Countdown Banner or Expired Account Header Banner */}
                  {(isAccountExpired || preExpiryInfo) && (
                    <Box
                      sx={{
                        bgcolor: '#dc2626',
                        color: '#ffffff',
                        px: 2,
                        py: 0.85,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 1.25,
                        fontWeight: 700,
                        fontSize: { xs: '0.8rem', sm: '0.88rem' },
                        letterSpacing: '0.01em',
                        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2)',
                        textAlign: 'center',
                        animation: (!isAccountExpired && preExpiryInfo?.isUrgentFinalDay) ? 'bannerPulse 1.5s infinite ease-in-out' : 'none',
                        '@keyframes bannerPulse': {
                          '0%': {
                            backgroundColor: '#dc2626',
                            opacity: 1,
                            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2)'
                          },
                          '50%': {
                            backgroundColor: '#991b1b',
                            opacity: 0.88,
                            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2), 0 0 14px rgba(220, 38, 38, 0.8)'
                          },
                          '100%': {
                            backgroundColor: '#dc2626',
                            opacity: 1,
                            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2)'
                          }
                        }
                      }}
                    >
                      {isAccountExpired ? (
                        <>
                          <ShieldAlert size={18} style={{ flexShrink: 0 }} />
                          <span>{expiredBannerText}</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                          <span>{preExpiryInfo?.message}</span>
                        </>
                      )}
                    </Box>
                  )}
                </AppBar>
              )}

              {/* POS Focus Mode Banner (Pre-expiry countdown or Expired) */}
              {posFocusMode && (isAccountExpired || preExpiryInfo) && (
                <Box
                  sx={{
                    bgcolor: '#dc2626',
                    color: '#ffffff',
                    px: 2,
                    py: 0.85,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 1.25,
                    fontWeight: 700,
                    fontSize: { xs: '0.8rem', sm: '0.88rem' },
                    textAlign: 'center',
                    zIndex: 9999,
                    position: 'relative',
                    animation: (!isAccountExpired && preExpiryInfo?.isUrgentFinalDay) ? 'bannerPulse 1.5s infinite ease-in-out' : 'none',
                    '@keyframes bannerPulse': {
                      '0%': {
                        backgroundColor: '#dc2626',
                        opacity: 1
                      },
                      '50%': {
                        backgroundColor: '#991b1b',
                        opacity: 0.88
                      },
                      '100%': {
                        backgroundColor: '#dc2626',
                        opacity: 1
                      }
                    }
                  }}
                >
                  {isAccountExpired ? (
                    <>
                      <ShieldAlert size={18} style={{ flexShrink: 0 }} />
                      <span>{expiredBannerText}</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                      <span>{preExpiryInfo?.message}</span>
                    </>
                  )}
                </Box>
              )}

              {/* Mobile Navigation Drawer (Full touch targets, no text clipping) */}
              <Drawer
                anchor="right"
                open={mobileDrawerOpen}
                onClose={() => setMobileDrawerOpen(false)}
                slotProps={{
                  paper: {
                    sx: { width: 290, maxWidth: '85vw', display: 'flex', flexDirection: 'column' }
                  }
                }}
              >
                {/* Drawer Header */}
                <Box sx={{ p: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Box
                      component="img"
                      src={isSuperAdmin ? retailLogo : (resolveImageUrl(user?.restaurant_logo_url) || retailLogo)}
                      onError={(e) => { e.currentTarget.src = retailLogo; }}
                      alt="Ariso"
                      sx={{ width: 26, height: 26, borderRadius: 1, objectFit: 'contain' }}
                    />
                    <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                      {isSuperAdmin ? 'Ariso Retail' : (user?.restaurant_name || 'Ariso Retail Flagship')}
                    </Typography>
                  </Box>
                  <IconButton size="small" onClick={() => setMobileDrawerOpen(false)} sx={{ width: 36, height: 36 }}>
                    <X size={18} />
                  </IconButton>
                </Box>

                {/* Mobile User Profile Card */}
                <Box sx={{ p: 2, bgcolor: 'action.hover', borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="body2" sx={{ fontWeight: 800 }}>
                    {user?.name || (isSuperAdmin ? 'Super Administrator' : 'User')}
                  </Typography>
                  <Typography variant="caption" sx={{ color: isSuperAdmin ? 'secondary.main' : '#ea580c', fontWeight: 700, textTransform: 'uppercase' }}>
                    {isSuperAdmin ? 'Super Admin Console' : (user?.role === 'warehouse_manager' ? 'Warehouse Manager' : (user?.role || 'Staff'))}
                  </Typography>
                  {!isSuperAdmin && user?.assigned_warehouse_name && (
                    <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontSize: '0.72rem', mt: 0.25 }}>
                      🏬 {user.assigned_warehouse_name}
                    </Typography>
                  )}
                  {isAccountExpired && (
                    <Chip
                      label="SUBSCRIPTION EXPIRED"
                      color="error"
                      size="small"
                      sx={{ fontWeight: 800, fontSize: '0.65rem', height: 20, mt: 0.75 }}
                    />
                  )}
                  {preExpiryInfo && (
                    <Chip
                      label={preExpiryInfo.daysRemaining === 0 ? 'EXPIRES TODAY' : `EXPIRES IN ${preExpiryInfo.daysRemaining} DAY${preExpiryInfo.daysRemaining === 1 ? '' : 'S'}`}
                      color="error"
                      size="small"
                      sx={{
                        fontWeight: 800,
                        fontSize: '0.65rem',
                        height: 20,
                        mt: 0.75,
                        animation: preExpiryInfo.isUrgentFinalDay ? 'bannerPulse 1.5s infinite ease-in-out' : 'none'
                      }}
                    />
                  )}
                </Box>

                {/* Mobile Pricing Mode Switcher */}
                <Box sx={{ px: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary' }}>
                    Pricing Mode:
                  </Typography>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      bgcolor: themeMode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
                      p: '2px',
                      borderRadius: '8px',
                      border: '1px solid',
                      borderColor: themeMode === 'dark' ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)'
                    }}
                  >
                    <Button
                      size="small"
                      onClick={() => handleGlobalPricingModeChange('retail')}
                      sx={{
                        px: 1.2,
                        py: 0.25,
                        minWidth: 'auto',
                        height: 26,
                        borderRadius: '6px',
                        fontSize: '0.72rem',
                        fontWeight: pricingMode === 'retail' ? 800 : 600,
                        textTransform: 'none',
                        bgcolor: pricingMode === 'retail' ? '#ea580c' : 'transparent',
                        color: pricingMode === 'retail' ? '#fff' : 'text.secondary'
                      }}
                    >
                      Retail
                    </Button>
                    <Button
                      size="small"
                      onClick={() => handleGlobalPricingModeChange('wholesale')}
                      sx={{
                        px: 1.2,
                        py: 0.25,
                        minWidth: 'auto',
                        height: 26,
                        borderRadius: '6px',
                        fontSize: '0.72rem',
                        fontWeight: pricingMode === 'wholesale' ? 800 : 600,
                        textTransform: 'none',
                        bgcolor: pricingMode === 'wholesale' ? '#9333ea' : 'transparent',
                        color: pricingMode === 'wholesale' ? '#fff' : 'text.secondary'
                      }}
                    >
                      Wholesale
                    </Button>
                  </Box>
                </Box>

                {/* Mobile Navigation List */}
                <List sx={{ px: 1, py: 1.5, flex: 1, overflowY: 'auto' }}>
                  {navItems.map(item => {
                    const isActive = currentView === item.id;
                    return (
                      <ListItem key={item.id} disablePadding sx={{ mb: 0.5 }}>
                        <ListItemButton
                          onClick={() => {
                            item.onClick();
                            setMobileDrawerOpen(false);
                          }}
                          sx={{
                            minHeight: 44,
                            borderRadius: 2,
                            fontWeight: isActive ? 700 : 500,
                            color: isActive ? '#c2410c' : 'text.primary',
                            bgcolor: isActive ? 'rgba(234, 88, 12, 0.09)' : 'transparent',
                            border: '1px solid',
                            borderColor: isActive ? 'rgba(234, 88, 12, 0.22)' : 'transparent',
                            '&:hover': {
                              bgcolor: isActive ? 'rgba(234, 88, 12, 0.14)' : 'action.hover'
                            }
                          }}
                        >
                          <ListItemIcon sx={{ minWidth: 36, color: isActive ? '#ea580c' : 'text.secondary' }}>
                            {item.icon}
                          </ListItemIcon>
                          <ListItemText
                            primary={item.label}
                            slotProps={{
                              primary: {
                                fontSize: '0.9rem',
                                fontWeight: isActive ? 700 : 500
                              }
                            }}
                          />
                        </ListItemButton>
                      </ListItem>
                    );
                  })}

                  {/* Admin Sidebar Sections inside Mobile Drawer (for <600px where icon rail is hidden) */}
                  {!isSuperAdmin && hasAdminPanelPermission && (
                    <>
                      <Divider sx={{ my: 1.25 }} />
                      {ADMIN_NAV_GROUPS.map((group) => (
                        <Box key={group.groupTitle} sx={{ mb: 1 }}>
                          <Typography
                            variant="caption"
                            sx={{
                              px: 1.5,
                              py: 0.5,
                              display: 'block',
                              fontWeight: 800,
                              fontSize: '0.68rem',
                              color: 'text.secondary',
                              textTransform: 'uppercase',
                              letterSpacing: 0.6
                            }}
                          >
                            {group.groupTitle}
                          </Typography>
                          {group.items.map((adminItem) => {
                            const IconComp = adminItem.icon;
                            const hashMatch = (typeof window !== 'undefined' ? window.location.hash : '').match(/tab=(\d+)/);
                            const currentAdminTab = hashMatch ? parseInt(hashMatch[1], 10) : 0;
                            const isOnAdmin = currentView === 'admin';
                            const isActiveAdmin = isOnAdmin && currentAdminTab === adminItem.tabId;
                            return (
                              <ListItem key={`mob-adm-${adminItem.tabId}`} disablePadding sx={{ mb: 0.25 }}>
                                <ListItemButton
                                  onClick={() => {
                                    setCurrentView('admin');
                                    window.location.hash = `#/admin?tab=${adminItem.tabId}`;
                                    window.dispatchEvent(new CustomEvent('ariso-admin-tab-change', { detail: { tabId: adminItem.tabId } }));
                                    setMobileDrawerOpen(false);
                                  }}
                                  sx={{
                                    minHeight: 44,
                                    borderRadius: 2,
                                    color: isActiveAdmin ? '#c2410c' : 'text.primary',
                                    bgcolor: isActiveAdmin ? 'rgba(234, 88, 12, 0.09)' : 'transparent',
                                    border: '1px solid',
                                    borderColor: isActiveAdmin ? 'rgba(234, 88, 12, 0.22)' : 'transparent',
                                  }}
                                >
                                  <ListItemIcon sx={{ minWidth: 36, color: isActiveAdmin ? '#ea580c' : 'text.secondary' }}>
                                    <IconComp size={18} />
                                  </ListItemIcon>
                                  <ListItemText
                                    primary={adminItem.label}
                                    slotProps={{
                                      primary: {
                                        fontSize: '0.86rem',
                                        fontWeight: isActiveAdmin ? 700 : 500
                                      }
                                    }}
                                  />
                                </ListItemButton>
                              </ListItem>
                            );
                          })}
                        </Box>
                      ))}
                    </>
                  )}
                </List>

                {/* Mobile Drawer Footer Utilities & Logout */}
                <Box sx={{ p: 2, borderTop: '1px solid', borderColor: 'divider', display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                  <Button
                    fullWidth
                    variant="text"
                    startIcon={<LanguageOutlinedIcon fontSize="small" />}
                    onClick={() => { setMobileDrawerOpen(false); setLanguageModalVisible(true); }}
                    sx={{ minHeight: 44, justifyContent: 'flex-start', color: 'text.primary', textTransform: 'none' }}
                  >
                    Language
                  </Button>
                  <Button
                    fullWidth
                    variant="text"
                    startIcon={<KeyboardOutlinedIcon fontSize="small" />}
                    onClick={() => { setMobileDrawerOpen(false); setKeyboardHelpVisible(true); }}
                    sx={{ minHeight: 44, justifyContent: 'flex-start', color: 'text.primary', textTransform: 'none' }}
                  >
                    Keyboard Shortcuts
                  </Button>
                  <Button
                    fullWidth
                    variant="text"
                    startIcon={themeMode === 'light' ? <Brightness4Icon fontSize="small" /> : <Brightness7Icon fontSize="small" />}
                    onClick={() => { toggleTheme(); setMobileDrawerOpen(false); }}
                    sx={{ minHeight: 44, justifyContent: 'flex-start', color: 'text.primary', textTransform: 'none' }}
                  >
                    {themeMode === 'light' ? 'Dark Mode' : 'Light Mode'}
                  </Button>
                  <Divider sx={{ my: 0.5 }} />
                  <Button
                    fullWidth
                    variant="outlined"
                    color="error"
                    startIcon={<LogOutIcon fontSize="small" />}
                    onClick={() => { setMobileDrawerOpen(false); handleLogout(); }}
                    sx={{ minHeight: 44, justifyContent: 'flex-start', textTransform: 'none', fontWeight: 700 }}
                  >
                    Logout
                  </Button>
                </Box>
              </Drawer>

              {/* Expired-account full-screen interaction lock (header + banner stay above it) */}
              {isAccountExpired && (
                <Box
                  data-expiry-overlay="true"
                  aria-hidden="true"
                  onContextMenu={(e) => e.preventDefault()}
                  sx={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    zIndex: 1050,
                    bgcolor: 'rgba(15, 23, 42, 0.35)',
                    cursor: 'not-allowed',
                    touchAction: 'none'
                  }}
                />
              )}

              {/* View Content */}
              <Box ref={contentLockRef} sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>
                <React.Suspense fallback={
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 300 }}>
                    <CircularProgress />
                  </Box>
                }>
                  {currentView === 'pos' && (
                    isSuperAdmin && !user?.restaurant_id ? (
                      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 4, textAlign: 'center' }}>
                        <Typography variant="h5" sx={{ fontWeight: 800, mb: 1, color: 'primary.main' }}>Super Administrator Mode</Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 480, mb: 3 }}>
                          The POS Terminal is designed for store staff and requires an active store tenant context. Please use the Superadmin Dashboard to manage stores, tenants, and application updates.
                        </Typography>
                        <Button variant="contained" onClick={() => setCurrentView('superadmin')}>
                          Go to Superadmin Dashboard
                        </Button>
                      </Box>
                    ) : (
                      <POSScreen
                        user={user}
                        token={token}
                        onLogout={handleLogout}
                        isFocusMode={posFocusMode}
                        onFocusModeChange={handleFocusModeChange}
                        cart={cart}
                        setCart={setCart}
                        discountType={discountType}
                        setDiscountType={setDiscountType}
                        discountValue={discountValue}
                        setDiscountValue={setDiscountValue}
                        paymentMode={paymentMode}
                        setPaymentMode={setPaymentMode}
                        taxType={taxType}
                        setTaxType={setTaxType}
                        receiptSettings={receiptSettings}
                        setReceiptSettings={setReceiptSettings}
                        keybindings={keybindings}
                        pricingMode={pricingMode}
                        onPricingModeChange={handleGlobalPricingModeChange}
                        onNavigate={setCurrentView}
                        netStatus={netStatus}
                        onManualSync={() => SyncService.triggerManualSync(token)}
                      />
                    )
                  )}
                  {currentView === 'superbill_billing' && user?.feature_superbill && (
                    <Box sx={{ flex: 1, height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
                      <SuperBillBilling
                        user={user}
                        token={token}
                        cart={cart}
                        setCart={setCart}
                        discountType={discountType}
                        setDiscountType={setDiscountType}
                        discountValue={discountValue}
                        setDiscountValue={setDiscountValue}
                        paymentMode={paymentMode}
                        setPaymentMode={setPaymentMode}
                        taxType={taxType}
                        setTaxType={setTaxType}
                        receiptSettings={receiptSettings}
                        setReceiptSettings={setReceiptSettings}
                        onNavigate={setCurrentView}
                      />
                    </Box>
                  )}
                  {currentView === 'superbill_items' && user?.feature_superbill && (
                    <Box sx={{ flex: 1, height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
                      <SuperBillItems user={user} token={localStorage.getItem('ARISO_RETAIL_TOKEN') || ''} />
                    </Box>
                  )}
                  {currentView === 'cashier' && (
                    <Box sx={{ flex: 1, height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
                      <CashierDashboard user={user} token={token} onLogout={handleLogout} />
                    </Box>
                  )}
                  {currentView === 'inventory' && isSalesman && (
                    <Box sx={{ flex: 1, height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
                      <AdminPanel user={user} token={token} initialTab={5} isSalesmanView={true} />
                    </Box>
                  )}
                  {currentView === 'inventory' && !isSalesman && !isWarehouseManager && (
                    <Box sx={{ flex: 1, height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
                      <AdminPanel user={user} token={token} initialTab={5} />
                    </Box>
                  )}
                  {(currentView === 'warehouse' || (isWarehouseManager && (currentView === 'admin' || currentView === 'inventory'))) && (
                    <Box sx={{ flex: 1, height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
                      <AdminPanel user={user} token={token} initialTab={5} isWarehouseManagerView={true} />
                    </Box>
                  )}
                  {currentView === 'admin' && !isWarehouseManager && (
                    <Box sx={{ flex: 1, height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
                      <AdminPanel user={user} token={token} />
                    </Box>
                  )}
                  {currentView === 'day_end' && (
                    <Box sx={{ flex: 1, height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
                      <DayEndDashboard user={user} token={token} />
                    </Box>
                  )}
                  {currentView === 'payment_reconciliation' && hasReconciliationPermission && (
                    <Box sx={{ flex: 1, height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
                      <PaymentReconciliationSuite user={user} />
                    </Box>
                  )}
                  {currentView === 'payment_reconciliation' && !hasReconciliationPermission && (
                    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 4, textAlign: 'center' }}>
                      <Typography variant="h5" color="error" sx={{ fontWeight: 800, mb: 1 }}>Access Denied</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 460, mb: 3 }}>
                        Payment Reconciliation is disabled for this store by the Super Administrator.
                      </Typography>
                      <Button variant="contained" onClick={() => setCurrentView(isSuperAdmin ? 'superadmin' : (isAdminOrManager ? 'admin' : 'pos'))}>
                        Return to Dashboard
                      </Button>
                    </Box>
                  )}
                  {currentView === 'superadmin' && (
                    <Box sx={{ flex: 1, height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
                      <SuperAdminPanel token={token} />
                    </Box>
                  )}
                  {currentView === 'serial_numbers' && hasSerialNumbersPermission && (
                    <Box sx={{ flex: 1, height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
                      <AdminPanel user={user} token={token} initialTab={18} />
                    </Box>
                  )}
                  {currentView === 'serial_numbers' && !hasSerialNumbersPermission && (
                    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 4, textAlign: 'center' }}>
                      <Typography variant="h5" color="error" sx={{ fontWeight: 800, mb: 1 }}>Access Denied</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 460, mb: 3 }}>
                        Product Serial Number Tracking is disabled for this store or account by the Super Administrator.
                      </Typography>
                      <Button variant="contained" onClick={() => setCurrentView(isSuperAdmin ? 'superadmin' : (isAdminOrManager ? 'admin' : 'pos'))}>
                        Return to Dashboard
                      </Button>
                    </Box>
                  )}
                </React.Suspense>
              </Box>
            </Box>
            {renderSessionConflictDialog()}
            <AppUpdateModal
              open={updateModalOpen}
              updateInfo={updateInfo}
              onClose={() => setUpdateModalOpen(false)}
            />
          </ThemeProvider>
        </DataRefreshProvider>
      </NotificationProvider>
    </LanguageProvider>
  );
}

