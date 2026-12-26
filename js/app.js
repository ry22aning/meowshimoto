import { getPieceSVG } from './pieces.js';
import {
  CLASSIFICATIONS,
  CLASSIFICATION_ORDER,
  getBadgeSVG,
  getCoachAvatarSVG,
  CHESS_LOGO_SVG
} from './icons.js?v=meow3';
import {
  Chess,
  START_FEN,
  sqIdx,
  sqName,
  toPieceCode,
  pieceColor,
  parsePGN,
  analyzePosition,
  formatClock
} from './chess-engine.js?v=meow11';
import {
  cpToExpectedPoints,
  formatEval,
  reviewGameAsync
} from './classifier.js?v=meow11';
import { getCuratedGames } from './games.js?v=meow20';
import { EvalGraph } from './graph.js';
import { soundEngine } from './audio.js?v=lichess2';
import { stockfish } from './stockfish-worker.js?v=meow17';
import { buildHumanCoachReport } from './positional-coach.js?v=meow15';
import {
  reactionManager,
  initCustomReactionAudio,
  saveCustomReactionAudio,
  clearCustomReactionAudio,
  getCustomReactionAudioMeta
} from './reactions.js?v=meow24';

const CAP_GLYPHS = {
  w: { q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
};

const SAMPLE_PGN = `[Event "Live Blitz — Time Trouble Blunder"]
[Site "Chess.com"]
[Date "2026.12.27"]
[White "You"]
[Black "Opponent"]
[TimeControl "180+0"]
[Result "0-1"]

1. e4 {[%clk 0:02:58]} 1... e5 {[%clk 0:02:59]} 2. Nf3 {[%clk 0:02:55]} 2... Nc6 {[%clk 0:02:57]} 3. Bc4 {[%clk 0:02:50]} 3... Nf6 {[%clk 0:02:52]} 4. Ng5 {[%clk 0:02:40]} 4... d5 {[%clk 0:02:45]} 5. exd5 {[%clk 0:02:32]} 5... Na5 {[%clk 0:02:30]} 6. Bb5+ {[%clk 0:02:20]} 6... c6 {[%clk 0:02:18]} 7. dxc6 {[%clk 0:02:05]} 7... bxc6 {[%clk 0:02:02]} 8. Qf3 {[%clk 0:00:42]} 8... Rb8 {[%clk 0:01:40]} 9. Bxc6+ {[%clk 0:00:31]} 9... Nxc6 {[%clk 0:01:28]} 10. Qxc6+ {[%clk 0:00:25]} 10... Bd7 {[%clk 0:01:12]} 11. Qc4 {[%clk 0:00:19]} 11... Qe7 {[%clk 0:00:58]} 12. O-O {[%clk 0:00:14]} 12... h6 {[%clk 0:00:49]} 13. Ne4 {[%clk 0:00:10]} 13... Bb5 {[%clk 0:00:44]} 14. Nxf6+ {[%clk 0:00:08]} 14... Qxf6 {[%clk 0:00:40]} 15. Qc7 {[%clk 0:00:05]} 15... Bd6 {[%clk 0:00:35]} 0-1`;

const state = {
  games: getCuratedGames(),
  game: null,
  ply: 0, // 0 = start position, 1..N = after ply N
  flipped: false,
  fxEnabled: true,
  showBestArrow: true,
  analysisMode: 'engine', // 'engine' | 'coach'
  conceptHighlights: new Map(), // sqIdx -> color
  activeConceptId: null,
  lastEngineLines: [],
  lastEngineEvalCp: 0,
  lastEngineMate: null,
  bestEngineArrow: null,  // blue arrow: objective Stockfish 19 NNUE next move
  humanEngineArrow: null, // yellow arrow: human/practical next move (1600-2400 Elo)
  humanElo: 2000,
  humanEloResult: null,
  autoPlayTimer: null,
  showMovesTimer: null,
  showMovesBackupPly: null,
  showBestOverride: false,

  // Interactive board state
  liveChess: new Chess(START_FEN),
  selectedSq: -1,
  legalTargets: [],
  pendingPromo: null,
  inVariation: false,
  variationLastMove: null,
  retryMode: false,
  retryTargetPly: null,
  userArrows: [],
  userHighlights: new Set(),
  rightDragFrom: -1,

  // Dragging
  dragSq: -1,
  dragGhost: null,
  dragMoved: false
};

// Cache DOM references
const $ = (id) => document.getElementById(id);
const els = {
  board: $('chessboard'),
  boardFrame: $('board-frame'),
  boardArrows: $('board-arrows'),
  boardBadgeLayer: $('board-badge-layer'),
  boardFxLayer: $('board-fx-layer'),
  boardEdgeGlow: $('board-edge-glow'),
  boardVignette: $('board-vignette'),
  reactionOverlay: $('reaction-overlay'),
  reactionRookHero: $('reaction-rook-hero'),
  reactionSetup: $('reaction-setup'),
  reactionShout: $('reaction-shout'),
  reactionSubtag: $('reaction-subtag'),
  promoPicker: $('promo-picker'),
  evalBar: $('eval-bar'),
  evalBarFill: $('eval-bar-fill'),
  evalBarShimmer: $('eval-bar-shimmer'),
  evalScoreTop: $('eval-score-top'),
  evalScoreBottom: $('eval-score-bottom'),
  coachAvatarWrap: $('coach-avatar-wrap'),
  coachCard: $('coach-card'),
  coachBubble: $('coach-bubble'),
  coachBadgeSlot: $('coach-badge-slot'),
  coachMoveLabel: $('coach-move-label'),
  coachEvalPill: $('coach-eval-pill'),
  coachComment: $('coach-comment'),
  coachVideoWrap: $('coach-video-wrap'),
  coachReactionVideo: $('coach-reaction-video'),
  coachModePanel: $('coach-mode-panel'),
  coachModeSummary: $('coach-mode-summary'),
  coachModeViolation: $('coach-mode-violation'),
  coachModeCompare: $('coach-mode-compare'),
  coachConceptGrid: $('coach-concept-grid'),
  openingName: $('opening-name'),
  moveProgressTag: $('move-progress-tag'),
  variationBanner: $('variation-banner'),
  retryBanner: $('retry-banner'),
  retryText: $('retry-text'),
  btnRetry: $('btn-retry'),
  btnShowBest: $('btn-show-best'),
  btnShowMoves: $('btn-show-moves'),
  keyMomentsBar: $('key-moments-bar'),
  inlineMoves: $('inline-moves-scroll'),
  fullMoves: $('full-moves-scroll'),
  engineLinesList: $('engine-lines-list'),
  engineDot: $('engine-dot'),
  engineSub: $('engine-sub'),
  fenInput: $('fen-input'),
  playIcon: $('play-icon'),
  pauseIcon: $('pause-icon'),
  btnPlay: $('btn-play'),
  btnNextMain: $('btn-next-main'),
  toast: $('toast')
};

let reviewGraph = null;
let reportGraph = null;
let toastTimer = null;

function showToast(msg, ms = 2200) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), ms);
}

// ---- Coordinate Helpers ----
function squareToGridPos(idx) {
  const rank = idx >> 3;
  const file = idx & 7;
  const col = state.flipped ? 7 - file : file;
  const row = state.flipped ? 7 - rank : rank;
  return { col, row };
}

function squareToPercentCenter(idx) {
  const { col, row } = squareToGridPos(idx);
  return { x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5 };
}

function squareToViewBoxCenter(idx) {
  const { col, row } = squareToGridPos(idx);
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

// ---- Board Rendering ----
function renderBoard(animateMoveObj = null) {
  const chess = state.liveChess;
  const activePlyData = !state.inVariation && state.ply > 0 ? state.game.plies[state.ply - 1] : null;
  const lastMove = state.inVariation
    ? state.variationLastMove
    : activePlyData
      ? { from: sqIdx(activePlyData.from), to: sqIdx(activePlyData.to) }
      : null;

  const checkKingSq = chess.inCheck() ? chess.kingSquare(chess.turn) : -1;
  const activeCls = activePlyData && !state.retryMode ? activePlyData.classification : null;

  const frag = document.createDocumentFragment();
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const rank = state.flipped ? 7 - row : row;
      const file = state.flipped ? 7 - col : col;
      const idx = rank * 8 + file;
      const isLight = (rank + file) % 2 === 0;

      const sq = document.createElement('div');
      sq.className = `square ${isLight ? 'light' : 'dark'}`;
      sq.dataset.sq = String(idx);

      if (lastMove && (idx === lastMove.from || idx === lastMove.to)) {
        sq.classList.add('last-move');
      }
      if (state.selectedSq === idx) {
        sq.classList.add('selected');
      }
      if (activeCls && lastMove && idx === lastMove.to && !['book', 'good', 'excellent'].includes(activeCls)) {
        sq.classList.add(`cls-${activeCls}`);
      }
      if (idx === checkKingSq) {
        sq.classList.add('in-check');
      }
      if (state.userHighlights.has(idx)) {
        sq.classList.add('right-hl');
      }
      if (state.conceptHighlights.has(idx)) {
        sq.classList.add('concept-hl');
        sq.style.setProperty('--concept-hl-color', state.conceptHighlights.get(idx));
      }

      // Embedded Chess.com-style coordinates
      if (col === 0) {
        const cr = document.createElement('span');
        cr.className = 'coord coord-rank';
        cr.textContent = String(8 - rank);
        sq.appendChild(cr);
      }
      if (row === 7) {
        const cf = document.createElement('span');
        cf.className = 'coord coord-file';
        cf.textContent = 'abcdefgh'[file];
        sq.appendChild(cf);
      }

      // Piece SVG
      const p = chess.board[idx];
      if (p) {
        const pw = document.createElement('div');
        pw.className = 'piece-wrap';
        if (animateMoveObj && animateMoveObj.to === idx && activeCls) {
          if (activeCls === 'brilliant') pw.classList.add('land-brilliant');
          else if (activeCls === 'best') pw.classList.add('land-best');
          else if (activeCls === 'blunder') pw.classList.add('land-blunder');
        }
        pw.innerHTML = getPieceSVG(toPieceCode(p));
        sq.appendChild(pw);
      }

      // Legal move dot / capture ring
      const isLegal = state.legalTargets.find(m => m.to === idx);
      if (isLegal) {
        const ind = document.createElement('div');
        ind.className = p || isLegal.enPassant ? 'legal-ring' : 'legal-dot';
        sq.appendChild(ind);
      }

      frag.appendChild(sq);
    }
  }

  els.board.innerHTML = '';
  els.board.appendChild(frag);

  renderArrows();
  renderSquareBadge(activePlyData);
  renderPlayerBars();
}

