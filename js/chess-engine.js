// Complete legal chess rules engine, FEN/PGN parser, SAN formatter, and
// fast built-in Alpha-Beta + Quiescence + MultiPV evaluation engine.

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FILES = 'abcdefgh';
const PIECE_VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

// Middlegame & endgame piece-square tables (White perspective, index 0 = a8 .. 63 = h1)
const PST_MG = {
  p: [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
     5,  5, 10, 27, 27, 10,  5,  5,
     0,  0,  0, 22, 22,  0,  0,  0,
     5, -5,-10,  0,  0,-10, -5,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0
  ],
  n: [
   -50,-40,-30,-30,-30,-30,-40,-50,
   -40,-20,  0,  0,  0,  0,-20,-40,
   -30,  0, 12, 16, 16, 12,  0,-30,
   -30,  5, 16, 22, 22, 16,  5,-30,
   -30,  0, 16, 22, 22, 16,  0,-30,
   -30,  5, 12, 16, 16, 12,  5,-30,
   -40,-20,  0,  5,  5,  0,-20,-40,
   -50,-40,-30,-30,-30,-30,-40,-50
  ],
  b: [
   -20,-10,-10,-10,-10,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  8, 12, 12,  8,  0,-10,
   -10,  6,  8, 12, 12,  8,  6,-10,
   -10,  0, 12, 12, 12, 12,  0,-10,
   -10, 10, 10, 10, 10, 10, 10,-10,
   -10,  6,  0,  0,  0,  0,  6,-10,
   -20,-10,-10,-10,-10,-10,-10,-20
  ],
  r: [
     0,  0,  0,  2,  2,  0,  0,  0,
     6, 12, 12, 12, 12, 12, 12,  6,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
     0,  0,  2,  8,  8,  2,  0,  0
  ],
  q: [
   -20,-10,-10, -5, -5,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  5,  5,  5,  5,  0,-10,
    -5,  0,  5,  5,  5,  5,  0, -5,
     0,  0,  5,  5,  5,  5,  0, -5,
   -10,  5,  5,  5,  5,  5,  0,-10,
   -10,  0,  5,  0,  0,  0,  0,-10,
   -20,-10,-10, -5, -5,-10,-10,-20
  ],
  k: [
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -20,-30,-30,-40,-40,-30,-30,-20,
   -10,-20,-20,-20,-20,-20,-20,-10,
    20, 20,  0,  0,  0,  0, 20, 20,
    20, 32, 10,  0,  0, 10, 32, 20
  ]
};

const PST_EG_K = [
  -50,-40,-30,-20,-20,-30,-40,-50,
  -30,-20,-10,  0,  0,-10,-20,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-30,  0,  0,  0,  0,-30,-30,
  -50,-30,-30,-30,-30,-30,-30,-50
];

export function sqName(idx) {
  return FILES[idx & 7] + (8 - (idx >> 3));
}

export function sqIdx(name) {
  const f = FILES.indexOf(name[0]);
  const r = 8 - parseInt(name[1], 10);
  if (f < 0 || r < 0 || r > 7) return -1;
  return r * 8 + f;
}

export function pieceColor(p) {
  if (!p) return null;
  return p === p.toUpperCase() ? 'w' : 'b';
}

export function pieceType(p) {
  return p ? p.toLowerCase() : null;
}

export function toPieceCode(p) {
  if (!p) return null;
  return (p === p.toUpperCase() ? 'w' : 'b') + p.toUpperCase();
}

export class Chess {
  constructor(fen = START_FEN) {
    this.board = new Array(64).fill(null);
    this.turn = 'w';
    this.castling = { K: true, Q: true, k: true, q: true };
    this.ep = -1;
    this.halfmove = 0;
    this.fullmove = 1;
    this.load(fen);
  }

  clone() {
    const c = new Chess(START_FEN);
    c.board = this.board.slice();
    c.turn = this.turn;
    c.castling = { ...this.castling };
    c.ep = this.ep;
    c.halfmove = this.halfmove;
    c.fullmove = this.fullmove;
    return c;
  }

