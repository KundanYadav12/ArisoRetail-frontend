import React, { useState, useRef } from 'react';
import {
  Box,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  IconButton,
  Grid
} from '@mui/material';
import {
  QrCode,
  Copy,
  Check,
  Download,
  Share2,
  MessageCircle,
  X
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useNotify } from '../../context/NotificationContext';

export default function StoreQrModal({ open, onClose, storeName = 'Retail Store', storeUrl = '', subdomain = '' }) {
  const { notify } = useNotify();
  const [copied, setCopied] = useState(false);
  const qrRef = useRef(null);

  const handleCopyLink = async () => {
    if (!storeUrl) return;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(storeUrl);
      } else {
        const el = document.createElement('textarea');
        el.value = storeUrl;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopied(true);
      notify.success('Store link copied to clipboard!');
      setTimeout(() => setCopied(false), 2500);
    } catch (_) {
      notify.error('Could not copy link');
    }
  };

  const handleDownloadQr = () => {
    if (!qrRef.current) return;
    const svg = qrRef.current.querySelector('svg');
    if (!svg) return;

    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();

    canvas.width = 1000;
    canvas.height = 1000;

    img.onload = () => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 100, 100, 800, 800);

      const pngFile = canvas.toDataURL('image/png');
      const downloadLink = document.createElement('a');
      downloadLink.download = `${subdomain || 'store'}_qr_code.png`;
      downloadLink.href = pngFile;
      downloadLink.click();
      notify.success('QR Code downloaded successfully!');
    };

    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
  };

  const handleShare = async () => {
    if (!storeUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: storeName,
          text: `Order online directly from ${storeName}:`,
          url: storeUrl
        });
      } catch (err) {
        if (err.name !== 'AbortError') {
          handleCopyLink();
        }
      }
    } else {
      handleCopyLink();
    }
  };

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(`Hello! Browse our catalog and order online from ${storeName}: ${storeUrl}`)}`;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      slotProps={{
        paper: {
          sx: {
            borderRadius: '20px',
            m: { xs: 1.5, sm: 3 },
            width: '100%'
          }
        }
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
          pb: 1,
          px: { xs: 2, sm: 3 },
          pt: { xs: 2, sm: 2.5 }
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
          <QrCode size={20} color="#ea580c" style={{ flexShrink: 0 }} />
          <Typography
            variant="subtitle1"
            sx={{
              fontWeight: 900,
              color: '#0F172A',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {storeName} — Store QR
          </Typography>
        </Box>
        <IconButton size="small" onClick={onClose} aria-label="Close">
          <X size={18} />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ px: { xs: 2, sm: 3 }, py: 1.5, textAlign: 'center' }}>
        {/* Scannable QR Code */}
        <Box
          ref={qrRef}
          sx={{
            p: { xs: 1.75, sm: 2.25 },
            bgcolor: '#ffffff',
            border: '2px solid #E2E8F0',
            borderRadius: '16px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 6px 20px rgba(15, 23, 42, 0.06)',
            mb: 1.5,
            maxWidth: '100%'
          }}
        >
          {storeUrl ? (
            <QRCodeSVG
              value={storeUrl}
              size={200}
              level="H"
              includeMargin={false}
              style={{ maxWidth: '100%', height: 'auto' }}
            />
          ) : (
            <Typography variant="body2" sx={{ color: '#94A3B8', p: 4 }}>
              Subdomain not assigned yet
            </Typography>
          )}
        </Box>

        <Typography variant="caption" sx={{ color: '#64748B', display: 'block', mb: 2 }}>
          Customers scanning this QR code open your online store directly.
        </Typography>

        {/* Store Link with Copy */}
        {storeUrl && (
          <Box
            sx={{
              p: 1.5,
              mb: 2,
              borderRadius: '12px',
              bgcolor: '#F8FAFC',
              border: '1.5px solid #E2E8F0',
              display: 'flex',
              flexDirection: { xs: 'column', sm: 'row' },
              alignItems: { xs: 'stretch', sm: 'center' },
              justifyContent: 'space-between',
              gap: 1.25,
              textAlign: 'left'
            }}
          >
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 800, textTransform: 'uppercase', display: 'block', fontSize: '0.68rem' }}>
                Store Link
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 800,
                  color: '#0F172A',
                  wordBreak: 'break-all'
                }}
              >
                {storeUrl}
              </Typography>
            </Box>

            <Button
              size="small"
              variant="contained"
              onClick={handleCopyLink}
              startIcon={copied ? <Check size={14} /> : <Copy size={14} />}
              sx={{
                bgcolor: copied ? '#16a34a' : '#0F172A',
                color: '#ffffff',
                borderRadius: '8px',
                textTransform: 'none',
                fontWeight: 800,
                flexShrink: 0,
                '&:hover': { bgcolor: copied ? '#16a34a' : '#1E293B' }
              }}
            >
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </Box>
        )}

        {/* Download & Share Actions */}
        {storeUrl && (
          <Grid container spacing={1.25}>
            <Grid item xs={12} sm={6}>
              <Button
                fullWidth
                variant="outlined"
                onClick={handleDownloadQr}
                startIcon={<Download size={16} />}
                sx={{
                  py: 1,
                  borderRadius: '10px',
                  fontWeight: 700,
                  textTransform: 'none',
                  borderColor: '#CBD5E1',
                  color: '#334155'
                }}
              >
                Download QR
              </Button>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Button
                fullWidth
                variant="outlined"
                onClick={handleShare}
                startIcon={<Share2 size={16} />}
                sx={{
                  py: 1,
                  borderRadius: '10px',
                  fontWeight: 700,
                  textTransform: 'none',
                  borderColor: '#CBD5E1',
                  color: '#334155'
                }}
              >
                Share Link
              </Button>
            </Grid>
            <Grid item xs={12}>
              <Button
                fullWidth
                variant="contained"
                component="a"
                target="_blank"
                rel="noopener noreferrer"
                href={whatsappShareUrl}
                startIcon={<MessageCircle size={16} />}
                sx={{
                  py: 1,
                  borderRadius: '10px',
                  fontWeight: 800,
                  textTransform: 'none',
                  bgcolor: '#16a34a',
                  color: '#ffffff',
                  '&:hover': { bgcolor: '#15803d' }
                }}
              >
                Share via WhatsApp
              </Button>
            </Grid>
          </Grid>
        )}
      </DialogContent>

      <DialogActions sx={{ justifyContent: 'center', pb: 2, pt: 0.5 }}>
        <Button onClick={onClose} sx={{ fontWeight: 700, color: '#64748B', textTransform: 'none' }}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}