function renderArrows() {
  const svg = els.boardArrows;
  const arrows = [];

  // Custom user right-click arrows
  for (const a of state.userArrows) {
    arrows.push({ from: a.from, to: a.to, color: 'rgba(245, 166, 35, 0.85)', width: 15 });
  }

  // Engine / Best move suggestion arrow
  const showEngineArrow = state.showBestArrow || state.showBestOverride;
  if (showEngineArrow && !state.retryMode) {
    // 1) Color-coded NEXT-MOVE arrows from live Stockfish 19 NNUE / Human Coach
    //    - Yellow arrow = Human-level / practical next move
    //    - Blue arrow   = Best engine (Stockfish 19 NNUE) next move
    // Also show fallback Yellow arrow on non-best errors if Stockfish lines haven't run yet
    const humanUci = state.humanEngineArrow || (state.lastEngineLines[1]?.uci || null);
    if (humanUci) {
      arrows.push({
        from: sqIdx(humanUci.slice(0, 2)),
        to: sqIdx(humanUci.slice(2, 4)),
        color: '#facc15',
        opacity: 0.56,
        width: 15,
        kind: 'human',
        title: `Double-click to play Human ${state.humanElo} Elo line`
      });
    }
    if (state.bestEngineArrow) {
      arrows.push({
        from: sqIdx(state.bestEngineArrow.slice(0, 2)),
        to: sqIdx(state.bestEngineArrow.slice(2, 4)),
        color: '#3b82f6',
        opacity: 0.58,
        width: 17,
        kind: 'best',
        title: 'Double-click to play Best Engine (Stockfish 19 NNUE) line'
      });
    }

    const p = !state.inVariation && state.ply > 0 ? state.game.plies[state.ply - 1] : null;
    if (p) {
      if (['inaccuracy', 'mistake', 'miss', 'blunder'].includes(p.classification) || state.showBestOverride) {
        // Show the best move that should have been played (from before-move position!)
        if (p.bestMove && p.bestMove !== p.uci && !state.bestEngineArrow) {
          arrows.push({
            from: sqIdx(p.bestMove.slice(0, 2)),
            to: sqIdx(p.bestMove.slice(2, 4)),
            color: '#3b82f6',
            opacity: 0.58,
            width: 17,
            kind: 'best',
            title: 'Double-click to play Best Line'
          });
        }
        // Subtle red arrow for the blundered move itself
        if (p.classification === 'blunder') {
          arrows.push({
            from: sqIdx(p.from),
            to: sqIdx(p.to),
            color: 'rgba(202, 52, 49, 0.5)',
            width: 11
          });
        }
      } else if (p.classification === 'brilliant' && state.fxEnabled) {
        // Sleek cyan highlight arrow for brilliant sacrifices
        arrows.push({
          from: sqIdx(p.from),
          to: sqIdx(p.to),
          color: 'rgba(38, 194, 163, 0.62)',
          width: 13
        });
      }
    }
  }

  // Build SVG markers + shafts cleanly
  let markup = `<defs>`;
  arrows.forEach((a, i) => {
    markup += `<marker id="arr-head-${i}" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto">
      <polygon points="0 0, 4 2, 0 4" fill="${a.color}" />
    </marker>`;
  });
  markup += `</defs>`;

  const activeBest = state.bestEngineArrow;
  const activeHuman = state.humanEngineArrow || (state.lastEngineLines[1]?.uci || null);
  const arrowsOverlap = activeBest && activeHuman && activeBest.slice(0, 4) === activeHuman.slice(0, 4);

  arrows.forEach((a, i) => {
    const p1 = squareToViewBoxCenter(a.from);
    const p2 = squareToViewBoxCenter(a.to);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 10) return;
    const ux = dx / len;
    const uy = dy / len;
    // Perpendicular offset when Blue & Yellow point to the exact same move so BOTH are visible!
    let ox = 0, oy = 0;
    let width = a.width;
    if (arrowsOverlap && (a.kind === 'best' || a.kind === 'human')) {
      const px = -uy;
      const py = ux;
      const shift = a.kind === 'best' ? -11 : 11;
      ox = px * shift;
      oy = py * shift;
      width = 13;
    }
    const sx = p1.x + ux * 18 + ox;
    const sy = p1.y + uy * 18 + oy;
    const ex = p2.x - ux * 26 + ox;
    const ey = p2.y - uy * 26 + oy;

    const op = a.opacity !== undefined ? a.opacity : 1;
    const hitLine = a.kind
      ? `<line class="arrow-hitbox" data-arrow-kind="${a.kind}" x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="transparent" stroke-width="34" stroke-linecap="round"><title>${a.title || ''}</title></line>`
      : '';
    markup += `<g opacity="${op}"><line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${a.color}" stroke-width="${width}" stroke-linecap="round" marker-end="url(#arr-head-${i})" /></g>${hitLine}`;
  });

  svg.innerHTML = markup;

  // Bind double-click playback directly on Blue (best) & Yellow (human) arrows
  svg.querySelectorAll('.arrow-hitbox').forEach(el => {
    el.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
      playCalculatedLineByKind(el.dataset.arrowKind);
    });
  });
}

function renderSquareBadge(plyData) {
  els.boardBadgeLayer.innerHTML = '';
  if (!plyData || state.inVariation || state.retryMode) return;

  const toIdx = sqIdx(plyData.to);
  const { col, row } = squareToGridPos(toIdx);
  const cls = plyData.classification;

  const badge = document.createElement('div');
  const animClass = cls === 'brilliant' ? 'anim-brilliant'
    : cls === 'best' ? 'anim-best'
    : cls === 'great' ? 'anim-great'
    : cls === 'blunder' ? 'anim-blunder'
    : 'anim-standard';
  badge.className = `square-badge-pop ${animClass}`;

  // Pin to top-right corner of destination square
  badge.style.left = `${col * 12.5 + 8.6}%`;
  badge.style.top = `${row * 12.5 + 0.4}%`;
  badge.innerHTML = getBadgeSVG(cls, 36);

  els.boardBadgeLayer.appendChild(badge);
}

// ---- Signature Visual Effects Engine (Special Focus: Brilliant, Best, Blunder) ----
function triggerClassificationFX(type, toSqIdx) {
  if (!state.fxEnabled || toSqIdx < 0) return;

  const { x, y } = squareToPercentCenter(toSqIdx);
  els.boardVignette.style.setProperty('--fx-x', `${x}%`);
  els.boardVignette.style.setProperty('--fx-y', `${y}%`);

  // Clear previous transient classes to retrigger CSS animations
  els.boardEdgeGlow.className = 'board-edge-glow';
  els.boardVignette.className = 'board-vignette';
  els.evalBarShimmer.className = 'eval-bar-shimmer';
  els.boardFrame.classList.remove('fx-shake');
  void els.boardEdgeGlow.offsetWidth;

  const fxLayer = els.boardFxLayer;
  fxLayer.innerHTML = '';

  if (type === 'brilliant') {
    els.boardEdgeGlow.classList.add('glow-brilliant');
    els.boardVignette.classList.add('vignette-brilliant');
    els.evalBarShimmer.classList.add('pulse-brilliant');

    // Double expanding cyan shockwave rings
    const r1 = document.createElement('div');
    r1.className = 'fx-ring ring-brilliant';
    r1.style.left = `${x}%`; r1.style.top = `${y}%`;
    fxLayer.appendChild(r1);

    const r2 = document.createElement('div');
    r2.className = 'fx-ring ring-brilliant-2';
    r2.style.left = `${x}%`; r2.style.top = `${y}%`;
    fxLayer.appendChild(r2);

    // 18 sparkling cyan & white diamond energy particles
    const colors = ['#26c2a3', '#5cf7e0', '#ffffff', '#1baca6', '#9ffcf0'];
    for (let i = 0; i < 18; i++) {
      const p = document.createElement('div');
      p.className = 'fx-particle fx-diamond';
      const angle = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.25;
      const dist = 46 + Math.random() * 68;
      p.style.left = `${x}%`;
      p.style.top = `${y}%`;
      p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      p.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
      p.style.setProperty('--sz', `${6 + Math.random() * 7}px`);
      p.style.setProperty('--col', colors[i % colors.length]);
      p.style.setProperty('--dur', `${580 + Math.random() * 380}ms`);
      p.style.setProperty('--rot', `${90 + Math.random() * 180}deg`);
      fxLayer.appendChild(p);
    }
  } else if (type === 'best') {
    els.boardEdgeGlow.classList.add('glow-best');
    els.evalBarShimmer.classList.add('pulse-best');

    const r1 = document.createElement('div');
    r1.className = 'fx-ring ring-best';
    r1.style.left = `${x}%`; r1.style.top = `${y}%`;
    fxLayer.appendChild(r1);

    // 10 crisp emerald & gold rising stars
    const colors = ['#a8ea66', '#81b64c', '#e6ff99', '#ffffff'];
    for (let i = 0; i < 10; i++) {
      const p = document.createElement('div');
      p.className = 'fx-particle fx-star';
      const angle = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.2;
      const dist = 34 + Math.random() * 44;
      p.style.left = `${x}%`;
      p.style.top = `${y}%`;
      p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      p.style.setProperty('--dy', `${Math.sin(angle) * dist - 14}px`);
      p.style.setProperty('--sz', `${8 + Math.random() * 7}px`);
      p.style.setProperty('--col', colors[i % colors.length]);
      p.style.setProperty('--dur', `${500 + Math.random() * 280}ms`);
      p.style.setProperty('--rot', `${60 + Math.random() * 120}deg`);
      fxLayer.appendChild(p);
    }
  } else if (type === 'great') {
    const r1 = document.createElement('div');
    r1.className = 'fx-ring ring-great';
    r1.style.left = `${x}%`; r1.style.top = `${y}%`;
    fxLayer.appendChild(r1);
  } else if (type === 'blunder') {
    els.boardFrame.classList.add('fx-shake');
    els.boardEdgeGlow.classList.add('glow-blunder');
    els.boardVignette.classList.add('vignette-blunder');
    els.evalBarShimmer.classList.add('pulse-blunder');

    const r1 = document.createElement('div');
    r1.className = 'fx-ring ring-blunder';
    r1.style.left = `${x}%`; r1.style.top = `${y}%`;
    fxLayer.appendChild(r1);

    // 12 falling crimson embers
    const colors = ['#ca3431', '#ff5b56', '#9e1f1c', '#ff9e7d'];
    for (let i = 0; i < 12; i++) {
      const p = document.createElement('div');
      p.className = 'fx-particle fx-ember';
      const angle = (Math.PI * 2 * i) / 12;
      const dist = 28 + Math.random() * 48;
      p.style.left = `${x}%`;
      p.style.top = `${y}%`;
      p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      p.style.setProperty('--dy', `${Math.abs(Math.sin(angle)) * 38 + 20}px`);
      p.style.setProperty('--sz', `${5 + Math.random() * 5}px`);
      p.style.setProperty('--col', colors[i % colors.length]);
      p.style.setProperty('--dur', `${540 + Math.random() * 300}ms`);
      fxLayer.appendChild(p);
    }
  }

  // Clean up particles after animation finishes
  setTimeout(() => {
    if (fxLayer.childNodes.length) fxLayer.innerHTML = '';
  }, 1250);
}

