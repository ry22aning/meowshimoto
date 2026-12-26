// Human Coach Mode — Established Chess Principles Analyzer
// Covers: Pawn Structure (doubled, isolated, backward, passed, islands, center),
// Weak Squares & Outposts, Open/Half-Open Files, Piece Activity & Bishop Quality,
// King Safety, Space Advantage, Color Complexes, Prophylaxis, Positional Compensation,
// Principle Violations (vs. why a move still works), and Objective Best vs. Practical Human Pick.

import { Chess, pieceColor, pieceType, sqName, isPieceSacrifice } from './chess-engine.js?v=meow11';
import { formatEval, cpToExpectedPoints } from './classifier.js?v=meow11';

const FILES = 'abcdefgh';

function sqColor(idx) {
  const r = idx >> 3;
  const c = idx & 7;
  return (r + c) % 2 === 0 ? 'light' : 'dark';
}

function getPawnsByFile(chess, color) {
  const byFile = Array.from({ length: 8 }, () => []);
  const target = color === 'w' ? 'P' : 'p';
  for (let i = 0; i < 64; i++) {
    if (chess.board[i] === target) {
      byFile[i & 7].push(i);
    }
  }
  return byFile;
}

// Check if an enemy pawn can EVER attack square `sq` (from current rank backward toward enemy base)
function canEnemyPawnAttack(chess, sq, enemyColor) {
  const r = sq >> 3;
  const c = sq & 7;
  const enemyPawn = enemyColor === 'w' ? 'P' : 'p';
  for (const dc of [-1, 1]) {
    const nc = c + dc;
    if (nc < 0 || nc > 7) continue;
    if (enemyColor === 'b') {
      // Black pawns move down (increasing rank index): they can attack `sq` from ranks 0..r-1
      for (let nr = 0; nr < r; nr++) {
        if (chess.board[nr * 8 + nc] === enemyPawn) return true;
      }
    } else {
      // White pawns move up (decreasing rank index): they can attack `sq` from ranks r+1..7
      for (let nr = r + 1; nr < 8; nr++) {
        if (chess.board[nr * 8 + nc] === enemyPawn) return true;
      }
    }
  }
  return false;
}

function isProtectedByFriendlyPawn(chess, sq, color) {
  const r = sq >> 3;
  const c = sq & 7;
  const pawn = color === 'w' ? 'P' : 'p';
  const pr = color === 'w' ? r + 1 : r - 1;
  if (pr < 0 || pr > 7) return false;
  if (c > 0 && chess.board[pr * 8 + c - 1] === pawn) return true;
  if (c < 7 && chess.board[pr * 8 + c + 1] === pawn) return true;
  return false;
}

function analyzePawnStructure(chess, color) {
  const enemy = color === 'w' ? 'b' : 'w';
  const myFiles = getPawnsByFile(chess, color);
  const enFiles = getPawnsByFile(chess, enemy);

  const doubled = [];
  const isolated = [];
  const backward = [];
  const passed = [];
  let islands = 0;
  let inIsland = false;
  let centralControl = 0;
  const centerSqs = new Set([27, 28, 35, 36]); // d5, e5, d4, e4

  for (let f = 0; f < 8; f++) {
    const pawns = myFiles[f];
    if (pawns.length > 0) {
      if (!inIsland) { islands++; inIsland = true; }
    } else {
      inIsland = false;
    }

    if (pawns.length >= 2) doubled.push(...pawns);

    const hasAdj = (f > 0 && myFiles[f - 1].length > 0) || (f < 7 && myFiles[f + 1].length > 0);
    if (!hasAdj && pawns.length > 0) isolated.push(...pawns);

    for (const sq of pawns) {
      if (centerSqs.has(sq)) centralControl++;
      const r = sq >> 3;

      // Passed pawn check (no enemy pawn on same or adjacent file ahead)
      let isPassed = true;
      for (const df of [-1, 0, 1]) {
        const nf = f + df;
        if (nf < 0 || nf > 7) continue;
        for (const esq of enFiles[nf]) {
          const er = esq >> 3;
          if ((color === 'w' && er < r) || (color === 'b' && er > r)) {
            isPassed = false;
            break;
          }
        }
        if (!isPassed) break;
      }
      if (isPassed) passed.push(sq);

      // Backward pawn: not passed, not isolated, no friendly pawn beside/behind on adjacent files, and stop square attacked by enemy pawn
      if (!isPassed && hasAdj) {
        let hasSupportBehind = false;
        for (const df of [-1, 1]) {
          const nf = f + df;
          if (nf < 0 || nf > 7) continue;
          for (const fsq of myFiles[nf]) {
            const fr = fsq >> 3;
            if ((color === 'w' && fr >= r) || (color === 'b' && fr <= r)) {
              hasSupportBehind = true;
            }
          }
        }
        const stopSq = color === 'w' ? (r - 1) * 8 + f : (r + 1) * 8 + f;
        const stopAttacked = stopSq >= 0 && stopSq < 64 && canEnemyPawnAttack(chess, stopSq, enemy) &&
          (() => {
            const sr = stopSq >> 3;
            const sc = stopSq & 7;
            const ep = enemy === 'w' ? 'P' : 'p';
            const er = enemy === 'w' ? sr + 1 : sr - 1;
            if (er < 0 || er > 7) return false;
            return (sc > 0 && chess.board[er * 8 + sc - 1] === ep) || (sc < 7 && chess.board[er * 8 + sc + 1] === ep);
          })();
        if (!hasSupportBehind && stopAttacked) backward.push(sq);
      }
    }
  }

  return { doubled, isolated, backward, passed, islands, centralControl };
}

