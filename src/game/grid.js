/**
 * Hex bubble lattice.
 *
 * Rows are stored by an absolute row index. The ceiling can add a fresh row
 * at the top without re-indexing the board, which keeps the staggering stable:
 * odd rows hold 8 bubbles, even rows hold 9.
 */
export class Board {
  constructor(config) {
    this.config = config;
    this.cells = new Map();
    this.topDrops = 0;
    this.level = null;
    this.world = null;
    this.nextId = 1;
    this.paletteSize = 3;
  }

  key(ri, c) {
    return ri + ":" + c;
  }

  rowIsOdd(ri) {
    return Math.abs(ri) % 2 === 1;
  }

  rowLength(ri) {
    return this.rowIsOdd(ri) ? this.config.board.cols - 1 : this.config.board.cols;
  }

  xFor(ri, c) {
    return c - 4 + (this.rowIsOdd(ri) ? 0.5 : 0);
  }

  yFor(ri) {
    return this.config.board.topY - (ri + this.topDrops) * this.config.board.rowH;
  }

  posFor(ri, c) {
    return { x: this.xFor(ri, c), y: this.yFor(ri) };
  }

  validCell(ri, c) {
    if (ri < -this.topDrops) return false;
    if (ri > this.config.board.maxRows + 6) return false;
    return c >= 0 && c < this.rowLength(ri);
  }

  reset(level, world) {
    this.cells.clear();
    this.topDrops = 0;
    this.nextId = 1;
    this.level = level;
    this.world = world;
    this.paletteSize = level.colors || 3;
    level.rows.forEach((row, ri) => {
      for (let c = 0; c < row.length; c += 1) {
        const ch = row[c];
        if (ch === ".") continue;
        const cell = { ri, c, id: this.nextId++, color: null, type: "normal", special: null, lumi: false, hp: 0 };
        if (ch >= "0" && ch <= "9") {
          cell.color = Number(ch);
        } else if (ch >= "a" && ch <= "e") {
          cell.color = ch.charCodeAt(0) - 97;
          cell.lumi = true;
        } else if (ch === "s") {
          cell.type = "stone";
          cell.hp = 2;
        } else if (ch === "f") {
          cell.special = "frozen";
          cell.color = (ri * 3 + c) % Math.max(1, this.paletteSize);
        } else if (ch === "x") {
          cell.type = "bomb";
        }
        this.cells.set(this.key(ri, c), cell);
      }
    });
  }

  addCell(ri, c, data) {
    if (!this.validCell(ri, c) || this.cellAt(ri, c)) return null;
    const cell = Object.assign(
      { ri, c, id: this.nextId++, color: null, type: "normal", special: null, lumi: false, hp: 0 },
      data || {}
    );
    this.cells.set(this.key(ri, c), cell);
    return cell;
  }

  cellAt(ri, c) {
    return this.cells.get(this.key(ri, c)) || null;
  }

  removeCell(cell) {
    this.cells.delete(this.key(cell.ri, cell.c));
  }

  all() {
    return Array.from(this.cells.values());
  }

  count() {
    return this.cells.size;
  }

  isEmpty() {
    return this.cells.size === 0;
  }

  /** Neighbour cells for the offset lattice. */
  neighborCells(ri, c) {
    const out = [];
    const same = [c - 1, c + 1];
    for (const nc of same) {
      const cell = this.cellAt(ri, nc);
      if (cell) out.push(cell);
    }
    const odd = this.rowIsOdd(ri);
    const cols = odd ? [c, c + 1] : [c - 1, c];
    for (const dr of [-1, 1]) {
      for (const nc of cols) {
        const cell = this.cellAt(ri + dr, nc);
        if (cell) out.push(cell);
      }
    }
    return out;
  }

  neighborSlots(ri, c) {
    const out = [];
    for (const nc of [c - 1, c + 1]) {
      if (this.validCell(ri, nc) && !this.cellAt(ri, nc)) out.push({ ri, c: nc });
    }
    const odd = this.rowIsOdd(ri);
    const cols = odd ? [c, c + 1] : [c - 1, c];
    for (const dr of [-1, 1]) {
      for (const nc of cols) {
        if (this.validCell(ri + dr, nc) && !this.cellAt(ri + dr, nc)) out.push({ ri: ri + dr, c: nc });
      }
    }
    return out;
  }