// ---- Eval Bar ----
function updateEvalBar(cp, mate = null) {
  const whiteP = cpToExpectedPoints(cp, mate); // 0..1
  const pct = Math.max(4, Math.min(96, whiteP * 100));
  els.evalBar.classList.toggle('flipped', state.flipped);
  els.evalBarFill.style.height = `${pct}%`;

  const label = formatEval(cp, mate);
  const whiteLeading = whiteP >= 0.5;
  if (!state.flipped) {
    els.evalScoreBottom.textContent = whiteLeading ? label.replace('+', '') : '';
    els.evalScoreTop.textContent = !whiteLeading ? label : '';
  } else {
    els.evalScoreTop.textContent = whiteLeading ? label.replace('+', '') : '';
    els.evalScoreBottom.textContent = !whiteLeading ? label : '';
  }
}

// ---- Player Bars ----
function renderPlayerBars() {
  const g = state.game;
  const mat = state.liveChess.materialBalance();
  const topSide = state.flipped ? 'w' : 'b';
  const botSide = state.flipped ? 'b' : 'w';

  const applySide = (prefix, side) => {
    const p = side === 'w' ? g.white : g.black;
    const avatar = $(`${prefix}-avatar`);
    avatar.className = `player-avatar ${side === 'w' ? 'white' : 'black'}`;
    avatar.textContent = (p.name || (side === 'w' ? 'W' : 'B')).slice(0, 2).toUpperCase();

    const titleEl = $(`${prefix}-title`);
    if (p.title) {
      titleEl.textContent = p.title;
      titleEl.classList.remove('hidden');
    } else {
      titleEl.classList.add('hidden');
    }

    $(`${prefix}-name`).textContent = p.name;
    $(`${prefix}-rating`).textContent = p.rating ? `(${p.rating})` : '';

    const capRow = $(`${prefix}-captured`);
    const pieces = side === 'w' ? mat.wAdvantagePieces : mat.bAdvantagePieces;
    const oppColor = side === 'w' ? 'b' : 'w';
    const diff = side === 'w' ? mat.diff : -mat.diff;
    let html = pieces.map(t => `<span class="cap-glyph">${CAP_GLYPHS[oppColor][t]}</span>`).join('');
    if (diff > 0) html += `<span style="margin-left:4px">+${diff}</span>`;
    capRow.innerHTML = html;

    const chip = $(`${prefix}-acc-chip`);
    const acc = g.stats.accuracy[side];
    chip.textContent = acc ? `${acc.toFixed(1)}%` : '—';
    chip.className = `player-accuracy-chip ${side === 'w' ? 'white-chip' : 'black-chip'}`;

    // Chess.com-style live player clock
    const clockEl = $(`${prefix}-clock`);
    const hasClocks = g.plies.some(pl => pl.clockSec !== null && pl.clockSec !== undefined);
    if (!hasClocks) {
      clockEl.classList.add('hidden');
    } else {
      let baseSec = null;
      const tcMatch = String(g.timeControl || '').match(/^(\d+)/);
      if (tcMatch) baseSec = parseInt(tcMatch[1], 10);

      let sideClk = baseSec;
      for (let i = 0; i < state.ply && i < g.plies.length; i++) {
        const pl = g.plies[i];
        if (pl.color === side && pl.clockSec !== null && pl.clockSec !== undefined) {
          sideClk = pl.clockSec;
        }
      }
      clockEl.textContent = sideClk !== null ? formatClock(sideClk) : '--:--';
      const tcType = g.timeControlType || 'unknown';
      const lowThreshold = tcType === 'rapid' ? 120 : tcType === 'blitz' ? 60 : tcType === 'bullet' ? 30 : 30;
      const isLow = sideClk !== null && sideClk < lowThreshold;
      const isActiveTurn = state.liveChess.turn === side;
      clockEl.className = `player-clock ${side === 'w' ? 'white-clock' : 'black-clock'} ${isLow ? 'low-time' : ''} ${!isActiveTurn ? 'inactive-clock' : ''}`;
    }
  };

  applySide('top', topSide);
  applySide('bottom', botSide);
}

// ---- Coach Bubble & Controls ----
function updateCoachPanel() {
  const g = state.game;
  els.openingName.textContent = g.opening || g.event || 'Chess Game';

  if (state.inVariation) {
    els.moveProgressTag.textContent = 'Variation';
    els.coachAvatarWrap.innerHTML = getCoachAvatarSVG('thinking');
    els.coachBubble.className = 'coach-bubble';
    els.coachBadgeSlot.innerHTML = '';
    els.coachMoveLabel.textContent = 'Exploring sideline';
    els.coachComment.textContent = 'Play any legal moves to test ideas. Live engine lines update automatically in the Analysis tab.';
    els.btnRetry.disabled = true;
    els.btnShowBest.disabled = true;
    els.btnShowMoves.disabled = true;
    return;
  }

  if (state.ply === 0) {
    els.moveProgressTag.textContent = `Start / ${g.plies.length}`;
    els.coachAvatarWrap.innerHTML = getCoachAvatarSVG('happy');
    els.coachBubble.className = 'coach-bubble';
    els.coachBadgeSlot.innerHTML = '';
    els.coachMoveLabel.textContent = g.subtitle || g.title;
    els.coachEvalPill.textContent = '+0.3';
    els.coachEvalPill.className = 'coach-eval-pill white-edge';
    els.coachComment.innerHTML = `${g.summary} Click <strong>Next</strong> (or press →) to begin!`;
    els.btnRetry.disabled = true;
    els.btnShowBest.disabled = true;
    els.btnShowMoves.disabled = true;
    updateEvalBar(30, null);
    return;
  }

  const p = g.plies[state.ply - 1];
  const cls = CLASSIFICATIONS[p.classification] || CLASSIFICATIONS.good;
  const moveLabel = `${p.color === 'w' ? p.moveNumber + '.' : p.moveNumber + '...'} ${p.san}`;
  const evalStr = formatEval(p.evalAfterCp, p.mateAfter);

  els.moveProgressTag.textContent = `${state.ply} / ${g.plies.length}`;

  const mood = p.classification === 'brilliant' ? 'excited'
    : ['great', 'best', 'excellent'].includes(p.classification) ? 'happy'
    : ['blunder', 'miss'].includes(p.classification) ? 'shocked'
    : ['mistake', 'inaccuracy'].includes(p.classification) ? 'thinking'
    : 'neutral';
  els.coachAvatarWrap.innerHTML = getCoachAvatarSVG(mood);

  els.coachBubble.className = `coach-bubble tone-${p.classification}`;
  els.coachBadgeSlot.innerHTML = getBadgeSVG(p.classification, 22);
  els.coachMoveLabel.textContent = `${moveLabel} is ${cls.label}`;
  els.coachEvalPill.textContent = p.clockSec !== null && p.clockSec !== undefined
    ? `⏱ ${formatClock(p.clockSec)} · ${evalStr}`
    : evalStr;
  els.coachEvalPill.className = `coach-eval-pill ${p.evalAfterCp >= 0 ? 'white-edge' : ''}`;
  els.coachComment.textContent = p.coachText;

  const isError = ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(p.classification);
  els.btnRetry.disabled = !isError;
  els.btnRetry.classList.toggle('highlight-action', isError);
  els.btnShowBest.disabled = !p.bestMove;
  els.btnShowMoves.disabled = !p.bestPv || p.bestPv.length < 2;

  updateEvalBar(p.evalAfterCp, p.mateAfter);
}

