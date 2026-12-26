// Modular Personality-Driven Chess Tutor Reactions Engine
// Currently ships with: "THEEEE ROOOOOOKKK!!" (inspired by GothamChess)
// Easily extensible: add new reaction objects to REACTIONS_REGISTRY.

import { Chess, pieceType, pieceColor, sqIdx, isPieceSacrifice, classifyTimeControl, formatClock } from './chess-engine.js?v=meow11';
import { cpToExpectedPoints } from './classifier.js?v=meow11';

const PIECE_VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

// Strict tactical detector: ONLY fires for genuine, justified brilliant rook sacrifices.
// Rejects: blunders/hangs, even RxR trades, winning RxQ captures, or losing desperate moves.
export function detectBrilliantRookSacrifice({ plyData, game }) {
  if (!plyData || !plyData.fenBefore || !plyData.uci) return false;

  // STRICT rule: ONLY fire on moves classified as Brilliant (!!)
  if (plyData.classification !== 'brilliant') return false;

  const chessBefore = new Chess(plyData.fenBefore);
  const moveObj = chessBefore.moveFromUci(plyData.uci);
  if (!moveObj) return false;

  // Must actually move a Rook (not a queen, knight, bishop, or passive blunder)
  if (pieceType(moveObj.piece) !== 'r') return false;

  // Reject even/winning captures (e.g., RxR trade or RxQ win)
  const capVal = moveObj.capture ? PIECE_VAL[pieceType(moveObj.capture)] : 0;
  if (capVal >= PIECE_VAL.r) return false;

  // Verify the rook is actually offered/en-prise OR flagged as a sacrifice on a brilliant move
  const isEnPrise = isPieceSacrifice(chessBefore, moveObj);
  const explicitlyFlaggedSac = !!plyData.isSacrifice;

  const chessAfter = chessBefore.clone();
  chessAfter.applyMove(moveObj);
  const them = plyData.color === 'w' ? 'b' : 'w';
  const rookAttacked = chessAfter.isAttacked(moveObj.to, them);

  return rookAttacked && (explicitlyFlaggedSac || isEnPrise);
}

// Pick the most energetic English voice available for SpeechSynthesis
function pickHypeVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const preferred = ['Daniel', 'Aaron', 'Fred', 'Alex', 'Google US English', 'Samantha', 'Arthur'];
  for (const name of preferred) {
    const found = voices.find(v => v.name.includes(name) && v.lang.startsWith('en'));
    if (found) return found;
  }
  return voices.find(v => v.lang.startsWith('en')) || voices[0] || null;
}

// ---- Custom Audio Persistence (IndexedDB + ./assets/reactions/ auto-load) ----
const IDB_NAME = 'chess-review-reactions';
const IDB_STORE = 'audioClips';
const customClips = new Map(); // reactionId -> { objectUrl, fileName, durationMs }

function openClipsDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function probeDurationMs(url) {
  return new Promise((resolve) => {
    const a = new Audio();
    a.preload = 'metadata';
    a.onloadedmetadata = () => resolve(Number.isFinite(a.duration) ? Math.round(a.duration * 1000) : 2600);
    a.onerror = () => resolve(2600);
    a.src = url;
  });
}

export async function saveCustomReactionAudio(reactionId, file) {
  const buf = await file.arrayBuffer();
  const db = await openClipsDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put({ name: file.name, type: file.type || 'audio/mpeg', data: buf }, reactionId);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  const prev = customClips.get(reactionId);
  if (prev?.objectUrl?.startsWith('blob:')) URL.revokeObjectURL(prev.objectUrl);
  const blob = new Blob([buf], { type: file.type || 'audio/mpeg' });
  const objectUrl = URL.createObjectURL(blob);
  const durationMs = await probeDurationMs(objectUrl);
  customClips.set(reactionId, { objectUrl, fileName: file.name, durationMs });
  return { fileName: file.name, durationMs };
}

