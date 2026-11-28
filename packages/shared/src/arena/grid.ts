// 空間網格：把東西依位置放進一格一格的桶子，查詢附近的東西時只看周圍幾格。
// 黑影多到幾百隻時，「每隻黑影和每隻黑影比一次」太慢，用它就只要比附近的。

export class SpatialGrid<T extends { x: number; y: number }> {
  private cells = new Map<number, T[]>();
  constructor(readonly size: number) {}

  private key(cx: number, cy: number) {
    return (cx + 1024) * 4096 + (cy + 1024);
  }

  clear() {
    this.cells.clear();
  }

  insert(item: T) {
    const k = this.key(Math.floor(item.x / this.size), Math.floor(item.y / this.size));
    const cell = this.cells.get(k);
    if (cell) cell.push(item);
    else this.cells.set(k, [item]);
  }

  rebuild(items: readonly T[]) {
    this.clear();
    for (const it of items) this.insert(it);
  }

  /** 以 (x, y) 為中心、半徑 r 內「可能」在範圍裡的東西（呼叫的人自己再算精確距離） */
  near(x: number, y: number, r: number, out: T[] = []): T[] {
    out.length = 0;
    const x0 = Math.floor((x - r) / this.size);
    const x1 = Math.floor((x + r) / this.size);
    const y0 = Math.floor((y - r) / this.size);
    const y1 = Math.floor((y + r) / this.size);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const cell = this.cells.get(this.key(cx, cy));
        if (cell) for (const it of cell) out.push(it);
      }
    }
    return out;
  }
}