// ---- Move List & Key Moments ----
function renderMoveLists() {
  const plies = state.game.plies;
  const buildHTML = (compact) => {
    let html = '';
    for (let i = 0; i < plies.length; i += 2) {
      const w = plies[i];
      const b = plies[i + 1];
      const makeCell = (p) => {
        if (!p) return '<span></span>';
        const isAct = !state.inVariation && state.ply === p.ply;
        const rowTone = p.classification === 'brilliant' ? 'cls-row-brilliant'
          : p.classification === 'blunder' ? 'cls-row-blunder' : '';
        return `<button class="move-cell ${rowTone} ${isAct ? 'active' : ''}" data-ply="${p.ply}">
          ${getBadgeSVG(p.classification, 16)}
          <span>${p.san}</span>
          ${!compact ? `<span class="move-eval-mini">${formatEval(p.evalAfterCp, p.mateAfter)}</span>` : ''}
        </button>`;
      };
      html += `<div class="move-row">
        <span class="move-num">${w.moveNumber}.</span>
        ${makeCell(w)}
        ${makeCell(b)}
      </div>`;
    }
    return html;
  };

  els.inlineMoves.innerHTML = buildHTML(true);
  els.fullMoves.innerHTML = buildHTML(false);

  const attach = (root) => {
    root.querySelectorAll('.move-cell').forEach(btn => {
      btn.addEventListener('click', () => {
        stopAutoPlay();
        goToPly(parseInt(btn.dataset.ply, 10), { playSound: true, triggerFx: true });
      });
    });
  };
  attach(els.inlineMoves);
  attach(els.fullMoves);

  // Scroll active move into view reliably (even on long 99-ply games)
  const ensureVisible = (container, el) => {
    if (!container || !el) return;
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    if (eRect.bottom > cRect.bottom || eRect.top < cRect.top) {
      container.scrollTop += (eRect.top - cRect.top) - (container.clientHeight * 0.45);
    }
  };
  requestAnimationFrame(() => {
    ensureVisible(els.inlineMoves, els.inlineMoves.querySelector('.move-cell.active'));
    ensureVisible(els.fullMoves, els.fullMoves.querySelector('.move-cell.active'));
  });
}

function renderKeyMoments() {
  const highlights = state.game.plies.filter(p =>
    ['brilliant', 'great', 'blunder'].includes(p.classification)
  );
  if (!highlights.length) {
    els.keyMomentsBar.innerHTML = '';
    return;
  }
  els.keyMomentsBar.innerHTML = highlights.slice(0, 8).map(p => {
    const label = `${p.color === 'w' ? p.moveNumber + '.' : p.moveNumber + '...'}${p.san}`;
    return `<button class="moment-pill pill-${p.classification}" data-ply="${p.ply}" title="Jump to ${p.classification} move">
      ${getBadgeSVG(p.classification, 16)}
      <span>${label}</span>
    </button>`;
  }).join('');

  els.keyMomentsBar.querySelectorAll('.moment-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      stopAutoPlay();
      goToPly(parseInt(btn.dataset.ply, 10), { playSound: true, triggerFx: true });
    });
  });
}

// ---- Report Tab ----
function renderReportTab() {
  const g = state.game;
  const s = g.stats;
  $('rep-white-name').textContent = g.white.name;
  $('rep-black-name').textContent = g.black.name;
  $('rep-white-acc').textContent = s.accuracy.w.toFixed(1);
  $('rep-black-acc').textContent = s.accuracy.b.toFixed(1);
  $('rep-white-rating').textContent = s.gameRating.w;
  $('rep-black-rating').textContent = s.gameRating.b;

  const table = $('classification-table');
  table.innerHTML = CLASSIFICATION_ORDER.map(key => {
    const c = CLASSIFICATIONS[key];
    const wc = s.counts.w[key] || 0;
    const bc = s.counts.b[key] || 0;
    return `<div class="cls-row" data-cls="${key}" title="Click to jump to a ${c.label} move">
      <span class="cls-row-name">${c.label}</span>
      <span class="cls-row-icon">${getBadgeSVG(key, 20)}</span>
      <span class="cls-row-count ${wc === 0 ? 'zero' : ''}" style="${wc > 0 ? `color:${c.accent}` : ''}">${wc}</span>
      <span class="cls-row-count ${bc === 0 ? 'zero' : ''}" style="${bc > 0 ? `color:${c.accent}` : ''}">${bc}</span>
    </div>`;
  }).join('');

  table.querySelectorAll('.cls-row').forEach(row => {
    row.addEventListener('click', () => {
      const k = row.dataset.cls;
      const target = g.plies.find(p => p.classification === k && p.ply > state.ply)
        || g.plies.find(p => p.classification === k);
      if (target) {
        switchTab('review');
        goToPly(target.ply, { playSound: true, triggerFx: true });
      }
    });
  });

  const phases = ['opening', 'middlegame', 'endgame'];
  $('phase-rows').innerHTML = phases.map(ph => {
    const wLbl = s.phases.w[ph];
    const bLbl = s.phases.b[ph];
    return `<div class="phase-grid">
      <span style="font-weight:700;text-transform:capitalize;color:var(--text-secondary)">${ph}</span>
      <span class="phase-badge ${wLbl.split(' ')[0]}">${wLbl}</span>
      <span class="phase-badge ${bLbl.split(' ')[0]}">${bLbl}</span>
    </div>`;
  }).join('');

  if (reportGraph) reportGraph.setData(g.plies, state.ply);
}

// ---- Human Coach Mode Positional Renderer ----
function renderHumanCoachPanel() {
  if (state.analysisMode !== 'coach') {
    els.coachModePanel.classList.add('hidden');
    return;
  }
  els.coachModePanel.classList.remove('hidden');

  const p = !state.inVariation && state.ply > 0 ? state.game.plies[state.ply - 1] : null;
  const lines = state.lastEngineLines.length ? state.lastEngineLines : (p?.lines || []);
  const evalCp = p ? p.evalAfterCp : state.lastEngineEvalCp;
  const mate = p ? p.mateAfter : state.lastEngineMate;

  const report = buildHumanCoachReport({
    plyData: p,
    game: state.game,
    engineLines: lines,
    evalCp,
    mate
  });

  els.coachModeSummary.innerHTML = `<strong>${report.headline}:</strong> ${report.summary}`;

  if (report.violation) {
    const v = report.violation;
    els.coachModeViolation.className = `coach-mode-violation ${v.approvedByEngine ? 'ok' : 'bad'}`;
    els.coachModeViolation.innerHTML = `<strong>${v.approvedByEngine ? '✓ Principle Exception (Still Works!)' : '⚠ Principle Violation'}:</strong> ${p.san} ${v.ruleList.join(' and ')}. ${v.explanation}`;
    els.coachModeViolation.classList.remove('hidden');
  } else {
    els.coachModeViolation.classList.add('hidden');
  }

  if (state.humanEloResult && state.lastEngineLines.length) {
    const best = state.lastEngineLines[0];
    const h = state.humanEloResult;
    state.bestEngineArrow = best.uci || state.bestEngineArrow;
    state.humanEngineArrow = h.uci || state.humanEngineArrow;
    els.coachModeCompare.innerHTML = `
      <div class="compare-box best" data-play-kind="best" title="Double-click to animate Stockfish 19 NNUE line">
        <span class="compare-kicker"><i class="compare-dot blue"></i>Best Engine (Blue)</span>
        <span class="compare-move">${best.san} (${formatEval(best.evalCp, best.mate)})</span>
        <span class="compare-note">Uncapped Stockfish 19 NNUE · dbl-click to play line.</span>
      </div>
      <div class="compare-box practical" data-play-kind="human" title="Double-click to animate ${h.elo} Elo line">
        <span class="compare-kicker"><i class="compare-dot yellow"></i>Human ${h.elo} Elo (Yellow)</span>
        <span class="compare-move">${h.san} (${formatEval(h.evalCp, h.mate)})</span>
        <span class="compare-note">${h.uci === best.uci ? 'Matches #1!' : `${h.elo} Elo pick`} · dbl-click to play line.</span>
      </div>
    `;
    els.coachModeCompare.classList.remove('hidden');
  } else if (report.comparison) {
    const c = report.comparison;
    state.bestEngineArrow = c.best.uci || state.bestEngineArrow;
    state.humanEngineArrow = c.practical.uci || state.humanEngineArrow;
    els.coachModeCompare.innerHTML = `
      <div class="compare-box best" data-play-kind="best" title="Double-click to animate Best Engine line">
        <span class="compare-kicker"><i class="compare-dot blue"></i>Objectively Best (Blue)</span>
        <span class="compare-move">${c.best.san} (${c.best.eval})</span>
        <span class="compare-note">${c.best.note}</span>
      </div>
      <div class="compare-box practical" data-play-kind="human" title="Double-click to animate Human Level line">
        <span class="compare-kicker"><i class="compare-dot yellow"></i>Human Level (Yellow)</span>
        <span class="compare-move">${c.practical.san} (${c.practical.eval})</span>
        <span class="compare-note">${c.practical.note}</span>
      </div>
    `;
    els.coachModeCompare.classList.remove('hidden');
  } else {
    els.coachModeCompare.classList.add('hidden');
  }
  els.coachModeCompare.querySelectorAll('.compare-box').forEach(box => {
    box.addEventListener('dblclick', () => playCalculatedLineByKind(box.dataset.playKind));
  });
  renderArrows();

  els.coachConceptGrid.innerHTML = report.cards.map(card => `
    <button class="concept-card tone-${card.tone} ${state.activeConceptId === card.id ? 'selected-concept' : ''}" data-concept="${card.id}" title="${card.squares?.length ? 'Click to highlight squares on board' : ''}">
      <div class="concept-head">
        <span>${card.title}</span>
        <span class="concept-tag">${card.tag}</span>
      </div>
      <div class="concept-body">${card.body}</div>
    </button>
  `).join('');

  els.coachConceptGrid.querySelectorAll('.concept-card').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.concept;
      const card = report.cards.find(x => x.id === id);
      if (state.activeConceptId === id || !card?.squares?.length) {
        state.activeConceptId = null;
        state.conceptHighlights.clear();
      } else {
        state.activeConceptId = id;
        state.conceptHighlights.clear();
        for (const sq of card.squares) {
          state.conceptHighlights.set(sq, card.hlColor || 'rgba(38, 194, 163, 0.45)');
        }
      }
      renderBoard();
      renderHumanCoachPanel();
    });
  });
}