export async function clearCustomReactionAudio(reactionId) {
  try {
    const db = await openClipsDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(reactionId);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
  const prev = customClips.get(reactionId);
  if (prev?.objectUrl?.startsWith('blob:')) URL.revokeObjectURL(prev.objectUrl);
  customClips.delete(reactionId);
}

export function getCustomReactionAudioMeta(reactionId) {
  return customClips.get(reactionId) || null;
}

// Count distinct non-pawn attacking pieces (Q, R, B, N only — excludes pawns & kings) aimed at a square
function countMajorMinorAttackers(chess, sq, byColor) {
  const b = chess.board;
  const r = sq >> 3;
  const c = sq & 7;
  const attackers = new Set();

  // Knights
  const nChar = byColor === 'w' ? 'N' : 'n';
  for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
    const nr = r + dr, nc = c + dc;
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && b[nr * 8 + nc] === nChar) attackers.add(nr * 8 + nc);
  }
  // Bishops / Queens
  const bChar = byColor === 'w' ? 'B' : 'b';
  const qChar = byColor === 'w' ? 'Q' : 'q';
  for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
    let nr = r + dr, nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const idx = nr * 8 + nc;
      const p = b[idx];
      if (p) { if (p === bChar || p === qChar) attackers.add(idx); break; }
      nr += dr; nc += dc;
    }
  }
  // Rooks / Queens
  const rChar = byColor === 'w' ? 'R' : 'r';
  for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
    let nr = r + dr, nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const idx = nr * 8 + nc;
      const p = b[idx];
      if (p) { if (p === rChar || p === qChar) attackers.add(idx); break; }
      nr += dr; nc += dc;
    }
  }
  return attackers;
}

// Exact rule for "Bhai yaha pe kya ho rha hai?!":
// ONLY fires when MORE THAN 2 (> 2, i.e., 3+) distinct non-pawn pieces (R, B, N, Q)
// are DIRECTLY attacking ONE exact opponent piece square (Q, R, or K).
// Example: 2 Bishops + 1 Rook all targeting the opponent's Queen.
// Never triggers on random checks or loose 3x3 king-zone overlaps.
export function detectHeavyAttack({ plyData }) {
  if (!plyData || !plyData.fenAfter) return false;
  // Don't override game-over checkmate or Brilliant rook sacrifices
  if (plyData.checkmate || plyData.mateAfter === 0) return false;
  if (plyData.classification === 'brilliant') return false;

  const attackerColor = plyData.color;
  const defenderColor = attackerColor === 'w' ? 'b' : 'w';
  const chess = new Chess(plyData.fenAfter);

  const labelMap = { q: 'Queen', r: 'Rook', k: 'King' };
  for (let sq = 0; sq < 64; sq++) {
    const p = chess.board[sq];
    if (!p || pieceColor(p) !== defenderColor) continue;
    const pt = pieceType(p);
    if (pt !== 'q' && pt !== 'r' && pt !== 'k') continue;

    const attackers = countMajorMinorAttackers(chess, sq, attackerColor);
    if (attackers.size > 2) {
      return { target: labelMap[pt], count: attackers.size };
    }
  }

  return false;
}

function playGenericClip(reactionId, fallbackFile, soundEngine, { volume = 0.92, fallbackTotalMs = 7800 } = {}) {
  const baseVol = Math.max(0.1, Math.min(1, soundEngine.volume * volume));
  const custom = customClips.get(reactionId);
  const srcUrl = custom?.objectUrl || fallbackFile;
  if (srcUrl) {
    try {
      reactionManager.stopAudio();
      const audio = new Audio(srcUrl);
      audio.volume = baseVol;
      audio.currentTime = 0;
      reactionManager.activeAudio = audio;
      audio.onended = () => {
        if (reactionManager.activeAudio === audio) reactionManager.activeAudio = null;
      };
      audio.play().catch(() => {});
    } catch {}
    const dur = Math.max(1500, Math.min(9500, custom?.durationMs || fallbackTotalMs));
    return { dropDelayMs: 60, totalMs: dur + 200 };
  }
  return { dropDelayMs: 60, totalMs: 1800 };
}