  load(fen) {
    const parts = fen.trim().split(/\s+/);
    const rows = parts[0].split('/');
    this.board.fill(null);
    for (let r = 0; r < 8; r++) {
      let c = 0;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') {
          c += parseInt(ch, 10);
        } else {
          this.board[r * 8 + c] = ch;
          c++;
        }
      }
    }
    this.turn = parts[1] || 'w';
    const cast = parts[2] || '-';
    this.castling = {
      K: cast.includes('K'),
      Q: cast.includes('Q'),
      k: cast.includes('k'),
      q: cast.includes('q')
    };
    this.ep = parts[3] && parts[3] !== '-' ? sqIdx(parts[3]) : -1;
    this.halfmove = parseInt(parts[4] || '0', 10);
    this.fullmove = parseInt(parts[5] || '1', 10);
  }

  fen() {
    let out = '';
    for (let r = 0; r < 8; r++) {
      let empty = 0;
      for (let c = 0; c < 8; c++) {
        const p = this.board[r * 8 + c];
        if (!p) empty++;
        else {
          if (empty) { out += empty; empty = 0; }
          out += p;
        }
      }
      if (empty) out += empty;
      if (r < 7) out += '/';
    }
    let cast = '';
    if (this.castling.K) cast += 'K';
    if (this.castling.Q) cast += 'Q';
    if (this.castling.k) cast += 'k';
    if (this.castling.q) cast += 'q';
    return `${out} ${this.turn} ${cast || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.halfmove} ${this.fullmove}`;
  }

  posKey() {
    return this.fen().split(' ').slice(0, 4).join(' ');
  }

  kingSquare(color) {
    const k = color === 'w' ? 'K' : 'k';
    for (let i = 0; i < 64; i++) {
      if (this.board[i] === k) return i;
    }
    return -1;
  }

  isAttacked(sq, byColor) {
    const r = sq >> 3;
    const c = sq & 7;
    const b = this.board;

    // Pawns
    if (byColor === 'w') {
      if (r < 7) {
        if (c > 0 && b[(r + 1) * 8 + c - 1] === 'P') return true;
        if (c < 7 && b[(r + 1) * 8 + c + 1] === 'P') return true;
      }
    } else {
      if (r > 0) {
        if (c > 0 && b[(r - 1) * 8 + c - 1] === 'p') return true;
        if (c < 7 && b[(r - 1) * 8 + c + 1] === 'p') return true;
      }
    }

    // Knights
    const nTarget = byColor === 'w' ? 'N' : 'n';
    const nD = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr, dc] of nD) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && b[nr * 8 + nc] === nTarget) return true;
    }

    // King
    const kTarget = byColor === 'w' ? 'K' : 'k';
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && b[nr * 8 + nc] === kTarget) return true;
      }
    }

    // Bishops / Queens
    const bT = byColor === 'w' ? 'B' : 'b';
    const qT = byColor === 'w' ? 'Q' : 'q';
    for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
      let nr = r + dr, nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = b[nr * 8 + nc];
        if (p) {
          if (p === bT || p === qT) return true;
          break;
        }
        nr += dr; nc += dc;
      }
    }

    // Rooks / Queens
    const rT = byColor === 'w' ? 'R' : 'r';
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      let nr = r + dr, nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = b[nr * 8 + nc];
        if (p) {
          if (p === rT || p === qT) return true;
          break;
        }
        nr += dr; nc += dc;
      }
    }

    return false;
  }

  inCheck(color = this.turn) {
    const k = this.kingSquare(color);
    if (k < 0) return false;
    return this.isAttacked(k, color === 'w' ? 'b' : 'w');
  }

  generatePseudoMoves() {
    const moves = [];
    const us = this.turn;
    const them = us === 'w' ? 'b' : 'w';
    const b = this.board;

    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p || pieceColor(p) !== us) continue;
      const t = pieceType(p);
      const r = i >> 3;
      const c = i & 7;

      if (t === 'p') {
        const dir = us === 'w' ? -1 : 1;
        const startRank = us === 'w' ? 6 : 1;
        const promoRank = us === 'w' ? 0 : 7;
        const nr = r + dir;

        // Forward 1
        if (nr >= 0 && nr < 8 && !b[nr * 8 + c]) {
          const to = nr * 8 + c;
          if (nr === promoRank) {
            for (const pr of ['q','r','b','n']) moves.push({ from: i, to, piece: p, promo: pr });
          } else {
            moves.push({ from: i, to, piece: p });
            // Forward 2
            if (r === startRank) {
              const nr2 = r + dir * 2;
              if (!b[nr2 * 8 + c]) {
                moves.push({ from: i, to: nr2 * 8 + c, piece: p, doublePush: true });
              }
            }
          }
        }
        // Captures
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (nc < 0 || nc > 7 || nr < 0 || nr > 7) continue;
          const to = nr * 8 + nc;
          const target = b[to];
          if (target && pieceColor(target) === them) {
            if (nr === promoRank) {
              for (const pr of ['q','r','b','n']) moves.push({ from: i, to, piece: p, capture: target, promo: pr });
            } else {
              moves.push({ from: i, to, piece: p, capture: target });
            }
          } else if (to === this.ep) {
            moves.push({ from: i, to, piece: p, capture: them === 'w' ? 'P' : 'p', enPassant: true });
          }
        }
      } else if (t === 'n') {
        for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
          const nr = r + dr, nc = c + dc;
          if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
          const to = nr * 8 + nc;
          const target = b[to];
          if (!target || pieceColor(target) === them) {
            moves.push({ from: i, to, piece: p, capture: target || undefined });
          }
        }
      } else if (t === 'b' || t === 'r' || t === 'q') {
        const dirs = [];
        if (t === 'b' || t === 'q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
        if (t === 'r' || t === 'q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
        for (const [dr, dc] of dirs) {
          let nr = r + dr, nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const to = nr * 8 + nc;
            const target = b[to];
            if (!target) {
              moves.push({ from: i, to, piece: p });
            } else {
              if (pieceColor(target) === them) {
                moves.push({ from: i, to, piece: p, capture: target });
              }
              break;
            }
            nr += dr; nc += dc;
          }
        }
      } else if (t === 'k') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            const nr = r + dr, nc = c + dc;
            if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
            const to = nr * 8 + nc;
            const target = b[to];
            if (!target || pieceColor(target) === them) {
              moves.push({ from: i, to, piece: p, capture: target || undefined });
            }
          }
        }
        // Castling
        if (us === 'w' && i === 60 && !this.isAttacked(60, 'b')) {
          if (this.castling.K && !b[61] && !b[62] && b[63] === 'R' && !this.isAttacked(61, 'b') && !this.isAttacked(62, 'b')) {
            moves.push({ from: 60, to: 62, piece: p, castle: 'K' });
          }
          if (this.castling.Q && !b[59] && !b[58] && !b[57] && b[56] === 'R' && !this.isAttacked(59, 'b') && !this.isAttacked(58, 'b')) {
            moves.push({ from: 60, to: 58, piece: p, castle: 'Q' });
          }
        } else if (us === 'b' && i === 4 && !this.isAttacked(4, 'w')) {
          if (this.castling.k && !b[5] && !b[6] && b[7] === 'r' && !this.isAttacked(5, 'w') && !this.isAttacked(6, 'w')) {
            moves.push({ from: 4, to: 6, piece: p, castle: 'k' });
          }
          if (this.castling.q && !b[3] && !b[2] && !b[1] && b[0] === 'r' && !this.isAttacked(3, 'w') && !this.isAttacked(2, 'w')) {
            moves.push({ from: 4, to: 2, piece: p, castle: 'q' });
          }
        }
      }
    }
    return moves;
  }

  applyMove(m) {
    const undo = {
      from: m.from,
      to: m.to,
      piece: this.board[m.from],
      captured: this.board[m.to],
      enPassant: m.enPassant || false,
      castle: m.castle || null,
      ep: this.ep,
      castling: { ...this.castling },
      halfmove: this.halfmove,
      fullmove: this.fullmove,
      turn: this.turn
    };

    const movedPiece = m.promo
      ? (this.turn === 'w' ? m.promo.toUpperCase() : m.promo.toLowerCase())
      : undo.piece;

    this.board[m.to] = movedPiece;
    this.board[m.from] = null;

    if (m.enPassant) {
      const capSq = this.turn === 'w' ? m.to + 8 : m.to - 8;
      undo.epCapturedPiece = this.board[capSq];
      undo.epCapturedSq = capSq;
      this.board[capSq] = null;
    }

    if (m.castle === 'K') { this.board[61] = 'R'; this.board[63] = null; }
    else if (m.castle === 'Q') { this.board[59] = 'R'; this.board[56] = null; }
    else if (m.castle === 'k') { this.board[5] = 'r'; this.board[7] = null; }
    else if (m.castle === 'q') { this.board[3] = 'r'; this.board[0] = null; }

    // Update castling rights
    if (m.from === 60 || m.to === 60) { this.castling.K = false; this.castling.Q = false; }
    if (m.from === 4 || m.to === 4) { this.castling.k = false; this.castling.q = false; }
    if (m.from === 63 || m.to === 63) this.castling.K = false;
    if (m.from === 56 || m.to === 56) this.castling.Q = false;
    if (m.from === 7 || m.to === 7) this.castling.k = false;
    if (m.from === 0 || m.to === 0) this.castling.q = false;

    this.ep = m.doublePush ? ((m.from + m.to) >> 1) : -1;
    this.halfmove = (pieceType(undo.piece) === 'p' || m.capture) ? 0 : this.halfmove + 1;
    if (this.turn === 'b') this.fullmove++;
    this.turn = this.turn === 'w' ? 'b' : 'w';
    return undo;
  }

  undoMove(u) {
    this.turn = u.turn;
    this.ep = u.ep;
    this.castling = u.castling;
    this.halfmove = u.halfmove;
    this.fullmove = u.fullmove;
    this.board[u.from] = u.piece;
    this.board[u.to] = u.captured;

    if (u.enPassant) {
      this.board[u.epCapturedSq] = u.epCapturedPiece;
    }
    if (u.castle === 'K') { this.board[63] = 'R'; this.board[61] = null; }
    else if (u.castle === 'Q') { this.board[56] = 'R'; this.board[59] = null; }
    else if (u.castle === 'k') { this.board[7] = 'r'; this.board[5] = null; }
    else if (u.castle === 'q') { this.board[0] = 'r'; this.board[3] = null; }
  }

  legalMoves() {
    const us = this.turn;
    const pseudo = this.generatePseudoMoves();
    const out = [];
    for (const m of pseudo) {
      const u = this.applyMove(m);
      if (!this.inCheck(us)) out.push(m);
      this.undoMove(u);
    }
    return out;
  }

  moveToUci(m) {
    return sqName(m.from) + sqName(m.to) + (m.promo || '');
  }

  moveToSan(m, allLegal = null) {
    if (m.castle === 'K' || m.castle === 'k') {
      const u = this.applyMove(m);
      const chk = this.inCheck();
      const mate = chk && this.legalMoves().length === 0;
      this.undoMove(u);
      return 'O-O' + (mate ? '#' : chk ? '+' : '');
    }
    if (m.castle === 'Q' || m.castle === 'q') {
      const u = this.applyMove(m);
      const chk = this.inCheck();
      const mate = chk && this.legalMoves().length === 0;
      this.undoMove(u);
      return 'O-O-O' + (mate ? '#' : chk ? '+' : '');
    }

    const pt = pieceType(m.piece);
    let san = '';
    if (pt !== 'p') {
      san += pt.toUpperCase();
      const legal = allLegal || this.legalMoves();
      const others = legal.filter(o =>
        o.to === m.to && o.from !== m.from && pieceType(o.piece) === pt
      );
      if (others.length > 0) {
        const sameFile = others.some(o => (o.from & 7) === (m.from & 7));
        const sameRank = others.some(o => (o.from >> 3) === (m.from >> 3));
        if (!sameFile) san += FILES[m.from & 7];
        else if (!sameRank) san += (8 - (m.from >> 3));
        else san += sqName(m.from);
      }
    } else if (m.capture) {
      san += FILES[m.from & 7];
    }

    if (m.capture) san += 'x';
    san += sqName(m.to);
    if (m.promo) san += '=' + m.promo.toUpperCase();

    const u = this.applyMove(m);
    const chk = this.inCheck();
    const mate = chk && this.legalMoves().length === 0;
    this.undoMove(u);
    if (mate) san += '#';
    else if (chk) san += '+';
    return san;
  }

  parseSan(sanRaw) {
    const clean = sanRaw
      .replace(/[+#!?]+$/g, '')
      .replace(/0-0-0/g, 'O-O-O')
      .replace(/0-0/g, 'O-O')
      .trim();

    const legal = this.legalMoves();
    if (clean === 'O-O') return legal.find(m => m.castle === 'K' || m.castle === 'k') || null;
    if (clean === 'O-O-O') return legal.find(m => m.castle === 'Q' || m.castle === 'q') || null;

    const match = clean.match(/^([NBRQK])?([a-h])?([1-8])?x?([a-h][1-8])(?:=([NBRQ]))?$/);
    if (!match) return null;
    const [, pChar, fromFile, fromRank, destStr, promoStr] = match;
    const targetType = pChar ? pChar.toLowerCase() : 'p';
    const to = sqIdx(destStr);
    const promo = promoStr ? promoStr.toLowerCase() : undefined;

    const candidates = legal.filter(m => {
      if (m.to !== to) return false;
      if (pieceType(m.piece) !== targetType) return false;
      if (fromFile && FILES[m.from & 7] !== fromFile) return false;
      if (fromRank && String(8 - (m.from >> 3)) !== fromRank) return false;
      if (promo && m.promo !== promo) return false;
      if (!promo && m.promo) return false;
      return true;
    });
    return candidates[0] || null;
  }

  moveFromUci(uci) {
    if (!uci || uci.length < 4) return null;
    const from = sqIdx(uci.slice(0, 2));
    const to = sqIdx(uci.slice(2, 4));
    const promo = uci[4] ? uci[4].toLowerCase() : undefined;
    return this.legalMoves().find(m => m.from === from && m.to === to && (!promo || m.promo === promo)) || null;
  }

  materialBalance() {
    const counts = {
      w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
      b: { p: 0, n: 0, b: 0, r: 0, q: 0 }
    };
    const vals = { p: 1, n: 3, b: 3, r: 5, q: 9 };
    let wMat = 0, bMat = 0;
    for (const p of this.board) {
      if (!p) continue;
      const t = pieceType(p);
      if (t === 'k') continue;
      const col = pieceColor(p);
      counts[col][t]++;
      if (col === 'w') wMat += vals[t];
      else bMat += vals[t];
    }
    const diff = (type) => counts.w[type] - counts.b[type];
    const wCaps = [];
    const bCaps = [];
    for (const t of ['q', 'r', 'b', 'n', 'p']) {
      const d = diff(t);
      if (d > 0) for (let i = 0; i < d; i++) wCaps.push(t);
      if (d < 0) for (let i = 0; i < -d; i++) bCaps.push(t);
    }
    return { wMat, bMat, diff: wMat - bMat, wAdvantagePieces: wCaps, bAdvantagePieces: bCaps };
  }
}

// Parse PGN clock comment like "0:01:23.4" or "1:45" into total seconds
export function parseClockSeconds(clkStr) {
  if (!clkStr) return null;
  const parts = clkStr.trim().split(':').map(Number);
  if (parts.some(n => !Number.isFinite(n))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return null;
}

export function formatClock(sec) {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return null;
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

// Classify Chess.com / Lichess TimeControl header (or Event fallback) into bullet | blitz | rapid | classical | unknown
export function classifyTimeControl(tcStr = '', eventStr = '') {
  if (tcStr && tcStr !== '-' && tcStr !== '?') {
    const m = String(tcStr).trim().match(/^(\d+)(?:\+(\d+))?$/);
    if (m) {
      const base = parseInt(m[1], 10);
      const inc = m[2] ? parseInt(m[2], 10) : 0;
      const est = base + inc * 40;
      if (base < 180 || est < 180) return 'bullet';
      if (est < 600) return 'blitz';
      if (est < 1800) return 'rapid';
      return 'classical';
    }
  }
  const ev = String(eventStr || '').toLowerCase();
  if (ev.includes('bullet') || ev.includes('ultrabullet')) return 'bullet';
  if (ev.includes('blitz')) return 'blitz';
  if (ev.includes('rapid')) return 'rapid';
  if (ev.includes('classical')) return 'classical';
  return 'unknown';
}

// Parse PGN string into headers + array of SAN moves + per-ply remaining clock seconds
export function parsePGN(pgnText) {
  const headers = {};
  const headerRegex = /\[([A-Za-z0-9_]+)\s+"([^"]*)"\]/g;
  let match;
  while ((match = headerRegex.exec(pgnText)) !== null) {
    headers[match[1]] = match[2];
  }

  let body = pgnText.replace(/\[[^\]]*\]/g, ' ');
  // Remove nested variations (simple pass)
  let prev;
  do {
    prev = body;
    body = body.replace(/\([^()]*\)/g, ' ');
  } while (body !== prev);
  // Remove semicolon comments
  body = body.replace(/;[^\n]*/g, ' ');

  // Tokenize keeping { ... } comment blocks intact so [%clk ...] attaches to the preceding move
  const tokenRegex = /\{[^}]*\}|\$\d+|\S+/g;
  const moves = [];
  const moveClocks = [];
  let tokMatch;
  while ((tokMatch = tokenRegex.exec(body)) !== null) {
    const tok = tokMatch[0];
    if (tok.startsWith('{')) {
      const clkMatch = tok.match(/\[%clk\s+([0-9:.]+)\]/i);
      if (clkMatch && moves.length > 0) {
        moveClocks[moves.length - 1] = parseClockSeconds(clkMatch[1]);
      }
      continue;
    }
    if (tok.startsWith('$')) continue;
    if (/^\d+\.+$/.test(tok)) continue;
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok)) {
      if (!headers.Result) headers.Result = tok;
      continue;
    }
    const stripped = tok.replace(/^\d+\.+/, '').trim();
    if (!stripped) continue;
    if (/^([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|O-O-O|O-O|0-0-0|0-0)[+#!?]*$/.test(stripped)) {
      moves.push(stripped.replace(/[!?]+$/g, ''));
      moveClocks.push(null);
    }
  }

  const timeControl = headers.TimeControl || '';
  const timeControlType = classifyTimeControl(timeControl, headers.Event || '');
  return { headers, moves, moveClocks, timeControl, timeControlType };
}

