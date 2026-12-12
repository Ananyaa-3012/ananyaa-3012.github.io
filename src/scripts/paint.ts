// The Paint engine: canvas, tools, brushes, shapes, selection, history and the ribbon controls.
// Everything lives in memory. Nothing is ever saved or sent anywhere.
import { SHAPES, shapePath, type ShapeId } from './shapes';
import { closeMenus, showMessage } from './chrome';
import { getTheme, type Theme } from './theme';

/* ================================================================ helpers */

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T | null;
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) =>
  Array.from(root.querySelectorAll(sel)) as T[];

type Pt = { x: number; y: number };
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgbToHex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');

const isEditable = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/* ================================================================ state */

type ToolId = 'pencil' | 'fill' | 'text' | 'eraser' | 'picker' | 'magnifier' | 'brush' | 'shape' | 'select';
type BrushId = 'brush' | 'calligraphy1' | 'calligraphy2' | 'airbrush' | 'oil' | 'crayon' | 'marker' | 'natural' | 'watercolor';

const BRUSHES: { id: BrushId; label: string }[] = [
  { id: 'brush', label: 'Brush' },
  { id: 'calligraphy1', label: 'Calligraphy brush 1' },
  { id: 'calligraphy2', label: 'Calligraphy brush 2' },
  { id: 'airbrush', label: 'Airbrush' },
  { id: 'oil', label: 'Oil brush' },
  { id: 'crayon', label: 'Crayon' },
  { id: 'marker', label: 'Marker' },
  { id: 'natural', label: 'Natural pencil' },
  { id: 'watercolor', label: 'Watercolor brush' },
];

const SIZE_TABLE: Record<'pencil' | 'eraser' | 'brush' | 'shape', number[]> = {
  pencil: [1, 2, 3, 4],
  eraser: [4, 8, 12, 18],
  brush: [3, 6, 10, 16],
  shape: [1, 3, 5, 8],
};
const ZOOMS = [0.125, 0.25, 0.5, 1, 2, 3, 4, 6, 8];
const THEME_COLORS: Record<Theme, [string, string]> = { light: ['#000000', '#ffffff'], dark: ['#ffffff', '#000000'] };

const state = {
  tool: 'pencil' as ToolId,
  prevTool: 'pencil' as ToolId,
  brush: 'brush' as BrushId,
  shape: 'oval' as ShapeId,
  selectMode: 'rect' as 'rect' | 'free',
  sizeIdx: 0,
  color1: THEME_COLORS[getTheme()][0],
  color2: THEME_COLORS[getTheme()][1],
  activeSlot: 1 as 1 | 2,
  outline: 'solid' as 'solid' | 'none',
  fill: 'none' as 'solid' | 'none',
  zoomIdx: 3,
  font: { family: 'Segoe UI, system-ui, sans-serif', size: 18, bold: false, italic: false },
};

function sizeKind(tool = state.tool): keyof typeof SIZE_TABLE {
  return tool === 'pencil' || tool === 'eraser' || tool === 'brush' ? tool : 'shape';
}
const sizeFor = (tool = state.tool) => SIZE_TABLE[sizeKind(tool)][state.sizeIdx];
const zoom = () => ZOOMS[state.zoomIdx];

/* ================================================================ elements */

const workspace = $('#workspace')!;
const wrap = $('#sheet-wrap')!;
const sheet = $('#sheet')!;
const canvas = $<HTMLCanvasElement>('#paint')!;
const overlay = $<HTMLCanvasElement>('#overlay')!;
const content = $('.sheet-content', sheet);
const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
const octx = overlay.getContext('2d')!;
const dpr = Math.min(2, Math.max(1, Math.ceil(window.devicePixelRatio - 0.01)));

/* ================================================================ sizing */

let W = 0; // canvas size in CSS pixels
let H = 0;
let userSize: { w: number; h: number } | null = null; // set once the visitor drags a handle

function resizeCanvas(w: number, h: number) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  if (w === W && h === H) return;
  let old: HTMLCanvasElement | null = null;
  if (W && H) {
    old = document.createElement('canvas');
    old.width = canvas.width;
    old.height = canvas.height;
    old.getContext('2d')!.drawImage(canvas, 0, 0);
  }
  W = w;
  H = h;
  for (const c of [canvas, overlay]) {
    c.width = w * dpr;
    c.height = h * dpr;
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (old) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(old, 0, 0);
    ctx.restore();
  }
}

function layout() {
  const showRulers = $('#app')!.classList.contains('show-rulers');
  const pad = innerWidth < 700 ? 8 : 12;
  const extra = showRulers ? 18 : 0;
  const w = userSize?.w ?? Math.max(240, workspace.clientWidth - pad * 2 - 10 - extra);
  const h = userSize?.h ?? Math.max(160, workspace.clientHeight - pad * 2 - 10 - extra);
  sheet.style.width = `${w}px`;
  let h2 = h;
  // On the home page, grow the sheet so the hello note always fits (with room to doodle below it).
  const note = $('#intro-note');
  if (note && !userSize) h2 = Math.max(h, note.offsetTop + note.offsetHeight + 90);
  if (content) {
    sheet.style.height = '';
    sheet.style.minHeight = `${h}px`;
  } else {
    sheet.style.height = `${h2}px`;
  }
  measure();
}

function measure() {
  const z = zoom();
  const sw = sheet.offsetWidth;
  const sh = sheet.offsetHeight;
  wrap.style.width = `${sw * z}px`;
  wrap.style.height = `${sh * z}px`;
  wrap.style.setProperty('--z', String(z));
  sheet.style.transform = z === 1 ? '' : `scale(${z})`;
  // On the home page the canvas is exactly the sheet (like Paint). On card pages it only ever grows,
  // so a drawing is not cut off when the window gets narrower for a moment.
  const exact = !content && !!userSize;
  resizeCanvas(exact ? sw : Math.max(W, sw), exact ? sh : Math.max(H, sh));
  status.size(sw, sh);
}

new ResizeObserver(() => measure()).observe(sheet);
addEventListener('resize', layout);

/* ================================================================ status bar */

const status = {
  pos(p: Pt | null) {
    $('#sb-pos')!.textContent = p ? `${Math.floor(p.x)}, ${Math.floor(p.y)}px` : '';
  },
  sel(w?: number, h?: number) {
    $('#sb-sel')!.textContent = w && h ? `${Math.round(w)} × ${Math.round(h)}px` : '';
  },
  size(w: number, h: number) {
    $('#sb-size')!.textContent = `${Math.round(w)} × ${Math.round(h)}px`;
  },
  zoom() {
    $('#sb-zoom')!.textContent = `${Math.round(zoom() * 100)}%`;
    $<HTMLInputElement>('#zoom-slider')!.value = String(state.zoomIdx);
  },
};

/* ================================================================ history */

type Snap = { img: ImageData; w: number; h: number; user: { w: number; h: number } | null };
const undoStack: Snap[] = [];
const redoStack: Snap[] = [];

const takeSnap = (): Snap => ({
  img: ctx.getImageData(0, 0, canvas.width, canvas.height),
  w: W,
  h: H,
  user: userSize && { ...userSize },
});

function snapshot() {
  undoStack.push(takeSnap());
  if (undoStack.length > 30) undoStack.shift();
  redoStack.length = 0;
  syncHistoryButtons();
}

