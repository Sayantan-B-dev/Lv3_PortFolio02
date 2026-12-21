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

/** The planet: blue paper oceans, green continents and soft grid lines. */
export function globeTexture() {
  const cached = cache.get("globe");
  if (cached) return cached;

  const width = 1024;
  const height = 512;
  const { canvas, context } = createCanvas(width, height);
  paperFill(context, width, height, "#3b82b8", 23);

  // Soft bands give the water depth without a realistic map.
  const seaGradient = context.createLinearGradient(0, 0, 0, height);
  seaGradient.addColorStop(0, "rgba(21, 68, 120, 0.55)");
  seaGradient.addColorStop(0.35, "rgba(47, 127, 184, 0.1)");
  seaGradient.addColorStop(0.65, "rgba(47, 127, 184, 0.1)");
  seaGradient.addColorStop(1, "rgba(21, 68, 120, 0.55)");
  context.fillStyle = seaGradient;
  context.fillRect(0, 0, width, height);

  // White polar caps.
  context.fillStyle = "#f7f5ef";
  context.beginPath();
  context.moveTo(0, 0);
  context.lineTo(width, 0);
  for (let x = width; x >= 0; x -= 32) {
    context.lineTo(x, 22 + Math.sin(x * 0.035) * 9);
  }
  context.closePath();
  context.fill();
  context.beginPath();
  context.moveTo(0, height);
  context.lineTo(width, height);
  for (let x = width; x >= 0; x -= 32) {
    context.lineTo(x, height - 24 - Math.sin(x * 0.03) * 8);
  }
  context.closePath();
  context.fill();

  context.strokeStyle = "rgba(255, 255, 255, 0.12)";
  context.lineWidth = 1;
  for (let x = 0; x <= width; x += 64) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let y = 0; y <= height; y += 42) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }

  const random = seeded(97);
  const blobs = 17;
  const landPalette = ["#7fb069", "#5a9e4b", "#94c973", "#6aa35b", "#8abf6a"];

  for (let index = 0; index < blobs; index += 1) {
    const cx = random() * width;
    const cy = 80 + random() * (height - 160);
    const radius = 36 + random() * 100;
    const points = 13;

    const drawBlob = (
      offsetX: number,
      offsetY: number,
      fill: string,
      stroke = false,
    ) => {
      context.beginPath();
      for (let point = 0; point <= points; point += 1) {
        const angle = (point / points) * Math.PI * 2;
        const wobble = 0.62 + random() * 0.46;
        const x = cx + offsetX + Math.cos(angle) * radius * wobble;
        const y = cy + offsetY + Math.sin(angle) * radius * wobble * 0.62;
        if (point === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.fillStyle = fill;
      context.fill();
      if (stroke) {
        context.strokeStyle = "rgba(22, 48, 32, 0.45)";
        context.lineWidth = 3;
        context.stroke();
      }
    };

    drawBlob(5, 7, "rgba(12, 36, 60, 0.25)");
    drawBlob(0, 0, landPalette[index % landPalette.length], true);

    // A bright river cutting through each landmass.
    context.strokeStyle = "rgba(122, 196, 232, 0.85)";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(cx - radius * 0.5, cy - radius * 0.2);
    context.quadraticCurveTo(
      cx,
      cy + radius * 0.15,
      cx + radius * 0.55,
      cy - radius * 0.05,
    );
    context.stroke();
  }

  // Colourful mountain triangles.
  for (let index = 0; index < 40; index += 1) {
    const x = random() * width;
    const y = 90 + random() * (height - 180);
    const size = 10 + random() * 24;
    context.fillStyle = index % 3 === 0 ? "#a8a29a" : "#5b8c4a";
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + size, y);
    context.lineTo(x + size / 2, y - size * 0.9);
    context.closePath();
    context.fill();
  }

  const texture = finish(canvas, true);
  cache.set("globe", texture);
  return texture;
}

/** Tiled road surface: warm asphalt, white edges and a yellow centre line. */
export function roadTexture() {
  const cached = cache.get("road");
  if (cached) return cached;

  const size = 256;
  const { canvas, context } = createCanvas(size, size);
  paperFill(context, size, size, "#58554f", 41);

  const random = seeded(53);

  for (let index = 0; index < 420; index += 1) {
    const tone = 90 + Math.round(random() * 70);
    context.fillStyle = `rgba(${tone}, ${tone - 4}, ${tone - 12}, ${0.06 + random() * 0.1})`;
    const dot = 0.7 + random() * 1.4;
    context.fillRect(random() * size, random() * size, dot, dot);
  }

  context.fillStyle = "rgba(0, 0, 0, 0.18)";
  context.fillRect(0, 74, size, 22);
  context.fillRect(0, size - 96, size, 22);

  context.strokeStyle = "rgba(12, 12, 12, 0.38)";
  context.lineWidth = 1.2;
  for (let index = 0; index < 7; index += 1) {
    const x = random() * size;
    const y = random() * size;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + (random() - 0.5) * 34, y + (random() - 0.5) * 18);
    context.lineTo(x + (random() - 0.5) * 48, y + (random() - 0.5) * 28);
    context.stroke();
  }

  context.fillStyle = "#f7f5ef";
  context.fillRect(0, 12, size, 6);
  context.fillRect(0, size - 18, size, 6);
  context.fillStyle = "#ffd75e";
  for (let x = 0; x < size; x += 64) {
    context.fillRect(x + 8, size / 2 - 4, 40, 8);
  }

  context.fillStyle = "#2a2927";
  context.fillRect(0, 0, size, 4);
  context.fillRect(0, size - 4, size, 4);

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