function setAnalysisMode(mode) {
  state.analysisMode = mode;
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  if (mode !== 'coach') {
    state.activeConceptId = null;
    state.conceptHighlights.clear();
    renderBoard();
  }
  renderHumanCoachPanel();
  // Run Stockfish 19 NNUE so both Blue (best engine) and Yellow (human-level) arrows show right away
  renderAnalysisPanel(mode === 'engine' ? true : false);
}

// ---- Analysis Tab (Stockfish 19 NNUE MultiPV + Local Fallback) ----
function renderEngineLinesHTML(lines) {
  els.engineLinesList.innerHTML = lines.map(l => {
    const eStr = formatEval(l.evalCp, l.mate);
    const isPos = l.evalCp >= 0;
    return `<button class="engine-line-item" data-uci="${l.uci}">
      <span class="line-eval-chip ${isPos ? 'pos' : ''}">${eStr}</span>
      <span class="line-pv-text">${(l.pvSan || [l.san]).join(' ')}</span>
    </button>`;
  }).join('') || `<div class="mono-dim" style="padding:8px">Game over — no legal moves.</div>`;

  els.engineLinesList.querySelectorAll('.engine-line-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const m = state.liveChess.moveFromUci(btn.dataset.uci);
      if (m) executeUserMove(m);
    });
  });
}

function renderAnalysisPanel(forceEngine = false) {
  const fen = state.liveChess.fen();
  els.fenInput.value = fen;

  const analysisActive = document.querySelector('#tab-analysis')?.classList.contains('active');
  if (!analysisActive && !forceEngine && !state.inVariation && state.analysisMode !== 'coach') {
    els.engineSub.textContent = 'Ready · Open tab or click Analyze';
    return;
  }

  const targetDepth = parseInt($('sf-depth-select')?.value || '14', 10);
  const stopBtn = $('btn-stop-engine');
  const titleEl = $('engine-title');

  els.engineDot.classList.add('thinking');
  stopBtn?.classList.remove('hidden');
  els.engineSub.textContent = 'Loading Stockfish 19 NNUE...';

  stockfish.analyze(fen, {
    depth: forceEngine ? targetDepth : Math.min(12, targetDepth),
    multiPV: 3,
    onUpdate: (res) => {
      if (state.liveChess.fen() !== fen) return;
      state.lastEngineLines = res.lines || [];
      state.lastEngineEvalCp = res.evalCp;
      state.lastEngineMate = res.mate;
      // Update Blue (best engine) & Yellow (human/practical alternative) next-move arrows
      state.bestEngineArrow = res.lines?.[0]?.uci || null;
      state.humanEngineArrow = (res.lines?.[1]?.uci && res.lines[1].uci !== state.bestEngineArrow)
        ? res.lines[1].uci
        : null;
      if (titleEl) titleEl.textContent = res.engineName || 'Stockfish 19 NNUE';
      const npsTxt = res.nps ? ` · ${Math.round(res.nps / 1000)}k nps` : '';
      els.engineSub.textContent = `${res.done ? 'Ready' : 'Thinking'} · Depth ${res.depth}${npsTxt} · ${(res.nodes || 0).toLocaleString()} nodes`;
      if (res.done) {
        els.engineDot.classList.remove('thinking');
        stopBtn?.classList.add('hidden');
        // Follow up with genuine UCI_Elo-capped human-level search (1600-2400 Elo) for the Yellow arrow
        stockfish.analyzeAtElo(fen, { elo: state.humanElo, depth: 10 }).then((hRes) => {
          if (!hRes || state.liveChess.fen() !== fen) return;
          state.humanEloResult = hRes;
          state.humanEngineArrow = hRes.uci;
          renderArrows();
          if (state.analysisMode === 'coach') renderHumanCoachPanel();
        });
      }
      renderEngineLinesHTML(res.lines || []);
      renderArrows();
      if (state.inVariation || forceEngine) {
        updateEvalBar(res.evalCp, res.mate);
      }
      if (state.analysisMode === 'coach') renderHumanCoachPanel();
    }
  });
}

// ---- Modular Dramatic Tutor Reaction Choreography ----
function dismissReactionOverlay() {
  reactionManager.clearTimers();
  els.reactionOverlay.classList.remove('phase-setup', 'phase-drop', 'phase-out');
  els.reactionOverlay.classList.add('hidden');
  els.coachVideoWrap.classList.add('hidden');
  els.coachCard.classList.remove('video-active');
  els.boardFrame.classList.remove('fx-rook-quake');
  els.coachAvatarWrap.classList.remove('hyped-bounce');
}

function playTutorReaction(reaction, { plyData = null, playAudio = true } = {}) {
  if (!reaction) return;
  dismissReactionOverlay();

  // Switch coach side-panel into suspense -> reaction mood (NO message overlay on the board!)
  const isRook = reaction.id === 'the-rook';
  els.coachAvatarWrap.innerHTML = getCoachAvatarSVG(isRook ? 'thinking' : (reaction.coachMood || 'shocked'));
  els.coachBubble.className = `coach-bubble ${reaction.bubbleTone || 'tone-hyped'}`;
  els.coachMoveLabel.textContent = reaction.setupLine;
  if (plyData) {
    els.coachComment.textContent = reaction.formatCoachComment(plyData, state.game);
  }

  // Inline mini video player inside the Coach section (when reaction provides videoUrl)
  let timing = { dropDelayMs: 560, totalMs: 2650 };
  if (reaction.videoUrl) {
    const vid = els.coachReactionVideo;
    if (!vid.src.endsWith(reaction.videoUrl.replace('./', '/'))) {
      vid.src = reaction.videoUrl;
    }
    vid.currentTime = 0;
    vid.muted = !(playAudio && soundEngine.enabled);
    vid.volume = Math.max(0.1, Math.min(1, soundEngine.volume * 0.95));
    els.coachVideoWrap.classList.remove('hidden');
    els.coachCard.classList.add('video-active');
    reactionManager.activeVideo = vid;
    vid.onended = () => {
      if (reactionManager.activeVideo === vid) {
        els.coachVideoWrap.classList.add('hidden');
        els.coachCard.classList.remove('video-active');
        reactionManager.activeVideo = null;
      }
    };
    vid.play().catch(() => {});
    // Optional layered companion audio (e.g., FAHHH! SFX playing alongside the blind-spot video)
    if (reaction.companionAudioUrl && playAudio && soundEngine.enabled) {
      try {
        const sfx = new Audio(reaction.companionAudioUrl);
        sfx.volume = Math.max(0.1, Math.min(1, soundEngine.volume * 0.92));
        sfx.currentTime = 0;
        reactionManager.activeAudio = sfx;
        sfx.onended = () => {
          if (reactionManager.activeAudio === sfx) reactionManager.activeAudio = null;
        };
        sfx.play().catch(() => {});
      } catch {}
    }
    timing = { dropDelayMs: 60, totalMs: reaction.videoDurationMs || 6200 };
  } else {
    timing = (playAudio && soundEngine.enabled)
      ? reaction.playAudio(soundEngine, { volume: 0.95 })
      : { dropDelayMs: 560, totalMs: 2650 };
  }

  // Phase 2: THE DROP — exact beat sync with Coach bounce + board FX (no text overlay!)
  reactionManager.dropTimer = setTimeout(() => {
    els.coachAvatarWrap.innerHTML = getCoachAvatarSVG(reaction.coachMood || 'hyped');
    els.coachAvatarWrap.classList.remove('hyped-bounce');
    void els.coachAvatarWrap.offsetWidth;
    els.coachAvatarWrap.classList.add('hyped-bounce');
    els.coachMoveLabel.textContent = reaction.coachHeadline;
    if (state.fxEnabled) {
      if (isRook || reaction.quake) {
        els.boardFrame.classList.remove('fx-rook-quake');
        void els.boardFrame.offsetWidth;
        els.boardFrame.classList.add('fx-rook-quake');
      }
      const sq = plyData ? sqIdx(plyData.to) : 27;
      triggerClassificationFX(reaction.fxType || 'brilliant', sq);
    }
  }, timing.dropDelayMs);

  // Clean up bounce class after audio finishes
  reactionManager.activeTimer = setTimeout(() => {
    dismissReactionOverlay();
  }, timing.totalMs);
}

// ---- Core Navigation ----
function goToPly(plyIdx, { playSound = false, triggerFx = false } = {}) {
  cancelShowMoves();
  dismissReactionOverlay();
  state.retryMode = false;
  state.showBestOverride = false;
  els.retryBanner.classList.add('hidden');
  state.inVariation = false;
  state.variationLastMove = null;
  els.variationBanner.classList.add('hidden');
  els.variationBanner.querySelector('span').textContent = 'Exploring variation';
  state.selectedSq = -1;
  state.legalTargets = [];
  state.userArrows = [];
  state.userHighlights.clear();
  state.activeConceptId = null;
  state.conceptHighlights.clear();
  state.lastEngineLines = [];
  state.bestEngineArrow = null;
  state.humanEngineArrow = null;
  state.humanEloResult = null;
  stockfish.stop();

  const clamped = Math.max(0, Math.min(state.game.plies.length, plyIdx));
  state.ply = clamped;

  const p = clamped > 0 ? state.game.plies[clamped - 1] : null;
  state.liveChess = new Chess(p ? p.fenAfter : state.game.startFen);

  renderBoard(p ? { to: sqIdx(p.to) } : null);
  updateCoachPanel();
  renderHumanCoachPanel();
  renderMoveLists();
  if (reviewGraph) reviewGraph.setActivePly(clamped);
  if (reportGraph) reportGraph.setActivePly(clamped);
  renderAnalysisPanel(false);

  // Update Next button label at end
  els.btnNextMain.textContent = clamped >= state.game.plies.length ? 'Restart Review' : 'Next';

  if (p && (playSound || triggerFx)) {
    // Check modular Tutor Reactions (e.g., "THEEEE ROOOOOOKKK!!" on genuine brilliant rook sacrifices)
    const reactionResult = reactionManager.evaluateMove({ plyData: p, game: state.game });

    if (reactionResult?.shouldTriggerBurst) {
      if (playSound) {
        soundEngine.playBoardMove({
          capture: p.capture,
          castle: p.castle,
          check: p.check,
          promote: p.promote,
          checkmate: p.checkmate
        });
      }
      playTutorReaction(reactionResult.reaction, { plyData: p, playAudio: playSound });
    } else {
      // Keep reaction headline subtly visible on repeat visits without re-shouting!
      if (reactionResult?.reaction) {
        els.coachBubble.className = `coach-bubble ${reactionResult.reaction.bubbleTone || 'tone-hyped'}`;
        els.coachAvatarWrap.innerHTML = getCoachAvatarSVG(reactionResult.reaction.coachMood || 'hyped');
        els.coachMoveLabel.textContent = reactionResult.reaction.coachHeadline;
      }

      if (playSound) {
        soundEngine.playBoardMove({
          capture: p.capture,
          castle: p.castle,
          check: p.check,
          promote: p.promote,
          checkmate: p.checkmate
        });
        const chimeDelay = ['brilliant', 'blunder'].includes(p.classification) ? 185 : 150;
        setTimeout(() => soundEngine.playClassification(p.classification), chimeDelay);
      }
      if (triggerFx) {
        triggerClassificationFX(p.classification, sqIdx(p.to));
      }
    }
  }
}

