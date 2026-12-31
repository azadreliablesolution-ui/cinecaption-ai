const loadedFonts = new Set<string>([
  'Anek Gujarati',
  'Anton',
  'Archivo Black',
  'Baloo Bhai 2',
  'Bangers',
  'Bebas Neue',
  'Caveat',
  'Cinzel',
  'Cormorant Garamond',
  'DM Sans',
  'DM Serif Display',
  'Hind',
  'Inter',
  'JetBrains Mono',
  'Kalam',
  'Khand',
  'Montserrat',
  'Mukta',
  'Noto Sans Devanagari',
  'Noto Sans Gujarati',
  'Noto Serif',
  'Oswald',
  'Outfit',
  'Pacifico',
  'Playfair Display',
  'Plus Jakarta Sans',
  'Poppins',
  'Rajdhani',
  'Rozha One',
  'Shrikhand',
  'Teko',
]);

// Exact supported Google Fonts weight specs to prevent HTTP 400 errors on single-weight or non-italic faces
const KNOWN_FONT_SPECS: Record<string, string> = {
  Rubik: 'wght@400;500;600;700;800;900',
  Syne: 'wght@500;600;700;800',
  'Yatra One': '',
  Modak: '',
  Amita: 'wght@400;700',
  Eczar: 'wght@400;600;700;800',
  Halant: 'wght@400;600;700',
  Karma: 'wght@400;600;700',
  Martel: 'wght@400;700;800',
  Palanquin: 'wght@400;600;700',
  'Vesper Libre': 'wght@400;700;900',
  'Tiro Devanagari Hindi': 'ital@0;1',
  'Hind Vadodara': 'wght@400;600;700',
  Rasa: 'wght@400;600;700',
  'Cormorant Garamond': 'ital,wght@0,500;0,700;1,500',
  'DM Serif Display': 'ital@0;1',
  Lora: 'ital,wght@0,400;0,600;0,700;1,400',
  Manrope: 'wght@400;600;700;800',
  'Space Grotesk': 'wght@400;600;700',
  'Permanent Marker': '',
  Pacifico: '',
  Caveat: 'wght@500;700',
  Righteous: '',
  'Noto Sans Tamil': 'wght@400;600;700;800',
  'Noto Sans Telugu': 'wght@400;600;700;800',
  'Noto Sans Bengali': 'wght@400;600;700;800',
  'Noto Sans Gurmukhi': 'wght@400;600;700;800',
  'Noto Sans Arabic': 'wght@400;600;700;800',
  'Noto Sans JP': 'wght@400;700;900',
  'Noto Sans KR': 'wght@400;700;900',
  'Noto Sans': 'wght@400;600;700;800',
};

const uploadedCustomFontNames = new Set<string>();

export function extractPrimaryFontName(fontStack: string): string {
  const first = fontStack.split(',')[0]?.trim() ?? '';
  return first.replace(/^['"]|['"]$/g, '');
}

export function loadGoogleFont(fontNameOrStack: string): void {
  const primary = extractPrimaryFontName(fontNameOrStack);
  if (!primary || loadedFonts.has(primary) || uploadedCustomFontNames.has(primary)) return;

  loadedFonts.add(primary);
  const encoded = encodeURIComponent(primary).replace(/%20/g, '+');
  const id = `gf-${encoded.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
  if (document.getElementById(id)) return;

  const spec = KNOWN_FONT_SPECS[primary];
  const familyParam = spec ? `${encoded}:${spec}` : encoded;

  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${familyParam}&display=swap`;
  // Fallback to default weightless Google Fonts query if a custom font rejects weight params
  link.onerror = () => {
    if (familyParam !== encoded) {
      link.href = `https://fonts.googleapis.com/css2?family=${encoded}&display=swap`;
    }
  };
  document.head.appendChild(link);
}

export function buildMultilingualFontStack(primaryFont: string): string {
  const clean = primaryFont.replace(/['"]/g, '').trim();
  if (!clean) {
    return "'Poppins', 'Noto Sans Devanagari', 'Noto Sans Gujarati', 'Noto Sans', sans-serif";
  }
  return `'${clean}', 'Noto Sans Devanagari', 'Noto Sans Gujarati', 'Noto Sans', sans-serif`;
}

export async function registerUploadedFontFile(
  file: File
): Promise<{ label: string; value: string }> {
  const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_\- ]/g, ' ').trim();
  const fontFamilyName = baseName || `CustomFont_${Date.now()}`;
  const buffer = await file.arrayBuffer();
  const fontFace = new FontFace(fontFamilyName, buffer);
  const loadedFace = await fontFace.load();
  document.fonts.add(loadedFace);
  uploadedCustomFontNames.add(fontFamilyName);
  return {
    label: `${fontFamilyName} (Uploaded)`,
    value: buildMultilingualFontStack(fontFamilyName),
  };
}
