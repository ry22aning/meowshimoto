// Stockfish 19 NNUE WebAssembly Worker Manager (single-threaded lite-single, ~1.8 MB embedded net)
// Communicates via standard UCI protocol over postMessage, streaming live MultiPV lines
// with automatic graceful fallback to the built-in JS alpha-beta engine if WASM fails.

import { Chess, analyzePosition } from './chess-engine.js?v=meow11';

function uciLineToSan(fen, uciMoves = [], maxLen = 7) {
  const c = new Chess(fen);
  const sanOut = [];
  for (let i = 0; i < Math.min(uciMoves.length, maxLen); i++) {
    const m = c.moveFromUci(uciMoves[i]);
    if (!m) break;
    sanOut.push(c.moveToSan(m));
    c.applyMove(m);
  }
  return sanOut;
}

class StockfishManager {
  constructor() {
    this.worker = null;
    this.ready = false;
    this.failed = false;
    this.initPromise = null;
    this.currentFen = null;
    this.currentTurn = 'w';
    this.currentLines = new Map(); // multipv index (1..3) -> line object
    this.onUpdate = null;
    this.currentResolve = null;
    this.lastDepth = 0;
    this.lastNps = 0;
    this.lastNodes = 0;
    this.activeSearchId = 0;
    this.skillLevel = 20;
    this.multiPV = 3;
    this.hashMb = 32;
  }

  init() {
    if (this.ready) return Promise.resolve(true);
    if (this.failed) return Promise.resolve(false);
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise((resolve) => {
      try {
        const w = new Worker('./assets/engine/stockfish-19-lite-single.js');
        this.worker = w;
        let settled = false;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          this.ready = ok;
          this.failed = !ok;
          resolve(ok);
        };

        const timeout = setTimeout(() => finish(false), 12000);

        w.onmessage = (e) => {
          const line = typeof e.data === 'string' ? e.data : String(e.data || '');
          if (line === 'uciok') {
            w.postMessage(`setoption name Hash value ${this.hashMb}`);
            w.postMessage(`setoption name MultiPV value ${this.multiPV}`);
            w.postMessage('isready');
            return;
          }
          if (line === 'readyok') {
            clearTimeout(timeout);
            finish(true);
            return;
          }
          this._handleInfoOrBestmove(line);
        };

        w.onerror = () => {
          clearTimeout(timeout);
          finish(false);
        };

        w.postMessage('uci');
      } catch {
        this.failed = true;
        resolve(false);
      }
    });