// Static evaluation from side-to-move's perspective (in centipawns)
export function staticEval(chess) {
  const b = chess.board;
  let mg = 0, eg = 0, phase = 0;
  let wBishops = 0, bBishops = 0;

  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p) continue;
    const isW = p === p.toUpperCase();
    const t = p.toLowerCase();
    const sq = isW ? i : (i ^ 56);
    const val = PIECE_VAL[t];

    if (t === 'n' || t === 'b') phase += 1;
    else if (t === 'r') phase += 2;
    else if (t === 'q') phase += 4;
    if (p === 'B') wBishops++;
    if (p === 'b') bBishops++;

    const sign = isW ? 1 : -1;
    if (t === 'k') {
      mg += sign * PST_MG.k[sq];
      eg += sign * PST_EG_K[sq];
    } else {
      const pst = PST_MG[t][sq];
      mg += sign * (val + pst);
      eg += sign * (val + pst * 0.72);
    }
  }

  // Bishop pair bonus
  if (wBishops >= 2) { mg += 32; eg += 42; }
  if (bBishops >= 2) { mg -= 32; eg -= 42; }

  const pClamped = Math.min(24, phase);
  let score = Math.round((mg * pClamped + eg * (24 - pClamped)) / 24);
  return chess.turn === 'w' ? score : -score;
}

