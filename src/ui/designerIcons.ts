/**
 * Small pixel-art glyphs for the farmer designer: the six step tabs and the
 * stage tools. Each is drawn on a 9x9 grid and scaled up with nearest-neighbour
 * scaling, so they stay crisp instead of blurring like a vector icon would.
 */

type Grid = string[];

const PALETTE: Record<string, string> = {
  k: '#3a2414', // outline
  w: '#f6e6b8', // cream
  s: '#f0c9a0', // skin
  h: '#8a6a3a', // hair
  g: '#7cb663', // leaf green
  G: '#4a8a4a', // deep green
  y: '#e8c060', // gold
  b: '#4f86c8', // cloth blue
  r: '#c85a4a', // cloth red
  d: '#6a4a2a'  // dark wood
};

const GLYPHS: Record<string, Grid> = {
  you: [
    '...kkk...',
    '..ksssk..',
    '..ksssk..',
    '..kkkkk..',
    '...kyk...',
    '..kyyyk..',
    '.kyyyyyk.',
    '.kyyyyyk.',
    '..kkkkk..'
  ],
  face: [
    '...kkk...',
    '..ksssk..',
    '..ksksk..',
    '..ksssk..',
    '..ksksk..',
    '..kkkkk..',
    '...kkk...',
    '..ksssk..',
    '...kkk...'
  ],
  hair: [
    '..kkkkk..',
    '.khhhhkk.',
    'khhhhhhhk',
    'khssssshk',
    'khskskshk',
    '..ksssk..',
    '..kskkk..',
    '..ksk....',
    '...k.....'
  ],
  headwear: [
    '...kkk...',
    '..kyyyk..',
    '.kyyyyyk.',
    'kkkkkkkkk',
    '..ksssk..',
    '..ksksk..',
    '..ksssk..',
    '..kkkkk..',
    '.........'
  ],
  outfit: [
    '..kkkkk..',
    '.kbbbbbk.',
    'kbbbbbwbb',
    'kbbbbbwbb',
    'kbbbbbwbb',
    'kkbbbbbkk',
    '.kbbbbbk.',
    '.kkbbBkk.',
    '..kkkkk..'
  ],
  extras: [
    '...kkk...',
    '..ksssk..',
    'k.ksksk.k',
    'kykksssky',
    'kykksssky',
    'k.kksssk.',
    '...kkkkk.',
    '...kssk..',
    '...kkkk..'
  ],
  dice: [
    'kkkkkkkkk',
    'kwwwwwwwk',
    'kwwwwwkwk',
    'kwwwwwkwk',
    'kwkwwwkwk',
    'kwkwwwwwk',
    'kwkwwwwwk',
    'kwwwwwwwk',
    'kkkkkkkkk'
  ],
  reset: [
    '...kkk...',
    '..kwwwk..',
    '.kw...wk.',
    'kw.....wk',
    'kw..kk.wk',
    'kw...k.wk',
    '.kw...wk.',
    '..kwwwk..',
    '...kkk...'
  ],
  close: [
    'kk.....kk',
    'kwk...kwk',
    '.kwk.kwk.',
    '..kwkwk..',
    '...kwk...',
    '..kwkwk..',
    '.kwk.kwk.',
    'kwk...kwk',
    'kk.....kk'
  ],
  walk: [
    '...kkk...',
    '..ksssk..',
    '..ksssk..',
    '...kkk...',
    '..kbbbkk.',
    '.kbkbbkk.',
    '.k..bb...',
    '...kbk...',
    '...k.k...'
  ],
  idle: [
    '...kkk...',
    '..ksssk..',
    '..ksssk..',
    '...kkk...',
    '..kbbbk..',
    '..kbbbk..',
    '..kbbbk..',
    '...kbk...',
    '...k.k...'
  ],
  zoom: [
    '..kkkk...',
    '.kwwwwk..',
    'kwwkkwwk.',
    'kwwkkwwk.',
    'kwwwwwwk.',
    '.kwwwwk..',
    '..kkkkk..',
    '.......kk',
    '........k'
  ],
  save: [
    'kkkkkkkkk',
    'kwwwwwkkk',
    'kwkkkwwwk',
    'kwkkkwwwk',
    'kwwwwwwwk',
    'kwkkkkkwk',
    'kwkkkkkwk',
    'kwwwwwwwk',
    'kkkkkkkkk'
  ],
  skip: [
    'kk....kkk',
    'kwk..kwwk',
    'kwwkkwwwk',
    'kwwwwwwwk',
    'kwwwwwwwk',
    'kwwkkwwwk',
    'kwk..kwwk',
    'kk....kkk',
    '.........'
  ]
};

/** Return the glyph as a data URL, or an empty string when the name is unknown. */
export function designerIcon(name: keyof typeof GLYPHS | string, scale = 3): string {
  const glyph = GLYPHS[name];
  if (!glyph) return '';

  const canvas = document.createElement('canvas');
  canvas.width = 9 * scale;
  canvas.height = 9 * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < 9; y += 1) {
    const row = glyph[y] ?? '';
    for (let x = 0; x < 9; x += 1) {
      const color = PALETTE[row[x] ?? '.'];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }

  return canvas.toDataURL('image/png');
}

/** An <img> element for one glyph, ready to drop into a button. */
export function designerIconImg(name: string, scale = 3): HTMLImageElement {
  const img = document.createElement('img');
  img.className = 'designer-icon';
  img.src = designerIcon(name, scale);
  img.alt = '';
  img.setAttribute('aria-hidden', 'true');
  return img;
}
