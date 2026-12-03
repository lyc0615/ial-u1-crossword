// Crossword layout generator (works in browser and Node)
(function (root) {
  const MAX = 17; // max grid width/height

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const key = (r, c) => r + "," + c;

  function tryBuild(pool, target) {
    const cells = new Map();
    const placed = [];
    let minR = 0, maxR = 0, minC = 0, maxC = 0, inters = 0;

    function check(word, r, c, dir) {
      const dr = dir === "down" ? 1 : 0, dc = dir === "across" ? 1 : 0;
      const L = word.length;
      if (cells.has(key(r - dr, c - dc))) return -1;
      if (cells.has(key(r + dr * L, c + dc * L))) return -1;
      const nMinR = Math.min(minR, r), nMaxR = Math.max(maxR, r + dr * (L - 1));
      const nMinC = Math.min(minC, c), nMaxC = Math.max(maxC, c + dc * (L - 1));
      if (nMaxR - nMinR + 1 > MAX || nMaxC - nMinC + 1 > MAX) return -1;
      let n = 0;
      for (let i = 0; i < L; i++) {
        const rr = r + dr * i, cc = c + dc * i;
        const cell = cells.get(key(rr, cc));
        if (cell) {
          if (cell.ch !== word[i] || cell[dir]) return -1;
          n++;
        } else if (cells.has(key(rr + dc, cc + dr)) || cells.has(key(rr - dc, cc - dr))) {
          return -1;
        }
      }
      if (n === 0) return -1;
      const area = (nMaxR - nMinR + 1) * (nMaxC - nMinC + 1);
      return { n, area };
    }

    function place(entry, word, r, c, dir) {
      const dr = dir === "down" ? 1 : 0, dc = dir === "across" ? 1 : 0;
      for (let i = 0; i < word.length; i++) {
        const k = key(r + dr * i, c + dc * i);
        const cell = cells.get(k) || { ch: word[i] };
        cell[dir] = true;
        cells.set(k, cell);
      }
      minR = Math.min(minR, r); maxR = Math.max(maxR, r + dr * (word.length - 1));
      minC = Math.min(minC, c); maxC = Math.max(maxC, c + dc * (word.length - 1));
      placed.push({ ...entry, word, row: r, col: c, dir });
    }

    const items = pool.map(e => ({ e, w: e.a.replace(/[^A-Z]/g, "") }));
    // first word: a medium-long one
    let firstIdx = items.findIndex(x => x.w.length >= 7 && x.w.length <= 12);
    if (firstIdx < 0) firstIdx = 0;
    const first = items.splice(firstIdx, 1)[0];
    place(first.e, first.w, 0, 0, Math.random() < 0.5 ? "across" : "down");

    let remaining = items;
    for (let pass = 0; pass < 3 && placed.length < target && remaining.length; pass++) {
      const left = [];
      for (const it of remaining) {
        if (placed.length >= target) { left.push(it); continue; }
        if (placed.some(p => p.word === it.w)) continue;
        let best = null;
        for (const p of placed) {
          const ndir = p.dir === "across" ? "down" : "across";
          for (let i = 0; i < p.word.length; i++) {
            for (let j = 0; j < it.w.length; j++) {
              if (p.word[i] !== it.w[j]) continue;
              const pr = p.row + (p.dir === "down" ? i : 0);
              const pc = p.col + (p.dir === "across" ? i : 0);
              const r = ndir === "down" ? pr - j : pr;
              const c = ndir === "across" ? pc - j : pc;
              const res = check(it.w, r, c, ndir);
              if (res === -1) continue;
              const score = res.n * 50 - res.area * 0.3 + Math.random() * 10;
              if (!best || score > best.score) best = { score, r, c, dir: ndir, n: res.n };
            }
          }
        }
        if (best) { place(it.e, it.w, best.r, best.c, best.dir); inters += best.n; }
        else left.push(it);
      }
      remaining = left;
    }

    const rows = maxR - minR + 1, cols = maxC - minC + 1;
    placed.forEach(p => { p.row -= minR; p.col -= minC; });
    return { placed, rows, cols, score: placed.length * 1000 + inters * 30 - rows * cols * 1.5 - Math.abs(rows - cols) * 10 };
  }

  function generate(bank, target) {
    let best = null;
    for (let t = 0; t < 80; t++) {
      const res = tryBuild(shuffle(bank.slice()), target);
      if (!best || res.score > best.score) best = res;
    }
    return finalize(best);
  }

  function finalize({ placed, rows, cols }) {
    const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
    placed.forEach((p, idx) => {
      for (let i = 0; i < p.word.length; i++) {
        const r = p.row + (p.dir === "down" ? i : 0), c = p.col + (p.dir === "across" ? i : 0);
        if (!grid[r][c]) grid[r][c] = { ch: p.word[i] };
        grid[r][c][p.dir] = idx;
      }
    });
    // numbering
    const starts = [...new Set(placed.map(p => p.row * 1000 + p.col))].sort((a, b) => a - b);
    const numOf = new Map(starts.map((s, i) => [s, i + 1]));
    const words = placed.map(p => ({
      answer: p.word,
      display: p.a,
      clue: p.c,
      enumeration: p.a.split(" ").map(s => s.length).join(","),
      row: p.row, col: p.col, dir: p.dir,
      num: numOf.get(p.row * 1000 + p.col),
      len: p.word.length,
    }));
    words.forEach(w => { grid[w.row][w.col].num = w.num; });
    return { rows, cols, grid, words };
  }

  const api = { generate, shuffle };
  if (typeof module !== "undefined") module.exports = api;
  else root.Crossword = api;
})(this);