    return this.initPromise;
  }

  _handleInfoOrBestmove(raw) {
    if (!this.currentFen) return;

    if (raw.startsWith('info ') && raw.includes(' pv ')) {
      const depthM = raw.match(/\bdepth\s+(\d+)/);
      const mpvM = raw.match(/\bmultipv\s+(\d+)/);
      const nodesM = raw.match(/\bnodes\s+(\d+)/);
      const npsM = raw.match(/\bnps\s+(\d+)/);
      const cpM = raw.match(/\bscore\s+cp\s+(-?\d+)/);
      const mateM = raw.match(/\bscore\s+mate\s+(-?\d+)/);
      const pvM = raw.match(/\bpv\s+(.+)$/);

      if (!pvM) return;
      const depth = depthM ? parseInt(depthM[1], 10) : 0;
      const mpv = mpvM ? parseInt(mpvM[1], 10) : 1;
      const nodes = nodesM ? parseInt(nodesM[1], 10) : this.lastNodes;
      const nps = npsM ? parseInt(npsM[1], 10) : this.lastNps;

      const pvUci = pvM[1].trim().split(/\s+/);
      const sign = this.currentTurn === 'w' ? 1 : -1;

      let evalCp = 0;
      let mate = null;
      if (mateM) {
        mate = parseInt(mateM[1], 10) * sign;
        evalCp = mate >= 0 ? (mate === 0 ? sign * 30000 : 29000 - Math.abs(mate) * 100) : (-29000 + Math.abs(mate) * 100);
      } else if (cpM) {
        evalCp = parseInt(cpM[1], 10) * sign;
      }

      const pvSan = uciLineToSan(this.currentFen, pvUci, 7);
      if (!pvSan.length) return;

      this.lastDepth = Math.max(this.lastDepth, depth);
      this.lastNodes = nodes;
      this.lastNps = nps;

      this.currentLines.set(mpv, {
        multipv: mpv,
        uci: pvUci[0],
        san: pvSan[0],
        evalCp,
        mate,
        depth,
        pvUci,
        pvSan
      });

      if (this.onUpdate) {
        const sorted = this._getSortedLines();
        if (sorted.length) {
          this.onUpdate({
            engineName: 'Stockfish 19 NNUE',
            isNNUE: true,
            depth: this.lastDepth,
            nodes: this.lastNodes,
            nps: this.lastNps,
            evalCp: sorted[0].evalCp,
            mate: sorted[0].mate,
            lines: sorted,
            done: false
          });
        }
      }
      return;
    }

    if (raw.startsWith('bestmove')) {
      const sorted = this._getSortedLines();
      const result = {
        engineName: 'Stockfish 19 NNUE',
        isNNUE: true,
        depth: this.lastDepth,
        nodes: this.lastNodes,
        nps: this.lastNps,
        evalCp: sorted[0]?.evalCp ?? 0,
        mate: sorted[0]?.mate ?? null,
        lines: sorted,
        done: true
      };
      if (this.onUpdate) this.onUpdate(result);
      if (this.currentResolve) {
        const r = this.currentResolve;
        this.currentResolve = null;
        r(result);
      }
    }
  }

  _getSortedLines() {
    return Array.from(this.currentLines.values())
      .sort((a, b) => a.multipv - b.multipv)
      .slice(0, this.multiPV);
  }

  stop() {
    if (this.worker && this.ready) {
      try { this.worker.postMessage('stop'); } catch {}
    }
    this.onUpdate = null;
    if (this.currentResolve) {
      const r = this.currentResolve;
      this.currentResolve = null;
      const sorted = this._getSortedLines();
      r({
        engineName: 'Stockfish 19 NNUE',
        isNNUE: true,
        depth: this.lastDepth,
        nodes: this.lastNodes,
        nps: this.lastNps,
        evalCp: sorted[0]?.evalCp ?? 0,
        mate: sorted[0]?.mate ?? null,
        lines: sorted,
        done: true
      });
    }
  }

  async analyze(fen, { depth = 14, multiPV = 3, onUpdate = null } = {}) {
    const searchId = ++this.activeSearchId;
    this.stop();

    const ok = await this.init();
    if (searchId !== this.activeSearchId) return null;

    if (!ok || !this.worker) {
      // Graceful fallback to local JS engine
      const res = analyzePosition(fen, 3, multiPV);
      const out = {
        engineName: 'Local JS Fallback',
        isNNUE: false,
        depth: 3,
        nodes: res.nodes || 0,
        nps: 0,
        evalCp: res.evalCp,
        mate: res.mate,
        lines: res.lines.map((l, i) => ({
          multipv: i + 1,
          uci: l.uci,
          san: l.san,
          evalCp: l.scoreCp,
          mate: l.mate,
          depth: 3,
          pvUci: l.pvUci,
          pvSan: l.pvSan
        })),
        done: true
      };
      if (onUpdate) onUpdate(out);
      return out;
    }

    this.multiPV = multiPV;
    this.currentFen = fen;
    this.currentTurn = fen.split(' ')[1] || 'w';
    this.currentLines.clear();
    this.lastDepth = 0;
    this.lastNodes = 0;
    this.lastNps = 0;
    this.onUpdate = onUpdate;

    this.worker.postMessage(`setoption name UCI_LimitStrength value false`);
    this.worker.postMessage(`setoption name MultiPV value ${multiPV}`);
    this.worker.postMessage(`position fen ${fen}`);
    this.worker.postMessage(`go depth ${depth}`);

    return new Promise((resolve) => {
      this.currentResolve = resolve;
    });
  }

  // Separate strength-capped search for the Yellow "Human Level (1600-2400 Elo)" arrow
  async analyzeAtElo(fen, { elo = 2000, depth = 10 } = {}) {
    const clampedElo = Math.max(1600, Math.min(2400, Math.round(elo)));
    const searchId = ++this.activeSearchId;
    this.stop();

    const ok = await this.init();
    if (searchId !== this.activeSearchId || !ok || !this.worker) return null;

    this.multiPV = 1;
    this.currentFen = fen;
    this.currentTurn = fen.split(' ')[1] || 'w';
    this.currentLines.clear();
    this.lastDepth = 0;
    this.lastNodes = 0;
    this.lastNps = 0;
    this.onUpdate = null;

    this.worker.postMessage(`setoption name UCI_LimitStrength value true`);
    this.worker.postMessage(`setoption name UCI_Elo value ${clampedElo}`);
    this.worker.postMessage(`setoption name MultiPV value 1`);
    this.worker.postMessage(`position fen ${fen}`);
    this.worker.postMessage(`go depth ${depth}`);

    const res = await new Promise((resolve) => {
      this.currentResolve = resolve;
    });

    // Always restore full uncapped strength immediately after
    if (this.worker && this.ready) {
      this.worker.postMessage(`setoption name UCI_LimitStrength value false`);
      this.worker.postMessage(`setoption name MultiPV value 3`);
    }

    if (searchId !== this.activeSearchId || !res?.lines?.length) return null;
    const line = res.lines[0];
    return {
      elo: clampedElo,
      uci: line.uci,
      san: line.san,
      evalCp: line.evalCp,
      mate: line.mate,
      pvSan: line.pvSan
    };
  }
}

export const stockfish = new StockfishManager();
