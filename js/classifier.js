// Chess.com-inspired Expected Points (Win%) model, Classification V2 engine,
// CAPS2-inspired accuracy score, Game Rating estimator, Opening detector,
// and natural-language Coach commentary generator.

import { Chess, analyzePosition, isPieceSacrifice, classifyTimeControl, START_FEN } from './chess-engine.js?v=meow11';

// Common ECO opening book prefixes for accurate Book detection
export const OPENING_BOOK = [
  { eco: 'C41', name: "Philidor Defense: Morphy's Line", moves: ['e4', 'e5', 'Nf3', 'd6', 'd4'] },
  { eco: 'C41', name: 'Philidor Defense', moves: ['e4', 'e5', 'Nf3', 'd6'] },
  { eco: 'C50', name: 'Italian Game: Giuoco Piano', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'] },
  { eco: 'C55', name: 'Italian Game: Two Knights Defense', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'] },
  { eco: 'C50', name: 'Italian Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { eco: 'C60', name: 'Ruy Lopez', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  { eco: 'C45', name: 'Scotch Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'] },
  { eco: 'C20', name: "King's Pawn Opening", moves: ['e4', 'e5'] },
  { eco: 'B54', name: 'Sicilian Defense: Prins Variation', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'f3', 'e5'] },
  { eco: 'B50', name: 'Sicilian Defense: Open', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4'] },
  { eco: 'B20', name: 'Sicilian Defense', moves: ['e4', 'c5'] },
  { eco: 'C00', name: 'French Defense', moves: ['e4', 'e6'] },
  { eco: 'B10', name: 'Caro-Kann Defense', moves: ['e4', 'c6'] },
  { eco: 'D85', name: "Grünfeld Defense: Exchange", moves: ['Nf3', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'd4', 'O-O'] },
  { eco: 'A15', name: "Réti Opening: King's Indian Attack", moves: ['Nf3', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'd4'] },
  { eco: 'A04', name: 'Réti Opening', moves: ['Nf3', 'Nf6'] },
  { eco: 'D30', name: "Queen's Gambit Declined", moves: ['d4', 'd5', 'c4', 'e6'] },
  { eco: 'D20', name: "Queen's Gambit Accepted", moves: ['d4', 'd5', 'c4', 'dxc4'] },
  { eco: 'D10', name: 'Slav Defense', moves: ['d4', 'd5', 'c4', 'c6'] },
  { eco: 'D02', name: 'London System', moves: ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4'] },
  { eco: 'D00', name: "Queen's Pawn Game", moves: ['d4', 'd5'] },
  { eco: 'B07', name: 'Pirc Defense', moves: ['e4', 'd6', 'd4', 'Nf6'] },
  { eco: 'B01', name: 'Scandinavian Defense', moves: ['e4', 'd5'] },
  { eco: 'A10', name: 'English Opening', moves: ['c4'] }
];

// Open logistic expected points formula (0..1 from White's perspective)
export function cpToExpectedPoints(cp, mate = null) {
  if (mate !== null && mate !== undefined) {
    if (mate === 0) return cp > 0 ? 1.0 : cp < 0 ? 0.0 : 0.5;
    return mate > 0 ? 0.998 : 0.002;
  }
  const clamped = Math.max(-2500, Math.min(2500, cp));
  return 0.5 + 0.5 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

export function formatEval(cp, mate = null) {
  if (mate !== null && mate !== undefined) {
    if (mate === 0) return '#';
    return (mate > 0 ? '+M' : '-M') + Math.abs(mate);
  }
  const val = cp / 100;
  if (Math.abs(val) < 0.05) return '0.0';
  return (val > 0 ? '+' : '') + val.toFixed(1);
}

export function moveAccuracyFromDelta(deltaP) {
  const lossPct = Math.max(0, deltaP * 100);
  const raw = 103.1668 * Math.exp(-0.04354 * lossPct) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

// Compute game-level CAPS2-inspired accuracy from list of analyzed plies
export function computeSummaryStats(plies, baseWhiteElo = null, baseBlackElo = null) {
  const counts = {
    w: {},
    b: {}
  };
  const keys = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];
  for (const k of keys) { counts.w[k] = 0; counts.b[k] = 0; }

  const accs = { w: [], b: [] };
  const phase = {
    w: { opening: [], middlegame: [], endgame: [] },
    b: { opening: [], middlegame: [], endgame: [] }
  };

  for (const p of plies) {
    const col = p.color;
    counts[col][p.classification] = (counts[col][p.classification] || 0) + 1;

    const clsBaseline = {
      brilliant: 100,
      great: 100,
      best: 100,
      book: 100,
      excellent: 93,
      good: 84,
      inaccuracy: 64,
      mistake: 42,
      miss: 36,
      blunder: 14
    }[p.classification] ?? 80;

    const deltaAcc = moveAccuracyFromDelta(p.deltaP || 0);
    const a = ['book', 'brilliant', 'great', 'best'].includes(p.classification)
      ? 100
      : Math.min(deltaAcc, clsBaseline) * 0.65 + clsBaseline * 0.35;
    accs[col].push(a);

    const bucket = p.ply <= 14 ? 'opening' : p.ply <= 40 ? 'middlegame' : 'endgame';
    phase[col][bucket].push(a);
  }

  const blend = (arr) => {
    if (!arr.length) return 0;
    const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
    const clamped = arr.map(v => Math.max(12, v));
    const harm = clamped.length / clamped.reduce((s, v) => s + 1 / v, 0);
    return Math.round(Math.min(99.9, Math.max(10, mean * 0.62 + harm * 0.38)) * 10) / 10;
  };

  const wAcc = blend(accs.w);
  const bAcc = blend(accs.b);

  const phaseRating = (arr) => {
    if (!arr.length) return '—';
    const avg = arr.reduce((s, v) => s + v, 0) / arr.length;
    if (avg >= 90) return 'Great';
    if (avg >= 78) return 'Good';
    if (avg >= 62) return 'Okay';
    return 'Needs Work';
  };

  const estimateRating = (acc, baseElo, oppElo) => {
    const anchor = baseElo || oppElo || 1500;
    const perf = Math.round(Math.max(400, Math.min(3200,
      500 + (acc / 100) * 2150 + (anchor - 1500) * 0.25
    )) / 50) * 50;
    return perf;
  };

  return {
    counts,
    accuracy: { w: wAcc, b: bAcc },
    gameRating: {
      w: estimateRating(wAcc, baseWhiteElo, baseBlackElo),
      b: estimateRating(bAcc, baseBlackElo, baseWhiteElo)
    },
    phases: {
      w: {
        opening: phaseRating(phase.w.opening),
        middlegame: phaseRating(phase.w.middlegame),
        endgame: phaseRating(phase.w.endgame)
      },
      b: {
        opening: phaseRating(phase.b.opening),
        middlegame: phaseRating(phase.b.middlegame),
        endgame: phaseRating(phase.b.endgame)
      }
    }
  };
}

export function detectOpening(sanHistory) {
  let best = { eco: 'A00', name: 'Uncommon Opening' };
  let bestLen = 0;
  for (const op of OPENING_BOOK) {
    if (op.moves.length > sanHistory.length) continue;
    let match = true;
    for (let i = 0; i < op.moves.length; i++) {
      if (sanHistory[i] !== op.moves[i]) { match = false; break; }
    }
    if (match && op.moves.length > bestLen) {
      bestLen = op.moves.length;
      best = { eco: op.eco, name: op.name, depth: op.moves.length };
    }
  }
  return best;
}

export function buildCoachComment({ san, classification, bestSan, evalAfterCp, mateAfter, prevOppClass, isSac, deltaP }) {
  const evalTxt = formatEval(evalAfterCp, mateAfter);
  switch (classification) {
    case 'brilliant':
      return isSac
        ? `${san} is Brilliant! A bold sacrifice that destroys the opponent’s defenses (${evalTxt}).`
        : `${san} is Brilliant! A jaw-dropping tactical stroke that takes over the game (${evalTxt}).`;
    case 'great':
      return `${san} is a Great move — finding the only winning idea in a razor-sharp position!`;
    case 'best':
      return mateAfter !== null && Math.abs(mateAfter) > 0
        ? `${san} is the Best move, driving straight toward forced checkmate (${evalTxt}).`
        : `${san} is the Best move according to the engine (${evalTxt}).`;
    case 'excellent':
      return `${san} is Excellent — practically matching the engine’s top choice.`;
    case 'good':
      return bestSan && bestSan !== san
        ? `${san} is a Good move, though ${bestSan} was slightly more precise.`
        : `${san} is a solid, reliable move.`;
    case 'book':
      return `${san} is a standard Book move from established opening theory.`;
    case 'inaccuracy':
      return `${san} is an Inaccuracy. ${bestSan ? `${bestSan} kept better control.` : 'A slightly stronger continuation was available.'}`;
    case 'mistake':
      return `${san} is a Mistake, dropping key momentum (${evalTxt}). ${bestSan ? `Better was ${bestSan}.` : ''}`;
    case 'miss':
      return prevOppClass === 'blunder'
        ? `${san} is a Miss! Your opponent blundered, and ${bestSan || 'a crushing reply'} won on the spot.`
        : `${san} is a Miss — a concrete tactical opportunity slipped away.`;
    case 'blunder':
      return deltaP > 0.35 || (mateAfter !== null && mateAfter !== 0)
        ? `${san} is a critical Blunder! The evaluation swung sharply to ${evalTxt}. ${bestSan ? `${bestSan} was needed.` : ''}`
        : `${san} is a Blunder, giving away significant advantage (${evalTxt}). ${bestSan ? `Try finding ${bestSan}.` : ''}`;
    default:
      return `${san} keeps the game moving (${evalTxt}).`;
  }
}

// Classify a single move from pre/post evaluation + MultiPV context
export function classifyMove({
  san,
  moveObj,
  chessBefore,
  isBook,
  beforeAnalysis,
  afterAnalysis,
  prevOppDeltaP = 0,
  prevOppClass = null
}) {
  const color = chessBefore.turn;
  const sign = color === 'w' ? 1 : -1;

  const pBeforeWhite = cpToExpectedPoints(beforeAnalysis.evalCp, beforeAnalysis.mate);
  const pAfterWhite = cpToExpectedPoints(afterAnalysis.evalCp, afterAnalysis.mate);
  const pBefore = color === 'w' ? pBeforeWhite : 1 - pBeforeWhite;
  const pAfter = color === 'w' ? pAfterWhite : 1 - pAfterWhite;
  const deltaP = Math.max(0, pBefore - pAfter);

  const bestLine = beforeAnalysis.lines[0];
  const secondLine = beforeAnalysis.lines[1];
  const bestSan = bestLine ? bestLine.san : san;
  const isTopMove = bestSan === san;

  // Check if moving side achieves a sacrifice
  const sac = isPieceSacrifice(chessBefore, moveObj);
  const gapToSecond = (bestLine && secondLine)
    ? Math.max(0,
        (color === 'w' ? cpToExpectedPoints(bestLine.scoreCp, bestLine.mate) : 1 - cpToExpectedPoints(bestLine.scoreCp, bestLine.mate)) -
        (color === 'w' ? cpToExpectedPoints(secondLine.scoreCp, secondLine.mate) : 1 - cpToExpectedPoints(secondLine.scoreCp, secondLine.mate))
      )
    : 0;

  let classification = 'good';

  if (isBook) {
    classification = 'book';
  } else if (sac && deltaP <= 0.03 && pAfter >= 0.48 && pBefore < 0.94) {
    classification = 'brilliant';
  } else if (isTopMove && gapToSecond >= 0.14 && pAfter >= 0.50 && pBefore < 0.92) {
    classification = 'great';
  } else if (isTopMove || deltaP <= 0.004) {
    classification = 'best';
  } else if (prevOppDeltaP >= 0.12 && deltaP >= 0.10) {
    classification = 'miss';
  } else if (deltaP <= 0.02) {
    classification = 'excellent';
  } else if (deltaP <= 0.05) {
    classification = 'good';
  } else if (deltaP <= 0.10) {
    classification = 'inaccuracy';
  } else if (deltaP <= 0.20) {
    classification = 'mistake';
  } else {
    classification = 'blunder';
  }

  return {
    classification,
    deltaP,
    pBefore,
    pAfter,
    bestSan,
    bestMove: bestLine ? bestLine.uci : null,
    bestPv: bestLine ? bestLine.pvSan : [san],
    lines: beforeAnalysis.lines.map(l => ({
      san: l.san,
      uci: l.uci,
      evalCp: l.scoreCp,
      mate: l.mate,
      pvSan: l.pvSan
    })),
    evalAfterCp: afterAnalysis.evalCp,
    mateAfter: afterAnalysis.mate,
    evalBeforeCp: beforeAnalysis.evalCp,
    mateBefore: beforeAnalysis.mate,
    isSacrifice: sac,
    coachText: buildCoachComment({
      san,
      classification,
      bestSan,
      evalAfterCp: afterAnalysis.evalCp,
      mateAfter: afterAnalysis.mate,
      prevOppClass,
      isSac: sac,
      deltaP
    })
  };
}

// Run full asynchronous analysis on any parsed PGN game (yields to UI for smooth progress bar!)
export async function reviewGameAsync(
  { headers, moves, moveClocks = [], timeControl = '', timeControlType = null },
  depth = 2,
  onProgress = null
) {
  const chess = new Chess(headers.FEN || START_FEN);
  const plies = [];
  const sanHistory = [];
  let prevOppDeltaP = 0;
  let prevOppClass = null;
  const resolvedTc = timeControl || headers.TimeControl || '';
  const resolvedTcType = timeControlType || classifyTimeControl(resolvedTc, headers.Event || '');

  let beforeAnalysis = analyzePosition(chess.fen(), depth, 3);

  for (let i = 0; i < moves.length; i++) {
    const sanRaw = moves[i];
    const m = chess.parseSan(sanRaw);
    if (!m) break;

    const fenBefore = chess.fen();
    const legal = chess.legalMoves();
    const san = chess.moveToSan(m, legal);
    const uci = chess.moveToUci(m);
    const color = chess.turn;
    const moveNumber = chess.fullmove;
    const chessBefore = chess.clone();

    sanHistory.push(san.replace(/[+#]/g, ''));
    const openingMatch = detectOpening(sanHistory);
    const isBook = i < 8 && openingMatch.depth === sanHistory.length;

    const u = chess.applyMove(m);
    const fenAfter = chess.fen();
    const inCheck = chess.inCheck();
    const isCheckmate = inCheck && chess.legalMoves().length === 0;

    // Slight fast depth bump on mate/endgame isn't needed for responsive feel
    const afterAnalysis = isCheckmate
      ? { evalCp: color === 'w' ? 30000 : -30000, mate: 0, lines: [], bestMove: null }
      : analyzePosition(fenAfter, depth, 3);

    const res = classifyMove({
      san,
      moveObj: m,
      chessBefore,
      isBook,
      beforeAnalysis,
      afterAnalysis,
      prevOppDeltaP,
      prevOppClass
    });

    plies.push({
      ply: i + 1,
      moveNumber,
      color,
      san,
      uci,
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      capture: !!m.capture,
      castle: !!m.castle,
      promote: !!m.promo,
      check: inCheck,
      checkmate: isCheckmate,
      clockSec: moveClocks[i] ?? null,
      fenBefore,
      fenAfter,
      ...res
    });

    prevOppDeltaP = res.deltaP;
    prevOppClass = res.classification;
    beforeAnalysis = afterAnalysis;

    if (onProgress) {
      onProgress(Math.round(((i + 1) / moves.length) * 100), i + 1, moves.length);
    }
    // Yield to browser paint loop
    await new Promise(r => setTimeout(r, 8));
  }

  const opening = detectOpening(sanHistory);
  const stats = computeSummaryStats(
    plies,
    headers.WhiteElo ? parseInt(headers.WhiteElo, 10) : 1500,
    headers.BlackElo ? parseInt(headers.BlackElo, 10) : 1500
  );

  return {
    id: 'imported-' + Date.now(),
    title: `${headers.White || 'White'} vs ${headers.Black || 'Black'}`,
    event: headers.Event || 'Imported Game',
    date: headers.Date || '',
    white: { name: headers.White || 'White', rating: headers.WhiteElo ? parseInt(headers.WhiteElo, 10) : null },
    black: { name: headers.Black || 'Black', rating: headers.BlackElo ? parseInt(headers.BlackElo, 10) : null },
    result: headers.Result || '*',
    opening: `${opening.eco}: ${opening.name}`,
    timeControl: resolvedTc,
    timeControlType: resolvedTcType,
    startFen: headers.FEN || START_FEN,
    plies,
    stats,
    summary: `Analyzed ${plies.length} moves locally with Expected Points classification.`
  };
}