function analyzeWeakSquaresAndOutposts(chess, color) {
  const enemy = color === 'w' ? 'b' : 'w';
  const weakSquares = [];
  const outposts = [];
  const enemyOutposts = [];

  // Examine central/advanced zone ranks 3..6 (indices 2..5)
  for (let r = 2; r <= 5; r++) {
    for (let c = 1; c <= 6; c++) {
      const sq = r * 8 + c;
      const inMyHalf = color === 'w' ? r >= 4 : r <= 3;
      const inEnemyHalf = !inMyHalf;

      // Hole in MY camp: no friendly pawn can ever defend it
      if (inMyHalf && !canEnemyPawnAttack(chess, sq, color)) {
        const p = chess.board[sq];
        if (p && pieceColor(p) === enemy && (pieceType(p) === 'n' || pieceType(p) === 'b')) {
          enemyOutposts.push(sq);
        } else {
          weakSquares.push(sq);
        }
      }

      // Strong outpost FOR ME in enemy camp
      if (inEnemyHalf && !canEnemyPawnAttack(chess, sq, enemy) && isProtectedByFriendlyPawn(chess, sq, color)) {
        const p = chess.board[sq];
        if (p && pieceColor(p) === color && (pieceType(p) === 'n' || pieceType(p) === 'b')) {
          outposts.push({ sq, occupied: true, piece: pieceType(p).toUpperCase() });
        } else if (!p) {
          outposts.push({ sq, occupied: false, piece: null });
        }
      }
    }
  }
  return { weakSquares, outposts, enemyOutposts };
}

function analyzeFiles(chess, color) {
  const enemy = color === 'w' ? 'b' : 'w';
  const myFiles = getPawnsByFile(chess, color);
  const enFiles = getPawnsByFile(chess, enemy);

  const openFiles = [];
  const halfOpenFiles = [];
  const myRooksOnOpen = [];
  const rookSqs = [];

  const rChar = color === 'w' ? 'R' : 'r';
  for (let i = 0; i < 64; i++) {
    if (chess.board[i] === rChar) rookSqs.push(i);
  }

  for (let f = 0; f < 8; f++) {
    if (myFiles[f].length === 0 && enFiles[f].length === 0) {
      openFiles.push(f);
    } else if (myFiles[f].length === 0 && enFiles[f].length > 0) {
      halfOpenFiles.push(f);
    }
  }

  for (const rsq of rookSqs) {
    const f = rsq & 7;
    if (openFiles.includes(f) || halfOpenFiles.includes(f)) myRooksOnOpen.push(rsq);
  }

  const doubledRooks = rookSqs.length >= 2 && (rookSqs[0] & 7) === (rookSqs[1] & 7);
  const onSeventh = rookSqs.some(sq => (color === 'w' ? (sq >> 3) === 1 : (sq >> 3) === 6));

  return { openFiles, halfOpenFiles, myRooksOnOpen, doubledRooks, onSeventh, rookSqs };
}