// Strict detector for Hans Niemann "How is he so smart?!" rage reaction:
// 1) Bullet (< 30s) or Blitz (< 60s): catastrophic game-turning blunder (win->loss, win->stalemate/draw, mate allowed, or deltaP >= 0.35)
// 2) Rapid (< 2 minutes / 120s ONLY): exact same catastrophic blunder rule
// 3) Classical / unknown / plenty of time: NEVER triggers
export function detectHansSoSmart({ plyData, game }) {
  if (!plyData || !game) return false;
  if (plyData.classification !== 'blunder') return false;

  // Time control check
  const tc = game.timeControlType || classifyTimeControl(game.timeControl || '', game.event || '');
  const clk = plyData.clockSec;
  if (clk === null || clk === undefined || !Number.isFinite(clk)) return false;

  const thresholdSec =
    tc === 'rapid' ? 120 :   // strictly < 2:00 in Rapid
    tc === 'blitz' ? 60 :    // < 1:00 in Blitz
    tc === 'bullet' ? 30 :   // < 0:30 in Bullet
    -1;                      // never in Classical / Unknown

  if (thresholdSec < 0 || clk >= thresholdSec) return false;

  // Compute expected points before & after from the blundering player's perspective
  const isW = plyData.color === 'w';
  const pBeforeW = cpToExpectedPoints(plyData.evalBeforeCp ?? 0, plyData.mateBefore);
  const pAfterW = cpToExpectedPoints(plyData.evalAfterCp ?? 0, plyData.mateAfter);
  const pBefore = plyData.pBefore ?? (isW ? pBeforeW : 1 - pBeforeW);
  const pAfter = plyData.pAfter ?? (isW ? pAfterW : 1 - pAfterW);
  const deltaP = Math.max(0, pBefore - pAfter);

  // Never trigger if already dead lost before the blunder
  if (pBefore < 0.40) return false;

  // Check if this blunder threw the position straight into stalemate
  let isStalemate = false;
  if (plyData.fenAfter) {
    try {
      const chAfter = new Chess(plyData.fenAfter);
      isStalemate = !chAfter.inCheck() && chAfter.legalMoves().length === 0;
    } catch {}
  }

  // Check if blunder walks into forced mate against the blundering player
  const mateAgainst = plyData.mateAfter !== null && plyData.mateAfter !== undefined &&
    plyData.mateAfter !== 0 &&
    ((isW && plyData.mateAfter < 0) || (!isW && plyData.mateAfter > 0));

  const winningToStalemate = isStalemate && pBefore >= 0.60;
  const winningToLosing = pBefore >= 0.58 && pAfter <= 0.35;
  const winningToDraw = pBefore >= 0.72 && pAfter <= 0.52;
  const hugeSwing = deltaP >= 0.35;

  if (winningToStalemate || winningToLosing || winningToDraw || mateAgainst || hugeSwing) {
    return {
      tc,
      clockSec: clk,
      reason: winningToStalemate ? 'stalemate'
        : mateAgainst ? 'mate'
        : winningToLosing ? 'turnaround'
        : winningToDraw ? 'throw-draw'
        : 'huge-swing'
    };
  }
  return false;
}