function stepForward() {
  if (state.ply >= state.game.plies.length) {
    goToPly(0, { playSound: false, triggerFx: false });
  } else {
    goToPly(state.ply + 1, { playSound: true, triggerFx: true });
  }
}

function toggleAutoPlay() {
  if (state.autoPlayTimer) {
    stopAutoPlay();
    return;
  }
  if (state.ply >= state.game.plies.length) goToPly(0);
  els.playIcon.classList.add('hidden');
  els.pauseIcon.classList.remove('hidden');
  els.btnPlay.classList.add('playing');

  const scheduleNext = () => {
    const cur = state.ply > 0 ? state.game.plies[state.ply - 1] : null;
    // Give reactions room to shine during Auto-Play!
    const isRookMoment = cur && reactionManager.getReactionById('the-rook')?.detect({ plyData: cur, game: state.game });
    const isHansMoment = cur && reactionManager.getReactionById('hans-so-smart')?.detect({ plyData: cur, game: state.game });
    const isBlindSpot = cur && reactionManager.getReactionById('hans-blind-spot')?.detect({ plyData: cur, game: state.game });
    const waitMs = isHansMoment ? 6100
      : isRookMoment ? 5350
      : isBlindSpot ? 52500
      : cur?.classification === 'brilliant' ? 2100
      : cur?.classification === 'blunder' ? 1850
      : cur?.classification === 'best' ? 1150
      : 920;

    state.autoPlayTimer = setTimeout(() => {
      if (state.ply >= state.game.plies.length) {
        stopAutoPlay();
        return;
      }
      goToPly(state.ply + 1, { playSound: true, triggerFx: true });
      scheduleNext();
    }, waitMs);
  };
  scheduleNext();
}

function stopAutoPlay() {
  clearTimeout(state.autoPlayTimer);
  state.autoPlayTimer = null;
  els.playIcon.classList.remove('hidden');
  els.pauseIcon.classList.add('hidden');
  els.btnPlay.classList.remove('playing');
}

// ---- Show Moves Animated Line Preview ----
function cancelShowMoves() {
  if (state.showMovesTimer) {
    clearTimeout(state.showMovesTimer);
    state.showMovesTimer = null;
  }
}

function playCalculatedLineByKind(kind) {
  const isHuman = kind === 'human';
  let pvSan = [];
  let label = '';
  let evalTxt = '';

  if (isHuman) {
    if (state.humanEloResult?.pvSan?.length) {
      pvSan = state.humanEloResult.pvSan;
      label = `Human ${state.humanEloResult.elo} Elo Line (Yellow)`;
      evalTxt = formatEval(state.humanEloResult.evalCp, state.humanEloResult.mate);
    } else if (state.lastEngineLines[1]?.pvSan?.length) {
      pvSan = state.lastEngineLines[1].pvSan;
      label = `Human Level Line (Yellow)`;
      evalTxt = formatEval(state.lastEngineLines[1].evalCp, state.lastEngineLines[1].mate);
    }
  } else {
    if (state.lastEngineLines[0]?.pvSan?.length) {
      pvSan = state.lastEngineLines[0].pvSan;
      label = `Best Engine Line (Blue · SF 19 NNUE)`;
      evalTxt = formatEval(state.lastEngineLines[0].evalCp, state.lastEngineLines[0].mate);
    } else if (state.ply > 0 && state.game.plies[state.ply - 1]?.bestPv?.length) {
      pvSan = state.game.plies[state.ply - 1].bestPv;
      label = `Best Line (Blue)`;
      evalTxt = formatEval(state.game.plies[state.ply - 1].evalAfterCp, state.game.plies[state.ply - 1].mateAfter);
    }
  }

  if (!pvSan.length) {
    showToast('Wait a moment for the engine variation to load');
    return;
  }

  stopAutoPlay();
  cancelShowMoves();
  stockfish.stop();

  const startFen = state.liveChess.fen();
  const tempChess = new Chess(startFen);
  // Keep original arrow snapshot clear during animation
  const savedBest = state.bestEngineArrow;
  const savedHuman = state.humanEngineArrow;
  state.bestEngineArrow = null;
  state.humanEngineArrow = null;
  state.inVariation = true;
  els.variationBanner.classList.remove('hidden');
  els.variationBanner.querySelector('span').textContent = label;
  els.coachAvatarWrap.innerHTML = getCoachAvatarSVG(isHuman ? 'thinking' : 'happy');
  els.coachBubble.className = `coach-bubble ${isHuman ? 'tone-inaccuracy' : 'tone-great'}`;
  els.coachBadgeSlot.innerHTML = `<span class="compare-dot ${isHuman ? 'yellow' : 'blue'}" style="width:12px;height:12px"></span>`;
  els.coachMoveLabel.textContent = label;
  if (evalTxt) els.coachEvalPill.textContent = evalTxt;

  let i = 0;
  const stepLine = () => {
    if (i >= pvSan.length) {
      els.coachComment.innerHTML = `Variation complete: <strong>${pvSan.join(' ')}</strong> — click <em>Return to Game</em> to go back.`;
      showToast(`${isHuman ? 'Yellow' : 'Blue'} variation finished`);
      return;
    }
    const san = pvSan[i];
    const m = tempChess.parseSan(san);
    if (!m) {
      els.coachComment.innerHTML = pvSan.slice(0, i).join(' ');
      return;
    }
    tempChess.applyMove(m);
    state.liveChess = tempChess.clone();
    state.variationLastMove = { from: m.from, to: m.to };
    // Highlight current move cleanly inside the Coach bubble!
    const formattedLine = pvSan.map((mv, idx) =>
      idx === i ? `<strong style="background:${isHuman ? '#fef08a' : '#bfdbfe'};padding:0 3px;border-radius:3px">${mv}</strong>` : mv
    ).join(' ');
    els.coachComment.innerHTML = formattedLine;
    renderBoard({ to: m.to });
    soundEngine.playBoardMove({
      capture: !!m.capture,
      castle: !!m.castle,
      check: tempChess.inCheck(),
      promote: !!m.promo
    });
    i++;
    state.showMovesTimer = setTimeout(stepLine, 720);
  };

  // Restore saved banner text helper if exited later
  state._savedArrows = { savedBest, savedHuman };
  stepLine();
}

function playShowMoves() {
  if (state.ply <= 0 || state.inVariation) return;
  const p = state.game.plies[state.ply - 1];
  if (!p || !p.bestPv || !p.bestPv.length) return;
  stopAutoPlay();
  cancelShowMoves();

  const tempChess = new Chess(p.fenBefore);
  state.liveChess = tempChess.clone();
  state.inVariation = true;
  els.variationBanner.classList.remove('hidden');
  els.coachComment.textContent = `Showing best line: ${p.bestPv.join(' ')}`;

  let i = 0;
  const stepLine = () => {
    if (i >= p.bestPv.length) {
      showToast('Line complete — click Return to Game');
      return;
    }
    const san = p.bestPv[i];
    const m = tempChess.parseSan(san);
    if (!m) return;
    tempChess.applyMove(m);
    state.liveChess = tempChess.clone();
    state.variationLastMove = { from: m.from, to: m.to };
    renderBoard({ to: m.to });
    soundEngine.playBoardMove({
      capture: !!m.capture,
      castle: !!m.castle,
      check: tempChess.inCheck()
    });
    i++;
    state.showMovesTimer = setTimeout(stepLine, 720);
  };
  stepLine();
}

// ---- Coach Retry Mode ----
function startRetry() {
  if (state.ply <= 0 || state.inVariation) return;
  const p = state.game.plies[state.ply - 1];
  stopAutoPlay();
  state.retryMode = true;
  state.retryTargetPly = p;
  state.liveChess = new Chess(p.fenBefore);
  state.selectedSq = -1;
  state.legalTargets = [];
  els.retryBanner.classList.remove('hidden');
  els.retryText.textContent = `Try again! Find a better move than ${p.san}.`;
  els.coachComment.textContent = `Your move ${p.san} was a ${CLASSIFICATIONS[p.classification].label}. Drag or click the best move on the board!`;
  renderBoard();
}