function restore(s: Snap) {
  if (s.w !== W || s.h !== H || (s.user?.w ?? 0) !== (userSize?.w ?? 0) || (s.user?.h ?? 0) !== (userSize?.h ?? 0)) {
    userSize = s.user && { ...s.user };
    layout();
    if (!content) resizeCanvas(s.w, s.h);
  }
  ctx.putImageData(s.img, 0, 0);
}

function undo() {
  if (textBox) return discardText();
  if (pending) return cancelPending();
  if (floating) dropFloating();
  const s = undoStack.pop();
  if (!s) return syncHistoryButtons();
  redoStack.push(takeSnap());
  restore(s);
  syncHistoryButtons();
}

function redo() {
  commitAll();
  const s = redoStack.pop();
  if (!s) return;
  undoStack.push(takeSnap());
  restore(s);
  syncHistoryButtons();
}

function syncHistoryButtons() {
  $$<HTMLButtonElement>('[data-action="undo"]').forEach((b) => (b.disabled = undoStack.length === 0 && !floating && !pending && !textBox));
  $$<HTMLButtonElement>('[data-action="redo"]').forEach((b) => (b.disabled = redoStack.length === 0));
}

/* ================================================================ pixel tools */

function plotLine(a: Pt, b: Pt, size: number, paint: (x: number, y: number) => void) {
  let x0 = Math.floor(a.x), y0 = Math.floor(a.y);
  const x1 = Math.floor(b.x), y1 = Math.floor(b.y);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  const off = Math.floor(size / 2);
  for (;;) {
    paint(x0 - off, y0 - off);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function pencilLine(a: Pt, b: Pt, color: string) {
  const s = sizeFor('pencil');
  ctx.fillStyle = color;
  plotLine(a, b, s, (x, y) => ctx.fillRect(x, y, s, s));
}

function eraserLine(a: Pt, b: Pt) {
  const s = sizeFor('eraser');
  plotLine(a, b, s, (x, y) => ctx.clearRect(x, y, s, s));
}

function floodFill(p: Pt, color: string) {
  const w = canvas.width, h = canvas.height;
  const sx = Math.floor(p.x * dpr), sy = Math.floor(p.y * dpr);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const i0 = (sy * w + sx) * 4;
  const [tr, tg, tb, ta] = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]];
  const [fr, fg, fb] = hexToRgb(color);
  if (ta === 255 && tr === fr && tg === fg && tb === fb) return;
  const tol = 64;
  const match = (i: number) => {
    const j = i * 4;
    if (ta < 16) return d[j + 3] < 16 + tol;
    return Math.abs(d[j] - tr) <= tol && Math.abs(d[j + 1] - tg) <= tol && Math.abs(d[j + 2] - tb) <= tol && Math.abs(d[j + 3] - ta) <= tol;
  };
  const mask = new Uint8Array(w * h);
  const stack = [sy * w + sx];
  while (stack.length) {
    let idx = stack.pop()!;
    const y = (idx / w) | 0;
    let x = idx - y * w;
    while (x > 0 && !mask[idx - 1] && match(idx - 1)) { x--; idx--; }
    let up = false, down = false;
    while (x < w && !mask[idx] && match(idx)) {
      mask[idx] = 1;
      if (y > 0) {
        const u = idx - w;
        if (!mask[u] && match(u)) { if (!up) { stack.push(u); up = true; } } else up = false;
      }
      if (y < h - 1) {
        const v = idx + w;
        if (!mask[v] && match(v)) { if (!down) { stack.push(v); down = true; } } else down = false;
      }
      x++;
      idx++;
    }
  }
  // Grow the filled area a little so it tucks under anti-aliased outlines instead of leaving a halo.
  for (let pass = 0; pass < dpr; pass++) {
    const grown = mask.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0, i = y * w; x < w; x++, i++) {
        if (!mask[i]) continue;
        if (x > 0) grown[i - 1] = 1;
        if (x < w - 1) grown[i + 1] = 1;
        if (y > 0) grown[i - w] = 1;
        if (y < h - 1) grown[i + w] = 1;
      }
    }
    mask.set(grown);
  }
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const j = i * 4;
    // Blend so anti-aliased edge pixels keep their stroke colour on top.
    const a = d[j + 3] / 255;
    d[j] = Math.round(d[j] * a + fr * (1 - a));
    d[j + 1] = Math.round(d[j + 1] * a + fg * (1 - a));
    d[j + 2] = Math.round(d[j + 2] * a + fb * (1 - a));
    d[j + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function sheetColor() {
  return getComputedStyle(sheet).backgroundColor;
}

function pickColor(p: Pt, right: boolean) {
  const d = ctx.getImageData(Math.floor(p.x * dpr), Math.floor(p.y * dpr), 1, 1).data;
  let hex: string;
  if (d[3] < 16) {
    const m = sheetColor().match(/\d+/g)!.map(Number);
    hex = rgbToHex(m[0], m[1], m[2]);
  } else hex = rgbToHex(d[0], d[1], d[2]);
  setColor(right ? 2 : 1, hex);
}

/* ================================================================ brushes */

type Stroke = {
  last: Pt;
  pts: Pt[];
  color: string;
  size: number;
  timer?: number;
  bristles?: Pt[];
};

const OVERLAY_ALPHA: Partial<Record<BrushId, number>> = { marker: 0.55, watercolor: 0.4 };

function nibQuad(g: CanvasRenderingContext2D, a: Pt, b: Pt, size: number, dir: 1 | -1) {
  const nx = (Math.SQRT1_2 * size) / 2, ny = (-dir * Math.SQRT1_2 * size) / 2;
  g.beginPath();
  g.moveTo(a.x + nx, a.y + ny);
  g.lineTo(b.x + nx, b.y + ny);
  g.lineTo(b.x - nx, b.y - ny);
  g.lineTo(a.x - nx, a.y - ny);
  g.closePath();
  g.fill();
}

function spray(g: CanvasRenderingContext2D, p: Pt, radius: number) {
  const n = Math.ceil(radius * 1.2);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = radius * Math.sqrt(Math.random());
    g.fillRect(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 1, 1);
  }
}

/** Draws one segment of a brush stroke onto `g`. Used for live drawing and for the menu previews. */
function brushSegment(g: CanvasRenderingContext2D, id: BrushId, s: Stroke, a: Pt, b: Pt) {
  const size = s.size;
  g.save();
  g.fillStyle = s.color;
  g.strokeStyle = s.color;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  switch (id) {
    case 'brush':
      g.lineWidth = size;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      break;
    case 'calligraphy1':
    case 'calligraphy2': {
      const dir = id === 'calligraphy1' ? 1 : -1;
      const steps = Math.max(1, Math.ceil(dist(a, b) / 2));
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps, t1 = (i + 1) / steps;
        nibQuad(g, { x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 }, { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 }, size * 1.6, dir);
      }
      break;
    }
    case 'airbrush':
      spray(g, b, size * 1.6);
      break;
    case 'oil': {
      g.lineWidth = Math.max(1, size * 0.35);
      g.globalAlpha = 0.55;
      for (const o of s.bristles ?? []) {
        g.beginPath();
        g.moveTo(a.x + o.x, a.y + o.y);
        g.lineTo(b.x + o.x, b.y + o.y);
        g.stroke();
      }
      break;
    }
    case 'crayon': {
      const steps = Math.max(1, Math.ceil(dist(a, b)));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        for (let k = 0; k < size; k++) {
          g.globalAlpha = 0.25 + Math.random() * 0.6;
          g.fillRect(x + (Math.random() - 0.5) * size * 1.4, y + (Math.random() - 0.5) * size * 1.4, 1, 1);
        }
      }
      break;
    }
    case 'natural':
      g.lineWidth = Math.max(1, size / 4);
      g.globalAlpha = 0.55;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      g.globalAlpha = 0.25;
      g.beginPath();
      g.moveTo(a.x + 0.8, a.y + 0.6);
      g.lineTo(b.x + 0.8 + (Math.random() - 0.5), b.y + 0.6 + (Math.random() - 0.5));
      g.stroke();
      break;
    case 'marker':
    case 'watercolor':
      // drawn as a whole path, see drawPathStroke()
      break;
  }
  g.restore();
}

