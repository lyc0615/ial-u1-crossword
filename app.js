(() => {
  const $ = s => document.querySelector(s);
  const gridEl = $("#grid");

  let topic = "physics";
  let puzzle = null;
  let inputs = [];          // inputs[r][c]
  let dir = "across";
  let cur = null;           // {r, c}
  let seconds = 0, timerId = null, finished = false;
  let justFocused = false;

  // ---------- Puzzle setup ----------
  function bankFor(t) {
    if (t === "mixed") {
      const seen = new Set();
      return [...BANKS.physics, ...BANKS.chemistry].filter(e => {
        const k = e.a.replace(/ /g, "");
        if (seen.has(k)) return false;
        seen.add(k); return true;
      });
    }
    return BANKS[t];
  }

  function newPuzzle() {
    const target = +$("#size").value;
    puzzle = Crossword.generate(bankFor(topic), target);
    finished = false;
    cur = null;
    gridEl.classList.remove("solved");
    render();
    startTimer();
    const first = puzzle.words.slice().sort((a, b) => a.num - b.num)[0];
    dir = first.dir;
    focusCell(first.row, first.col);
  }

  // ---------- Rendering ----------
  function fitCells() {
    if (!puzzle) return;
    const avail = $("#gridWrap").clientWidth - 12;
    const size = Math.max(22, Math.min(42, Math.floor(avail / puzzle.cols)));
    document.documentElement.style.setProperty("--cell", size + "px");
  }

  function render() {
    gridEl.innerHTML = "";
    gridEl.style.gridTemplateColumns = `repeat(${puzzle.cols}, var(--cell))`;
    inputs = puzzle.grid.map(() => []);
    fitCells();

    puzzle.grid.forEach((row, r) => row.forEach((cell, c) => {
      const div = document.createElement("div");
      if (!cell) { div.className = "cell block"; gridEl.appendChild(div); return; }
      div.className = "cell open";
      if (cell.num) {
        const n = document.createElement("span");
        n.className = "num"; n.textContent = cell.num;
        div.appendChild(n);
      }
      const inp = document.createElement("input");
      inp.setAttribute("autocomplete", "off");
      inp.setAttribute("autocorrect", "off");
      inp.setAttribute("autocapitalize", "characters");
      inp.setAttribute("spellcheck", "false");
      inp.setAttribute("aria-label", `Row ${r + 1} column ${c + 1}`);
      inp.addEventListener("focus", () => onFocus(r, c));
      inp.addEventListener("click", () => onClick(r, c));
      inp.addEventListener("keydown", e => onKey(e, r, c));
      inp.addEventListener("input", e => onInput(e, r, c));
      div.appendChild(inp);
      inputs[r][c] = inp;
      gridEl.appendChild(div);
    }));

    renderClues();
    updateProgress();
  }

  function renderClues() {
    for (const d of ["across", "down"]) {
      const ol = $(`#${d}List`);
      ol.innerHTML = "";
      puzzle.words
        .map((w, i) => ({ w, i }))
        .filter(x => x.w.dir === d)
        .sort((a, b) => a.w.num - b.w.num)
        .forEach(({ w, i }) => {
          const li = document.createElement("li");
          li.dataset.idx = i;
          li.innerHTML = `<b>${w.num}</b><span>${escapeHtml(w.clue)} <span class="enum">(${w.enumeration})</span></span>`;
          li.addEventListener("click", () => { dir = w.dir; focusCell(w.row, w.col); });
          ol.appendChild(li);
        });
    }
  }

  const escapeHtml = s => s.replace(/[&<>]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]));

  // ---------- Navigation ----------
  const cellAt = (r, c) => puzzle.grid[r] && puzzle.grid[r][c];
  const step = d => d === "across" ? [0, 1] : [1, 0];

  function wordCells(idx) {
    const w = puzzle.words[idx];
    const [dr, dc] = step(w.dir);
    return Array.from({ length: w.len }, (_, i) => [w.row + dr * i, w.col + dc * i]);
  }

  function currentWordIdx() {
    if (!cur) return null;
    const cell = cellAt(cur.r, cur.c);
    return cell[dir] !== undefined ? cell[dir] : null;
  }

  function focusCell(r, c) {
    const inp = inputs[r] && inputs[r][c];
    if (!inp) return;
    if (document.activeElement === inp) { onFocus(r, c, true); return; }
    inp.focus({ preventScroll: true });
  }

  function onFocus(r, c, force) {
    justFocused = !force;
    const cell = cellAt(r, c);
    if (cell[dir] === undefined) dir = dir === "across" ? "down" : "across";
    cur = { r, c };
    highlight();
    setTimeout(() => { justFocused = false; }, 250);
  }

  function onClick(r, c) {
    if (justFocused) { justFocused = false; return; }
    toggleDir();
  }

  function toggleDir() {
    if (!cur) return;
    const cell = cellAt(cur.r, cur.c);
    const other = dir === "across" ? "down" : "across";
    if (cell[other] !== undefined) { dir = other; highlight(); }
  }

  function highlight() {
    gridEl.querySelectorAll(".cell.hl, .cell.cur").forEach(el => el.classList.remove("hl", "cur"));
    document.querySelectorAll(".clue-col li.active").forEach(el => el.classList.remove("active"));
    const idx = currentWordIdx();
    if (idx === null) return;
    wordCells(idx).forEach(([r, c]) => inputs[r][c].parentElement.classList.add("hl"));
    inputs[cur.r][cur.c].parentElement.classList.add("cur");
    const li = document.querySelector(`.clue-col li[data-idx="${idx}"]`);
    if (li) {
      li.classList.add("active");
      const box = $(".clues");
      if (getComputedStyle(box).overflowY === "auto") {
        const top = li.offsetTop - box.offsetTop;
        if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 60) box.scrollTo({ top: top - 80, behavior: "smooth" });
      }
    }
    const w = puzzle.words[idx];
    $("#clueBar .cb-num").textContent = `${w.num} ${w.dir === "across" ? "Across" : "Down"}`;
    $("#clueBar .cb-text").innerHTML = `${escapeHtml(w.clue)} <span class="enum" style="color:var(--muted)">(${w.enumeration})</span>`;
  }

  function move(dr, dc) {
    let r = cur.r + dr, c = cur.c + dc;
    while (r >= 0 && c >= 0 && r < puzzle.rows && c < puzzle.cols) {
      if (cellAt(r, c)) { focusCell(r, c); return true; }
      r += dr; c += dc;
    }
    return false;
  }

  function advance(back = false) {
    const idx = currentWordIdx();
    if (idx === null) return;
    const cells = wordCells(idx);
    const pos = cells.findIndex(([r, c]) => r === cur.r && c === cur.c);
    if (back) {
      if (pos > 0) focusCell(...cells[pos - 1]);
      return;
    }
    // jump to next empty cell in word, else next cell
    for (let i = pos + 1; i < cells.length; i++) {
      const [r, c] = cells[i];
      if (!inputs[r][c].value) { focusCell(r, c); return; }
    }
    if (pos < cells.length - 1) focusCell(...cells[pos + 1]);
  }

  function orderedWords() {
    return puzzle.words.map((w, i) => ({ w, i }))
      .sort((a, b) => (a.w.dir === b.w.dir ? a.w.num - b.w.num : a.w.dir === "across" ? -1 : 1));
  }

  function jumpClue(delta) {
    const list = orderedWords();
    const idx = currentWordIdx();
    let p = list.findIndex(x => x.i === idx);
    p = (p + delta + list.length) % list.length;
    const { w, i } = list[p];
    dir = w.dir;
    const cells = wordCells(i);
    const empty = cells.find(([r, c]) => !inputs[r][c].value) || cells[0];
    focusCell(...empty);
  }

  // ---------- Input ----------
  function setLetter(r, c, ch) {
    const inp = inputs[r][c];
    const el = inp.parentElement;
    if (el.classList.contains("revealed")) return; // revealed letters are locked
    inp.value = ch;
    el.classList.remove("wrong", "right");
  }

  function onKey(e, r, c) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (cur) { r = cur.r; c = cur.c; } // always act on the logical cursor (robust to very fast typing)
    const k = e.key;
    if (/^[a-zA-Z]$/.test(k)) {
      e.preventDefault();
      setLetter(r, c, k.toUpperCase());
      afterEdit();
      advance();
    } else if (k === "Backspace") {
      e.preventDefault();
      const el = inputs[r][c].parentElement;
      if (inputs[r][c].value && !el.classList.contains("revealed")) setLetter(r, c, "");
      else { advance(true); if (cur) setLetter(cur.r, cur.c, ""); }
      afterEdit();
    } else if (k === "Delete") {
      e.preventDefault(); setLetter(r, c, ""); afterEdit();
    } else if (k.startsWith("Arrow")) {
      e.preventDefault();
      const want = (k === "ArrowLeft" || k === "ArrowRight") ? "across" : "down";
      if (dir !== want && cellAt(r, c)[want] !== undefined) { dir = want; highlight(); return; }
      const map = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
      move(...map[k]);
    } else if (k === "Tab" || k === "Enter") {
      e.preventDefault(); jumpClue(e.shiftKey ? -1 : 1);
    } else if (k === " ") {
      e.preventDefault(); toggleDir();
    } else if (k.length === 1) {
      e.preventDefault();
    }
  }

  // Mobile keyboards (keydown gives "Unidentified")
  function onInput(e, r, c) {
    const inp = e.target;
    const letters = inp.value.toUpperCase().replace(/[^A-Z]/g, "");
    const ch = letters.slice(-1);
    inp.value = "";
    setLetter(r, c, ch);
    afterEdit();
    if (ch) advance();
  }

  // ---------- State checks ----------
  function allCells() {
    const out = [];
    puzzle.grid.forEach((row, r) => row.forEach((cell, c) => { if (cell) out.push([r, c, cell]); }));
    return out;
  }

  function afterEdit() {
    updateProgress();
    if (finished) return;
    const cells = allCells();
    if (cells.every(([r, c]) => inputs[r][c].value)) {
      if (cells.every(([r, c, cell]) => inputs[r][c].value === cell.ch)) win();
      else toast("Grid full, but something's not right — try ✓ Check");
    }
  }

  function updateProgress() {
    const cells = allCells();
    const filled = cells.filter(([r, c]) => inputs[r][c].value).length;
    const pct = Math.round((filled / cells.length) * 100);
    $("#progBar").style.width = pct + "%";
    $("#progText").textContent = `${filled} / ${cells.length} letters · ${pct}%`;
    puzzle.words.forEach((w, i) => {
      const done = wordCells(i).every(([r, c]) => inputs[r][c].value);
      const li = document.querySelector(`.clue-col li[data-idx="${i}"]`);
      if (li) li.classList.toggle("done", done);
    });
  }

  function check() {
    let wrong = 0, filled = 0;
    allCells().forEach(([r, c, cell]) => {
      const inp = inputs[r][c], el = inp.parentElement;
      if (!inp.value) return;
      filled++;
      const ok = inp.value === cell.ch;
      el.classList.toggle("wrong", !ok);
      el.classList.toggle("right", ok && !el.classList.contains("revealed"));
      if (!ok) wrong++;
    });
    if (!filled) toast("Fill in some letters first!");
    else toast(wrong ? `${wrong} incorrect letter${wrong > 1 ? "s" : ""} marked in red` : "Everything so far is correct ✨");
  }

  function reveal(cells) {
    cells.forEach(([r, c]) => {
      const cell = cellAt(r, c), inp = inputs[r][c], el = inp.parentElement;
      if (inp.value === cell.ch) return;
      inp.value = cell.ch;
      el.classList.remove("wrong", "right");
      el.classList.add("revealed");
    });
    afterEdit();
  }

  function win() {
    finished = true;
    stopTimer();
    gridEl.classList.add("solved");
    const revealed = gridEl.querySelectorAll(".revealed").length;
    $("#modalText").textContent =
      `You solved ${puzzle.words.length} ${topic === "mixed" ? "physics & chemistry" : topic} clues in ${fmt(seconds)}` +
      (revealed ? ` (with ${revealed} revealed letter${revealed > 1 ? "s" : ""}).` : " with no help — superb!");
    setTimeout(() => { $("#modal").hidden = false; }, 600);
  }

  // ---------- Timer & toast ----------
  const fmt = s => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  function startTimer() {
    stopTimer(); seconds = 0; $("#timer").textContent = fmt(0);
    timerId = setInterval(() => { seconds++; $("#timer").textContent = fmt(seconds); }, 1000);
  }
  function stopTimer() { clearInterval(timerId); }

  let toastT;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2400);
  }

  // ---------- Wire up ----------
  $("#tabs").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    document.querySelectorAll("#tabs button").forEach(x => x.classList.toggle("active", x === b));
    topic = b.dataset.topic;
    newPuzzle();
  });
  $("#size").addEventListener("change", newPuzzle);
  $("#newBtn").addEventListener("click", newPuzzle);
  $("#checkBtn").addEventListener("click", () => { check(); refocus(); });
  $("#revLetter").addEventListener("click", () => { if (cur) reveal([[cur.r, cur.c]]); refocus(); });
  $("#revWord").addEventListener("click", () => { const i = currentWordIdx(); if (i !== null) reveal(wordCells(i)); refocus(); });
  $("#revAll").addEventListener("click", () => {
    if (confirm("Reveal the whole puzzle?")) reveal(allCells().map(([r, c]) => [r, c]));
  });
  $("#clearBtn").addEventListener("click", () => {
    if (!confirm("Clear all your answers?")) return;
    allCells().forEach(([r, c]) => { inputs[r][c].value = ""; inputs[r][c].parentElement.classList.remove("wrong", "right", "revealed"); });
    finished = false; gridEl.classList.remove("solved"); updateProgress(); startTimer(); refocus();
  });
  $("#modalNew").addEventListener("click", () => { $("#modal").hidden = true; newPuzzle(); });
  $("#modalClose").addEventListener("click", () => { $("#modal").hidden = true; });
  window.addEventListener("resize", fitCells);

  function refocus() { if (cur) focusCell(cur.r, cur.c); }

  newPuzzle();
})();