// ---- Interactive Board Moves & Drag-and-Drop ----
function executeUserMove(move) {
  if (state.retryMode && state.retryTargetPly) {
    const p = state.retryTargetPly;
    const playedUci = state.liveChess.moveToUci(move);
    if (playedUci === p.bestMove) {
      state.liveChess.applyMove(move);
      state.retryMode = false;
      els.retryBanner.classList.add('hidden');
      state.inVariation = true;
      state.variationLastMove = { from: move.from, to: move.to };
      els.variationBanner.classList.remove('hidden');
      renderBoard({ to: move.to });
      soundEngine.playBoardMove({ capture: !!move.capture, castle: !!move.castle, check: state.liveChess.inCheck() });
      setTimeout(() => soundEngine.playClassification('best'), 60);
      triggerClassificationFX('best', move.to);
      els.coachAvatarWrap.innerHTML = getCoachAvatarSVG('excited');
      els.coachBubble.className = 'coach-bubble tone-best';
      els.coachBadgeSlot.innerHTML = getBadgeSVG('best', 22);
      els.coachMoveLabel.textContent = `${p.bestSan} — Great find!`;
      els.coachComment.textContent = `Nailed it! ${p.bestSan} was the engine’s top recommendation!`;
      showToast('Best move found! ★');
    } else {
      soundEngine.playClassification('mistake');
      els.retryText.textContent = `Not quite — keep looking for a stronger move!`;
      state.selectedSq = -1;
      state.legalTargets = [];
      renderBoard();
    }
    return;
  }

  // Free exploration variation
  const chkAfter = (() => {
    const u = state.liveChess.applyMove(move);
    const c = state.liveChess.inCheck();
    const mate = c && state.liveChess.legalMoves().length === 0;
    return { c, mate };
  })();

  state.inVariation = true;
  state.variationLastMove = { from: move.from, to: move.to };
  state.selectedSq = -1;
  state.legalTargets = [];
  els.variationBanner.classList.remove('hidden');
  renderBoard({ to: move.to });
  soundEngine.playBoardMove({
    capture: !!move.capture,
    castle: !!move.castle,
    check: chkAfter.c,
    promote: !!move.promo,
    checkmate: chkAfter.mate
  });
  updateCoachPanel();
  renderAnalysisPanel(true);
}

function trySelectOrMove(sqIdxVal) {
  const piece = state.liveChess.board[sqIdxVal];
  const existingMove = state.legalTargets.find(m => m.to === sqIdxVal);
  if (existingMove) {
    // Check if promotion picker needed
    const promos = state.legalTargets.filter(m => m.to === sqIdxVal && m.promo);
    if (promos.length > 1) {
      openPromotionPicker(promos);
      return;
    }
    executeUserMove(existingMove);
    return;
  }

  if (piece && pieceColor(piece) === state.liveChess.turn) {
    state.selectedSq = sqIdxVal;
    state.legalTargets = state.liveChess.legalMoves().filter(m => m.from === sqIdxVal);
  } else {
    state.selectedSq = -1;
    state.legalTargets = [];
  }
  renderBoard();
}

function openPromotionPicker(promos) {
  const col = state.liveChess.turn;
  els.promoPicker.innerHTML = promos.map(m =>
    `<button class="promo-opt" data-promo="${m.promo}">${getPieceSVG(col + m.promo.toUpperCase())}</button>`
  ).join('');
  els.promoPicker.classList.remove('hidden');
  els.promoPicker.querySelectorAll('.promo-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      const choice = promos.find(p => p.promo === btn.dataset.promo);
      els.promoPicker.classList.add('hidden');
      if (choice) executeUserMove(choice);
    });
  });
}

