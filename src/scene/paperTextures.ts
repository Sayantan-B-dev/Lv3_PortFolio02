import {
  CanvasTexture,
  LinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";

const INK = "#181818";
const PAPER = "#f2efe7";
const PAPER_DARK = "#e5e1d8";
const FONT = '"Montenegrin Gothic One", serif';

const cache = new Map<string, Texture>();

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is unavailable");
  return { canvas, context };
}

function seeded(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function finish(canvas: HTMLCanvasElement, repeat = false) {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  if (repeat) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
  }
  texture.needsUpdate = true;
  return texture;
}

function paperFill(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  base: string,
  seed: number,
) {
  context.fillStyle = base;
  context.fillRect(0, 0, width, height);

  const random = seeded(seed);
  const flecks = Math.round((width * height) / 900);

  for (let index = 0; index < flecks; index += 1) {
    const shade = random() > 0.55 ? 0 : 255;
    context.fillStyle = `rgba(${shade}, ${shade}, ${shade}, ${0.018 + random() * 0.035})`;
    const size = 0.6 + random() * 1.8;
    context.fillRect(random() * width, random() * height, size, size);
  }

  // A few long fibres keep the surface from looking like flat noise.
  context.lineWidth = 0.7;
  for (let index = 0; index < 26; index += 1) {
    context.strokeStyle = `rgba(24, 24, 24, ${0.02 + random() * 0.03})`;
    const x = random() * width;
    const y = random() * height;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + (random() - 0.5) * 90, y + (random() - 0.5) * 22);
    context.stroke();
  }
}