/** Marker and watercolor are drawn as one path so they do not darken where the stroke overlaps itself. */
function drawPathStroke(g: CanvasRenderingContext2D, id: BrushId, s: Stroke) {
  g.save();
  g.strokeStyle = s.color;
  g.lineWidth = id === 'marker' ? s.size * 1.8 : s.size * 2.2;
  g.lineCap = id === 'marker' ? 'square' : 'round';
  g.lineJoin = id === 'marker' ? 'bevel' : 'round';
  g.beginPath();
  s.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  if (s.pts.length === 1) g.lineTo(s.pts[0].x + 0.1, s.pts[0].y);
  g.stroke();
  g.restore();
}

function newStroke(p: Pt, color: string): Stroke {
  const size = sizeFor('brush');
  const bristles: Pt[] = [];
  for (let i = 0; i < Math.max(4, size); i++) bristles.push({ x: (Math.random() - 0.5) * size, y: (Math.random() - 0.5) * size });
  return { last: p, pts: [p], color, size, bristles };
}

/* ================================================================ shapes */

function drawShape(g: CanvasRenderingContext2D, id: ShapeId, a: Pt, b: Pt, stroke: string, fill: string, constrain: boolean) {
  const lw = sizeFor('shape');
  g.save();
  g.lineWidth = lw;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = stroke;
  g.fillStyle = fill;
  if (id === 'line') {
    let bx = b.x, by = b.y;
    if (constrain) {
      const ang = Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) * (Math.PI / 4);
      const r = dist(a, b);
      bx = a.x + Math.cos(ang) * r;
      by = a.y + Math.sin(ang) * r;
    }
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(bx, by);
    g.stroke();
    g.restore();
    return;
  }
  let w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
  if (constrain) w = h = Math.max(w, h);
  const x = b.x < a.x ? a.x - w : a.x, y = b.y < a.y ? a.y - h : a.y;
  const path = shapePath(id, x, y, w, h);
  if (state.fill === 'solid') g.fill(path);
  if (state.outline === 'solid' || state.fill === 'none') g.stroke(path);
  g.restore();
}

function strokePoints(g: CanvasRenderingContext2D, pts: Pt[], color: string, fill: string, close: boolean) {
  g.save();
  g.lineWidth = sizeFor('shape');
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = color;
  g.fillStyle = fill;
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  if (close) {
    g.closePath();
    if (state.fill === 'solid') g.fill();
  }
  if (!close || state.outline === 'solid' || state.fill === 'none') g.stroke();
  g.restore();
}

function curvePath(g: CanvasRenderingContext2D, pts: Pt[], color: string) {
  const [a, b, c1 = a, c2 = c1] = pts;
  g.save();
  g.lineWidth = sizeFor('shape');
  g.lineCap = 'round';
  g.strokeStyle = color;
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, b.x, b.y);
  g.stroke();
  g.restore();
}

/** A curve or polygon that takes several clicks to finish. */
type Pending =
  | { kind: 'curve'; pts: Pt[]; color: string; fill: string }
  | { kind: 'poly'; pts: Pt[]; color: string; fill: string };
let pending: Pending | null = null;

function drawPendingPreview() {
  clearOverlay();
  if (!pending) return;
  if (pending.kind === 'curve') curvePath(octx, pending.pts, pending.color);
  else strokePoints(octx, pending.pts, pending.color, pending.fill, false);
}

function commitPending() {
  if (!pending) return;
  const p = pending;
  pending = null;
  clearOverlay();
  snapshot();
  if (p.kind === 'curve') curvePath(ctx, p.pts, p.color);
  else strokePoints(ctx, p.pts, p.color, p.fill, p.pts.length > 2);
}

function cancelPending() {
  pending = null;
  clearOverlay();
  syncHistoryButtons();
}

/* ================================================================ selection */

type Floating = { el: HTMLCanvasElement; x: number; y: number; w: number; h: number };
let floating: Floating | null = null;
let clipboard: { canvas: HTMLCanvasElement; w: number; h: number } | null = null;

function cloneCanvas(src: HTMLCanvasElement) {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  c.getContext('2d')!.drawImage(src, 0, 0);
  return c;
}

function makeFloating(fc: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
  fc.className = 'floating';
  sheet.appendChild(fc);
  floating = { el: fc, x, y, w, h };
  placeFloating();
  fc.addEventListener('pointerdown', (e) => {
    if (!floating || floating.el !== fc) return;
    e.preventDefault();
    e.stopPropagation();
    fc.setPointerCapture(e.pointerId);
    const z = sheet.getBoundingClientRect().width / sheet.offsetWidth || 1;
    const sx = e.clientX, sy = e.clientY, ox = floating.x, oy = floating.y;
    const move = (ev: PointerEvent) => {
      if (!floating) return;
      floating.x = Math.round(ox + (ev.clientX - sx) / z);
      floating.y = Math.round(oy + (ev.clientY - sy) / z);
      placeFloating();
    };
    const up = () => {
      fc.removeEventListener('pointermove', move);
      fc.removeEventListener('pointerup', up);
    };
    fc.addEventListener('pointermove', move);
    fc.addEventListener('pointerup', up);
  });
  status.sel(w, h);
  syncHistoryButtons();
}

function placeFloating() {
  if (!floating) return;
  const s = floating.el.style;
  s.left = `${floating.x}px`;
  s.top = `${floating.y}px`;
  s.width = `${floating.w}px`;
  s.height = `${floating.h}px`;
}

function replaceFloatingCanvas(next: HTMLCanvasElement, w: number, h: number) {
  if (!floating) return;
  const { x, y } = floating;
  floating.el.remove();
  floating = null;
  makeFloating(next, x, y, w, h);
}

