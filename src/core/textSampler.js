/**
 * Rasterize text to a grid of normalized XY points (centered, y-up).
 */
export async function sampleTextPoints(lines, options = {}) {
  const opts = {
    width: 1280,
    height: 420,
    font: '800 92px Syne, system-ui, sans-serif',
    lineHeight: 1.12,
    step: 1,
    padding: 16,
    worldWidth: 12,
    worldHeight: 4.2,
    ...options,
  };

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
  if (document.fonts?.load) {
    try {
      await document.fonts.load(opts.font);
    } catch {
      /* fallback draw below */
    }
  }

  let points = rasterize(lines, opts);

  if (points.length === 0) {
    points = rasterize(lines, {
      ...opts,
      font: 'bold 56px Arial, Helvetica, sans-serif',
      step: opts.step ?? 5,
    });
  }

  return points;
}

function rasterize(lines, opts) {
  const {
    width,
    height,
    font,
    lineHeight,
    step,
    padding,
    worldWidth = 10,
    worldHeight = 3.2,
  } = opts;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#fff';
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) {
    ctx.letterSpacing = '0.04em';
  }

  const fontSize = parseInt(font, 10) || 72;
  const blockHeight = fontSize * lineHeight;
  const startY = height / 2 - ((lines.length - 1) * blockHeight) / 2;

  lines.forEach((line, i) => {
    ctx.fillText(line, width / 2, startY + i * blockHeight);
  });

  const { data } = ctx.getImageData(0, 0, width, height);
  const points = [];

  for (let y = padding; y < height - padding; y += step) {
    for (let x = padding; x < width - padding; x += step) {
      const i = (y * width + x) * 4;
      if (data[i] > 100) {
        points.push({
          x: (x / width - 0.5) * worldWidth,
          y: -(y / height - 0.5) * worldHeight,
          z: 0,
        });
      }
    }
  }

  return points;
}

/** Simple block grid if rasterization fails entirely. */
export function fallbackTextPoints(count = 400) {
  const points = [];
  const cols = 40;
  const rows = Math.ceil(count / cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (points.length >= count) break;
      points.push({
        x: (c / cols - 0.5) * 9,
        y: (0.5 - r / rows) * 2.5,
        z: 0,
      });
    }
  }
  return points;
}