function wrapLines(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Soft grain used by the globe, platforms and card backs. */
export function paperTexture() {
  const cached = cache.get("paper");
  if (cached) return cached;

  const { canvas, context } = createCanvas(512, 512);
  paperFill(context, 512, 512, PAPER, 11);
  const texture = finish(canvas, true);
  cache.set("paper", texture);
  return texture;
}

/** The planet: one plain blue tone with paper grain. */
export function globeTexture() {
  const cached = cache.get("globe");
  if (cached) return cached;

  const width = 512;
  const height = 256;
  const { canvas, context } = createCanvas(width, height);
  paperFill(context, width, height, "#3b82b8", 23);

  const texture = finish(canvas, true);
  cache.set("globe", texture);
  return texture;
}

/** Tiled road surface: one plain asphalt tone with paper grain. */
export function roadTexture() {
  const cached = cache.get("road");
  if (cached) return cached;

  const size = 256;
  const { canvas, context } = createCanvas(size, size);
  paperFill(context, size, size, "#6b6b6b", 41);

  const random = seeded(53);

  for (let index = 0; index < 420; index += 1) {
    const tone = 72 + Math.round(random() * 58);
    context.fillStyle = `rgba(${tone}, ${tone}, ${tone}, ${0.05 + random() * 0.08})`;
    const dot = 0.7 + random() * 1.4;
    context.fillRect(random() * size, random() * size, dot, dot);
  }

  const texture = finish(canvas, true);
  cache.set("road", texture);
  return texture;
}

/** Colourful window grid, cached per variant. 0-2 city blocks, 3-5 houses. */
const FACADE_PALETTE = [
  { wall: "#b5563f", trim: "#7d3a2b", window: "#35506b", lit: "#ffe08a" },
  { wall: "#5b7fa6", trim: "#3d5a80", window: "#2c3e54", lit: "#ffd75e" },
  { wall: "#d9b382", trim: "#a97f52", window: "#41586b", lit: "#fff0b3" },
  { wall: "#8fc7b8", trim: "#5c9c8d", window: "#3c5a66", lit: "#ffe9a8" },
  { wall: "#e6c877", trim: "#b59444", window: "#4a5a6e", lit: "#fff2c2" },
  { wall: "#e08c7a", trim: "#b06252", window: "#3f5068", lit: "#ffe6a3" },
];

export function facadeTexture(variant: number) {
  const key = `facade:${variant}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const palette = FACADE_PALETTE[((variant % 6) + 6) % 6];
  const house = variant >= 3;
  const width = 256;
  const height = 512;
  const { canvas, context } = createCanvas(width, height);
  paperFill(context, width, height, palette.wall, 71 + variant * 13);

  context.strokeStyle = palette.trim;
  context.lineWidth = 6;
  context.strokeRect(4, 4, width - 8, height - 8);

  const columns = house ? 3 : 4;
  const rows = house ? 4 : 9;
  const topInset = house ? 70 : 22;
  const cellWidth = (width - 40) / columns;
  const cellHeight = (height - topInset - 30) / rows;

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const lit = (row * 7 + column * 5 + variant * 3) % 4 === 0;
      context.fillStyle = lit ? palette.lit : palette.window;
      const x = 20 + column * cellWidth + cellWidth * 0.18;
      const y = topInset + row * cellHeight + cellHeight * 0.16;
      const w = cellWidth * 0.64;
      const h = cellHeight * 0.66;
      context.fillRect(x, y, w, h);
      context.strokeStyle = palette.trim;
      context.lineWidth = 2;
      context.strokeRect(x, y, w, h);
      context.fillStyle = palette.trim;
      context.fillRect(x + w / 2 - 1, y, 2, h);
    }
  }

  if (house) {
    // A small door on the ground floor makes houses read as homes.
    context.fillStyle = palette.trim;
    context.fillRect(width / 2 - 24, height - 78, 48, 78);
    context.fillStyle = palette.lit;
    context.beginPath();
    context.arc(width / 2 + 12, height - 38, 4, 0, Math.PI * 2);
    context.fill();
  }

  const texture = finish(canvas);
  cache.set(key, texture);
  return texture;
}

/**
 * A monochrome paper poster. Real media can replace it later through the frame
 * image path; the canvas version keeps every stop complete until then.
 */
export function posterTexture(
  caption: string,
  subcaption: string,
  index: number,
) {
  const key = `poster:${index}:${caption}:${subcaption}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const width = 512;
  const height = 720;
  const { canvas, context } = createCanvas(width, height);
  paperFill(context, width, height, "#f4f1ea", 61 + index * 17);

  const accents = ["#e05a47", "#3d7ea6", "#4f9d5f", "#e0a13d", "#7a5ca8"];
  const accent = accents[index % accents.length];

  context.strokeStyle = accent;
  context.lineWidth = 12;
  context.strokeRect(6, 6, width - 12, height - 12);

  const variant = index % 4;

  if (variant === 0) {
    context.fillStyle = INK;
    context.beginPath();
    context.arc(360, 190, 108, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#f4f1ea";
    context.beginPath();
    context.arc(360, 190, 64, 0, Math.PI * 2);
    context.fill();
  } else if (variant === 1) {
    context.strokeStyle = INK;
    context.lineWidth = 26;
    context.beginPath();
    context.arc(256, 210, 120, Math.PI * 0.1, Math.PI * 1.25);
    context.stroke();
    context.fillStyle = INK;
    context.fillRect(80, 300, 352, 22);
  } else if (variant === 2) {
    context.fillStyle = INK;
    for (let bar = 0; bar < 7; bar += 1) {
      context.save();
      context.translate(256, 210);
      context.rotate(-0.5);
      context.fillRect(-190 + bar * 58, -150, 24, 300);
      context.restore();
    }
  } else {
    context.fillStyle = INK;
    context.beginPath();
    context.moveTo(256, 70);
    context.lineTo(400, 330);
    context.lineTo(112, 330);
    context.closePath();
    context.fill();
    context.fillStyle = "#f4f1ea";
    context.beginPath();
    context.arc(256, 236, 54, 0, Math.PI * 2);
    context.fill();
  }

  context.fillStyle = accent;
  context.font = `700 40px ${FONT}`;
  context.textAlign = "left";
  context.textBaseline = "top";
  context.fillText(String(index + 1).padStart(2, "0"), 40, 40);

  context.font = `700 52px ${FONT}`;
  const lines = wrapLines(context, caption, width - 88);
  lines.slice(0, 3).forEach((line, lineIndex) => {
    context.fillText(line, 44, 420 + lineIndex * 58);
  });

  context.font = `400 26px ${FONT}`;
  context.fillStyle = "rgba(24, 24, 24, 0.72)";
  const subLines = wrapLines(context, subcaption, width - 88);
  subLines.slice(0, 2).forEach((line, lineIndex) => {
    context.fillText(line, 44, 610 + lineIndex * 32);
  });

  context.fillStyle = INK;
  context.fillRect(44, 682, width - 88, 4);

  const texture = finish(canvas);
  cache.set(key, texture);
  return texture;
}

/** The big paper sign above a stop. */
export function signTexture(number: number, title: string, eyebrow: string) {
  const key = `sign:${number}:${title}:${eyebrow}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const width = 1024;
  const height = 512;
  const { canvas, context } = createCanvas(width, height);
  paperFill(context, width, height, "#f4f1ea", 131 + number * 7);

  const accents = [
    "#e05a47",
    "#3d7ea6",
    "#4f9d5f",
    "#e0a13d",
    "#7a5ca8",
    "#2f9d94",
    "#d95f76",
  ];
  const accent = accents[(number - 1) % accents.length];

  context.strokeStyle = accent;
  context.lineWidth = 16;
  context.strokeRect(8, 8, width - 16, height - 16);

  context.fillStyle = accent;
  context.fillRect(28, 28, 236, height - 56);

  context.fillStyle = "#f4f1ea";
  context.font = `700 176px ${FONT}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(String(number).padStart(2, "0"), 146, height / 2 + 8);

  context.textAlign = "left";
  context.fillStyle = "rgba(24, 24, 24, 0.68)";
  context.font = `700 26px ${FONT}`;
  context.fillText(eyebrow.toUpperCase(), 308, 128);

  context.fillStyle = INK;
  context.font = `700 68px ${FONT}`;
  const lines = wrapLines(context, title, width - 360);
  lines.slice(0, 2).forEach((line, lineIndex) => {
    context.fillText(line, 308, 222 + lineIndex * 76);
  });

  context.fillStyle = INK;
  context.fillRect(308, 410, width - 360, 10);

  const texture = finish(canvas);
  cache.set(key, texture);
  return texture;
}

/** Small paper strip used under the sign for the one-line intro. */
export function introTexture(text: string) {
  const key = `intro:${text}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const width = 1024;
  const height = 192;
  const { canvas, context } = createCanvas(width, height);
  paperFill(context, width, height, PAPER_DARK, 211);

  context.strokeStyle = "rgba(24, 24, 24, 0.55)";
  context.lineWidth = 4;
  context.strokeRect(4, 4, width - 8, height - 8);

  context.fillStyle = INK;
  context.font = `400 34px ${FONT}`;
  context.textAlign = "center";
  context.textBaseline = "middle";

  const lines = wrapLines(context, text, width - 80).slice(0, 2);
  lines.forEach((line, index) => {
    context.fillText(line, width / 2, height / 2 + (index - 0.5) * 42);
  });

  const texture = finish(canvas);
  cache.set(key, texture);
  return texture;
}

/** Soft billboard cloud, built from overlapping radial puffs. */
export function softDisc() {
  const cached = cache.get("disc");
  if (cached) return cached;
  const { canvas, context } = createCanvas(64, 64);
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "#fff");
  gradient.addColorStop(0.55, "rgba(255,255,255,0.65)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const texture = finish(canvas);
  cache.set("disc", texture);
  return texture;
}

export function asphaltDetail() {
  const size = 128;
  const random = seeded(173);
  const heights = Float32Array.from({ length: size * size }, random);
  const height = (x: number, y: number) =>
    heights[((y + size) % size) * size + (x + size) % size];
  const normal = createCanvas(size, size);
  const roughness = createCanvas(size, size);
  const normals = normal.context.createImageData(size, size);
  const roughnesses = roughness.context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = (y * size + x) * 4;
      const dx = (height(x - 1, y) - height(x + 1, y)) * 0.32;
      const dy = (height(x, y + 1) - height(x, y - 1)) * 0.32;
      const scale = 127 / Math.hypot(dx, dy, 1);
      normals.data.set([128 + dx * scale, 128 + dy * scale, 128 + scale, 255], offset);
      roughnesses.data.set([255, 180 + height(x, y) * 75, 255, 255], offset);
    }
  }
  normal.context.putImageData(normals, 0, 0);
  roughness.context.putImageData(roughnesses, 0, 0);
  const normalMap = new CanvasTexture(normal.canvas);
  const roughnessMap = new CanvasTexture(roughness.canvas);
  for (const map of [normalMap, roughnessMap]) {
    map.wrapS = map.wrapT = RepeatWrapping;
    map.repeat.set(4, 4);
  }
  return { normalMap, roughnessMap };
}

export function cloudTexture(variant: number) {
  const key = `cloud:${variant}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const width = 512;
  const height = 256;
  const { canvas, context } = createCanvas(width, height);
  const random = seeded(9001 + variant * 97);

  for (let index = 0; index < 22; index += 1) {
    const x = width * (0.5 + (random() - 0.5) * 0.66);
    const y = height * (0.58 + (random() - 0.5) * 0.34);
    const radius = 28 + random() * 72;
    const shade = 232 + Math.round(random() * 20);
    const gradient = context.createRadialGradient(
      x,
      y - radius * 0.18,
      radius * 0.04,
      x,
      y,
      radius,
    );
    gradient.addColorStop(0, `rgba(${shade + 10}, ${shade + 10}, ${shade + 8}, 0.9)`);
    gradient.addColorStop(0.42, `rgba(${shade}, ${shade}, ${shade - 2}, 0.72)`);
    gradient.addColorStop(0.76, `rgba(${shade - 12}, ${shade - 10}, ${shade - 8}, 0.3)`);
    gradient.addColorStop(1, "rgba(225, 228, 232, 0)");
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  context.globalCompositeOperation = "source-atop";
  const underside = context.createLinearGradient(0, height * 0.45, 0, height);
  underside.addColorStop(0, "rgba(160, 173, 190, 0)");
  underside.addColorStop(1, "rgba(146, 160, 178, 0.22)");
  context.fillStyle = underside;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "source-over";

  const texture = finish(canvas);
  cache.set(key, texture);
  return texture;
}
