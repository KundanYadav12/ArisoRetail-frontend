import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, IconButton, Typography } from '@mui/material';
import {
  Close as CloseIcon,
  FlashOn as FlashOnIcon,
  FlashOff as FlashOffIcon
} from '@mui/icons-material';
import { ShoppingCart, ArrowRight } from 'lucide-react';
import ScannerCameraViewport from './ScannerCameraViewport';
import ScannerLiveCartList from './ScannerLiveCartList';

const playSuccessSound = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1760, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch (_) {}
};

const playNotFoundSound = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, ctx.currentTime);
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch (_) {}
};

export default function WebBarcodeScannerModal({
  open,
  onClose,
  onScan,
  continuous = true,
  cartItems = [],
  totalCartCount = 0,
  grandTotal = 0,
  onUpdateCartQty = null,
  onRemoveCartItem = null,
  onViewCartAndPay = null
}) {
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null); // { text, isError }
  const [manualCode, setManualCode] = useState('');

  const manualInputRef = useRef(null);
  const statusTimerRef = useRef(null);
  const onScanRef = useRef(onScan);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      setTorchOn(false);
      setHasTorch(false);
      setStatusMsg(null);
      setManualCode('');
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, []);

  const showStatus = useCallback((text, isError = false) => {
    setStatusMsg({ text, isError });
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    statusTimerRef.current = setTimeout(() => {
      setStatusMsg(null);
    }, 2000);
  }, []);

  const handleCodeDetected = useCallback((rawCode) => {
    const cleanCode = String(rawCode || '').trim();
    if (!cleanCode || !onScanRef.current) return;

    Promise.resolve(onScanRef.current(cleanCode))
      .then((result) => {
        if (result && result.success === false) {
          playNotFoundSound();
          showStatus(result.message || `Item not found: ${cleanCode}`, true);
        } else {
          playSuccessSound();
          try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
              navigator.vibrate(60);
            }
          } catch (_) {}
          const msg = result?.message || `Added ${cleanCode}`;
          showStatus(`✓ ${msg.replace(/^✓\s*/, '')}`, false);
        }
        if (!continuous) {
          onCloseRef.current?.();
        }
      })
      .catch((err) => {
        playNotFoundSound();
        showStatus(err?.message || `Item not found: ${cleanCode}`, true);
      });
  }, [continuous, showStatus]);

  const handleManualSubmit = (e) => {
    if (e) e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    handleCodeDetected(clean);
    setManualCode('');
    manualInputRef.current?.focus();
  };

  if (!open) return null;

  const computedCount = totalCartCount || cartItems.reduce(
    (acc, item) => acc + (item.is_weight_based ? 1 : (parseInt(item.quantity, 10) || 1)),
    0
  );
  const computedTotal = typeof grandTotal === 'number' && grandTotal > 0
    ? grandTotal
    : cartItems.reduce(
        (sum, it) => sum + parseFloat(it.total_price || (parseFloat(it.price || it.unit_price || 0) * parseFloat(it.quantity || 1))),
        0
      );

  return (
    <Box
      role="dialog"
      aria-modal="true"
      aria-label="Scan Items"
      sx={{
        position: 'fixed',
        inset: 0,
        zIndex: 1400,
        height: '100dvh',
        width: '100vw',
        bgcolor: '#0F172A',
        color: '#F8FAFC',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      {/* a. Slim Header (~44px) */}
      <Box
        sx={{
          height: 44,
          minHeight: 44,
          px: 1.5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid #1E293B',
          bgcolor: '#0F172A',
          flexShrink: 0
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 800, fontSize: '0.95rem', color: '#F8FAFC' }}>
          Scan Items
        </Typography>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          {hasTorch && (
            <IconButton
              onClick={() => setTorchOn((v) => !v)}
              aria-label={torchOn ? 'Turn off flash' : 'Turn on flash'}
              sx={{ color: torchOn ? '#FBBF24' : '#CBD5E1', width: 40, height: 40 }}
            >
              {torchOn ? <FlashOffIcon fontSize="small" /> : <FlashOnIcon fontSize="small" />}
            </IconButton>
          )}
          <IconButton
            onClick={onClose}
            aria-label="Close scanner"
            sx={{ color: '#CBD5E1', width: 40, height: 40, '&:hover': { color: '#FFFFFF', bgcolor: '#1E293B' } }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      </Box>

      {/* Main Content: 1-column on mobile, 2-column on tablet/desktop (>=768px) */}
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          overflow: 'hidden'
        }}
      >
        {/* Left Column: Camera + Status Strip + Manual Entry */}
        <Box
          sx={{
            width: { xs: '100%', md: '40%' },
            maxWidth: { md: 440 },
            px: { xs: 1.25, md: 2 },
            pt: { xs: 1, md: 2 },
            pb: { xs: 0.5, md: 2 },
            display: 'flex',
            flexDirection: 'column',
            gap: 0.75,
            flexShrink: 0,
            borderRight: { md: '1px solid #1E293B' }
          }}
        >
          {/* b. Compact Camera Viewport */}
          <ScannerCameraViewport
            onCodeDetected={handleCodeDetected}
            torchOn={torchOn}
            onTorchSupportChange={setHasTorch}
          />

          {/* c. Fixed-height One-line Status Strip */}
          <Box
            sx={{
              height: 30,
              minHeight: 30,
              px: 1,
              borderRadius: 1.5,
              display: 'flex',
              alignItems: 'center',
              bgcolor: statusMsg
                ? (statusMsg.isError ? 'rgba(239, 68, 68, 0.16)' : 'rgba(16, 185, 129, 0.16)')
                : 'transparent',
              border: statusMsg
                ? `1px solid ${statusMsg.isError ? 'rgba(239, 68, 68, 0.5)' : 'rgba(16, 185, 129, 0.5)'}`
                : '1px solid transparent',
              flexShrink: 0
            }}
          >
            <Typography
              variant="caption"
              sx={{
                width: '100%',
                fontWeight: 700,
                fontSize: '0.78rem',
                color: statusMsg ? (statusMsg.isError ? '#FCA5A5' : '#34D399') : '#64748B',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}
            >
              {statusMsg ? statusMsg.text : 'Point camera at barcode or serial number'}
            </Typography>
          </Box>

          {/* d. Compact Manual Entry */}
          <Box
            component="form"
            onSubmit={handleManualSubmit}
            sx={{
              display: 'flex',
              gap: 1,
              alignItems: 'center',
              flexShrink: 0
            }}
          >
            <input
              ref={manualInputRef}
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Serial / Barcode"
              aria-label="Serial or Barcode"
              autoComplete="off"
              style={{
                flex: 1,
                minWidth: 0,
                height: 40,
                padding: '0 12px',
                borderRadius: '8px',
                backgroundColor: '#1E293B',
                border: '1px solid #334155',
                color: '#F8FAFC',
                fontSize: '13px',
                fontWeight: '600',
                outline: 'none'
              }}
            />
            <Button
              type="submit"
              variant="contained"
              disabled={!manualCode.trim()}
              sx={{
                height: 40,
                minWidth: 68,
                bgcolor: '#0284C7',
                '&:hover': { bgcolor: '#0369A1' },
                '&.Mui-disabled': { bgcolor: '#1E293B', color: '#64748B' },
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '13px',
                textTransform: 'none',
                borderRadius: '8px',
                px: 2
              }}
            >
              Add
            </Button>
          </Box>
        </Box>

        {/* e. Live Cart List (scrolls internally, takes all remaining space) */}
        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}
        >
          <ScannerLiveCartList
            cartItems={cartItems}
            onUpdateQty={onUpdateCartQty}
            onRemoveItem={onRemoveCartItem}
          />
        </Box>
      </Box>

      {/* f. Bottom Sticky Bar (matches POS bottom bar) */}
      <Box
        sx={{
          bgcolor: '#0F172A',
          color: '#FFFFFF',
          px: 2,
          pt: 1.25,
          pb: 'calc(12px + env(safe-area-inset-bottom))',
          borderTop: '1px solid #1E293B',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 -4px 12px rgba(0,0,0,0.3)',
          flexShrink: 0
        }}
      >
        <Box>
          <Typography sx={{ fontSize: '12px', color: '#CBD5E1', lineHeight: 1.25 }}>
            {computedCount} Item(s) in Cart
          </Typography>
          <Typography sx={{ fontSize: '20px', fontWeight: 900, color: '#10B981', lineHeight: 1.2 }}>
            ₹{computedTotal.toFixed(2)}
          </Typography>
        </Box>

        <Button
          onClick={() => {
            if (onViewCartAndPay) {
              onViewCartAndPay();
            } else {
              onClose?.();
            }
          }}
          sx={{
            bgcolor: '#F97316',
            color: '#FFFFFF',
            px: 2,
            py: 1.25,
            borderRadius: '8px',
            fontWeight: 900,
            fontSize: '14px',
            textTransform: 'none',
            '&:hover': { bgcolor: '#EA580C' }
          }}
        >
          <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ShoppingCart size={16} /> View Cart &amp; Pay <ArrowRight size={14} />
          </Box>
        </Button>
      </Box>
    </Box>
  );
}
