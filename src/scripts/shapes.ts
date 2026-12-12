// Shape outlines for the Shapes gallery. Every shape is drawn inside a box (x, y, w, h).

export type ShapeId =
  | 'line' | 'curve' | 'oval' | 'rect' | 'roundrect' | 'polygon' | 'triangle' | 'righttriangle'
  | 'diamond' | 'pentagon' | 'hexagon' | 'arrowright' | 'arrowleft' | 'arrowup' | 'arrowdown'
  | 'star4' | 'star5' | 'star6' | 'callout-rect' | 'callout-oval' | 'callout-cloud' | 'heart' | 'lightning';

export const SHAPES: { id: ShapeId; label: string }[] = [
  { id: 'line', label: 'Line' },
  { id: 'curve', label: 'Curve' },
  { id: 'oval', label: 'Oval' },
  { id: 'rect', label: 'Rectangle' },
  { id: 'roundrect', label: 'Rounded rectangle' },
  { id: 'polygon', label: 'Polygon' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'righttriangle', label: 'Right triangle' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'pentagon', label: 'Pentagon' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'arrowright', label: 'Right arrow' },
  { id: 'arrowleft', label: 'Left arrow' },
  { id: 'arrowup', label: 'Up arrow' },
  { id: 'arrowdown', label: 'Down arrow' },
  { id: 'star4', label: 'Four-point star' },
  { id: 'star5', label: 'Five-point star' },
  { id: 'star6', label: 'Six-point star' },
  { id: 'callout-rect', label: 'Rectangular callout' },
  { id: 'callout-oval', label: 'Oval callout' },
  { id: 'callout-cloud', label: 'Cloud callout' },
  { id: 'heart', label: 'Heart' },
  { id: 'lightning', label: 'Lightning' },
];

type P = [number, number];

const ARROW: P[] = [[0, 0.3], [0.58, 0.3], [0.58, 0], [1, 0.5], [0.58, 1], [0.58, 0.7], [0, 0.7]];

function poly(pts: P[], x: number, y: number, w: number, h: number) {
  const p = new Path2D();
  pts.forEach(([u, v], i) => (i ? p.lineTo(x + u * w, y + v * h) : p.moveTo(x + u * w, y + v * h)));
  p.closePath();
  return p;
}

function regular(n: number, x: number, y: number, w: number, h: number) {
  const pts: P[] = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    pts.push([0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2]);
  }
  return poly(pts, x, y, w, h);
}

function star(n: number, inner: number, x: number, y: number, w: number, h: number) {
  const pts: P[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const r = i % 2 ? inner / 2 : 0.5;
    pts.push([0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r]);
  }
  return poly(pts, x, y, w, h);
}

/** Path for a shape filling the box. Not used for line / curve / polygon, which are drawn point by point. */
export function shapePath(id: ShapeId, x: number, y: number, w: number, h: number): Path2D {
  const p = new Path2D();
  switch (id) {
    case 'oval':
      p.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      return p;
    case 'rect':
      p.rect(x, y, w, h);
      return p;
    case 'roundrect':
      p.roundRect(x, y, w, h, Math.min(w, h) * 0.18);
      return p;
    case 'triangle':
      return poly([[0.5, 0], [1, 1], [0, 1]], x, y, w, h);
    case 'righttriangle':
      return poly([[0, 0], [1, 1], [0, 1]], x, y, w, h);
    case 'diamond':
      return poly([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], x, y, w, h);
    case 'pentagon':
      return regular(5, x, y, w, h);
    case 'hexagon':
      return poly([[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]], x, y, w, h);
    case 'arrowright':
      return poly(ARROW, x, y, w, h);
    case 'arrowleft':
      return poly(ARROW.map(([u, v]) => [1 - u, v] as P), x, y, w, h);
    case 'arrowup':
      return poly(ARROW.map(([u, v]) => [v, 1 - u] as P), x, y, w, h);
    case 'arrowdown':
      return poly(ARROW.map(([u, v]) => [v, u] as P), x, y, w, h);
    case 'star4':
      return star(4, 0.38, x, y, w, h);
    case 'star5':
      return star(5, 0.4, x, y, w, h);
    case 'star6':
      return star(6, 0.56, x, y, w, h);
    case 'callout-rect':
      return poly([[0, 0], [1, 0], [1, 0.72], [0.42, 0.72], [0.18, 1], [0.24, 0.72], [0, 0.72]], x, y, w, h);
    case 'callout-oval': {
      const cx = x + w / 2, cy = y + h * 0.42, rx = w / 2, ry = h * 0.42;
      const a1 = (100 * Math.PI) / 180, a2 = (125 * Math.PI) / 180;
      p.ellipse(cx, cy, rx, ry, 0, a2, a1 + Math.PI * 2);
      p.lineTo(x + w * 0.12, y + h);
      p.closePath();
      return p;
    }
    case 'callout-cloud': {
      const cx = x + w / 2, cy = y + h * 0.4, rx = w / 2, ry = h * 0.38, n = 9;
      const pt = (a: number, k = 1): P => [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
      const [sx, sy] = pt(0, 0.86);
      p.moveTo(sx, sy);
      for (let i = 0; i < n; i++) {
        const a0 = (i * 2 * Math.PI) / n, a1 = ((i + 1) * 2 * Math.PI) / n;
        const [ex, ey] = pt(a1, 0.86);
        const [qx, qy] = pt((a0 + a1) / 2, 1.18);
        p.quadraticCurveTo(qx, qy, ex, ey);
      }
      p.closePath();
      p.moveTo(x + w * 0.26 + w * 0.06, y + h * 0.84);
      p.ellipse(x + w * 0.26, y + h * 0.84, w * 0.06, h * 0.05, 0, 0, Math.PI * 2);
      p.moveTo(x + w * 0.13 + w * 0.035, y + h * 0.96);
      p.ellipse(x + w * 0.13, y + h * 0.96, w * 0.035, h * 0.035, 0, 0, Math.PI * 2);
      return p;
    }
    case 'heart': {
      const X = (u: number) => x + u * w, Y = (v: number) => y + v * h;
      p.moveTo(X(0.5), Y(0.28));
      p.bezierCurveTo(X(0.5), Y(0.08), X(0.22), Y(-0.02), X(0.08), Y(0.12));
      p.bezierCurveTo(X(-0.06), Y(0.26), X(0.02), Y(0.55), X(0.5), Y(1));
      p.bezierCurveTo(X(0.98), Y(0.55), X(1.06), Y(0.26), X(0.92), Y(0.12));
      p.bezierCurveTo(X(0.78), Y(-0.02), X(0.5), Y(0.08), X(0.5), Y(0.28));
      p.closePath();
      return p;
    }
    case 'lightning':
      return poly(
        [[0.36, 0], [0.62, 0.3], [0.52, 0.35], [0.8, 0.6], [0.7, 0.65], [1, 1], [0.46, 0.72], [0.58, 0.66], [0.22, 0.46], [0.34, 0.4], [0, 0.17]],
        x, y, w, h,
      );
    default:
      p.rect(x, y, w, h);
      return p;
  }
}