function liftSelection(x: number, y: number, w: number, h: number, path?: Path2D) {
  x = Math.max(0, Math.floor(x));
  y = Math.max(0, Math.floor(y));
  w = Math.min(W - x, Math.ceil(w));
  h = Math.min(H - y, Math.ceil(h));
  if (w < 2 || h < 2) return;
  snapshot();
  const fc = document.createElement('canvas');
  fc.width = w * dpr;
  fc.height = h * dpr;
  const g = fc.getContext('2d')!;
  if (path) {
    g.setTransform(dpr, 0, 0, dpr, -x * dpr, -y * dpr);
    g.clip(path);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  g.drawImage(canvas, -x * dpr, -y * dpr);
  ctx.save();
  if (path) ctx.clip(path);
  ctx.clearRect(x, y, w, h);
  ctx.restore();
  makeFloating(fc, x, y, w, h);
}

function commitFloating() {
  if (!floating) return;
  const f = floating;
  floating = null;
  ctx.drawImage(f.el, f.x, f.y, f.w, f.h);
  f.el.remove();
  status.sel();
  syncHistoryButtons();
}

function dropFloating() {
  if (!floating) return;
  floating.el.remove();
  floating = null;
  status.sel();
  syncHistoryButtons();
}

function selectAll() {
  commitAll();
  setTool('select');
  liftSelection(0, 0, W, H);
}

function visibleOrigin(): Pt {
  const r = sheet.getBoundingClientRect(), wr = workspace.getBoundingClientRect();
  const z = zoom();
  return { x: Math.max(0, Math.round((wr.left - r.left) / z) + 8), y: Math.max(0, Math.round((wr.top - r.top) / z) + 8) };
}

function pasteImage(src: CanvasImageSource, cssW: number, cssH: number) {
  commitAll();
  // Big images are scaled down to fit the canvas.
  const k = Math.min(1, (W - 16) / cssW, (H - 16) / cssH);
  const w = Math.max(1, Math.round(cssW * k)), h = Math.max(1, Math.round(cssH * k));
  const fc = document.createElement('canvas');
  fc.width = w * dpr;
  fc.height = h * dpr;
  fc.getContext('2d')!.drawImage(src, 0, 0, fc.width, fc.height);
  snapshot();
  setTool('select');
  const o = visibleOrigin();
  makeFloating(fc, Math.min(o.x, Math.max(0, W - w)), Math.min(o.y, Math.max(0, H - h)), w, h);
}

function copySelection(): boolean {
  if (!floating) return false;
  clipboard = { canvas: cloneCanvas(floating.el), w: floating.w, h: floating.h };
  floating.el.toBlob((blob) => {
    if (!blob || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return;
    navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).catch(() => {});
  });
  return true;
}

async function pasteFromButton() {
  try {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (!type) continue;
      const bmp = await createImageBitmap(await item.getType(type));
      // Our own copies come back at device size; anything else is taken at its natural size.
      const own = clipboard && bmp.width === clipboard.canvas.width && bmp.height === clipboard.canvas.height;
      pasteImage(bmp, own ? clipboard!.w : bmp.width, own ? clipboard!.h : bmp.height);
      return;
    }
  } catch {
    /* clipboard not readable: fall back to the internal one */
  }
  if (clipboard) pasteImage(clipboard.canvas, clipboard.w, clipboard.h);
  else showMessage('Paint', '<p>There is nothing to paste yet. Select part of the drawing and copy it first, or copy an image from somewhere else.</p>');
}

document.addEventListener('paste', async (e) => {
  if (isEditable(e.target)) return;
  const file = Array.from(e.clipboardData?.items ?? []).find((i) => i.type.startsWith('image/'))?.getAsFile();
  e.preventDefault();
  if (file) {
    const bmp = await createImageBitmap(file);
    const own = clipboard && bmp.width === clipboard.canvas.width && bmp.height === clipboard.canvas.height;
    pasteImage(bmp, own ? clipboard!.w : bmp.width, own ? clipboard!.h : bmp.height);
  } else if (clipboard) pasteImage(clipboard.canvas, clipboard.w, clipboard.h);
});

/* ================================================================ image operations */

type RotateOp = 'r90' | 'l90' | 'r180' | 'fv' | 'fh';

function transformed(src: HTMLCanvasElement, op: RotateOp) {
  const turn = op === 'r90' || op === 'l90';
  const out = document.createElement('canvas');
  out.width = turn ? src.height : src.width;
  out.height = turn ? src.width : src.height;
  const g = out.getContext('2d')!;
  if (op === 'r90') { g.translate(out.width, 0); g.rotate(Math.PI / 2); }
  if (op === 'l90') { g.translate(0, out.height); g.rotate(-Math.PI / 2); }
  if (op === 'r180') { g.translate(out.width, out.height); g.rotate(Math.PI); }
  if (op === 'fv') { g.translate(0, out.height); g.scale(1, -1); }
  if (op === 'fh') { g.translate(out.width, 0); g.scale(-1, 1); }
  g.drawImage(src, 0, 0);
  return out;
}

/** Replace the whole picture with `img` (device pixels), resizing the sheet on the home page. */
function setPicture(img: HTMLCanvasElement, cssW: number, cssH: number) {
  if (!content) {
    userSize = { w: Math.round(cssW), h: Math.round(cssH) };
    layout();
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, Math.round(cssW * dpr), Math.round(cssH * dpr));
  ctx.restore();
}

function rotate(op: RotateOp) {
  commitText();
  commitPending();
  const turn = op === 'r90' || op === 'l90';
  if (floating) {
    const f = floating;
    replaceFloatingCanvas(transformed(f.el, op), turn ? f.h : f.w, turn ? f.w : f.h);
    return;
  }
  snapshot();
  const out = transformed(cloneCanvas(canvas), op);
  setPicture(out, out.width / dpr, out.height / dpr);
}

function crop() {
  if (!floating) {
    showMessage('Paint', '<p>Select part of the picture first (Select tool), then press Crop.</p>');
    return;
  }
  const f = floating;
  floating = null;
  f.el.remove();
  status.sel();
  setPicture(f.el, f.w, f.h);
}

const resizeDialog = $<HTMLDialogElement>('#resize-dialog')!;
const resizeForm = $<HTMLFormElement>('form', resizeDialog)!;

function openResize() {
  commitText();
  commitPending();
  const f = resizeForm.elements as unknown as Record<string, HTMLInputElement> & { unit: RadioNodeList };
  f.unit.value = 'percent';
  f.h.value = '100';
  f.v.value = '100';
  $('#resize-target')!.textContent = floating ? 'the selection' : 'the picture';
  resizeDialog.showModal();
}

function resizeFields() {
  const f = resizeForm.elements as unknown as Record<string, HTMLInputElement> & { unit: RadioNodeList };
  return f;
}

resizeForm.addEventListener('input', (e) => {
  const f = resizeFields();
  const t = e.target as HTMLInputElement;
  const baseW = floating ? floating.w : W, baseH = floating ? floating.h : H;
  if (t.name === 'unit') {
    const px = f.unit.value === 'pixels';
    f.h.value = String(px ? baseW : 100);
    f.v.value = String(px ? baseH : 100);
    return;
  }
  if (!f.keep.checked || !(t.name === 'h' || t.name === 'v')) return;
  const val = Number(t.value) || 0;
  if (f.unit.value === 'percent') (t.name === 'h' ? f.v : f.h).value = String(val);
  else if (t.name === 'h') f.v.value = String(Math.round((val * baseH) / baseW));
  else f.h.value = String(Math.round((val * baseW) / baseH));
});