export async function initCustomReactionAudio() {
  const clipDefs = [
    { id: 'the-rook', base: 'the_rook' },
    { id: 'hans-so-smart', base: 'hans_so_smart' },
    { id: 'yaha-pe-kya-ho-rha', base: 'yaha_pe_kya_ho_rha' }
  ];

  // 1) Restore any user-uploaded clip from IndexedDB
  try {
    const db = await openClipsDB();
    for (const def of clipDefs) {
      const stored = await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(def.id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
      if (stored?.data) {
        const blob = new Blob([stored.data], { type: stored.type || 'audio/mpeg' });
        const objectUrl = URL.createObjectURL(blob);
        const durationMs = await probeDurationMs(objectUrl);
        customClips.set(def.id, { objectUrl, fileName: stored.name, durationMs });
      }
    }
  } catch {}

  // 2) Auto-detect drop-in files inside ./assets/reactions/
  for (const def of clipDefs) {
    if (customClips.has(def.id)) continue;
    for (const ext of ['mp3', 'wav', 'm4a', 'ogg']) {
      const url = `./assets/reactions/${def.base}.${ext}`;
      try {
        const res = await fetch(url, { method: 'HEAD' });
        if (res.ok) {
          const durationMs = await probeDurationMs(url);
          customClips.set(def.id, { objectUrl: url, fileName: `${def.base}.${ext}`, durationMs });
          break;
        }
      } catch {}
    }
  }
  return customClips.get('the-rook') || null;
}

// Dramatic synchronized audio synthesizer for "THEEEE ROOOOOOKKK!!"
// If a custom voice clip is loaded (uploaded via UI or placed in assets/reactions/the_rook.*),
// it plays ONLY that clean original voice clip synchronized with the board animation!
function playTheRookAudio(soundEngine, { volume = 0.9 } = {}) {
  const baseVol = Math.max(0.1, Math.min(1, soundEngine.volume * volume));

  const custom = customClips.get('the-rook');
  const srcUrl = custom?.objectUrl || './assets/reactions/the_rook.mp3';
  if (srcUrl) {
    try {
      reactionManager.stopAudio();
      const audio = new Audio(srcUrl);
      audio.volume = baseVol;
      audio.currentTime = 0;
      reactionManager.activeAudio = audio;
      audio.onended = () => {
        if (reactionManager.activeAudio === audio) reactionManager.activeAudio = null;
      };
      audio.play().catch(() => {});
    } catch {}
    // Adapt drop/total timing precisely to the extracted clip length!
    const dur = Math.max(1500, Math.min(7000, custom?.durationMs || 4750));
    const isBundledClip = !custom || custom.fileName?.startsWith('the_rook.');
    const dropDelayMs = isBundledClip ? 2580 : (dur >= 2200 ? 480 : 120);
    return { dropDelayMs, totalMs: Math.max(2600, dur + 400) };
  }

  const ctx = soundEngine.ensureContext();

  if (ctx) {
    const t = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.value = baseVol;
    master.connect(ctx.destination);

    // 1) Tension riser (0ms -> 340ms) then abrupt comedic silence (340ms -> 560ms)
    const riser = ctx.createOscillator();
    riser.type = 'sawtooth';
    riser.frequency.setValueAtTime(110, t);
    riser.frequency.exponentialRampToValueAtTime(420, t + 0.31);
    const riserFilter = ctx.createBiquadFilter();
    riserFilter.type = 'bandpass';
    riserFilter.frequency.setValueAtTime(300, t);
    riserFilter.frequency.exponentialRampToValueAtTime(1800, t + 0.31);
    riserFilter.Q.value = 2.0;
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.001, t);
    rg.gain.linearRampToValueAtTime(0.24, t + 0.27);
    rg.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    riser.connect(riserFilter);
    riserFilter.connect(rg);
    rg.connect(master);
    riser.start(t);
    riser.stop(t + 0.36);

    // 2) THE EXPLOSION @ 560ms!
    const drop = t + 0.56;

    // Massive cinematic sub-bass boom
    const boom = ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(150, drop);
    boom.frequency.exponentialRampToValueAtTime(36, drop + 0.65);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.001, drop);
    bg.gain.linearRampToValueAtTime(0.85, drop + 0.015);
    bg.gain.exponentialRampToValueAtTime(0.0001, drop + 0.95);
    boom.connect(bg);
    bg.connect(master);
    boom.start(drop);
    boom.stop(drop + 1.0);

    // Stadium hype brass horn stab (D3-A3-D4-F#4-A4 triumphant power blast!)
    const hornNotes = [146.83, 220.0, 293.66, 369.99, 440.0];
    const hornLP = ctx.createBiquadFilter();
    hornLP.type = 'lowpass';
    hornLP.frequency.setValueAtTime(420, drop);
    hornLP.frequency.exponentialRampToValueAtTime(2800, drop + 0.09);
    hornLP.frequency.exponentialRampToValueAtTime(1100, drop + 1.35);
    hornLP.Q.value = 1.6;
    hornLP.connect(master);

    hornNotes.forEach((freq, i) => {
      const o = ctx.createOscillator();
      o.type = i % 2 === 0 ? 'sawtooth' : 'square';
      o.frequency.setValueAtTime(freq, drop);
      // Slight triumphant pitch scoop upward on the drop
      o.frequency.linearRampToValueAtTime(freq * 1.015, drop + 0.08);
      o.frequency.linearRampToValueAtTime(freq, drop + 0.25);
      o.detune.value = (i - 2) * 7;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, drop);
      g.gain.linearRampToValueAtTime(0.14 - i * 0.012, drop + 0.025);
      g.gain.setValueAtTime(0.12 - i * 0.01, drop + 0.68);
      g.gain.exponentialRampToValueAtTime(0.0001, drop + 1.48);

      o.connect(g);
      g.connect(hornLP);
      o.start(drop);
      o.stop(drop + 1.55);
    });

    // Vocal formant "ROOOOOOOK!" roar layer (filtered sawtooth mimicking open "OO" vowel energy)
    const vocal = ctx.createOscillator();
    vocal.type = 'sawtooth';
    vocal.frequency.setValueAtTime(220, drop);
    vocal.frequency.linearRampToValueAtTime(340, drop + 0.14);
    vocal.frequency.setValueAtTime(325, drop + 0.72);
    vocal.frequency.exponentialRampToValueAtTime(235, drop + 1.28);

    const formant1 = ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.frequency.setValueAtTime(420, drop);
    formant1.Q.value = 5.5;
    const formant2 = ctx.createBiquadFilter();
    formant2.type = 'bandpass';
    formant2.frequency.setValueAtTime(920, drop);
    formant2.Q.value = 4.5;

    const vg = ctx.createGain();
    vg.gain.setValueAtTime(0.0001, drop);
    vg.gain.linearRampToValueAtTime(0.28, drop + 0.06);
    vg.gain.setValueAtTime(0.24, drop + 0.78);
    vg.gain.exponentialRampToValueAtTime(0.0001, drop + 1.32);

    vocal.connect(formant1);
    vocal.connect(formant2);
    formant1.connect(vg);
    formant2.connect(vg);
    vg.connect(master);
    vocal.start(drop);
    vocal.stop(drop + 1.36);

    // Crowd/stadium cymbal hiss shimmer
    if (soundEngine.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = soundEngine.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3800, drop);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, drop);
      ng.gain.linearRampToValueAtTime(0.11, drop + 0.03);
      ng.gain.exponentialRampToValueAtTime(0.0001, drop + 1.1);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(master);
      n.start(drop);
      n.stop(drop + 1.15);
    }
  }

  // 3) Theatrical Spoken Delivery via Web Speech API (synchronized to setup + pause + drop!)
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const voice = pickHypeVoice();

      const setupUtt = new SpeechSynthesisUtterance('And he sacrifices...');
      if (voice) setupUtt.voice = voice;
      setupUtt.pitch = 1.05;
      setupUtt.rate = 1.32;
      setupUtt.volume = Math.min(1, baseVol * 0.9);
      window.speechSynthesis.speak(setupUtt);

      setTimeout(() => {
        try {
          window.speechSynthesis.cancel();
          const shoutUtt = new SpeechSynthesisUtterance('THE ROOOOOOOOK!!');
          if (voice) shoutUtt.voice = voice;
          shoutUtt.pitch = 1.52;
          shoutUtt.rate = 1.08;
          shoutUtt.volume = 1.0;
          window.speechSynthesis.speak(shoutUtt);
        } catch {}
      }, 545);
    } catch {}
  }

  return { dropDelayMs: 560, totalMs: 2650 };
}

