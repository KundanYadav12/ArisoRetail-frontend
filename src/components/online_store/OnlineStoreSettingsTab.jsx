import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Grid,
  TextField,
  Button,
  Switch,
  FormControlLabel,
  Divider,
  Chip,
  CircularProgress,
  Alert
} from '@mui/material';
import {
  Save,
  Store,
  ExternalLink,
  Sparkles,
  Truck,
  Phone,
  Mail,
  Palette,
  CheckCircle2,
  Copy,
  Check,
  QrCode,
  Upload,
  Monitor,
  Smartphone,
  Trash2,
  Eye
} from 'lucide-react';
import { apiFetch, resolveImageUrl } from '../../utils/api';
import { useNotify } from '../../context/NotificationContext';
import { getMerchantStoreUrl } from '../../utils/storeUrls';
import StoreQrModal from './StoreQrModal';
import { STOREFRONT_THEMES, getStorefrontHeroStyle } from '../../storefront/storefrontThemes';

const PRESET_COLORS = [
  '#ea580c', // Orange (Default Ariso)
  '#16a34a', // Emerald Green
  '#0284c7', // Sky Blue
  '#7e22ce', // Purple
  '#e11d48', // Rose Red
  '#0f172a'  // Slate Dark
];

export default function OnlineStoreSettingsTab({ token, onPreviewStore }) {
  const { notify } = useNotify();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState(null);
  const [copied, setCopied] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);

  // Form fields
  const [onlineEnabled, setOnlineEnabled] = useState(false);
  const [storeTagline, setStoreTagline] = useState('');
  const [storeBannerUrl, setStoreBannerUrl] = useState('');
  const [storeBannerMobileUrl, setStoreBannerMobileUrl] = useState('');
  const [storeThemeColor, setStoreThemeColor] = useState('#ea580c');
  const [storeThemeStyle, setStoreThemeStyle] = useState('gradient-slate');
  const [uploadingBanner, setUploadingBanner] = useState(null); // 'desktop' | 'mobile' | null
  const [previewDevice, setPreviewDevice] = useState('desktop'); // 'desktop' | 'mobile'
  const [storeAbout, setStoreAbout] = useState('');
  const [storeAnnouncement, setStoreAnnouncement] = useState('');
  const [deliveryEnabled, setDeliveryEnabled] = useState(true);
  const [pickupEnabled, setPickupEnabled] = useState(true);
  const [minOrderValue, setMinOrderValue] = useState('0');
  const [deliveryCharge, setDeliveryCharge] = useState('0');
  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState('0');
  const [estimatedDeliveryTime, setEstimatedDeliveryTime] = useState('30-45 mins');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [storeContactEmail, setStoreContactEmail] = useState('');
  const [storeContactPhone, setStoreContactPhone] = useState('');
  const [storeContactWhatsapp, setStoreContactWhatsapp] = useState('');

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/merchant/store/settings');
      if (res.ok) {
        const data = await res.json();
        const s = data.settings || {};
        setSettings(s);
        setOnlineEnabled(Boolean(s.online_store_enabled));
        setStoreTagline(s.store_tagline || '');
        setStoreBannerUrl(s.store_banner_url || '');
        setStoreBannerMobileUrl(s.store_banner_mobile_url || '');
        setStoreThemeColor(s.store_theme_color || '#ea580c');
        setStoreThemeStyle(s.store_theme_style || 'gradient-slate');
        setStoreAbout(s.store_about || '');
        setStoreAnnouncement(s.store_announcement || '');
        setDeliveryEnabled(s.delivery_enabled !== 0);
        setPickupEnabled(s.pickup_enabled !== 0);
        setMinOrderValue(String(s.min_order_value || 0));
        setDeliveryCharge(String(s.delivery_charge || 0));
        setFreeDeliveryThreshold(String(s.free_delivery_threshold || 0));
        setEstimatedDeliveryTime(s.estimated_delivery_time || '30-45 mins');
        setDeliveryInstructions(s.delivery_instructions || '');
        setStoreContactEmail(s.store_contact_email || '');
        setStoreContactPhone(s.store_contact_phone || '');
        setStoreContactWhatsapp(s.store_contact_whatsapp || '');
      }
    } catch (err) {
      notify.error(err.message, 'Failed to load store settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        online_store_enabled: onlineEnabled ? 1 : 0,
        store_tagline: storeTagline.trim(),
        store_banner_url: storeBannerUrl.trim() || null,
        store_banner_mobile_url: storeBannerMobileUrl.trim() || null,
        store_theme_color: storeThemeColor,
        store_theme_style: storeThemeStyle,
        store_about: storeAbout.trim(),
        store_announcement: storeAnnouncement.trim(),
        delivery_enabled: deliveryEnabled ? 1 : 0,
        pickup_enabled: pickupEnabled ? 1 : 0,
        min_order_value: parseFloat(minOrderValue) || 0,
        delivery_charge: parseFloat(deliveryCharge) || 0,
        free_delivery_threshold: parseFloat(freeDeliveryThreshold) || 0,
        estimated_delivery_time: estimatedDeliveryTime.trim(),
        delivery_instructions: deliveryInstructions.trim(),
        store_contact_email: storeContactEmail.trim() || null,
        store_contact_phone: storeContactPhone.trim() || null,
        store_contact_whatsapp: storeContactWhatsapp.trim() || null
      };

      const res = await apiFetch('/api/merchant/store/settings', {
        method: 'PUT',
        body: payload
      });

      if (!res.ok) throw new Error('Failed to update storefront settings');
      notify.success('Online Storefront settings saved successfully.', 'Settings Saved');
    } catch (err) {
      notify.error(err.message, 'Save Failed');
    } finally {
      setSaving(false);
    }
  };

  const handleBannerUpload = async (target, file) => {
    if (!file) return;
    setUploadingBanner(target);
    try {
      const formData = new FormData();
      formData.append('banner', file);
      const res = await apiFetch('/api/merchant/store/upload-banner', {
        method: 'POST',
        body: formData
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to upload banner image');
      }
      const data = await res.json();
      if (target === 'desktop') {
        setStoreBannerUrl(data.url);
      } else {
        setStoreBannerMobileUrl(data.url);
      }
      setPreviewDevice(target);
      notify.success(`${target === 'desktop' ? 'Desktop' : 'Mobile'} banner uploaded. Preview it below and click Save to publish live.`);
    } catch (err) {
      notify.error(err.message, 'Upload Failed');
    } finally {
      setUploadingBanner(null);
    }
  };

  const handleCopyUrl = () => {
    const urlToCopy = settings?.store_url || (settings?.subdomain ? getMerchantStoreUrl(settings.subdomain, settings.domain) : '');
    if (urlToCopy && navigator.clipboard) {
      navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      notify.success('Store link copied to clipboard!');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (loading) {
    return (
      <Box sx={{ py: 8, textAlign: 'center' }}>
        <CircularProgress size={32} />
        <Typography variant="body2" sx={{ mt: 1, color: '#64748B' }}>Loading storefront settings...</Typography>
      </Box>
    );
  }

  const storeUrl = settings?.subdomain 
    ? getMerchantStoreUrl(settings.subdomain, settings.domain) 
    : 'Subdomain not assigned yet';

  return (
    <Box component="form" onSubmit={handleSave}>
      {/* 1. Header & Live Store Link Banner */}
      <Paper
        elevation={0}
        sx={{
          p: { xs: 2, sm: 2.5 },
          mb: 3,
          borderRadius: '16px',
          border: '1.5px solid #E2E8F0',
          bgcolor: '#F8FAFC',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: { xs: 'flex-start', sm: 'center' },
          justifyContent: 'space-between',
          gap: 2
        }}
      >
        <Box sx={{ minWidth: 0, width: { xs: '100%', md: 'auto' } }}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, mb: 0.5 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 900, color: '#0F172A' }}>
              Storefront Status:
            </Typography>
            <Chip
              label={onlineEnabled ? 'ONLINE & ACTIVE' : 'OFFLINE / DISABLED'}
              size="small"
              sx={{
                bgcolor: onlineEnabled ? '#dcfce7' : '#fee2e2',
                color: onlineEnabled ? '#16a34a' : '#b91c1c',
                fontWeight: 900
              }}
            />
          </Box>
          <Typography variant="body2" sx={{ color: '#475569', wordBreak: 'break-all' }}>
            Public Store URL: <strong>{storeUrl}</strong>
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25, width: { xs: '100%', md: 'auto' } }}>
          {settings?.subdomain && (
            <>
              <Button
                size="small"
                variant="outlined"
                onClick={() => setQrModalOpen(true)}
                startIcon={<QrCode size={14} />}
                sx={{
                  borderRadius: '8px',
                  textTransform: 'none',
                  fontWeight: 800,
                  borderColor: '#ea580c',
                  color: '#ea580c',
                  '&:hover': { borderColor: '#c2410c', bgcolor: '#fff7ed' }
                }}
              >
                QR Code
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={handleCopyUrl}
                startIcon={copied ? <Check size={14} /> : <Copy size={14} />}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 700 }}
              >
                {copied ? 'Link Copied' : 'Copy Link'}
              </Button>
              <Button
                size="small"
                variant="contained"
                onClick={() => onPreviewStore(settings.subdomain)}
                startIcon={<ExternalLink size={14} />}
                sx={{ bgcolor: '#0F172A', color: '#fff', borderRadius: '8px', textTransform: 'none', fontWeight: 800, '&:hover': { bgcolor: '#1E293B' } }}
              >
                Preview Storefront
              </Button>
            </>
          )}

          <FormControlLabel
            control={
              <Switch
                checked={onlineEnabled}
                onChange={(e) => setOnlineEnabled(e.target.checked)}
                sx={{ '& .Mui-checked': { color: '#16a34a' }, '& .Mui-checked + .MuiSwitch-track': { bgcolor: '#16a34a' } }}
              />
            }
            label={
              <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                {onlineEnabled ? 'Store Active' : 'Store Disabled'}
              </Typography>
            }
            sx={{ m: 0, ml: { xs: 0, sm: 1 } }}
          />
        </Box>
      </Paper>

      <StoreQrModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        storeName={settings?.name || 'Retail Store'}
        storeUrl={settings?.subdomain ? storeUrl : ''}
        subdomain={settings?.subdomain || ''}
      />

      {/* 2. Main Settings Grid */}
      <Grid container spacing={3}>
        {/* Left Column: Branding & Appearance */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper elevation={0} sx={{ p: 3, borderRadius: '16px', border: '1.5px solid #E2E8F0', height: '100%' }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 900, color: '#0F172A', mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
              <Palette size={18} color="#ea580c" />
              Storefront Branding & Appearance
            </Typography>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                fullWidth
                label="Store Tagline"
                placeholder="e.g. Fresh Daily Groceries at Best Prices"
                value={storeTagline}
                onChange={(e) => setStoreTagline(e.target.value)}
              />

              <TextField
                fullWidth
                label="Announcement Banner Text"
                placeholder="e.g. Free delivery on all orders above ₹499 this week!"
                value={storeAnnouncement}
                onChange={(e) => setStoreAnnouncement(e.target.value)}
              />

              <TextField
                fullWidth
                multiline
                rows={3}
                label="About Store / Welcome Message"
                placeholder="Brief introduction about your retail store, specialties, and quality promise..."
                value={storeAbout}
                onChange={(e) => setStoreAbout(e.target.value)}
              />

              {/* Theme Presets Selector */}
              <Box>
                <Typography variant="caption" sx={{ fontWeight: 800, color: '#334155', display: 'block', mb: 1 }}>
                  Choose Storefront Theme Style:
                </Typography>
                <Grid container spacing={1}>
                  {STOREFRONT_THEMES.map((preset) => {
                    const isSelected = storeThemeStyle === preset.id;
                    return (
                      <Grid size={{ xs: 6, sm: 3 }} key={preset.id}>
                        <Box
                          onClick={() => {
                            setStoreThemeStyle(preset.id);
                            setStoreThemeColor(preset.primaryColor);
                          }}
                          sx={{
                            cursor: 'pointer',
                            borderRadius: '10px',
                            overflow: 'hidden',
                            border: isSelected ? '2.5px solid #0F172A' : '1.5px solid #E2E8F0',
                            boxShadow: isSelected ? '0 0 0 2px rgba(234, 88, 12, 0.25)' : 'none',
                            transition: 'all 0.15s ease',
                            '&:hover': { transform: 'translateY(-1px)', borderColor: '#94A3B8' }
                          }}
                        >
                          <Box
                            sx={{
                              height: 34,
                              backgroundImage: preset.getBackground(preset.id === 'gradient-slate' ? storeThemeColor : preset.primaryColor),
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          >
                            {isSelected && <Check size={16} color={preset.isLight ? '#0F172A' : '#ffffff'} />}
                          </Box>
                          <Typography
                            variant="caption"
                            sx={{
                              display: 'block',
                              textAlign: 'center',
                              py: 0.5,
                              px: 0.5,
                              fontWeight: isSelected ? 800 : 600,
                              fontSize: '0.7rem',
                              color: '#1E293B',
                              bgcolor: '#ffffff',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                          >
                            {preset.name}
                          </Typography>
                        </Box>
                      </Grid>
                    );
                  })}
                </Grid>
              </Box>

              {/* Theme Color Picker */}
              <Box>
                <Typography variant="caption" sx={{ fontWeight: 700, color: '#64748B', display: 'block', mb: 1 }}>
                  Storefront Primary Theme Color:
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
                  {PRESET_COLORS.map((col) => (
                    <Box
                      key={col}
                      onClick={() => setStoreThemeColor(col)}
                      sx={{
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        bgcolor: col,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: storeThemeColor === col ? '3px solid #0F172A' : '2px solid transparent',
                        transition: 'transform 0.15s ease',
                        '&:hover': { transform: 'scale(1.15)' }
                      }}
                    >
                      {storeThemeColor === col && <Check size={16} color="#ffffff" />}
                    </Box>
                  ))}
                  <TextField
                    size="small"
                    value={storeThemeColor}
                    onChange={(e) => setStoreThemeColor(e.target.value)}
                    sx={{ width: 110, ml: 1, '& input': { py: 0.6, fontSize: '0.8rem', fontWeight: 700 } }}
                  />
                </Box>
              </Box>

              <Divider />

              {/* Desktop / Large Screen Banner Image */}
              <Box sx={{ p: 1.75, borderRadius: '12px', bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 0.75 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Monitor size={16} color="#0F172A" />
                    <Typography variant="caption" sx={{ fontWeight: 800, color: '#0F172A' }}>
                      Desktop / Windows Banner Image
                    </Typography>
                  </Box>
                  <Button
                    component="label"
                    size="small"
                    variant="outlined"
                    disabled={uploadingBanner === 'desktop'}
                    startIcon={uploadingBanner === 'desktop' ? <CircularProgress size={14} /> : <Upload size={14} />}
                    sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '8px', bgcolor: '#fff' }}
                  >
                    {uploadingBanner === 'desktop' ? 'Uploading...' : 'Upload Desktop Image'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        handleBannerUpload('desktop', file);
                      }}
                    />
                  </Button>
                </Box>
                <Typography variant="caption" sx={{ color: '#64748B', display: 'block', mb: 1 }}>
                  Recommended size: <strong>1440 × 360 px</strong> (4:1 Landscape) &bull; JPG, PNG or WebP (Max 10 MB)
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Desktop Banner Image URL"
                    placeholder="Upload an image or paste https://... (leave blank for theme gradient)"
                    value={storeBannerUrl}
                    onChange={(e) => setStoreBannerUrl(e.target.value)}
                    sx={{ bgcolor: '#fff' }}
                  />
                  {storeBannerUrl && (
                    <Button
                      size="small"
                      color="error"
                      variant="outlined"
                      onClick={() => setStoreBannerUrl('')}
                      sx={{ minWidth: 38, px: 1, height: 40 }}
                      title="Remove Desktop Banner"
                    >
                      <Trash2 size={15} />
                    </Button>
                  )}
                </Box>
              </Box>

              {/* Mobile Device Banner Image */}
              <Box sx={{ p: 1.75, borderRadius: '12px', bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 0.75 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Smartphone size={16} color="#0F172A" />
                    <Typography variant="caption" sx={{ fontWeight: 800, color: '#0F172A' }}>
                      Mobile Device Banner Image
                    </Typography>
                  </Box>
                  <Button
                    component="label"
                    size="small"
                    variant="outlined"
                    disabled={uploadingBanner === 'mobile'}
                    startIcon={uploadingBanner === 'mobile' ? <CircularProgress size={14} /> : <Upload size={14} />}
                    sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '8px', bgcolor: '#fff' }}
                  >
                    {uploadingBanner === 'mobile' ? 'Uploading...' : 'Upload Mobile Image'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        handleBannerUpload('mobile', file);
                      }}
                    />
                  </Button>
                </Box>
                <Typography variant="caption" sx={{ color: '#64748B', display: 'block', mb: 1 }}>
                  Recommended size: <strong>750 × 420 px</strong> (Compact Mobile) &bull; JPG, PNG or WebP (Max 10 MB)
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Mobile Banner Image URL"
                    placeholder="Upload an image or paste https://... (falls back to Desktop/Theme)"
                    value={storeBannerMobileUrl}
                    onChange={(e) => setStoreBannerMobileUrl(e.target.value)}
                    sx={{ bgcolor: '#fff' }}
                  />
                  {storeBannerMobileUrl && (
                    <Button
                      size="small"
                      color="error"
                      variant="outlined"
                      onClick={() => setStoreBannerMobileUrl('')}
                      sx={{ minWidth: 38, px: 1, height: 40 }}
                      title="Remove Mobile Banner"
                    >
                      <Trash2 size={15} />
                    </Button>
                  )}
                </Box>
              </Box>

              {/* Live Theme & Banner Preview Before Saving */}
              {(() => {
                const heroStyle = getStorefrontHeroStyle({
                  themeStyle: storeThemeStyle,
                  themeColor: storeThemeColor,
                  desktopBannerUrl: storeBannerUrl.trim(),
                  mobileBannerUrl: storeBannerMobileUrl.trim(),
                  isMobile: previewDevice === 'mobile',
                  resolveImageUrl
                });
                const isLightTheme = heroStyle.textColor !== '#ffffff';
                return (
                  <Box sx={{ p: 1.75, borderRadius: '12px', border: '1.5px dashed #CBD5E1', bgcolor: '#FFFFFF' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1.25 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                        <Eye size={16} color="#ea580c" />
                        <Typography variant="caption" sx={{ fontWeight: 900, color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Live Theme Preview (Before Saving)
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', gap: 0.5, bgcolor: '#F1F5F9', p: 0.4, borderRadius: '8px' }}>
                        <Button
                          size="small"
                          onClick={() => setPreviewDevice('desktop')}
                          startIcon={<Monitor size={13} />}
                          sx={{
                            textTransform: 'none',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            py: 0.35,
                            px: 1,
                            borderRadius: '6px',
                            bgcolor: previewDevice === 'desktop' ? '#fff' : 'transparent',
                            color: previewDevice === 'desktop' ? '#0F172A' : '#64748B',
                            boxShadow: previewDevice === 'desktop' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none'
                          }}
                        >
                          Desktop
                        </Button>
                        <Button
                          size="small"
                          onClick={() => setPreviewDevice('mobile')}
                          startIcon={<Smartphone size={13} />}
                          sx={{
                            textTransform: 'none',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            py: 0.35,
                            px: 1,
                            borderRadius: '6px',
                            bgcolor: previewDevice === 'mobile' ? '#fff' : 'transparent',
                            color: previewDevice === 'mobile' ? '#0F172A' : '#64748B',
                            boxShadow: previewDevice === 'mobile' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none'
                          }}
                        >
                          Mobile
                        </Button>
                      </Box>
                    </Box>

                    <Box
                      sx={{
                        mx: previewDevice === 'mobile' ? 'auto' : 0,
                        maxWidth: previewDevice === 'mobile' ? 320 : '100%',
                        borderRadius: '12px',
                        overflow: 'hidden',
                        border: isLightTheme ? '1px solid #E2E8F0' : 'none',
                        backgroundImage: heroStyle.backgroundImage,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        color: heroStyle.textColor,
                        p: previewDevice === 'mobile' ? 2.25 : 3,
                        transition: 'all 0.25s ease'
                      }}
                    >
                      <Chip
                        icon={<Store size={12} color={heroStyle.chipTextColor} />}
                        label="Official Online Store"
                        size="small"
                        sx={{
                          bgcolor: heroStyle.chipBg,
                          color: heroStyle.chipTextColor,
                          fontWeight: 800,
                          fontSize: '0.68rem',
                          height: 22,
                          mb: 1
                        }}
                      />
                      <Typography variant={previewDevice === 'mobile' ? 'h6' : 'h5'} sx={{ fontWeight: 900, lineHeight: 1.2, mb: 0.5 }}>
                        {settings?.name || 'Your Store Name'}
                      </Typography>
                      <Typography variant="caption" sx={{ color: heroStyle.subTextColor, display: 'block', mb: 1.25, fontWeight: 500 }}>
                        {storeTagline || 'Shop Quality Products Online'}
                      </Typography>
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                        {deliveryEnabled && (
                          <Chip
                            icon={<Truck size={12} color={heroStyle.chipTextColor} />}
                            label={`Delivery: ₹${parseFloat(deliveryCharge || 0).toFixed(0)}`}
                            size="small"
                            sx={{ bgcolor: heroStyle.chipBg, color: heroStyle.chipTextColor, fontWeight: 700, fontSize: '0.68rem', height: 22 }}
                          />
                        )}
                        {parseFloat(freeDeliveryThreshold || 0) > 0 && (
                          <Chip
                            icon={<Sparkles size={12} color="#ffffff" />}
                            label={`Free delivery on ₹${freeDeliveryThreshold}+`}
                            size="small"
                            sx={{ bgcolor: '#16a34a', color: '#ffffff', fontWeight: 800, fontSize: '0.68rem', height: 22 }}
                          />
                        )}
                      </Box>
                    </Box>
                  </Box>
                );
              })()}
            </Box>
          </Paper>
        </Grid>

        {/* Right Column: Delivery & Fulfillment */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper elevation={0} sx={{ p: 3, borderRadius: '16px', border: '1.5px solid #E2E8F0', height: '100%' }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 900, color: '#0F172A', mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
              <Truck size={18} color="#16a34a" />
              Delivery & Fulfillment Settings
            </Typography>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box sx={{ display: 'flex', gap: 2 }}>
                <FormControlLabel
                  control={<Switch checked={deliveryEnabled} onChange={(e) => setDeliveryEnabled(e.target.checked)} />}
                  label={<Typography variant="body2" sx={{ fontWeight: 700 }}>Home Delivery</Typography>}
                />
                <FormControlLabel
                  control={<Switch checked={pickupEnabled} onChange={(e) => setPickupEnabled(e.target.checked)} />}
                  label={<Typography variant="body2" sx={{ fontWeight: 700 }}>Store Pickup</Typography>}
                />
              </Box>

              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Minimum Order Value (₹)"
                    value={minOrderValue}
                    onChange={(e) => setMinOrderValue(e.target.value)}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Standard Delivery Charge (₹)"
                    value={deliveryCharge}
                    onChange={(e) => setDeliveryCharge(e.target.value)}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Free Delivery Threshold (₹)"
                    helperText="Set to 0 if no free delivery"
                    value={freeDeliveryThreshold}
                    onChange={(e) => setFreeDeliveryThreshold(e.target.value)}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    fullWidth
                    label="Estimated Delivery Time"
                    placeholder="e.g. 30-45 mins"
                    value={estimatedDeliveryTime}
                    onChange={(e) => setEstimatedDeliveryTime(e.target.value)}
                  />
                </Grid>
              </Grid>

              <TextField
                fullWidth
                multiline
                rows={2}
                label="Delivery Instructions / Supported Areas"
                placeholder="e.g. Delivering within 5 km of MG Road. Orders placed after 9 PM will be delivered next morning."
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
              />

              <Divider sx={{ my: 0.5 }} />

              <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#334155' }}>
                Storefront Contact & Support Details
              </Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    fullWidth
                    label="Customer Support Phone"
                    placeholder="e.g. 9876543210"
                    value={storeContactPhone}
                    onChange={(e) => setStoreContactPhone(e.target.value)}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    fullWidth
                    label="Store WhatsApp Number"
                    placeholder="e.g. 9876543210"
                    value={storeContactWhatsapp}
                    onChange={(e) => setStoreContactWhatsapp(e.target.value)}
                  />
                </Grid>
                <Grid size={{ xs: 12 }}>
                  <TextField
                    fullWidth
                    label="Store Support Email"
                    placeholder="e.g. contact@yourstore.com"
                    value={storeContactEmail}
                    onChange={(e) => setStoreContactEmail(e.target.value)}
                  />
                </Grid>
              </Grid>
            </Box>
          </Paper>
        </Grid>
      </Grid>

      {/* Save Button Bar */}
      <Box sx={{ mt: 3, display: 'flex', justifyContent: 'flex-end' }}>
        <Button
          type="submit"
          variant="contained"
          size="large"
          disabled={saving}
          startIcon={saving ? <CircularProgress size={18} color="inherit" /> : <Save size={18} />}
          sx={{
            bgcolor: '#ea580c',
            color: '#fff',
            fontWeight: 800,
            borderRadius: '10px',
            px: 4,
            py: 1.25,
            textTransform: 'none',
            '&:hover': { bgcolor: '#c2410c' }
          }}
        >
          {saving ? 'Saving Settings...' : 'Save Storefront Settings'}
        </Button>
      </Box>
    </Box>
  );
}
