export const DEFAULT_MECHANIC_COLOR = '#0F172A';

export const MECHANIC_COLORS = [
  { name: 'Azul-marinho', value: DEFAULT_MECHANIC_COLOR },
  { name: 'Azul', value: '#2563EB' },
  { name: 'Violeta', value: '#7C3AED' },
  { name: 'Rosa', value: '#BE185D' },
  { name: 'Vermelho', value: '#DC2626' },
  { name: 'Laranja', value: '#EA580C' },
  { name: 'Amarelo', value: '#EAB308' },
  { name: 'Verde', value: '#15803D' },
  { name: 'Turquesa', value: '#0F766E' }
];

export const isMechanicColor = (color: string) => /^#[0-9a-f]{6}$/i.test(color);
export const MECHANIC_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const MECHANIC_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const validateMechanicPhoto = (file: File): string | null => {
  if (!MECHANIC_PHOTO_TYPES.some(type => type === file.type)) return 'Escolha uma imagem JPG, PNG ou WebP.';
  if (file.size > MECHANIC_PHOTO_MAX_BYTES) return 'A foto deve ter até 2 MB.';
  return null;
};

export const mechanicInitialColor = (color: string): string => {
  const hex = isMechanicColor(color) ? color : DEFAULT_MECHANIC_COLOR;
  const channels = [1, 3, 5].map(index => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > 0.179 ? '#000000' : '#FFFFFF';
};