// Declarative Registry — add future iconic chess reactions right here!
// Strict detector for "fahh + hans head" (hans_blind_spot.mp4 + hans_blind_spot_sfx.mp3):
// 1) Blunder into forced Mate in 1 or 2 against the moving side (always triggers!).
// 2) OR everything was going fine (eval >= -0.5) and the move gave the opponent
//    a massive advantage (eval <= -3.0 or forced mate against them).
// 3) OR missed taking FREE non-pawn material (N/B/R/Q) when the player did NOT have a bigger plan
//    (ignored if the move is brilliant/great/best/excellent/good or deltaP < 0.08).
export function detectHansBlindSpot({ plyData }) {
  if (!plyData || !plyData.fenBefore) return false;
  // Ignore moves that are part of a bigger/stronger plan
  if (['brilliant', 'great', 'best', 'excellent', 'good', 'book'].includes(plyData.classification)) {
    return false;
  }

  const isW = plyData.color === 'w';
  const beforeCp = plyData.evalBeforeCp ?? 0;
  const afterCp = plyData.evalAfterCp ?? 0;
  const evalForMeBefore = isW ? beforeCp : -beforeCp;
  const evalForMeAfter = isW ? afterCp : -afterCp;

  const mateAgainst = plyData.mateAfter !== null && plyData.mateAfter !== undefined &&
    plyData.mateAfter !== 0 &&
    ((isW && plyData.mateAfter < 0) || (!isW && plyData.mateAfter > 0));

  // Condition 1: Blunder into forced Mate in 1 or 2
  if (plyData.classification === 'blunder' && mateAgainst && Math.abs(plyData.mateAfter) <= 2) {
    return { reason: 'mate-in-1-or-2', mateIn: Math.abs(plyData.mateAfter) };
  }

  // Condition 2: Everything was fine, then handed opponent a massive +3.0+ advantage
  if (evalForMeBefore >= -50 && (evalForMeAfter <= -300 || mateAgainst)) {
    return { reason: mateAgainst ? 'mate' : 'swing', swingPawns: ((evalForMeBefore - evalForMeAfter) / 100).toFixed(1) };
  }

  // Condition B: Missed taking free non-pawn material (N/B/R/Q), with no bigger plan (deltaP >= 0.08)
  if ((plyData.deltaP ?? 0) >= 0.08 && plyData.bestMove && plyData.uci !== plyData.bestMove) {
    try {
      const chBefore = new Chess(plyData.fenBefore);
      const bestMoveObj = chBefore.moveFromUci(plyData.bestMove);
      if (bestMoveObj && bestMoveObj.capture) {
        const capType = pieceType(bestMoveObj.capture);
        if (capType !== 'p' && capType !== 'k') {
          const enemy = isW ? 'b' : 'w';
          const isUndefended = !chBefore.isAttacked(bestMoveObj.to, enemy);
          const winsMaterial = PIECE_VAL[capType] > PIECE_VAL[pieceType(bestMoveObj.piece)];
          if (isUndefended || winsMaterial) {
            const nameMap = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
            return { reason: 'missed-free-piece', piece: nameMap[capType] || 'piece', bestSan: plyData.bestSan };
          }
        }
      }
    } catch {}
  }

  return false;
}

