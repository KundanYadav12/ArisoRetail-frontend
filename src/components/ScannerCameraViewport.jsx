import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Box, Button, CircularProgress, Typography } from '@mui/material';
import { Refresh as RefreshIcon } from '@mui/icons-material';
import { AlertTriangle } from 'lucide-react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';

const DECODE_INTERVAL_MS = 85; // ~12 fps
const DUPLICATE_COOLDOWN_MS = 1200; // 1.2s cooldown per code
const WATCHDOG_STALL_MS = 5000; // 5s stall watchdog

const SUPPORTED_BARCODE_FORMATS = [
  'ean_13',
  'ean_8',
  'code_128',
  'code_39',
  'upc_a',
  'upc_e',
  'qr_code',
  'itf'
];

const ScannerCameraViewport = React.memo(function ScannerCameraViewport({
  onCodeDetected,
  torchOn = false,
  onTorchSupportChange
}) {
  const [status, setStatus] = useState('initializing'); // 'initializing' | 'streaming' | 'error'
  const [errorInfo, setErrorInfo] = useState(null); // { title, text }

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const watchdogRef = useRef(null);
  const isDecodingRef = useRef(false);
  const isStartingRef = useRef(false);
  const isUnmountedRef = useRef(false);
  const isPausedRef = useRef(false);
  const lastDecodeAtRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);
  const lastFrameAdvanceAtRef = useRef(Date.now());
  const cooldownMapRef = useRef(new Map());

  const detectorRef = useRef(null);
  const fallbackScannerRef = useRef(null);
  const canvasRef = useRef(null);

  const onCodeDetectedRef = useRef(onCodeDetected);
  const onTorchSupportChangeRef = useRef(onTorchSupportChange);

  useEffect(() => {
    onCodeDetectedRef.current = onCodeDetected;
  }, [onCodeDetected]);

  useEffect(() => {
    onTorchSupportChangeRef.current = onTorchSupportChange;
  }, [onTorchSupportChange]);

  const stopStreamAndLoop = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (watchdogRef.current) {
      clearInterval(watchdogRef.current);
      watchdogRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.onended = null;
          track.stop();
        } catch (_) {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch (_) {}
    }
    isDecodingRef.current = false;
    onTorchSupportChangeRef.current?.(false);
  }, []);

  const initDetector = useCallback(async () => {
    if (detectorRef.current || fallbackScannerRef.current) return;

    if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      try {
        const supported = typeof window.BarcodeDetector.getSupportedFormats === 'function'
          ? await window.BarcodeDetector.getSupportedFormats()
          : SUPPORTED_BARCODE_FORMATS;
        const formats = SUPPORTED_BARCODE_FORMATS.filter((f) => supported.includes(f));
        detectorRef.current = new window.BarcodeDetector({
          formats: formats.length > 0 ? formats : SUPPORTED_BARCODE_FORMATS
        });
        return;
      } catch (_) {
        detectorRef.current = null;
      }
    }

    // Fallback: Html5Qrcode (uses bundled ZXing) via hidden element for scanFile
    try {
      const hiddenId = 'ariso-hidden-fallback-decoder';
      if (!document.getElementById(hiddenId)) {
        const div = document.createElement('div');
        div.id = hiddenId;
        div.style.display = 'none';
        document.body.appendChild(div);
      }
      fallbackScannerRef.current = new Html5Qrcode(hiddenId, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.ITF
        ],
        verbose: false
      });
    } catch (_) {}
  }, []);

  const handleDetected = useCallback((rawCode) => {
    const clean = String(rawCode || '').trim();
    if (!clean) return;

    const now = Date.now();
    const lastAt = cooldownMapRef.current.get(clean) || 0;
    if (now - lastAt < DUPLICATE_COOLDOWN_MS) return;

    cooldownMapRef.current.set(clean, now);
    onCodeDetectedRef.current?.(clean);
  }, []);

  const decodeFrame = useCallback(async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return;
    }

    if (detectorRef.current) {
      const barcodes = await detectorRef.current.detect(video);
      if (Array.isArray(barcodes) && barcodes.length > 0 && barcodes[0].rawValue) {
        handleDetected(barcodes[0].rawValue);
      }
      return;
    }

    if (fallbackScannerRef.current) {
      if (!canvasRef.current) {
        canvasRef.current = document.createElement('canvas');
      }
      const canvas = canvasRef.current;
      const targetW = Math.min(video.videoWidth, 640);
      const scale = targetW / video.videoWidth;
      canvas.width = targetW;
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
      if (!blob) return;
      const file = new File([blob], 'frame.jpg', { type: 'image/jpeg' });
      try {
        const text = await fallbackScannerRef.current.scanFile(file, false);
        if (text) handleDetected(text);
      } catch (_) {
        // NotFoundException on frames without a barcode is expected
      }
    }
  }, [handleDetected]);

  const startDecodeLoop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const tick = (now) => {
      if (isUnmountedRef.current || isPausedRef.current) return;

      if (!isDecodingRef.current && now - lastDecodeAtRef.current >= DECODE_INTERVAL_MS) {
        lastDecodeAtRef.current = now;
        isDecodingRef.current = true;
        decodeFrame()
          .catch(() => {})
          .finally(() => {
            isDecodingRef.current = false;
          });
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [decodeFrame]);

  const startCamera = useCallback(async () => {
    if (isStartingRef.current || isUnmountedRef.current) return;
    isStartingRef.current = true;
    setStatus('initializing');
    setErrorInfo(null);

    stopStreamAndLoop();

    try {
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        setErrorInfo({
          title: 'HTTPS Required',
          text: 'Camera access requires HTTPS or localhost. Use manual entry below.'
        });
        setStatus('error');
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorInfo({
          title: 'Camera Unsupported',
          text: 'Browser camera API is unavailable. Use manual entry below.'
        });
        setStatus('error');
        return;
      }

      await initDetector();

      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
            focusMode: { ideal: 'continuous' }
          },
          audio: false
        });
      } catch (_) {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false
        }).catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: false }));
      }

      if (isUnmountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0];

      if (videoTrack) {
        videoTrack.onended = () => {
          if (!isUnmountedRef.current && !isPausedRef.current) {
            startCamera();
          }
        };

        try {
          const caps = typeof videoTrack.getCapabilities === 'function' ? videoTrack.getCapabilities() : {};
          onTorchSupportChangeRef.current?.(Boolean(caps?.torch));
          if (caps?.focusMode && Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
            await videoTrack.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
          }
        } catch (_) {}
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      lastVideoTimeRef.current = -1;
      lastFrameAdvanceAtRef.current = Date.now();
      setStatus('streaming');
      setErrorInfo(null);
      startDecodeLoop();

      // Watchdog: restart stream if video stalls for ~5s
      watchdogRef.current = setInterval(() => {
        if (isUnmountedRef.current || isPausedRef.current) return;
        const vid = videoRef.current;
        const track = streamRef.current?.getVideoTracks?.()[0];
        if (!vid || !track || track.readyState === 'ended') {
          startCamera();
          return;
        }
        if (vid.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = vid.currentTime;
          lastFrameAdvanceAtRef.current = Date.now();
        } else if (Date.now() - lastFrameAdvanceAtRef.current > WATCHDOG_STALL_MS) {
          lastFrameAdvanceAtRef.current = Date.now();
          startCamera();
        }
      }, 1000);
    } catch (err) {
      const name = err?.name || '';
      const msg = (err?.message || String(err)).toLowerCase();
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || msg.includes('permission') || msg.includes('not allowed')) {
        setErrorInfo({
          title: 'Camera Permission Denied',
          text: 'Allow camera access in browser settings and tap Retry, or enter codes manually below.'
        });
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || msg.includes('not found')) {
        setErrorInfo({
          title: 'No Camera Found',
          text: 'No camera detected. Connect a camera and tap Retry, or enter codes manually below.'
        });
      } else {
        setErrorInfo({
          title: 'Camera Unavailable',
          text: 'Could not start camera. Tap Retry or enter codes manually below.'
        });
      }
      setStatus('error');
    } finally {
      isStartingRef.current = false;
    }
  }, [initDetector, startDecodeLoop, stopStreamAndLoop]);

  // Apply torch constraint without restarting camera
  useEffect(() => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    try {
      const caps = typeof track.getCapabilities === 'function' ? track.getCapabilities() : {};
      if (caps?.torch) {
        track.applyConstraints({ advanced: [{ torch: Boolean(torchOn) }] }).catch(() => {});
      }
    } catch (_) {}
  }, [torchOn]);

  // Mount / Unmount + visibilitychange lifecycle
  useEffect(() => {
    isUnmountedRef.current = false;
    isPausedRef.current = document.hidden;

    if (!document.hidden) {
      startCamera();
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        isPausedRef.current = true;
        stopStreamAndLoop();
      } else {
        isPausedRef.current = false;
        startCamera();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isUnmountedRef.current = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopStreamAndLoop();
      if (fallbackScannerRef.current) {
        try { fallbackScannerRef.current.clear(); } catch (_) {}
        fallbackScannerRef.current = null;
      }
      const hiddenEl = document.getElementById('ariso-hidden-fallback-decoder');
      if (hiddenEl && hiddenEl.parentNode) {
        hiddenEl.parentNode.removeChild(hiddenEl);
      }
    };
  }, [startCamera, stopStreamAndLoop]);

  return (
    <Box
      sx={{
        position: 'relative',
        width: '100%',
        height: { xs: '31dvh', sm: '33dvh', md: 320 },
        minHeight: 190,
        maxHeight: { xs: 255, md: 360 },
        borderRadius: 2.5,
        overflow: 'hidden',
        bgcolor: '#000000',
        border: status === 'streaming' ? '2px solid #10B981' : status === 'error' ? '2px solid #EF4444' : '2px solid #38BDF8',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0
      }}
    >
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: status === 'error' ? 'none' : 'block'
        }}
      />

      {/* Scan Frame & Red Scan Line Overlay */}
      {status === 'streaming' && (
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <Box
            sx={{
              width: '74%',
              maxWidth: 260,
              height: '58%',
              maxHeight: 145,
              border: '2px dashed rgba(56, 189, 248, 0.85)',
              borderRadius: 2,
              position: 'relative',
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.25)'
            }}
          >
            <Box
              sx={{
                position: 'absolute',
                left: 6,
                right: 6,
                top: '50%',
                height: '2px',
                bgcolor: '#EF4444',
                boxShadow: '0 0 8px #EF4444'
              }}
            />
          </Box>
        </Box>
      )}

      {/* Initializing Loader */}
      {status === 'initializing' && (
        <Box sx={{ position: 'absolute', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, p: 2 }}>
          <CircularProgress size={30} sx={{ color: '#38BDF8' }} />
          <Typography variant="caption" sx={{ color: '#CBD5E1', fontWeight: 700 }}>
            Starting camera...
          </Typography>
        </Box>
      )}

      {/* Compact Error + Retry */}
      {status === 'error' && errorInfo && (
        <Box sx={{ p: 2, textAlign: 'center', maxWidth: 320 }}>
          <AlertTriangle size={24} color="#F59E0B" style={{ marginBottom: 4 }} />
          <Typography variant="subtitle2" sx={{ color: '#F8FAFC', fontWeight: 800, fontSize: '0.85rem' }}>
            {errorInfo.title}
          </Typography>
          <Typography variant="caption" sx={{ color: '#CBD5E1', display: 'block', mt: 0.5, mb: 1.25, lineHeight: 1.35 }}>
            {errorInfo.text}
          </Typography>
          <Button
            size="small"
            variant="contained"
            onClick={startCamera}
            startIcon={<RefreshIcon sx={{ fontSize: 16 }} />}
            sx={{ bgcolor: '#0284C7', textTransform: 'none', fontWeight: 800, borderRadius: 2 }}
          >
            Retry
          </Button>
        </Box>
      )}
    </Box>
  );
});

export default ScannerCameraViewport;