resizeDialog.addEventListener('close', () => {
  if (resizeDialog.returnValue !== 'ok') return;
  const f = resizeFields();
  const baseW = floating ? floating.w : W, baseH = floating ? floating.h : H;
  const pct = f.unit.value === 'percent';
  const nw = clamp(Math.round(pct ? (baseW * Number(f.h.value)) / 100 : Number(f.h.value)), 1, 4000);
  const nh = clamp(Math.round(pct ? (baseH * Number(f.v.value)) / 100 : Number(f.v.value)), 1, 4000);
  if (!nw || !nh) return;
  if (floating) {
    const out = document.createElement('canvas');
    out.width = nw * dpr;
    out.height = nh * dpr;
    out.getContext('2d')!.drawImage(floating.el, 0, 0, out.width, out.height);
    replaceFloatingCanvas(out, nw, nh);
    return;
  }
  snapshot();
  const copy = cloneCanvas(canvas);
  const out = document.createElement('canvas');
  out.width = nw * dpr;
  out.height = nh * dpr;
  out.getContext('2d')!.drawImage(copy, 0, 0, W * dpr, H * dpr, 0, 0, out.width, out.height);
  setPicture(out, nw, nh);
});

/* ================================================================ text tool */

type TextBox = { box: HTMLDivElement; ta: HTMLTextAreaElement; x: number; y: number; color: string };
let textBox: TextBox | null = null;

const fontCss = () =>
  `${state.font.italic ? 'italic ' : ''}${state.font.bold ? '700 ' : '400 '}${state.font.size}px ${state.font.family}`;

const FONTS = [
  ['Segoe UI, system-ui, sans-serif', 'Sans'],
  ['Georgia, "Times New Roman", serif', 'Serif'],
  ['"Comic Sans MS", "Comic Neue", "Chalkboard SE", cursive', 'Comic'],
  ['ui-monospace, Consolas, "DejaVu Sans Mono", monospace', 'Mono'],
];

function createTextBox(p: Pt, color: string) {
  const box = document.createElement('div');
  box.className = 'textbox';
  box.style.left = `${p.x}px`;
  box.style.top = `${p.y}px`;
  box.innerHTML = `
    <div class="text-tools" role="toolbar" aria-label="Text options">
      <select aria-label="Font">${FONTS.map(([v, l]) => `<option value='${v}'>${l}</option>`).join('')}</select>
      <select aria-label="Font size">${[10, 12, 14, 18, 24, 32, 48, 72].map((s) => `<option>${s}</option>`).join('')}</select>
      <button type="button" data-k="bold" aria-label="Bold"><b>B</b></button>
      <button type="button" data-k="italic" aria-label="Italic"><i>I</i></button>
    </div>
    <textarea spellcheck="false" aria-label="Text"></textarea>`;
  const ta = box.querySelector('textarea')!;
  const [family, size] = Array.from(box.querySelectorAll('select'));
  family.value = state.font.family;
  size.value = String(state.font.size);
  const apply = () => {
    ta.style.font = fontCss();
    ta.style.lineHeight = '1.25';
    ta.style.color = color;
    box.querySelectorAll<HTMLButtonElement>('[data-k]').forEach((b) => b.setAttribute('aria-pressed', String(state.font[b.dataset.k as 'bold' | 'italic'])));
    autoGrow();
  };
  const autoGrow = () => {
    ta.style.height = 'auto';
    ta.style.height = `${ta.scrollHeight + 2}px`;
  };
  family.addEventListener('change', () => { state.font.family = family.value; apply(); ta.focus(); });
  size.addEventListener('change', () => { state.font.size = Number(size.value); apply(); ta.focus(); });
  box.querySelectorAll<HTMLButtonElement>('[data-k]').forEach((b) =>
    b.addEventListener('click', () => {
      const k = b.dataset.k as 'bold' | 'italic';
      state.font[k] = !state.font[k];
      apply();
      ta.focus();
    }),
  );
  ta.addEventListener('input', autoGrow);
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); commitText(); }
  });
  box.addEventListener('pointerdown', (e) => e.stopPropagation());
  sheet.appendChild(box);
  textBox = { box, ta, x: p.x, y: p.y, color };
  apply();
  ta.focus({ preventScroll: true });
  requestAnimationFrame(() => ta.focus({ preventScroll: true }));
  syncHistoryButtons();
}

function commitText() {
  if (!textBox) return;
  const { box, ta, color } = textBox;
  textBox = null;
  const text = ta.value;
  if (text.trim()) {
    snapshot();
    const cs = getComputedStyle(ta);
    const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
    const maxW = ta.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const x = box.offsetLeft + ta.offsetLeft + pad;
    const y = box.offsetTop + ta.offsetTop + parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth);
    const lh = parseFloat(cs.lineHeight) || state.font.size * 1.25;
    ctx.save();
    ctx.font = fontCss();
    ctx.fillStyle = color;
    ctx.textBaseline = 'top';
    const lines: string[] = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (const word of para.split(/(\s+)/)) {
        const next = line + word;
        if (line && ctx.measureText(next).width > maxW) {
          lines.push(line);
          line = word.trimStart();
        } else line = next;
      }
      lines.push(line);
    }
    const offset = (lh - state.font.size) / 2;
    lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh + offset));
    ctx.restore();
  }
  box.remove();
  syncHistoryButtons();
}

function discardText() {
  textBox?.box.remove();
  textBox = null;
  syncHistoryButtons();
}

/* ================================================================ pointer input */

type Drag =
  | { kind: 'pencil' | 'eraser'; last: Pt; color: string }
  | { kind: 'brush'; stroke: Stroke }
  | { kind: 'shape'; start: Pt; end: Pt; color: string; fill: string }
  | { kind: 'curve-ctrl' }
  | { kind: 'poly' }
  | { kind: 'select'; start: Pt; end: Pt }
  | { kind: 'free'; pts: Pt[] };

let drag: Drag | null = null;
let dragPointer = -1;
const touches = new Map<number, Pt>();
let panning = false;

function pos(e: { clientX: number; clientY: number }): Pt {
  const r = overlay.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}

function clearOverlay() {
  octx.clearRect(0, 0, W, H);
}