export const REACTIONS_REGISTRY = [
  {
    id: 'the-rook',
    name: 'THE ROOK!!',
    description: 'GothamChess-inspired dramatic shout on genuine brilliant rook sacrifices',
    setupLine: 'And then... you sacrificed...',
    shoutLine: 'THEEEE ROOOOOOKKK!!',
    coachHeadline: 'THEEEE ROOOOOOKKK!!',
    coachMood: 'hyped',
    color: '#26c2a3',
    accent: '#ffd84d',
    allowReplay: true,
    detect: detectBrilliantRookSacrifice,
    getKey: (plyData, gameId) => `${gameId}:ply:${plyData.ply}:the-rook`,
    formatCoachComment: (plyData) =>
      `AND HE SACRIFICES... THEEEE ROOOOOOKKK!! (${plyData.san}) Pure theatrical genius — that rook sacrifice blasts the position wide open!`,
    playAudio: playTheRookAudio
  },
  {
    id: 'hans-so-smart',
    name: 'How Is He So Smart?!',
    description: 'Hans Niemann rage on catastrophic low-time blunders (Bullet <30s, Blitz <60s, Rapid <2:00)',
    setupLine: 'WHAT?! HOW IS HE SO SMART?!',
    shoutLine: 'HOW IS HE SO SMART?!',
    coachHeadline: 'HOW IS HE SO SMART?!',
    coachMood: 'shocked',
    bubbleTone: 'tone-blunder',
    fxType: 'blunder',
    quake: true,
    videoUrl: './assets/reactions/hans_so_smart.mp4',
    color: '#ca3431',
    accent: '#ff7d70',
    allowReplay: true,
    detect: detectHansSoSmart,
    getKey: (plyData, gameId) => `${gameId}:ply:${plyData.ply}:hans-so-smart`,
    formatCoachComment: (plyData, game) => {
      const hit = detectHansSoSmart({ plyData, game });
      const clkTxt = hit ? formatClock(hit.clockSec) : '';
      const tcTxt = hit ? hit.tc.toUpperCase() : 'TIME TROUBLE';
      const why = hit?.reason === 'stalemate' ? 'Threw a winning game straight into stalemate!'
        : hit?.reason === 'mate' ? 'Walked straight into forced checkmate!'
        : hit?.reason === 'turnaround' ? 'Flipped a winning position straight into a loss!'
        : hit?.reason === 'throw-draw' ? 'Threw a winning advantage away into a draw!'
        : 'A brutal game-turning blunder in time trouble!';
      return `WHAT?! HOW IS HE SO SMART?! (${tcTxt}${clkTxt ? ' · ' + clkTxt : ''}) ${plyData.san} — ${why}`;
    },
    playAudio: (soundEngine, opts) => playGenericClip('hans-so-smart', './assets/reactions/hans_so_smart.mp3', soundEngine, { ...opts, fallbackTotalMs: 5900 })
  },
  {
    id: 'hans-blind-spot',
    name: 'fahh + hans head',
    description: 'Plays on blunders into Mate in 1 or 2, +3.0+ swings from fine positions, or missed free material',
    setupLine: 'FAHHH!!',
    shoutLine: 'fahh + hans head',
    coachHeadline: 'fahh + hans head',
    coachMood: 'shocked',
    bubbleTone: 'tone-blunder',
    fxType: 'blunder',
    videoUrl: './assets/reactions/hans_blind_spot.mp4?v=full',
    companionAudioUrl: './assets/reactions/hans_blind_spot_sfx.mp3',
    videoDurationMs: 52400,
    color: '#e58f2a',
    accent: '#ffd24d',
    allowReplay: true,
    detect: detectHansBlindSpot,
    getKey: (plyData, gameId) => `${gameId}:ply:${plyData.ply}:hans-blind-spot`,
    formatCoachComment: (plyData) => {
      const hit = detectHansBlindSpot({ plyData });
      if (hit?.reason === 'mate-in-1-or-2') {
        return `fahh + hans head — ${plyData.san} blunders straight into forced Mate in ${hit.mateIn}!`;
      }
      if (hit?.reason === 'missed-free-piece') {
        return `fahh + hans head — missed taking a free ${hit.piece} (${hit.bestSan}) with no bigger plan.`;
      }
      if (hit?.reason === 'mate') {
        return `fahh + hans head — everything was fine, and ${plyData.san} walked straight into forced mate!`;
      }
      return `fahh + hans head — everything was fine, and ${plyData.san} gave the opponent a massive advantage (+3.0+).`;
    },
    playAudio: (soundEngine, opts) => playGenericClip('hans-blind-spot', './assets/reactions/hans_blind_spot.mp4?v=full', soundEngine, { ...opts, fallbackTotalMs: 52400 })
  },
  {
    id: 'yaha-pe-kya-ho-rha',
    name: 'Yaha Pe Kya Ho Rha',
    description: 'Panic reaction when the opponent piles up a heavy attack or mating net',
    setupLine: 'Bhai yaha pe kya ho rha hai?!',
    shoutLine: 'Bhai ye kaha phas gaya main?!',
    coachHeadline: 'Bhai yaha pe kya ho rha hai?!',
    coachMood: 'shocked',
    bubbleTone: 'tone-blunder',
    fxType: 'blunder',
    color: '#ca3431',
    accent: '#ff7d70',
    allowReplay: true,
    detect: detectHeavyAttack,
    getKey: (plyData, gameId) => `${gameId}:yaha-pe-kya-ho-rha`,
    formatCoachComment: (plyData) => {
      const hit = detectHeavyAttack({ plyData });
      const what = hit?.target || 'one piece';
      const cnt = hit?.count || '3+';
      return `Bhai yaha pe kya ho rha hai?! (${plyData.san}) ${cnt} pieces directly targeting the ${what}!`;
    },
    playAudio: (soundEngine, opts) => playGenericClip('yaha-pe-kya-ho-rha', './assets/reactions/yaha_pe_kya_ho_rha.mp3', soundEngine, { ...opts, fallbackTotalMs: 7830 })
  }
];