function analyzeKingSafety(chess, color) {
  const enemy = color === 'w' ? 'b' : 'w';
  const ksq = chess.kingSquare(color);
  if (ksq < 0) return { score: 0, label: 'Unknown', shelterMissing: 0, attackers: 0, uncastled: false };
  const kr = ksq >> 3;
  const kc = ksq & 7;

  const isStartCenter = color === 'w' ? (kr === 7 && kc >= 3 && kc <= 5) : (kr === 0 && kc >= 3 && kc <= 5);
  const hasCastledRights = color === 'w' ? (chess.castling.K || chess.castling.Q) : (chess.castling.k || chess.castling.q);

  // Pawn shelter check (when castled or on corner flanks)
  let shelterCount = 0;
  let shelterChecked = 0;
  const myPawn = color === 'w' ? 'P' : 'p';
  const shelterDir = color === 'w' ? -1 : 1;
  if (kc <= 2 || kc >= 5) {
    for (const dc of [-1, 0, 1]) {
      const nc = kc + dc;
      if (nc < 0 || nc > 7) continue;
      shelterChecked++;
      const r1 = kr + shelterDir;
      const r2 = kr + shelterDir * 2;
      if ((r1 >= 0 && r1 < 8 && chess.board[r1 * 8 + nc] === myPawn) ||
          (r2 >= 0 && r2 < 8 && chess.board[r2 * 8 + nc] === myPawn)) {
        shelterCount++;
      }
    }
  }
  const shelterMissing = Math.max(0, shelterChecked - shelterCount);

  // Attackers touching king ring
  let attackers = 0;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const nr = kr + dr, nc = kc + dc;
      if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
      if (chess.isAttacked(nr * 8 + nc, enemy)) attackers++;
    }
  }

  let score = 100 - shelterMissing * 18 - attackers * 11 - (isStartCenter && !hasCastledRights ? 22 : 0);
  score = Math.max(0, Math.min(100, score));
  const label = score >= 82 ? 'Safe' : score >= 58 ? 'Slightly Exposed' : score >= 36 ? 'Vulnerable' : 'Under Siege';
  return { score, label, shelterMissing, attackers, uncastled: isStartCenter && hasCastledRights, ksq };
}

function analyzeBishopsAndColorComplex(chess, color) {
  const myPawn = color === 'w' ? 'P' : 'p';
  const myBishop = color === 'w' ? 'B' : 'b';
  let pawnsLight = 0, pawnsDark = 0;
  let bishopsLight = 0, bishopsDark = 0;

  for (let i = 0; i < 64; i++) {
    if (chess.board[i] === myPawn) {
      if (sqColor(i) === 'light') pawnsLight++;
      else pawnsDark++;
    } else if (chess.board[i] === myBishop) {
      if (sqColor(i) === 'light') bishopsLight++;
      else bishopsDark++;
    }
  }

  const hasPair = bishopsLight > 0 && bishopsDark > 0;
  let weakComplex = null;
  if (bishopsLight === 0 && pawnsLight <= 2 && pawnsDark >= 4) weakComplex = 'light squares';
  if (bishopsDark === 0 && pawnsDark <= 2 && pawnsLight >= 4) weakComplex = 'dark squares';

  let badBishop = null;
  if (bishopsLight === 1 && bishopsDark === 0 && pawnsLight >= 5) badBishop = 'light-squared';
  if (bishopsDark === 1 && bishopsLight === 0 && pawnsDark >= 5) badBishop = 'dark-squared';

  return { hasPair, pawnsLight, pawnsDark, bishopsLight, bishopsDark, weakComplex, badBishop };
}

function computeSpace(chess, color) {
  const enemy = color === 'w' ? 'b' : 'w';
  let count = 0;
  const rStart = color === 'w' ? 0 : 4;
  const rEnd = color === 'w' ? 3 : 7;
  for (let r = rStart; r <= rEnd; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = r * 8 + c;
      if (chess.isAttacked(sq, color) && !chess.isAttacked(sq, enemy)) count++;
    }
  }
  return count;
}

function computeMobility(chess, color) {
  const clone = chess.clone();
  clone.turn = color;
  return clone.legalMoves().length;
}