  matchGroup(start) {
    if (!start || start.type !== "normal" || start.special === "frozen" || start.color == null) return [];
    const color = start.color;
    const seen = new Set();
    const queue = [start];
    const out = [];
    seen.add(this.key(start.ri, start.c));
    while (queue.length) {
      const cell = queue.pop();
      out.push(cell);
      for (const n of this.neighborCells(cell.ri, cell.c)) {
        if (seen.has(this.key(n.ri, n.c))) continue;
        if (n.type !== "normal" || n.special === "frozen" || n.color !== color) continue;
        seen.add(this.key(n.ri, n.c));
        queue.push(n);
      }
    }
    return out;
  }

  /** Group size if a virtual bubble of `color` sat at (ri,c). */
  virtualMatchSize(ri, c, color) {
    const seen = new Set([this.key(ri, c)]);
    const queue = [{ ri, c }];
    let count = 1;
    while (queue.length) {
      const cur = queue.pop();
      const slots = this.neighborSlots(cur.ri, cur.c);
      const nbrs = this.neighborCells(cur.ri, cur.c);
      for (const cell of nbrs) {
        if (seen.has(this.key(cell.ri, cell.c))) continue;
        if (cell.type !== "normal" || cell.special === "frozen" || cell.color !== color) continue;
        seen.add(this.key(cell.ri, cell.c));
        count += 1;
        queue.push(cell);
      }
      // The virtual root's own empty neighbours were already visited by
      // neighbourCells on its neighbours; this line only keeps the linter calm.
      void slots;
    }
    return count;
  }

  remove(cells) {
    for (const cell of cells) this.cells.delete(this.key(cell.ri, cell.c));
    return cells;
  }

  /** Bombs and fire clear stone; chain-detonate bombs inside the blast. */
  explode(x, y, radius) {
    const removed = [];
    const bombs = [];
    const seen = new Set();
    const queue = [{ x, y, r: radius }];
    let guard = 0;
    while (queue.length && guard < 12) {
      guard += 1;
      const blast = queue.shift();
      for (const cell of this.cells.values()) {
        if (seen.has(cell.id)) continue;
        const p = this.posFor(cell.ri, cell.c);
        const d = Math.hypot(p.x - blast.x, p.y - blast.y);
        if (d > blast.r) continue;
        seen.add(cell.id);
        removed.push(cell);
        if (cell.type === "bomb") {
          bombs.push({ x: p.x, y: p.y });
          queue.push({ x: p.x, y: p.y, r: this.config.rules.bombRadius });
        }
      }
    }
    for (const cell of removed) this.cells.delete(this.key(cell.ri, cell.c));
    return { cells: removed, bombs };
  }

  /** Remove bubbles no longer connected to the current ceiling row. */
  unsupported() {
    if (!this.cells.size) return [];
    let minRi = Infinity;
    for (const cell of this.cells.values()) minRi = Math.min(minRi, cell.ri);
    const seen = new Set();
    const queue = [];
    for (const cell of this.cells.values()) {
      if (cell.ri === minRi) {
        seen.add(this.key(cell.ri, cell.c));
        queue.push(cell);
      }
    }
    while (queue.length) {
      const cell = queue.pop();
      for (const n of this.neighborCells(cell.ri, cell.c)) {
        const k = this.key(n.ri, n.c);
        if (seen.has(k)) continue;
        seen.add(k);
        queue.push(n);
      }
    }
    const falling = [];
    for (const cell of this.cells.values()) {
      if (!seen.has(this.key(cell.ri, cell.c))) falling.push(cell);
    }
    for (const cell of falling) this.cells.delete(this.key(cell.ri, cell.c));
    return falling;
  }

  thawAround(cells) {
    const thawed = new Map();
    for (const removed of cells) {
      for (const n of this.neighborCells(removed.ri, removed.c)) {
        if (n.special === "frozen") {
          n.special = null;
          thawed.set(n.id, n);
        }
      }
    }
    return Array.from(thawed.values());
  }