function dashedRect(a: Pt, b: Pt) {
  clearOverlay();
  octx.save();
  octx.lineWidth = 1;
  octx.setLineDash([4, 3]);
  octx.strokeStyle = '#3f78c6';
  octx.strokeRect(Math.min(a.x, b.x) + 0.5, Math.min(a.y, b.y) + 0.5, Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  octx.restore();
}

function commitAll() {
  commitText();
  commitPending();
  commitFloating();
}

overlay.addEventListener('contextmenu', (e) => e.preventDefault());

overlay.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size >= 2) {
      // A second finger means "scroll", not "draw": undo the stroke the first finger started.
      if (drag) {
        const s = undoStack.pop();
        if (s) restore(s);
        drag = null;
        clearOverlay();
        overlay.style.opacity = '';
        syncHistoryButtons();
      }
      panning = true;
      return;
    }
  }
  if (drag) return;
  e.preventDefault();
  closeMenus();
  overlay.setPointerCapture(e.pointerId);
  dragPointer = e.pointerId;
  const p = pos(e);
  const right = e.button === 2;
  const color = right ? state.color2 : state.color1;
  const other = right ? state.color1 : state.color2;

  if (textBox) {
    commitText();
    dragPointer = -1;
    return;
  }
  if (state.tool !== 'select') commitFloating();

  switch (state.tool) {
    case 'pencil':
      snapshot();
      pencilLine(p, p, color);
      drag = { kind: 'pencil', last: p, color };
      break;
    case 'eraser':
      snapshot();
      eraserLine(p, p);
      drag = { kind: 'eraser', last: p, color };
      break;
    case 'brush': {
      snapshot();
      const stroke = newStroke(p, color);
      const alpha = OVERLAY_ALPHA[state.brush];
      if (alpha) {
        overlay.style.opacity = String(alpha);
        drawPathStroke(octx, state.brush, stroke);
      } else brushSegment(ctx, state.brush, stroke, p, p);
      if (state.brush === 'airbrush') {
        stroke.timer = window.setInterval(() => brushSegment(ctx, 'airbrush', stroke, stroke.last, stroke.last), 30);
      }
      drag = { kind: 'brush', stroke };
      break;
    }
    case 'fill':
      snapshot();
      floodFill(p, color);
      break;
    case 'picker':
      pickColor(p, right);
      setTool(state.prevTool);
      break;
    case 'magnifier':
      zoomAt(state.zoomIdx + (right ? -1 : 1), e);
      break;
    case 'text':
      createTextBox(p, color);
      break;
    case 'shape':
      if (state.shape === 'curve' && pending?.kind === 'curve') {
        pending.pts.push(p);
        drawPendingPreview();
        drag = { kind: 'curve-ctrl' };
      } else if (state.shape === 'polygon' && pending?.kind === 'poly') {
        pending.pts.push(p);
        drawPendingPreview();
        drag = { kind: 'poly' };
      } else {
        commitPending();
        drag = { kind: 'shape', start: p, end: p, color, fill: other };
      }
      break;
    case 'select':
      commitFloating();
      if (state.selectMode === 'free') drag = { kind: 'free', pts: [p] };
      else drag = { kind: 'select', start: p, end: p };
      break;
  }
});

overlay.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
    const prev = touches.get(e.pointerId)!;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (panning) {
      workspace.scrollBy((prev.x - e.clientX) / touches.size, (prev.y - e.clientY) / touches.size);
      return;
    }
  }
  const p = pos(e);
  status.pos(p.x >= 0 && p.y >= 0 && p.x <= W && p.y <= H ? p : null);
  if (!drag || e.pointerId !== dragPointer) return;
  const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
  const points = events.length ? events.map(pos) : [p];
  switch (drag.kind) {
    case 'pencil':
      for (const q of points) { pencilLine(drag.last, q, drag.color); drag.last = q; }
      break;
    case 'eraser':
      for (const q of points) { eraserLine(drag.last, q); drag.last = q; }
      break;
    case 'brush': {
      const s = drag.stroke;
      for (const q of points) {
        s.pts.push(q);
        if (!OVERLAY_ALPHA[state.brush] && state.brush !== 'airbrush') brushSegment(ctx, state.brush, s, s.last, q);
        s.last = q;
      }
      if (OVERLAY_ALPHA[state.brush]) {
        clearOverlay();
        drawPathStroke(octx, state.brush, s);
      }
      break;
    }
    case 'shape':
      drag.end = p;
      clearOverlay();
      if (state.shape === 'curve' || state.shape === 'polygon') {
        let end = p;
        if (e.shiftKey) {
          const ang = Math.round(Math.atan2(p.y - drag.start.y, p.x - drag.start.x) / (Math.PI / 4)) * (Math.PI / 4);
          const r = dist(drag.start, p);
          end = { x: drag.start.x + Math.cos(ang) * r, y: drag.start.y + Math.sin(ang) * r };
          drag.end = end;
        }
        drawShape(octx, 'line', drag.start, end, drag.color, drag.fill, false);
      } else drawShape(octx, state.shape, drag.start, p, drag.color, drag.fill, e.shiftKey);
      status.sel(Math.abs(p.x - drag.start.x), Math.abs(p.y - drag.start.y));
      break;
    case 'curve-ctrl':
      if (pending) {
        pending.pts[pending.pts.length - 1] = p;
        drawPendingPreview();
      }
      break;
    case 'poly':
      if (pending) {
        pending.pts[pending.pts.length - 1] = p;
        drawPendingPreview();
      }
      break;
    case 'select':
      drag.end = { x: clamp(p.x, 0, W), y: clamp(p.y, 0, H) };
      dashedRect(drag.start, drag.end);
      status.sel(Math.abs(drag.end.x - drag.start.x), Math.abs(drag.end.y - drag.start.y));
      break;
    case 'free':
      drag.pts.push({ x: clamp(p.x, 0, W), y: clamp(p.y, 0, H) });
      clearOverlay();
      octx.save();
      octx.setLineDash([4, 3]);
      octx.strokeStyle = '#3f78c6';
      octx.beginPath();
      drag.pts.forEach((q, i) => (i ? octx.lineTo(q.x, q.y) : octx.moveTo(q.x, q.y)));
      octx.stroke();
      octx.restore();
      break;
  }
});

function endPointer(e: PointerEvent) {
  if (e.pointerType === 'touch') {
    touches.delete(e.pointerId);
    if (panning) {
      if (touches.size === 0) panning = false;
      return;
    }
  }
  if (!drag || e.pointerId !== dragPointer) return;
  const d = drag;
  drag = null;
  dragPointer = -1;
  const p = pos(e);
  switch (d.kind) {
    case 'brush': {
      const s = d.stroke;
      if (s.timer) clearInterval(s.timer);
      if (OVERLAY_ALPHA[state.brush]) {
        ctx.save();
        ctx.globalAlpha = OVERLAY_ALPHA[state.brush]!;
        if (state.brush === 'watercolor') ctx.filter = 'blur(1px)';
        ctx.drawImage(overlay, 0, 0, W, H);
        ctx.restore();
        clearOverlay();
        overlay.style.opacity = '';
      }
      break;
    }
    case 'shape': {
      clearOverlay();
      status.sel();
      if (state.shape === 'curve' || state.shape === 'polygon') {
        if (dist(d.start, d.end) < 2) return;
        pending = { kind: state.shape === 'curve' ? 'curve' : 'poly', pts: [d.start, d.end], color: d.color, fill: d.fill };
        drawPendingPreview();
        syncHistoryButtons();
        return;
      }
      if (dist(d.start, d.end) < 2) return;
      snapshot();
      drawShape(ctx, state.shape, d.start, d.end, d.color, d.fill, e.shiftKey);
      break;
    }
    case 'curve-ctrl':
      if (pending && pending.kind === 'curve' && pending.pts.length >= 4) commitPending();
      break;
    case 'poly':
      if (pending && pending.kind === 'poly' && pending.pts.length > 3 && dist(p, pending.pts[0]) < 8) {
        pending.pts.pop();
        commitPending();
      }
      break;
    case 'select': {
      clearOverlay();
      const x = Math.min(d.start.x, d.end.x), y = Math.min(d.start.y, d.end.y);
      liftSelection(x, y, Math.abs(d.end.x - d.start.x), Math.abs(d.end.y - d.start.y));
      if (!floating) status.sel();
      break;
    }
    case 'free': {
      clearOverlay();
      if (d.pts.length < 3) return;
      const path = new Path2D();
      d.pts.forEach((q, i) => (i ? path.lineTo(q.x, q.y) : path.moveTo(q.x, q.y)));
      path.closePath();
      const xs = d.pts.map((q) => q.x), ys = d.pts.map((q) => q.y);
      const x = Math.min(...xs), y = Math.min(...ys);
      liftSelection(x, y, Math.max(...xs) - x + 1, Math.max(...ys) - y + 1, path);
      break;
    }
  }
}