// Compute complete human-understandable positional report for the current position
export function buildHumanCoachReport({ plyData, game, engineLines = [], evalCp = 0, mate = null }) {
  const fen = plyData ? plyData.fenAfter : game.startFen;
  const chess = new Chess(fen);
  const sideToView = plyData ? plyData.color : chess.turn;
  const opp = sideToView === 'w' ? 'b' : 'w';

  const wPawn = analyzePawnStructure(chess, 'w');
  const bPawn = analyzePawnStructure(chess, 'b');
  const wWeak = analyzeWeakSquaresAndOutposts(chess, 'w');
  const bWeak = analyzeWeakSquaresAndOutposts(chess, 'b');
  const wFiles = analyzeFiles(chess, 'w');
  const bFiles = analyzeFiles(chess, 'b');
  const wKing = analyzeKingSafety(chess, 'w');
  const bKing = analyzeKingSafety(chess, 'b');
  const wCol = analyzeBishopsAndColorComplex(chess, 'w');
  const bCol = analyzeBishopsAndColorComplex(chess, 'b');
  const wSpace = computeSpace(chess, 'w');
  const bSpace = computeSpace(chess, 'b');
  const wMob = computeMobility(chess, 'w');
  const bMob = computeMobility(chess, 'b');
  const mat = chess.materialBalance();

  const cards = [];

  // 1. Pawn Structure
  const pawnNotes = [];
  const pawnHighlight = [];
  if (wPawn.doubled.length) { pawnNotes.push(`White has doubled pawns (${wPawn.doubled.map(sqName).join(', ')})`); pawnHighlight.push(...wPawn.doubled); }
  if (bPawn.doubled.length) { pawnNotes.push(`Black has doubled pawns (${bPawn.doubled.map(sqName).join(', ')})`); pawnHighlight.push(...bPawn.doubled); }
  if (wPawn.isolated.length) { pawnNotes.push(`White isolated: ${wPawn.isolated.map(sqName).join(', ')}`); pawnHighlight.push(...wPawn.isolated); }
  if (bPawn.isolated.length) { pawnNotes.push(`Black isolated: ${bPawn.isolated.map(sqName).join(', ')}`); pawnHighlight.push(...bPawn.isolated); }
  if (wPawn.backward.length) { pawnNotes.push(`White backward: ${wPawn.backward.map(sqName).join(', ')}`); pawnHighlight.push(...wPawn.backward); }
  if (bPawn.backward.length) { pawnNotes.push(`Black backward: ${bPawn.backward.map(sqName).join(', ')}`); pawnHighlight.push(...bPawn.backward); }
  if (wPawn.passed.length) { pawnNotes.push(`White passed pawn: ${wPawn.passed.map(sqName).join(', ')}!`); pawnHighlight.push(...wPawn.passed); }
  if (bPawn.passed.length) { pawnNotes.push(`Black passed pawn: ${bPawn.passed.map(sqName).join(', ')}!`); pawnHighlight.push(...bPawn.passed); }
  if (!pawnNotes.length) {
    pawnNotes.push(`Healthy pawn structure (${wPawn.islands} White vs ${bPawn.islands} Black pawn islands).`);
  }
  cards.push({
    id: 'pawns',
    title: 'Pawn Structure',
    tag: `${wPawn.islands} vs ${bPawn.islands} islands`,
    tone: (wPawn.passed.length || bPawn.passed.length) ? 'good' : (wPawn.doubled.length + bPawn.doubled.length + wPawn.isolated.length + bPawn.isolated.length) >= 2 ? 'warn' : 'neutral',
    body: pawnNotes.join(' · '),
    squares: pawnHighlight,
    hlColor: 'rgba(247, 198, 49, 0.55)'
  });

  // 2. Weak Squares & Outposts
  const outNotes = [];
  const outSqs = [];
  const wOcc = wWeak.outposts.filter(o => o.occupied);
  const bOcc = bWeak.outposts.filter(o => o.occupied);
  if (wOcc.length) { outNotes.push(`White ${wOcc[0].piece} outpost on ${sqName(wOcc[0].sq)}`); outSqs.push(wOcc[0].sq); }
  if (bOcc.length) { outNotes.push(`Black ${bOcc[0].piece} outpost on ${sqName(bOcc[0].sq)}`); outSqs.push(bOcc[0].sq); }
  const wOpenOut = wWeak.outposts.filter(o => !o.occupied);
  const bOpenOut = bWeak.outposts.filter(o => !o.occupied);
  if (!wOcc.length && wOpenOut.length) { outNotes.push(`White eyes outpost on ${sqName(wOpenOut[0].sq)}`); outSqs.push(wOpenOut[0].sq); }
  if (!bOcc.length && bOpenOut.length) { outNotes.push(`Black eyes outpost on ${sqName(bOpenOut[0].sq)}`); outSqs.push(bOpenOut[0].sq); }
  if (!outNotes.length) {
    if (wWeak.weakSquares.length > bWeak.weakSquares.length + 2) {
      outNotes.push(`White has softer squares around ${wWeak.weakSquares.slice(0, 3).map(sqName).join(', ')}.`);
      outSqs.push(...wWeak.weakSquares.slice(0, 3));
    } else if (bWeak.weakSquares.length > wWeak.weakSquares.length + 2) {
      outNotes.push(`Black has softer squares around ${bWeak.weakSquares.slice(0, 3).map(sqName).join(', ')}.`);
      outSqs.push(...bWeak.weakSquares.slice(0, 3));
    } else {
      outNotes.push('No major unchallenged outposts yet — keep contesting central squares.');
    }
  }
  cards.push({
    id: 'outposts',
    title: 'Outposts & Weak Squares',
    tag: outSqs.length ? `${outSqs.length} key sq` : 'Balanced',
    tone: (wOcc.length || bOcc.length) ? 'cyan' : 'neutral',
    body: outNotes.join(' · '),
    squares: outSqs,
    hlColor: 'rgba(38, 194, 163, 0.55)'
  });

  // 3. Open Files & Rook Activity
  const fileNotes = [];
  const fileSqs = [];
  if (wFiles.openFiles.length) fileNotes.push(`Open: ${wFiles.openFiles.map(f => FILES[f]).join(', ')}-file`);
  if (wFiles.myRooksOnOpen.length) { fileNotes.push(`White rook active (${wFiles.myRooksOnOpen.map(sqName).join(', ')})`); fileSqs.push(...wFiles.myRooksOnOpen); }
  if (bFiles.myRooksOnOpen.length) { fileNotes.push(`Black rook active (${bFiles.myRooksOnOpen.map(sqName).join(', ')})`); fileSqs.push(...bFiles.myRooksOnOpen); }
  if (wFiles.onSeventh) fileNotes.push('White invades the 7th rank!');
  if (bFiles.onSeventh) fileNotes.push('Black invades the 2nd rank!');
  if (!fileNotes.length) fileNotes.push('Position is still relatively closed — look for a pawn break to open files.');
  cards.push({
    id: 'files',
    title: 'Open Files & Rooks',
    tag: wFiles.openFiles.length ? `${wFiles.openFiles.length} open` : 'Closed',
    tone: (wFiles.myRooksOnOpen.length || bFiles.myRooksOnOpen.length) ? 'good' : 'neutral',
    body: fileNotes.join(' · '),
    squares: fileSqs,
    hlColor: 'rgba(129, 182, 76, 0.55)'
  });

  // 4. King Safety
  const ksNotes = [];
  const ksSqs = [];
  ksNotes.push(`White King: ${wKing.label}${wKing.shelterMissing >= 2 ? ' (shelter weakened)' : ''}`);
  ksNotes.push(`Black King: ${bKing.label}${bKing.shelterMissing >= 2 ? ' (shelter weakened)' : ''}`);
  if (wKing.score < 58 && wKing.ksq >= 0) ksSqs.push(wKing.ksq);
  if (bKing.score < 58 && bKing.ksq >= 0) ksSqs.push(bKing.ksq);
  cards.push({
    id: 'king',
    title: 'King Safety',
    tag: `W ${wKing.score} / B ${bKing.score}`,
    tone: (wKing.score < 55 || bKing.score < 55) ? 'danger' : 'good',
    body: ksNotes.join(' · '),
    squares: ksSqs,
    hlColor: 'rgba(202, 52, 49, 0.58)'
  });

  // 5. Space, Activity & Color Complexes
  const spaceDiff = wSpace - bSpace;
  const mobDiff = wMob - bMob;
  const actNotes = [];
  if (Math.abs(spaceDiff) >= 3) actNotes.push(`${spaceDiff > 0 ? 'White' : 'Black'} holds a clear space edge (+${Math.abs(spaceDiff)} sq)`);
  else actNotes.push('Space is roughly balanced');
  if (Math.abs(mobDiff) >= 6) actNotes.push(`${mobDiff > 0 ? 'White' : 'Black'} pieces are noticeably more active (${wMob} vs ${bMob} legal moves)`);
  else actNotes.push(`Piece mobility similar (${wMob} vs ${bMob})`);
  if (wCol.hasPair && !bCol.hasPair) actNotes.push('White has the bishop pair');
  if (bCol.hasPair && !wCol.hasPair) actNotes.push('Black has the bishop pair');
  if (wCol.weakComplex) actNotes.push(`White weak ${wCol.weakComplex}`);
  if (bCol.weakComplex) actNotes.push(`Black weak ${bCol.weakComplex}`);
  if (wCol.badBishop) actNotes.push(`White has a passive ${wCol.badBishop} bishop`);
  if (bCol.badBishop) actNotes.push(`Black has a passive ${bCol.badBishop} bishop`);
  cards.push({
    id: 'activity',
    title: 'Space, Activity & Color Complexes',
    tag: `${wMob} vs ${bMob} mob`,
    tone: Math.abs(mobDiff) >= 8 ? 'cyan' : 'neutral',
    body: actNotes.join(' · '),
    squares: []
  });

  // 6. Prophylaxis & Positional Compensation
  const prophNotes = [];
  if (plyData?.fenBefore) {
    const chBefore = new Chess(plyData.fenBefore);
    const oppMobBefore = computeMobility(chBefore, opp);
    const oppMobAfter = computeMobility(chess, opp);
    if (!plyData.capture && !plyData.check && oppMobBefore - oppMobAfter >= 4) {
      prophNotes.push(`Prophylactic feel: ${plyData.san} quietly cut the opponent’s legal options from ${oppMobBefore} down to ${oppMobAfter}.`);
    }
  }
  const evWhite = evalCp / 100;
  if (mat.diff <= -1 && evWhite >= -0.45) {
    prophNotes.push(`Positional compensation: White is down ${Math.abs(mat.diff)} point(s) of material, yet holds equal/better chances thanks to initiative, king pressure, or piece activity!`);
  } else if (mat.diff >= 1 && evWhite <= 0.45) {
    prophNotes.push(`Positional compensation: Black is down ${mat.diff} point(s) of material, yet compensates cleanly with active pieces and dynamic counterplay!`);
  }
  if (prophNotes.length) {
    cards.push({
      id: 'compensation',
      title: 'Prophylaxis & Compensation',
      tag: 'Dynamic',
      tone: 'cyan',
      body: prophNotes.join(' '),
      squares: []
    });
  }

  // 7. Principle Violations vs. Why It Still Works (cross-checked with Stockfish NNUE!)
  let violation = null;
  if (plyData?.fenBefore && plyData.uci) {
    const chB = new Chess(plyData.fenBefore);
    const mObj = chB.moveFromUci(plyData.uci);
    if (mObj) {
      const pt = pieceType(mObj.piece);
      const isStrong = ['brilliant', 'great', 'best', 'excellent'].includes(plyData.classification) || (plyData.deltaP ?? 0) <= 0.035;
      const violations = [];

      if (isPieceSacrifice(chB, mObj) || plyData.isSacrifice) {
        violations.push('gives up material voluntarily');
      }
      if (plyData.ply <= 12 && pt === 'q' && !mObj.capture) {
        violations.push('brings the queen out early before minor pieces are developed');
      }
      if (plyData.ply >= 20 && (plyData.color === 'w' ? wKing.uncastled : bKing.uncastled)) {
        violations.push('leaves the king uncastled in the center past move 10');
      }
      if (plyData.ply <= 14 && (pt === 'n' || pt === 'b') && !mObj.capture) {
        // Check if player moved same piece type to/from similar square? Simple check: moving already-developed minor piece
        const onStartRank = plyData.color === 'w' ? (mObj.from >> 3) === 7 : (mObj.from >> 3) === 0;
        if (!onStartRank) violations.push('moves an already-developed piece twice in the opening');
      }
      if (pt === 'p') {
        const f = mObj.to & 7;
        const pBefore = analyzePawnStructure(chB, plyData.color);
        const pAfter = analyzePawnStructure(chess, plyData.color);
        if (pAfter.doubled.length > pBefore.doubled.length) violations.push('creates doubled pawns');
        if (pAfter.isolated.length > pBefore.isolated.length) violations.push('creates an isolated pawn');
        if (plyData.ply >= 8 && (f === 5 || f === 6 || f === 7) && (plyData.color === 'w' ? wKing.ksq >= 60 : bKing.ksq <= 7)) {
          violations.push('pushes a flank pawn in front of the castled king');
        }
      }

      if (violations.length) {
        const whyWorks = isStrong
          ? (plyData.check ? 'It lands with check, seizing tempo before the opponent can punish the flaw.'
            : plyData.classification === 'brilliant' ? 'Concrete tactics justify breaking the rule — Stockfish confirms the attack crashes through!'
            : mat.diff !== 0 ? 'Dynamic activity and open lines outweigh the textbook downside.'
            : 'The engine approves: concrete piece play compensates for the positional concession.')
          : 'Breaking this principle without enough tactical compensation hands the initiative to the opponent.';

        violation = {
          ruleList: violations,
          approvedByEngine: isStrong,
          explanation: whyWorks
        };
      }
    }
  }

  // 8. Objective Best (Stockfish NNUE) vs. Practical Human-Friendly Alternative
  let comparison = null;
  if (engineLines && engineLines.length >= 2) {
    const chCur = new Chess(fen);
    const l1 = engineLines[0];
    // Pick the most human-friendly alternative among lines 2 & 3
    let pick = engineLines[1];
    if (engineLines[2]) {
      const m2 = engineLines[1].uci ? chCur.moveFromUci(engineLines[1].uci) : null;
      const m3 = engineLines[2].uci ? chCur.moveFromUci(engineLines[2].uci) : null;
      const m2Sharp = m2 && (isPieceSacrifice(chCur, m2) || engineLines[1].san.includes('+'));
      const m3Calm = m3 && !isPieceSacrifice(chCur, m3) && !engineLines[2].san.includes('+');
      const d3 = Math.abs((l1.evalCp ?? 0) - (engineLines[2].evalCp ?? 0));
      if (m2Sharp && m3Calm && d3 <= 120) pick = engineLines[2];
    }

    const cpDiff = Math.abs((l1.evalCp ?? 0) - (pick.evalCp ?? 0));
    const m1 = l1.uci ? chCur.moveFromUci(l1.uci) : null;
    const mp = pick.uci ? chCur.moveFromUci(pick.uci) : null;
    const m1IsSharp = m1 && (isPieceSacrifice(chCur, m1) || l1.san.includes('+') || l1.san.includes('x'));
    const mpIsCalmer = mp && !isPieceSacrifice(chCur, mp) && !pick.san.includes('+');

    if (l1.uci && pick.uci && l1.uci !== pick.uci) {
      comparison = {
        best: {
          san: l1.san,
          uci: l1.uci,
          eval: formatEval(l1.evalCp, l1.mate),
          note: m1IsSharp
            ? 'Objectively strongest, though sharper and requires accurate calculation.'
            : 'Objectively #1 according to Stockfish 19 NNUE.'
        },
        practical: {
          san: pick.san,
          uci: pick.uci,
          eval: formatEval(pick.evalCp, pick.mate),
          diffPawns: (cpDiff / 100).toFixed(2),
          note: mpIsCalmer
            ? 'Simpler, lower-risk human choice that keeps solid control.'
            : cpDiff <= 60
              ? 'Strong human-friendly alternative close to the top engine line.'
              : 'Alternative candidate line with slightly different strategic risk.'
        }
      };
    }
  }

  // Build concise plain-English summary headline
  const summaryParts = [];
  if (plyData) {
    summaryParts.push(`${plyData.san} keeps ${wKing.score < 55 ? 'White’s king under pressure' : bKing.score < 55 ? 'Black’s king under pressure' : 'the positional battle rich'}.`);
  }
  if (Math.abs(spaceDiff) >= 3) summaryParts.push(`${spaceDiff > 0 ? 'White' : 'Black'} owns more space.`);
  if (wFiles.openFiles.length) summaryParts.push(`Battle centers on the ${wFiles.openFiles[0] >= 0 ? FILES[wFiles.openFiles[0]] : ''}-file.`);

  return {
    headline: plyData ? `Human Read on ${plyData.san}` : 'Starting Position Concepts',
    summary: summaryParts.join(' ') || 'Develop toward the center, protect your king, and fight for key squares.',
    cards,
    violation,
    comparison
  };
}