export class ReactionManager {
  constructor() {
    this.enabled = true;
    this.triggeredKeys = new Set();
    this.activeTimer = null;
    this.dropTimer = null;
    this.activeAudio = null;
    this.activeVideo = null;
  }

  resetGameCooldowns() {
    this.triggeredKeys.clear();
  }

  stopAudio() {
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {}
      this.activeAudio = null;
    }
    if (this.activeVideo) {
      try {
        this.activeVideo.pause();
        this.activeVideo.currentTime = 0;
      } catch {}
      this.activeVideo = null;
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  }

  evaluateMove({ plyData, game, allowRepeat = false }) {
    if (!this.enabled || !plyData || !game) return null;
    for (const reaction of REACTIONS_REGISTRY) {
      if (reaction.detect({ plyData, game })) {
        const key = reaction.getKey(plyData, game.id);
        const alreadyFired = this.triggeredKeys.has(key);
        if (alreadyFired && !allowRepeat && !reaction.allowReplay) {
          // Still return metadata so coach can keep flavor text calmly without re-shouting!
          return { reaction, shouldTriggerBurst: false };
        }
        this.triggeredKeys.add(key);
        return { reaction, shouldTriggerBurst: true };
      }
    }
    return null;
  }

  getReactionById(id) {
    return REACTIONS_REGISTRY.find(r => r.id === id) || null;
  }

  clearTimers() {
    clearTimeout(this.dropTimer);
    clearTimeout(this.activeTimer);
    this.dropTimer = null;
    this.activeTimer = null;
    this.stopAudio();
  }
}

export const reactionManager = new ReactionManager();