  addRow() {
    this.topDrops += 1;
    const ri = -this.topDrops;
    const len = this.rowLength(ri);
    const cells = [];
    for (let c = 0; c < len; c += 1) {
      const cell = this.addCell(ri, c, {
        color: Math.floor(Math.random() * this.paletteSize)
      });
      if (cell) cells.push(cell);
    }
    return cells;
  }

  shotColors() {
    const set = new Set();
    for (const cell of this.cells.values()) {
      if (cell.color != null) set.add(cell.color);
    }
    if (!set.size) {
      for (let i = 0; i < this.paletteSize; i += 1) set.add(i);
    }
    return Array.from(set);
  }

  pickShotColor() {
    const colors = this.shotColors();
    return colors[Math.floor(Math.random() * colors.length)];
  }

  /** Find the empty lattice slot a shot at `pos` should snap into. */
  findAttachCell(pos) {
    const rowH = this.config.board.rowH;
    const roughRi = Math.round((this.config.board.topY - pos.y) / rowH) - this.topDrops;
    const roughC = Math.round(pos.x + 4 - (this.rowIsOdd(roughRi) ? 0.5 : 0));
    const candidates = new Map();

    for (let ri = roughRi - 2; ri <= roughRi + 2; ri += 1) {
      if (ri < -this.topDrops) continue;
      const len = this.rowLength(ri);
      for (let c = 0; c < len; c += 1) {
        const cell = this.cellAt(ri, c);
        if (!cell) continue;
        for (const slot of this.neighborSlots(ri, c)) {
          candidates.set(this.key(slot.ri, slot.c), slot);
        }
      }
    }
    // The ceiling is always a valid anchor, even on an empty board.
    const topLen = this.rowLength(-this.topDrops);
    for (let c = 0; c < topLen; c += 1) {
      if (!this.cellAt(-this.topDrops, c)) {
        candidates.set(this.key(-this.topDrops, c), { ri: -this.topDrops, c });
      }
    }
    if (!candidates.size) {
      for (const cell of this.cells.values()) {
        for (const slot of this.neighborSlots(cell.ri, cell.c)) {
          candidates.set(this.key(slot.ri, slot.c), slot);
        }
      }
    }
    let best = null;
    let bestScore = Infinity;
    for (const slot of candidates.values()) {
      if (!this.validCell(slot.ri, slot.c) || this.cellAt(slot.ri, slot.c)) continue;
      const p = this.posFor(slot.ri, slot.c);
      const d = Math.hypot(p.x - pos.x, p.y - pos.y);
      // Slight preference for slots with an occupied neighbour.
      const anchored = this.neighborCells(slot.ri, slot.c).length > 0 ? 0 : 0.22;
      const score = d + anchored;
      if (score < bestScore) {
        bestScore = score;
        best = slot;
      }
    }
    if (best) return best;
    for (let c = 0; c < topLen; c += 1) {
      if (!this.cellAt(-this.topDrops, c)) return { ri: -this.topDrops, c };
    }
    return null;
  }

  /** First bubble hit by a moving point. */
  hitTest(x, y, radius) {
    const hitDist = radius * 2 * 0.94;
    for (const cell of this.cells.values()) {
      const p = this.posFor(cell.ri, cell.c);
      const dx = p.x - x;
      const dy = p.y - y;
      if (dx * dx + dy * dy < hitDist * hitDist) return cell;
    }
    return null;
  }

  lowestY() {
    let low = Infinity;
    for (const cell of this.cells.values()) low = Math.min(low, this.yFor(cell.ri));
    return low;
  }

  dangerCrossed() {
    const dangerY = this.config.board.topY - this.config.board.dangerRow * this.config.board.rowH;
    for (const cell of this.cells.values()) {
      if (this.yFor(cell.ri) <= dangerY + 0.02) return true;
    }
    return false;
  }

  colorHex(colorIndex) {
    const palette = this.world ? this.world.palette : [];
    const entry = palette[colorIndex % Math.max(1, palette.length)];
    return entry ? entry.hex : "#9ff4d8";
  }

  colorNameKey(colorIndex) {
    const palette = this.world ? this.world.palette : [];
    const entry = palette[colorIndex % Math.max(1, palette.length)];
    return entry ? entry.nameKey : "color.mint";
  }
}
