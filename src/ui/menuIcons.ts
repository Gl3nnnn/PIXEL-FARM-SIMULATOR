/**
 * Small pixel-art button icons for the title screen, drawn into 12x12 canvases
 * and shown as data URLs. Keeping them in code (instead of image files) means
 * they stay perfectly sharp at any zoom and cost no extra downloads.
 */

type Painter = (put: (x: number, y: number, color: string) => void) => void;

const SIZE = 12;

function paint(painter: Painter): string {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;
  const put = (x: number, y: number, color: string): void => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 1, 1);
  };
  painter(put);
  return canvas.toDataURL('image/png');
}

/** A play arrow inside a soft disc — the "continue" mark. */
const continueIcon: Painter = (put) => {
  for (let y = 2; y <= 9; y++) {
    for (let x = 3; x <= 8; x++) {
      const d = Math.hypot(x - 5.5, y - 5.5);
      if (d < 4) put(x, y, 'rgba(255,255,255,0.22)');
    }
  }
  for (let i = 0; i < 6; i++) {
    for (let y = 3 + i - 3; y <= 8 - i + 3; y++) {
      if (y >= 3 && y <= 8) put(4 + i, y, '#ffffff');
    }
  }
};

/** A seed packet: paper body with a green sprout. */
const seedIcon: Painter = (put) => {
  for (let y = 2; y <= 9; y++) for (let x = 2; x <= 8; x++) put(x, y, '#f6e6bb');
  for (let y = 2; y <= 9; y++) put(2, y, '#d8bd85');
  for (let x = 2; x <= 8; x++) put(x, 2, '#d8bd85');
  put(5, 5, '#4f9a3f');
  put(5, 4, '#6dbb52');
  put(4, 4, '#4f9a3f');
  put(6, 4, '#4f9a3f');
  put(5, 6, '#3d7a31');
  put(9, 6, '#b98a4e');
  put(10, 6, '#b98a4e');
  put(9, 7, '#b98a4e');
  put(10, 7, '#8e6733');
};

/** A floppy disk — the "load" mark. */
const loadIcon: Painter = (put) => {
  for (let y = 1; y <= 10; y++) for (let x = 2; x <= 9; x++) put(x, y, '#3f4a55');
  for (let y = 2; y <= 4; y++) for (let x = 4; x <= 7; x++) put(x, y, '#c9d3dc');
  for (let y = 6; y <= 9; y++) for (let x = 3; x <= 8; x++) put(x, y, '#e8eef3');
  put(4, 7, '#9aa8b4');
  put(4, 8, '#9aa8b4');
  put(5, 7, '#9aa8b4');
};

/** A question mark in a sign — the "how to play" mark. */
const helpIcon: Painter = (put) => {
  for (let y = 1; y <= 10; y++) for (let x = 3; x <= 8; x++) put(x, y, '#e8d08a');
  for (let x = 3; x <= 8; x++) {
    put(x, 1, '#b98a4e');
    put(x, 10, '#b98a4e');
  }
  for (let y = 1; y <= 10; y++) {
    put(3, y, '#b98a4e');
    put(8, y, '#b98a4e');
  }
  for (let x = 5; x <= 7; x++) put(x, 3, '#6b4426');
  put(4, 4, '#6b4426');
  put(8, 4, '#6b4426');
  put(8, 5, '#6b4426');
  put(7, 6, '#6b4426');
  put(6, 7, '#6b4426');
  put(6, 9, '#6b4426');
};

/** A cog — the "settings" mark. */
const gearIcon: Painter = (put) => {
  for (let y = 2; y <= 9; y++) for (let x = 2; x <= 9; x++) put(x, y, '#8d9296');
  for (let y = 4; y <= 7; y++) for (let x = 4; x <= 7; x++) put(x, y, '#c8ced2');
  for (let y = 5; y <= 6; y++) for (let x = 5; x <= 6; x++) put(x, y, '#5c6165');
  put(5, 0, '#8d9296');
  put(6, 0, '#8d9296');
  put(5, 1, '#8d9296');
  put(6, 1, '#8d9296');
  put(5, 10, '#8d9296');
  put(6, 10, '#8d9296');
  put(5, 11, '#8d9296');
  put(6, 11, '#8d9296');
  put(0, 5, '#8d9296');
  put(0, 6, '#8d9296');
  put(1, 5, '#8d9296');
  put(1, 6, '#8d9296');
  put(10, 5, '#8d9296');
  put(10, 6, '#8d9296');
  put(11, 5, '#8d9296');
  put(11, 6, '#8d9296');
};

let cache: Record<string, string> | null = null;

export function menuIcon(name: 'continue' | 'new' | 'load' | 'help' | 'settings'): string {
  if (!cache) {
    cache = {
      continue: paint(continueIcon),
      new: paint(seedIcon),
      load: paint(loadIcon),
      help: paint(helpIcon),
      settings: paint(gearIcon)
    };
  }
  return cache[name];
}