function bindBoardEvents() {
  els.board.addEventListener('contextmenu', (e) => e.preventDefault());

  els.board.addEventListener('pointerdown', (e) => {
    const sqEl = e.target.closest('.square');
    if (!sqEl) return;
    const idx = parseInt(sqEl.dataset.sq, 10);

    // Right-click highlight / arrow
    if (e.button === 2) {
      state.rightDragFrom = idx;
      return;
    }
    if (e.button !== 0) return;

    state.userArrows = [];
    state.userHighlights.clear();

    const p = state.liveChess.board[idx];
    if (p && pieceColor(p) === state.liveChess.turn) {
      state.dragSq = idx;
      state.dragMoved = false;
      state.selectedSq = idx;
      state.legalTargets = state.liveChess.legalMoves().filter(m => m.from === idx);
      renderBoard();

      const ghost = document.createElement('div');
      ghost.className = 'dragging-ghost';
      ghost.innerHTML = getPieceSVG(toPieceCode(p));
      ghost.style.left = `${e.clientX}px`;
      ghost.style.top = `${e.clientY}px`;
      document.body.appendChild(ghost);
      state.dragGhost = ghost;
    } else {
      trySelectOrMove(idx);
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (state.dragGhost) {
      state.dragMoved = true;
      state.dragGhost.style.left = `${e.clientX}px`;
      state.dragGhost.style.top = `${e.clientY}px`;
    }
  });

  window.addEventListener('pointerup', (e) => {
    // Handle right-click finish
    if (state.rightDragFrom >= 0 && e.button === 2) {
      const sqEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('.square');
      if (sqEl) {
        const to = parseInt(sqEl.dataset.sq, 10);
        if (to === state.rightDragFrom) {
          if (state.userHighlights.has(to)) state.userHighlights.delete(to);
          else state.userHighlights.add(to);
        } else {
          state.userArrows.push({ from: state.rightDragFrom, to });
        }
        renderBoard();
      }
      state.rightDragFrom = -1;
      return;
    }

    if (state.dragGhost) {
      state.dragGhost.remove();
      state.dragGhost = null;
      const sqEl = document.elementFromPoint(e.clientX, e.clientY)?.closest('.square');
      if (sqEl && state.dragMoved) {
        const to = parseInt(sqEl.dataset.sq, 10);
        if (to !== state.dragSq) {
          const mv = state.legalTargets.find(m => m.to === to);
          if (mv) {
            const promos = state.legalTargets.filter(m => m.to === to && m.promo);
            if (promos.length > 1) openPromotionPicker(promos);
            else executeUserMove(mv);
          }
        }
      }
      state.dragSq = -1;
    }
  });
}

// ---- Tabs, Modals, Popovers ----
function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${tabName}`));
  if (tabName === 'report' && reportGraph) reportGraph.render();
  if (tabName === 'review' && reviewGraph) reviewGraph.render();
  if (tabName === 'analysis') renderAnalysisPanel(false);
}

function loadGame(game) {
  stopAutoPlay();
  dismissReactionOverlay();
  reactionManager.resetGameCooldowns();
  state.game = game;
  $('current-game-short').textContent = game.subtitle ? game.subtitle.split('·')[0].trim() : game.title.slice(0, 18);
  if (reviewGraph) reviewGraph.setData(game.plies, 0);
  if (reportGraph) reportGraph.setData(game.plies, 0);
  renderKeyMoments();
  renderReportTab();
  goToPly(0, { playSound: false, triggerFx: false });
}

function renderGamesModal() {
  const grid = $('games-grid');
  grid.innerHTML = state.games.map(g => `
    <button class="game-choice-card ${state.game?.id === g.id ? 'active-game' : ''}" data-id="${g.id}">
      <div>
        <div class="game-choice-title">${g.title}</div>
        <div class="game-choice-sub">${g.subtitle || g.event} · ${g.plies.length} moves · ${g.result}</div>
      </div>
      ${g.featuredTag ? `<span class="game-choice-tag">${g.featuredTag}</span>` : ''}
    </button>
  `).join('');

  grid.querySelectorAll('.game-choice-card').forEach(btn => {
    btn.addEventListener('click', () => {
      const found = state.games.find(x => x.id === btn.dataset.id);
      if (found) {
        loadGame(found);
        $('modal-games').classList.add('hidden');
        switchTab('review');
        showToast(`Loaded ${found.subtitle || found.title}`);
      }
    });
  });
}

function buildAuditionGrid() {
  const keys = CLASSIFICATION_ORDER;
  const grid = $('audition-grid');
  grid.innerHTML = keys.map(k => {
    const c = CLASSIFICATIONS[k];
    return `<button class="audition-btn" data-snd="${k}" title="Preview ${c.label} SFX & FX">
      ${getBadgeSVG(k, 22)}
      <span>${c.label === 'Inaccuracy' ? 'Inacc.' : c.label === 'Excellent' ? 'Excel.' : c.label}</span>
    </button>`;
  }).join('');

  grid.querySelectorAll('.audition-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.snd;
      soundEngine.ensureContext();
      soundEngine.playClassification(k);
      // Also fire live visual FX preview on the center-ish square!
      const centerSq = state.ply > 0 ? sqIdx(state.game.plies[state.ply - 1].to) : 28;
      triggerClassificationFX(k, centerSq);
    });
  });
}

function bindUI() {
  $('brand-logo').innerHTML = CHESS_LOGO_SVG;

  // Tabs
  document.querySelectorAll('.tab-btn').forEach(b => {
    b.addEventListener('click', () => {
      soundEngine.playClick();
      switchTab(b.dataset.tab);
    });
  });

  // Shared Mode Switcher (Engine Analysis vs Human Coach)
  document.querySelectorAll('.mode-btn').forEach(b => {
    b.addEventListener('click', () => {
      soundEngine.playClick();
      setAnalysisMode(b.dataset.mode);
    });
  });
  $('btn-stop-engine')?.addEventListener('click', () => {
    stockfish.stop();
    els.engineDot.classList.remove('thinking');
    $('btn-stop-engine')?.classList.add('hidden');
  });
  $('sf-depth-select')?.addEventListener('change', () => {
    if (document.querySelector('#tab-analysis')?.classList.contains('active')) {
      renderAnalysisPanel(true);
    }
  });
  $('human-elo-select')?.addEventListener('change', (e) => {
    state.humanElo = parseInt(e.target.value, 10) || 2000;
    const fen = state.liveChess.fen();
    stockfish.analyzeAtElo(fen, { elo: state.humanElo, depth: 10 }).then((hRes) => {
      if (!hRes || state.liveChess.fen() !== fen) return;
      state.humanEloResult = hRes;
      state.humanEngineArrow = hRes.uci;
      renderArrows();
      if (state.analysisMode === 'coach') renderHumanCoachPanel();
    });
    showToast(`Human level set to ${state.humanElo} Elo`);
  });

  // Transport controls
  $('btn-first').addEventListener('click', () => { stopAutoPlay(); goToPly(0); });
  $('btn-prev').addEventListener('click', () => { stopAutoPlay(); goToPly(state.ply - 1, { playSound: true, triggerFx: true }); });
  $('btn-play').addEventListener('click', toggleAutoPlay);
  $('btn-next-icon').addEventListener('click', () => { stopAutoPlay(); stepForward(); });
  $('btn-next-main').addEventListener('click', () => { stopAutoPlay(); stepForward(); });
  $('btn-last').addEventListener('click', () => { stopAutoPlay(); goToPly(state.game.plies.length, { playSound: true, triggerFx: true }); });

  // Coach action chips
  els.btnRetry.addEventListener('click', startRetry);
  $('btn-cancel-retry').addEventListener('click', () => goToPly(state.ply, { playSound: false, triggerFx: false }));
  els.btnShowBest.addEventListener('click', () => {
    state.showBestOverride = true;
    renderArrows();
    const p = state.game.plies[state.ply - 1];
    if (p) showToast(`Best move: ${p.bestSan}`);
  });
  els.btnShowMoves.addEventListener('click', playShowMoves);
  $('btn-exit-variation').addEventListener('click', () => goToPly(state.ply));

  // Analysis controls
  $('chk-best-arrow').addEventListener('change', (e) => {
    state.showBestArrow = e.target.checked;
    renderArrows();
  });
  $('chk-auto-sound').addEventListener('change', (e) => {
    soundEngine.moveSounds = e.target.checked;
    $('snd-board').checked = e.target.checked;
  });
  $('btn-run-deep').addEventListener('click', () => renderAnalysisPanel(true));
  $('btn-copy-fen').addEventListener('click', () => {
    navigator.clipboard?.writeText(els.fenInput.value).catch(() => {});
    showToast('FEN copied to clipboard');
  });

  // Left rail buttons & modals
  const openGames = () => { renderGamesModal(); $('modal-games').classList.remove('hidden'); };
  $('nav-games').addEventListener('click', openGames);
  $('btn-open-games').addEventListener('click', openGames);
  $('nav-import').addEventListener('click', () => $('modal-import').classList.remove('hidden'));
  $('btn-switch-to-import').addEventListener('click', () => {
    $('modal-games').classList.add('hidden');
    $('modal-import').classList.remove('hidden');
  });
  $('nav-flip').addEventListener('click', () => {
    state.flipped = !state.flipped;
    renderBoard();
    const p = state.ply > 0 ? state.game.plies[state.ply - 1] : null;
    updateEvalBar(p ? p.evalAfterCp : 30, p ? p.mateAfter : null);
  });

  $('nav-fx').addEventListener('click', () => {
    state.fxEnabled = !state.fxEnabled;
    $('snd-fx').checked = state.fxEnabled;
    $('nav-fx').querySelector('span').textContent = state.fxEnabled ? 'FX On' : 'FX Off';
    $('nav-fx').classList.toggle('muted', !state.fxEnabled);
    showToast(state.fxEnabled ? 'Visual effects enabled' : 'Visual effects disabled');
  });

  $('nav-sound').addEventListener('click', () => {
    $('popover-theme').classList.add('hidden');
    $('popover-sound').classList.toggle('hidden');
  });
  $('btn-close-sound').addEventListener('click', () => $('popover-sound').classList.add('hidden'));

  $('nav-theme').addEventListener('click', () => {
    $('popover-sound').classList.add('hidden');
    $('popover-theme').classList.toggle('hidden');
  });
  $('btn-close-theme').addEventListener('click', () => $('popover-theme').classList.add('hidden'));

  document.querySelectorAll('.theme-swatch').forEach(btn => {
    btn.addEventListener('click', () => {
      document.body.className = btn.dataset.theme;
      document.querySelectorAll('.theme-swatch').forEach(x => x.classList.toggle('active', x === btn));
    });
  });

  // Sound popover inputs
  const syncSoundUI = () => {
    $('sound-icon-on').classList.toggle('hidden', !soundEngine.enabled);
    $('sound-icon-off').classList.toggle('hidden', soundEngine.enabled);
    $('nav-sound').classList.toggle('muted', !soundEngine.enabled);
  };
  $('snd-master').addEventListener('change', (e) => { soundEngine.enabled = e.target.checked; syncSoundUI(); });
  $('snd-board').addEventListener('change', (e) => { soundEngine.moveSounds = e.target.checked; $('chk-auto-sound').checked = e.target.checked; });
  $('snd-review').addEventListener('change', (e) => { soundEngine.reviewSounds = e.target.checked; });
  $('snd-fx').addEventListener('change', (e) => {
    state.fxEnabled = e.target.checked;
    $('nav-fx').querySelector('span').textContent = state.fxEnabled ? 'FX On' : 'FX Off';
  });
  $('snd-reactions').addEventListener('change', (e) => {
    reactionManager.enabled = e.target.checked;
    showToast(reactionManager.enabled ? 'Tutor hype reactions ON' : 'Tutor hype reactions OFF');
  });
  $('btn-test-rook-reaction').addEventListener('click', () => {
    const rook = reactionManager.getReactionById('the-rook');
    if (rook) {
      $('popover-sound').classList.add('hidden');
      playTutorReaction(rook, { plyData: state.ply > 0 ? state.game.plies[state.ply - 1] : null, playAudio: true });
    }
  });

  const syncRookClipUI = () => {
    const meta = getCustomReactionAudioMeta('the-rook');
    const lbl = $('rook-audio-label');
    const uploadBtn = lbl.closest('.voice-upload-btn');
    const clearBtn = $('btn-clear-rook-audio');
    if (meta) {
      lbl.textContent = `Voice: ${meta.fileName}`;
      uploadBtn.classList.add('has-clip');
      clearBtn.classList.remove('hidden');
    } else {
      lbl.textContent = 'Load Custom Voice Clip';
      uploadBtn.classList.remove('has-clip');
      clearBtn.classList.add('hidden');
    }
  };

  $('rook-audio-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await saveCustomReactionAudio('the-rook', file);
      syncRookClipUI();
      showToast(`Loaded "${file.name}" for THE ROOK!!`);
    } catch (err) {
      console.error(err);
      showToast('Could not load audio file');
    } finally {
      e.target.value = '';
    }
  });

  $('btn-clear-rook-audio').addEventListener('click', async () => {
    await clearCustomReactionAudio('the-rook');
    syncRookClipUI();
    showToast('Custom voice clip removed');
  });

  initCustomReactionAudio().then(syncRookClipUI);
  $('snd-volume').addEventListener('input', (e) => {
    const v = parseInt(e.target.value, 10);
    soundEngine.volume = v / 100;
    $('snd-volume-val').textContent = `${v}%`;
  });

  // Close modals
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => $(btn.dataset.close).classList.add('hidden'));
  });
  document.querySelectorAll('.modal-backdrop').forEach(bd => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) bd.classList.add('hidden');
    });
  });

  // PGN import flow
  $('btn-fill-sample-pgn').addEventListener('click', () => {
    $('pgn-textarea').value = SAMPLE_PGN;
  });
  $('btn-start-pgn-review').addEventListener('click', async () => {
    const raw = $('pgn-textarea').value.trim();
    if (!raw) {
      showToast('Please paste a PGN first');
      return;
    }
    const parsed = parsePGN(raw);
    if (!parsed.moves.length) {
      showToast('No valid chess moves detected in PGN');
      return;
    }
    const depth = parseInt($('import-depth').value, 10) || 2;
    const prog = $('import-progress');
    const fill = $('progress-fill');
    const lbl = $('progress-label');
    const btn = $('btn-start-pgn-review');
    prog.classList.remove('hidden');
    btn.disabled = true;
    btn.textContent = 'Reviewing...';

    try {
      const reviewed = await reviewGameAsync(parsed, depth, (pct, done, total) => {
        fill.style.width = `${pct}%`;
        lbl.textContent = `Analyzing move ${done} / ${total}...`;
      });
      state.games.unshift(reviewed);
      loadGame(reviewed);
      $('modal-import').classList.add('hidden');
      switchTab('review');
      showToast(`Review complete! (${reviewed.stats.accuracy.w}% vs ${reviewed.stats.accuracy.b}%)`);
    } catch (err) {
      console.error(err);
      showToast('Error reviewing PGN');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Start Review';
      prog.classList.add('hidden');
      fill.style.width = '0%';
    }
  });

  // Keyboard shortcuts (authentic Chess.com navigation)
  window.addEventListener('keydown', (e) => {
    if (['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); stopAutoPlay(); stepForward(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stopAutoPlay(); goToPly(state.ply - 1, { playSound: true, triggerFx: true }); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); stopAutoPlay(); goToPly(0); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); stopAutoPlay(); goToPly(state.game.plies.length, { playSound: true, triggerFx: true }); }
    else if (e.key === ' ') { e.preventDefault(); toggleAutoPlay(); }
    else if (e.key.toLowerCase() === 'f') { $('nav-flip').click(); }
    else if (e.key.toLowerCase() === 'm') {
      soundEngine.enabled = !soundEngine.enabled;
      $('snd-master').checked = soundEngine.enabled;
      syncSoundUI();
      showToast(soundEngine.enabled ? 'Sound unmuted' : 'Sound muted');
    }
  });
}

// ---- Boot ----
function init() {
  bindUI();
  bindBoardEvents();
  buildAuditionGrid();

  reviewGraph = new EvalGraph($('eval-graph-review'), {
    onSelectPly: (ply) => { stopAutoPlay(); goToPly(ply, { playSound: true, triggerFx: true }); }
  });
  reportGraph = new EvalGraph($('eval-graph-report'), {
    onSelectPly: (ply) => { stopAutoPlay(); goToPly(ply, { playSound: true, triggerFx: true }); }
  });

  // Load iconic Opera Game right away
  loadGame(state.games[0]);
}

init();