overlay.addEventListener('pointerup', endPointer);
overlay.addEventListener('pointercancel', endPointer);
overlay.addEventListener('pointerleave', () => status.pos(null));
overlay.addEventListener('dblclick', () => {
  if (pending?.kind === 'poly') {
    // the double click added two extra points at the same spot
    pending.pts.splice(-2, 2);
    commitPending();
  }
});

/* ================================================================ zoom */

function setZoom(idx: number) {
  state.zoomIdx = clamp(idx, 0, ZOOMS.length - 1);
  measure();
  status.zoom();
}

function zoomAt(idx: number, e: { clientX: number; clientY: number }) {
  const p = pos(e);
  setZoom(idx);
  const z = zoom();
  const wr = workspace.getBoundingClientRect();
  const sr = sheet.getBoundingClientRect();
  workspace.scrollLeft += sr.left + p.x * z - e.clientX;
  workspace.scrollTop += sr.top + p.y * z - e.clientY;
  void wr;
}

$<HTMLInputElement>('#zoom-slider')!.addEventListener('input', (e) => setZoom(Number((e.target as HTMLInputElement).value)));

/* ================================================================ canvas resize handles */

for (const handle of $$('.handle')) {
  handle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    commitAll();
    handle.setPointerCapture(e.pointerId);
    const dir = handle.dataset.dir!;
    const sx = e.clientX, sy = e.clientY;
    const w0 = sheet.offsetWidth, h0 = content ? parseFloat(sheet.style.minHeight) || sheet.offsetHeight : sheet.offsetHeight;
    const z = zoom();
    let snapped = false;
    const move = (ev: PointerEvent) => {
      if (!snapped) { snapshot(); snapped = true; }
      userSize = {
        w: dir.includes('e') ? Math.max(content ? 260 : 1, Math.round(w0 + (ev.clientX - sx) / z)) : w0,
        h: dir.includes('s') ? Math.max(1, Math.round(h0 + (ev.clientY - sy) / z)) : h0,
      };
      layout();
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
  });
}

/* ================================================================ ribbon controls */

const shapeGallery = $('#shape-gallery')!;
const brushMenu = $('#menu-brushes')!;

function themeInk() {
  return getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#000';
}

function previewCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w * dpr;
  c.height = h * dpr;
  c.style.width = `${w}px`;
  c.style.height = `${h}px`;
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  return { c, g };
}

function buildGallery() {
  shapeGallery.replaceChildren();
  const ink = themeInk();
  for (const s of SHAPES) {
    const b = document.createElement('button');
    b.className = 'shape-btn';
    b.dataset.shape = s.id;
    b.title = s.label;
    b.setAttribute('aria-label', s.label);
    const { c, g } = previewCanvas(16, 16);
    g.strokeStyle = ink;
    g.lineWidth = 1;
    g.lineJoin = 'round';
    if (s.id === 'line') { g.beginPath(); g.moveTo(2, 14); g.lineTo(14, 2); g.stroke(); }
    else if (s.id === 'curve') { g.beginPath(); g.moveTo(2, 13); g.bezierCurveTo(4, -2, 10, 18, 14, 3); g.stroke(); }
    else if (s.id === 'polygon') { g.beginPath(); g.moveTo(2, 7); g.lineTo(8, 2); g.lineTo(14, 6); g.lineTo(11, 14); g.lineTo(4, 13); g.closePath(); g.stroke(); }
    else g.stroke(shapePath(s.id, 1.5, 1.5, 13, 13));
    b.appendChild(c);
    shapeGallery.appendChild(b);
  }
}

function buildBrushMenu() {
  brushMenu.replaceChildren();
  const ink = themeInk();
  for (const br of BRUSHES) {
    const b = document.createElement('button');
    b.setAttribute('role', 'menuitemradio');
    b.dataset.brush = br.id;
    b.title = br.label;
    const { c, g } = previewCanvas(56, 40);
    const s: Stroke = { last: { x: 8, y: 26 }, pts: [], color: ink, size: 6, bristles: [] };
    for (let i = 0; i < 6; i++) s.bristles!.push({ x: (Math.random() - 0.5) * 6, y: (Math.random() - 0.5) * 6 });
    let prev = { x: 8, y: 28 };
    for (let t = 0; t <= 1.0001; t += 0.04) {
      const q = { x: 8 + t * 40, y: 20 + Math.sin(t * Math.PI * 2) * 9 };
      s.pts.push(q);
      brushSegment(g, br.id, s, prev, q);
      prev = q;
    }
    if (OVERLAY_ALPHA[br.id]) {
      g.globalAlpha = OVERLAY_ALPHA[br.id]!;
      drawPathStroke(g, br.id, s);
    }
    b.appendChild(c);
    const label = document.createElement('span');
    label.textContent = br.label;
    b.appendChild(label);
    brushMenu.appendChild(b);
  }
}

