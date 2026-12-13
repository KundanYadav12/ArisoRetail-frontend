export const STOREFRONT_THEMES = [
  {
    id: 'gradient-slate',
    name: 'Brand & Slate',
    primaryColor: '#ea580c',
    isLight: false,
    getBackground: (color) => `linear-gradient(135deg, ${color || '#ea580c'} 0%, #1e293b 100%)`
  },
  {
    id: 'sunset-warm',
    name: 'Sunset Glow',
    primaryColor: '#ea580c',
    isLight: false,
    getBackground: () => 'linear-gradient(135deg, #f97316 0%, #be123c 100%)'
  },
  {
    id: 'emerald-fresh',
    name: 'Fresh Market',
    primaryColor: '#16a34a',
    isLight: false,
    getBackground: () => 'linear-gradient(135deg, #16a34a 0%, #064e3b 100%)'
  },
  {
    id: 'ocean-blue',
    name: 'Ocean Blue',
    primaryColor: '#0284c7',
    isLight: false,
    getBackground: () => 'linear-gradient(135deg, #0284c7 0%, #0f172a 100%)'
  },
  {
    id: 'royal-purple',
    name: 'Royal Plum',
    primaryColor: '#7e22ce',
    isLight: false,
    getBackground: () => 'linear-gradient(135deg, #7e22ce 0%, #1e1b4b 100%)'
  },
  {
    id: 'rose-berry',
    name: 'Berry Crimson',
    primaryColor: '#e11d48',
    isLight: false,
    getBackground: () => 'linear-gradient(135deg, #e11d48 0%, #4c0519 100%)'
  },
  {
    id: 'midnight-dark',
    name: 'Midnight Dark',
    primaryColor: '#0f172a',
    isLight: false,
    getBackground: () => 'linear-gradient(135deg, #0f172a 0%, #334155 100%)'
  },
  {
    id: 'clean-light',
    name: 'Minimal Light',
    primaryColor: '#ea580c',
    isLight: true,
    getBackground: () => 'linear-gradient(135deg, #ffffff 0%, #f1f5f9 100%)'
  }
];

export function getStorefrontTheme(themeId) {
  return STOREFRONT_THEMES.find((t) => t.id === themeId) || STOREFRONT_THEMES[0];
}

export function getStorefrontHeroStyle({
  themeStyle,
  themeColor,
  desktopBannerUrl,
  mobileBannerUrl,
  isMobile,
  resolveImageUrl
}) {
  const activeBannerUrl = isMobile
    ? (mobileBannerUrl || desktopBannerUrl)
    : (desktopBannerUrl || mobileBannerUrl);

  if (activeBannerUrl) {
    const resolved = resolveImageUrl ? resolveImageUrl(activeBannerUrl) : activeBannerUrl;
    return {
      backgroundImage: `linear-gradient(rgba(15, 23, 42, 0.55), rgba(15, 23, 42, 0.72)), url(${resolved})`,
      textColor: '#ffffff',
      subTextColor: 'rgba(255, 255, 255, 0.9)',
      chipBg: 'rgba(255, 255, 255, 0.2)',
      chipTextColor: '#ffffff',
      hasBannerImage: true
    };
  }

  const preset = getStorefrontTheme(themeStyle);
  const accent = themeColor || preset.primaryColor || '#ea580c';
  const isLight = Boolean(preset.isLight);

  return {
    backgroundImage: preset.getBackground(accent),
    textColor: isLight ? '#0F172A' : '#ffffff',
    subTextColor: isLight ? '#475569' : 'rgba(255, 255, 255, 0.9)',
    chipBg: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.18)',
    chipTextColor: isLight ? '#0F172A' : '#ffffff',
    hasBannerImage: false
  };
}

