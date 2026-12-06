export const mediaTokens = {
  ratios: {
    portrait: '3 / 4',
    avatar: '1 / 1',
  },
  focalPoint: {
    portrait: 'center 20%',
  },
  radii: {
    card: '18px',
    thumb: '10px',
    avatar: '9999px',
  },
  avatarSizes: {
    xs: 24,
    sm: 32,
    md: 44,
    lg: 56,
    xl: 72,
  },
  delivery: {
    maxUploadBytes: 5 * 1024 * 1024,
    maxGallerySlots: 6,
    fullMaxPx: 1600,
    cardMaxWidth: 720,
    cardMaxHeight: 900,
    outputFormat: 'image/webp',
  },
  cssVars: {
    portraitRatio: '--jester-media-ratio-portrait',
    avatarRatio: '--jester-media-ratio-avatar',
    portraitFocal: '--jester-media-focal-portrait',
    cardRadius: '--jester-media-radius-card',
    thumbRadius: '--jester-media-radius-thumb',
    avatarRadius: '--jester-media-radius-avatar',
  },
} as const;

export type MediaToken = typeof mediaTokens;
