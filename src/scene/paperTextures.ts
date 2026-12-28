import {
  CanvasTexture,
  DataTexture,
  LinearMipmapLinearFilter,
  EquirectangularReflectionMapping,
  LinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";

const PAPER = "#f2efe7";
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

/** Soft grass under the road and trees. */
export function globeTexture() {
  const cached = cache.get("globe");
  if (cached) return cached;

  const width = 512;
  const height = 256;
  const { canvas, context } = createCanvas(width, height);
  paperFill(context, width, height, "#738c54", 23);
  const random = seeded(55);
  for (let i = 0; i < 600; i++) {
    context.fillStyle = i % 2 ? "#b8ca7520" : "#23463318";
    context.beginPath();
    context.ellipse(random() * width, random() * height, 3 + random() * 12, 3, 0.4, 0, Math.PI * 2);
    context.fill();
  }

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

export function routePaint() {
  const cached = cache.get("route");
  if (cached) return cached;
  const { canvas, context } = createCanvas(512, 512);
  context.strokeStyle = "#fff2ce";
  context.lineJoin = "round";
  context.lineCap = "round";
  context.lineWidth = 13;
  for (const y of [210, 255]) {
    context.beginPath();
    context.moveTo(203, y);
    context.lineTo(256, y - 42);
    context.lineTo(309, y);
    context.stroke();
  }
  const texture = finish(canvas, true);
  cache.set("route", texture);
  return texture;
}

export function signTexture(number: number, title: string, intro: string) {
  const key = `sign:${number}:${title}:${intro}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const { canvas, context } = createCanvas(1024, 320);
  context.fillStyle = "#183c39";
  context.beginPath();
  context.roundRect(2, 2, 1020, 316, 78);
  context.fill();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#ffdf99";
  context.font = `700 76px ${FONT}`;
  context.fillText(`${number}  ·  ${title}`, 512, 93, 900);
  context.fillStyle = "#fff8e6";
  context.font = `400 43px ${FONT}`;
  const lines = wrapLines(context, intro, 900);
  lines.forEach((line, index) => {
    context.fillText(line, 512, 211 + (index - (lines.length - 1) / 2) * 52, 900);
  });
  const texture = finish(canvas);
  cache.set(key, texture);
  return texture;
}

export function sculptureReflection() {
  const cached = cache.get("sculpture-reflection");
  if (cached) return cached;
  const { canvas, context } = createCanvas(256, 128);
  const sky = context.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0, "#779dc3");
  sky.addColorStop(0.44, "#fff7df");
  sky.addColorStop(0.51, "#293e37");
  sky.addColorStop(1, "#bd9774");
  context.fillStyle = sky;
  context.fillRect(0, 0, 256, 128);
  context.fillStyle = "#ffffff";
  context.fillRect(38, 23, 11, 64);
  context.fillRect(163, 35, 32, 42);
  const texture = finish(canvas);
  texture.mapping = EquirectangularReflectionMapping;
  cache.set("sculpture-reflection", texture);
  return texture;
}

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

export function mineralSurface(kind: "stone" | "brick") {
  const size = 128;
  const random = seeded(kind === "stone" ? 998 : 231);
  const noise = new Float32Array(size * size);
  // Periodic value noise gives broad mineral patches and fine grit without tile seams.
  for (const cells of [4, 8, 16, 32, 64]) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    const at = (x: number, y: number) => grid[(y % cells) * cells + x % cells];
    for (let y = 0; y < size; y++) {
      const v = y * cells / size;
      const row = Math.floor(v);
      for (let x = 0; x < size; x++) {
        const u = x * cells / size;
        const col = Math.floor(u);
        const tx = u - col;
        const ty = v - row;
        const top = at(col, row) * (1 - tx) + at(col + 1, row) * tx;
        const bottom = at(col, row + 1) * (1 - tx) + at(col + 1, row + 1) * tx;
        noise[y * size + x] += (top * (1 - ty) + bottom * ty - 0.5) / Math.sqrt(cells);
      }
    }
  }

  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < noise.length; i++) {
    const grain = (random() - 0.5) * (kind === "brick" ? 66 : 36);
    const pit = random() < 0.035 ? 95 : 0;
    const tone = 193 + noise[i] * 165 + grain - pit;
    pixels[i * 4] = tone;
    pixels[i * 4 + 1] = tone - (kind === "brick" ? 10 : 2);
    pixels[i * 4 + 2] = tone - (kind === "brick" ? 22 : 4);
    pixels[i * 4 + 3] = 255;
  }
  const map = new DataTexture(new Uint8Array(pixels.buffer), size, size);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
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

  // Blend several scales of noise into the silhouette and shade the lower cloud.
  const pixels = context.getImageData(0, 0, width, height);
  const noise = createCanvas(width, height);
  for (let scale = 32; scale >= 2; scale /= 2) {
    const tile = createCanvas(width / scale, height / scale);
    const samples = tile.context.createImageData(width / scale, height / scale);
    for (let i = 0; i < samples.data.length; i += 4) {
      samples.data[i] = random() * 255;
      samples.data[i + 3] = 255;
    }
    tile.context.putImageData(samples, 0, 0);
    noise.context.globalAlpha = scale === 32 ? 1 : 0.28;
    noise.context.drawImage(tile.canvas, 0, 0, width, height);
  }
  const field = noise.context.getImageData(0, 0, width, height).data;
  for (let i = 0; i < pixels.data.length; i += 4) {
    const x = (i / 4) % width;
    const y = Math.floor(i / 4 / width);
    const fade = Math.min(1, x / 40, (width - x) / 40, y / 22, (height - y) / 35);
    const detail = (field[i] - 128) / 128;
    const shade = y / height * 65 - detail * 42;
    pixels.data[i] = 272 - shade;
    pixels.data[i + 1] = 263 - shade * 0.78;
    pixels.data[i + 2] = 248 - shade * 0.38;
    pixels.data[i + 3] *= fade * Math.max(0, 0.95 + detail * 1.6);
  }
  context.putImageData(pixels, 0, 0);
  const texture = finish(canvas);
  cache.set(key, texture);
  return texture;
}
