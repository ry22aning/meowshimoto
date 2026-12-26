// Interactive Chess.com-style Evaluation Graph (smooth SVG/Canvas hybrid)
// Features: white/black area fill, midline, active cursor, colored classification dots,
// click/drag scrubbing, and floating hover tooltip with badge + eval.

import { CLASSIFICATIONS, getBadgeSVG } from './icons.js';
import { formatEval, cpToExpectedPoints } from './classifier.js';

export class EvalGraph {
  constructor(container, { onSelectPly }) {
    this.container = container;
    this.onSelectPly = onSelectPly;
    this.plies = [];
    this.activePly = 0;
    this.dragging = false;

    this.container.innerHTML = `
      <div class="eval-graph-inner">
        <canvas class="eval-graph-canvas"></canvas>
        <div class="eval-graph-tooltip hidden"></div>
      </div>
    `;
    this.inner = this.container.querySelector('.eval-graph-inner');
    this.canvas = this.container.querySelector('.eval-graph-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.tooltip = this.container.querySelector('.eval-graph-tooltip');

    this._bindEvents();
    this._ro = new ResizeObserver(() => this.render());
    this._ro.observe(this.inner);
  }

  setData(plies, activePly = 0) {
    this.plies = plies || [];
    this.activePly = activePly;
    this.render();
  }

  setActivePly(ply) {
    this.activePly = ply;
    this.render();
  }

  _bindEvents() {
    const getPlyFromEvent = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      if (!this.plies.length) return 0;
      const idx = Math.round((x / rect.width) * this.plies.length);
      return Math.max(0, Math.min(this.plies.length, idx));
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.canvas.setPointerCapture(e.pointerId);
      const ply = getPlyFromEvent(e);
      if (this.onSelectPly) this.onSelectPly(ply);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const ply = getPlyFromEvent(e);
      if (this.dragging && this.onSelectPly) {
        this.onSelectPly(ply);
      }
      this._showTooltip(ply, e.clientX - rect.left, rect.width);
    });

    const stopDrag = () => { this.dragging = false; };
    this.canvas.addEventListener('pointerup', stopDrag);
    this.canvas.addEventListener('pointercancel', stopDrag);
    this.canvas.addEventListener('pointerleave', () => {
      this.dragging = false;
      this.tooltip.classList.add('hidden');
    });
  }

  _showTooltip(ply, xPx, width) {
    if (ply <= 0 || ply > this.plies.length) {
      this.tooltip.classList.add('hidden');
      return;
    }
    const p = this.plies[ply - 1];
    const cls = CLASSIFICATIONS[p.classification] || CLASSIFICATIONS.good;
    const evalStr = formatEval(p.evalAfterCp, p.mateAfter);
    const numLabel = p.color === 'w' ? `${p.moveNumber}.` : `${p.moveNumber}...`;

    this.tooltip.innerHTML = `
      ${getBadgeSVG(p.classification, 18)}
      <span class="tt-move">${numLabel} ${p.san}</span>
      <span class="tt-eval" style="color:${cls.accent}">${evalStr}</span>
    `;
    const clampedX = Math.max(58, Math.min(width - 58, xPx));
    this.tooltip.style.left = `${clampedX}px`;
    this.tooltip.classList.remove('hidden');
  }

  render() {
    const rect = this.inner.getBoundingClientRect();
    const w = Math.max(120, Math.floor(rect.width));
    const h = Math.max(60, Math.floor(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    this.canvas.width = w * dpr;
    this.canvas.height = h * dpr;
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background (Black advantage side)
    ctx.fillStyle = '#1b1a17';
    ctx.fillRect(0, 0, w, h);

    if (!this.plies.length) return;

    const total = this.plies.length;
    const points = [{ x: 0, y: h / 2, ply: 0, p: null }];
    for (let i = 0; i < total; i++) {
      const ply = this.plies[i];
      const ep = cpToExpectedPoints(ply.evalAfterCp, ply.mateAfter); // 0..1 (White)
      const x = ((i + 1) / total) * w;
      // Map expected points smoothly: White=1 -> top (4px), Black=0 -> bottom (h-4px)
      const y = h - 4 - ep * (h - 8);
      points.push({ x, y, ply: i + 1, p: ply });
    }

    // White advantage filled area (from bottom up to curve)
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const mx = (prev.x + curr.x) / 2;
      ctx.quadraticCurveTo(prev.x, prev.y, mx, (prev.y + curr.y) / 2);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.lineTo(w, h);
    ctx.closePath();

    const whiteGrad = ctx.createLinearGradient(0, 0, 0, h);
    whiteGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    whiteGrad.addColorStop(0.65, 'rgba(232, 230, 224, 0.88)');
    whiteGrad.addColorStop(1, 'rgba(180, 177, 170, 0.72)');
    ctx.fillStyle = whiteGrad;
    ctx.fill();

    // Crisp centerline (0.0 equal line)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Active playhead vertical line
    const activePt = points[Math.max(0, Math.min(points.length - 1, this.activePly))];
    ctx.strokeStyle = 'rgba(129, 182, 76, 0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(activePt.x, 0);
    ctx.lineTo(activePt.x, h);
    ctx.stroke();

    // Subtle colored markers for key moves (Brilliant, Great, Mistake, Miss, Blunder)
    const notable = new Set(['brilliant', 'great', 'mistake', 'miss', 'blunder']);
    for (const pt of points) {
      if (!pt.p) continue;
      if (!notable.has(pt.p.classification)) continue;
      const cls = CLASSIFICATIONS[pt.p.classification];
      const isActive = pt.ply === this.activePly;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isActive ? 5.5 : 3.4, 0, Math.PI * 2);
      ctx.fillStyle = cls.accent;
      ctx.fill();
      ctx.lineWidth = isActive ? 2 : 1.2;
      ctx.strokeStyle = '#1b1a17';
      ctx.stroke();
    }

    // Active dot ring
    if (activePt.p) {
      const cls = CLASSIFICATIONS[activePt.p.classification] || CLASSIFICATIONS.best;
      ctx.beginPath();
      ctx.arc(activePt.x, activePt.y, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = cls.accent;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  }
}