function syncUI() {
  $$('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === state.tool)));
  $$('[data-shape]').forEach((b) => b.setAttribute('aria-pressed', String(state.tool === 'shape' && b.dataset.shape === state.shape)));
  $$('[data-brush]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.brush === state.brush)));
  $$('[data-select-mode]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.selectMode === state.selectMode)));
  $$('[data-outline]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.outline === state.outline)));
  $$('[data-fill]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.fill === state.fill)));
  $$('[data-color-slot]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.colorSlot) === state.activeSlot)));
  $('#chip1')!.style.background = state.color1;
  $('#chip2')!.style.background = state.color2;
  const kind = sizeKind();
  $$('[data-size]').forEach((b) => {
    const i = Number(b.dataset.size);
    b.setAttribute('aria-checked', String(i === state.sizeIdx));
    const line = b.querySelector<HTMLElement>('.size-line')!;
    line.style.height = `${Math.min(14, SIZE_TABLE[kind][i])}px`;
  });
  sheet.dataset.tool = state.tool === 'select' && state.selectMode === 'free' ? 'select' : state.tool;
}

function setTool(t: ToolId) {
  if (t !== state.tool) {
    commitText();
    commitPending();
    if (t !== 'select') commitFloating();
    if (state.tool !== 'picker' && state.tool !== 'magnifier') state.prevTool = state.tool;
    state.tool = t;
  }
  syncUI();
}

function setColor(slot: 1 | 2, hex: string) {
  if (slot === 1) state.color1 = hex;
  else state.color2 = hex;
  syncUI();
}

const editColor = $<HTMLInputElement>('#edit-color')!;
editColor.addEventListener('change', () => {
  const hex = editColor.value;
  setColor(state.activeSlot, hex);
  const empty = $<HTMLButtonElement>('.swatch.empty');
  const target = empty ?? $$<HTMLButtonElement>('.palette .swatch').slice(20)[0];
  if (target && !$$<HTMLButtonElement>('.palette .swatch').some((s) => s.dataset.color === hex)) {
    target.classList.remove('empty');
    target.disabled = false;
    target.dataset.color = hex;
    target.style.setProperty('--c', hex);
    target.title = hex;
    target.setAttribute('aria-label', `Color ${hex}`);
  }
});

$('#palette')!.addEventListener('contextmenu', (e) => {
  const sw = (e.target as Element).closest<HTMLElement>('.swatch[data-color]');
  if (!sw) return;
  e.preventDefault();
  setColor(2, sw.dataset.color!);
});

document.addEventListener('click', (e) => {
  const t = e.target as Element;
  const el = t.closest<HTMLElement>('[data-tool],[data-shape],[data-brush],[data-select-mode],[data-outline],[data-fill],[data-size],[data-rotate],[data-color-slot],.swatch[data-color],[data-action]');
  if (!el) return;
  const ds = el.dataset;
  if (ds.tool) setTool(ds.tool as ToolId);
  else if (ds.shape) { commitPending(); state.shape = ds.shape as ShapeId; setTool('shape'); syncUI(); }
  else if (ds.brush) { state.brush = ds.brush as BrushId; setTool('brush'); syncUI(); }
  else if (ds.selectMode) { state.selectMode = ds.selectMode as 'rect' | 'free'; setTool('select'); syncUI(); }
  else if (ds.outline) { state.outline = ds.outline as 'solid' | 'none'; syncUI(); }
  else if (ds.fill) { state.fill = ds.fill as 'solid' | 'none'; syncUI(); }
  else if (ds.size) { state.sizeIdx = Number(ds.size); syncUI(); }
  else if (ds.rotate) rotate(ds.rotate as RotateOp);
  else if (ds.colorSlot) { state.activeSlot = Number(ds.colorSlot) as 1 | 2; syncUI(); }
  else if (ds.color) setColor(state.activeSlot, ds.color);
  else if (ds.action) runAction(ds.action);
});

function runAction(action: string) {
  switch (action) {
    case 'undo': undo(); break;
    case 'redo': redo(); break;
    case 'paste': pasteFromButton(); break;
    case 'copy':
      if (!copySelection()) showMessage('Paint', '<p>Select part of the drawing first, then copy it.</p>');
      break;
    case 'cut':
      if (copySelection()) dropFloating();
      else showMessage('Paint', '<p>Select part of the drawing first, then cut it.</p>');
      break;
    case 'crop': crop(); break;
    case 'resize': openResize(); break;
    case 'select-all': selectAll(); break;
    case 'delete-selection': dropFloating(); break;
    case 'zoom-in': setZoom(state.zoomIdx + 1); break;
    case 'zoom-out': setZoom(state.zoomIdx - 1); break;
    case 'zoom-100': setZoom(3); break;
    case 'new':
      commitAll();
      snapshot();
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
      break;
    case 'open': $<HTMLInputElement>('#open-file')!.click(); break;
  }
}

$<HTMLInputElement>('#open-file')!.addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const bmp = await createImageBitmap(file);
    pasteImage(bmp, bmp.width, bmp.height);
  } catch {
    showMessage('Paint', '<p>That file could not be opened as an image.</p>');
  }
});

/* ================================================================ keyboard */

document.addEventListener('keydown', (e) => {
  if (isEditable(e.target)) return;
  if (document.querySelector('dialog[open]')) return;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
  else if (mod && k === 'a') { e.preventDefault(); selectAll(); }
  else if (mod && k === 'w') { e.preventDefault(); openResize(); }
  else if (mod && k === 'c' && floating && !window.getSelection()?.toString()) { e.preventDefault(); copySelection(); }
  else if (mod && k === 'x' && floating) { e.preventDefault(); if (copySelection()) dropFloating(); }
  else if (k === 'delete' && floating) { e.preventDefault(); dropFloating(); }
  else if (k === 'enter' && pending) { e.preventDefault(); commitPending(); }
  else if (k === 'escape') { if (pending) commitPending(); else commitFloating(); }
});


/* ================================================================ theme */

addEventListener('themechange', (e) => {
  const { theme, prev } = (e as CustomEvent<{ theme: Theme; prev: Theme }>).detail;
  const [o1, o2] = THEME_COLORS[prev];
  if (state.color1 === o1 && state.color2 === o2) {
    [state.color1, state.color2] = THEME_COLORS[theme];
  }
  // Swap pure black and white ink so a drawing stays visible on the new paper colour.
  const swapInk = (c: HTMLCanvasElement) => {
    const g = c.getContext('2d')!;
    if (!c.width || !c.height) return;
    const img = g.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      if ((r < 12 && gg < 12 && b < 12) || (r > 243 && gg > 243 && b > 243)) {
        d[i] = 255 - r;
        d[i + 1] = 255 - gg;
        d[i + 2] = 255 - b;
      }
    }
    g.putImageData(img, 0, 0);
  };
  swapInk(canvas);
  if (floating) swapInk(floating.el);
  buildGallery();
  buildBrushMenu();
  syncUI();
});

/* ================================================================ home page doodles */

/** A few doodles drawn straight onto the canvas around the hello note. Visitors can erase them. */
function drawDoodles() {
  const note = $('#intro-note');
  if (!note) return;
  const n = { x: note.offsetLeft, y: note.offsetTop, w: note.offsetWidth, h: note.offsetHeight };
  const ink = THEME_COLORS[getTheme()][0];
  const saved = { outline: state.outline, fill: state.fill, sizeIdx: state.sizeIdx };
  state.outline = 'solid';
  state.fill = 'solid';
  state.sizeIdx = 1;
  const star = (x: number, y: number, s: number, fill: string) =>
    drawShape(ctx, 'star5', { x, y }, { x: x + s, y: y + s }, '#c98a00', fill, false);
  // sparkles off the top-right corner of the note
  if (n.x + n.w + 10 < W) star(n.x + n.w - 18, Math.max(4, n.y - 26), 34, '#ffc90e');
  star(n.x + n.w - 60, Math.max(2, n.y - 16), 18, '#fff200');
  // a heart and a squiggle under the note
  const below = n.y + n.h + 22;
  if (below + 40 < H) {
    drawShape(ctx, 'heart', { x: n.x + n.w - 80, y: below }, { x: n.x + n.w - 44, y: below + 32 }, '#c0466b', '#ffaec9', false);
    const s = newStroke({ x: n.x + 24, y: below + 16 }, '#00a2e8');
    s.size = 4;
    let prev = { x: n.x + 24, y: below + 16 };
    for (let i = 1; i <= 60; i++) {
      const q = { x: n.x + 24 + i * 4, y: below + 16 + Math.sin(i / 4) * 9 };
      brushSegment(ctx, 'brush', s, prev, q);
      prev = q;
    }
    ctx.save();
    ctx.fillStyle = ink;
    ctx.font = '500 26px Caveat, cursive';
    ctx.textBaseline = 'middle';
    ctx.fillText('← go on, doodle here', n.x + 24 + 250, below + 16);
    ctx.restore();
  }
  Object.assign(state, saved);
}

/* ================================================================ start */

buildGallery();
buildBrushMenu();
layout();
{
  const note = $('#intro-note');
  if (note) {
    new ResizeObserver(() => { if (!userSize) layout(); }).observe(note);
    document.fonts.ready.then(() => requestAnimationFrame(() => { layout(); drawDoodles(); }));
  }
}
syncUI();
status.zoom();
syncHistoryButtons();