const MATE_SCORE = 30000;
const tt = new Map();

function scoreMoveOrder(m, ttUci) {
  let s = 0;
  if (ttUci && (sqName(m.from) + sqName(m.to) + (m.promo || '')) === ttUci) s += 100000;
  if (m.capture) {
    s += 10000 + PIECE_VAL[pieceType(m.capture)] * 10 - PIECE_VAL[pieceType(m.piece)];
  }
  if (m.promo) s += 8000 + PIECE_VAL[m.promo];
  if (m.castle) s += 400;
  return s;
}

function quiescence(chess, alpha, beta, qDepth) {
  const standPat = staticEval(chess);
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  if (qDepth <= 0) return standPat;

  const caps = chess.legalMoves().filter(m => m.capture || m.promo);
  caps.sort((a, b) => scoreMoveOrder(b, null) - scoreMoveOrder(a, null));

  for (const m of caps) {
    const u = chess.applyMove(m);
    const sc = -quiescence(chess, -beta, -alpha, qDepth - 1);
    chess.undoMove(u);
    if (sc >= beta) return beta;
    if (sc > alpha) alpha = sc;
  }
  return alpha;
}

function negamax(chess, depth, alpha, beta, ply, state) {
  state.nodes++;
  if (state.nodes > state.maxNodes) return staticEval(chess);

  const origAlpha = alpha;
  const key = chess.posKey();
  const entry = tt.get(key);
  if (entry && entry.depth >= depth) {
    if (entry.flag === 0) return entry.score;
    if (entry.flag === 1 && entry.score > alpha) alpha = entry.score;
    else if (entry.flag === 2 && entry.score < beta) beta = entry.score;
    if (alpha >= beta) return entry.score;
  }

  const legal = chess.legalMoves();
  if (legal.length === 0) {
    if (chess.inCheck()) return -MATE_SCORE + ply;
    return 0; // stalemate
  }

  if (depth <= 0) {
    return quiescence(chess, alpha, beta, 3);
  }

  const ttUci = entry ? entry.bestUci : null;
  legal.sort((a, b) => scoreMoveOrder(b, ttUci) - scoreMoveOrder(a, ttUci));

  let bestScore = -Infinity;
  let bestUci = null;

  for (const m of legal) {
    const u = chess.applyMove(m);
    const sc = -negamax(chess, depth - 1, -beta, -alpha, ply + 1, state);
    chess.undoMove(u);

    if (sc > bestScore) {
      bestScore = sc;
      bestUci = chess.moveToUci(m);
    }
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }

  if (tt.size > 60000) tt.clear();
  tt.set(key, {
    depth,
    score: bestScore,
    bestUci,
    flag: bestScore <= origAlpha ? 2 : bestScore >= beta ? 1 : 0
  });
  return bestScore;
}

function extractPV(chess, firstMove, maxLen = 6) {
  const c = chess.clone();
  const pvSan = [];
  const pvUci = [];
  let move = firstMove;
  for (let i = 0; i < maxLen && move; i++) {
    pvSan.push(c.moveToSan(move));
    pvUci.push(c.moveToUci(move));
    c.applyMove(move);
    const entry = tt.get(c.posKey());
    if (!entry || !entry.bestUci) break;
    move = c.moveFromUci(entry.bestUci);
  }
  return { pvSan, pvUci };
}

// Evaluate a position and return top `multiPV` candidate lines.
// Scores are normalized to White's perspective (+ = White better).
export function analyzePosition(fen, depth = 3, multiPV = 3) {
  const chess = new Chess(fen);
  const legal = chess.legalMoves();
  const turnSign = chess.turn === 'w' ? 1 : -1;

  if (legal.length === 0) {
    const inChk = chess.inCheck();
    return {
      evalCp: inChk ? -turnSign * MATE_SCORE : 0,
      mate: inChk ? 0 : null,
      lines: [],
      bestMove: null
    };
  }

  const state = { nodes: 0, maxNodes: 260000 };
  const results = [];

  for (const m of legal) {
    const u = chess.applyMove(m);
    const score = -negamax(chess, Math.max(0, depth - 1), -MATE_SCORE, MATE_SCORE, 1, state);
    chess.undoMove(u);

    const whiteScore = score * turnSign;
    let mate = null;
    if (Math.abs(whiteScore) > MATE_SCORE - 100) {
      const plies = MATE_SCORE - Math.abs(whiteScore);
      mate = (whiteScore > 0 ? 1 : -1) * Math.max(1, Math.ceil(plies / 2));
    }

    const { pvSan, pvUci } = extractPV(chess, m, 6);
    results.push({
      move: m,
      uci: chess.moveToUci(m),
      san: chess.moveToSan(m, legal),
      scoreCp: whiteScore,
      mate,
      pvSan,
      pvUci
    });
  }

  results.sort((a, b) => b.scoreCp * turnSign - a.scoreCp * turnSign);
  const top = results.slice(0, Math.max(1, multiPV));

  return {
    evalCp: top[0].scoreCp,
    mate: top[0].mate,
    lines: top,
    bestMove: top[0],
    nodes: state.nodes
  };
}

// Check if a move leaves the moved piece en prise (undefended or attacked by lower-value piece)
export function isPieceSacrifice(chessBefore, move) {
  const pt = pieceType(move.piece);
  if (pt === 'p' || pt === 'k') return false;
  const val = PIECE_VAL[pt];
  const capVal = move.capture ? PIECE_VAL[pieceType(move.capture)] : 0;
  if (capVal >= val) return false; // even or winning capture

  const us = pieceColor(move.piece);
  const them = us === 'w' ? 'b' : 'w';
  const after = chessBefore.clone();
  after.applyMove(move);

  // Attacked by opponent?
  if (!after.isAttacked(move.to, them)) return false;

  // Check if opponent can win material by capturing
  const oppMoves = after.legalMoves().filter(o => o.to === move.to);
  if (oppMoves.length === 0) return false;
  const minAttacker = Math.min(...oppMoves.map(o => PIECE_VAL[pieceType(o.piece)]));
  const defended = after.isAttacked(move.to, us);
  return !defended || minAttacker < val;
}
