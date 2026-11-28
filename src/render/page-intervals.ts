interface Entry<T> { value: T; start: number; end: number }

/** Index closed page intervals once so selection reads only continuing items. */
export class PageIntervalIndex<T> {
  private readonly root: IntervalNode<T>;

  constructor(items: readonly T[], start: (value: T) => number, end: (value: T) => number) {
    this.root = new IntervalNode(items.map(value => ({ value, start: start(value), end: end(value) })));
  }

  at(page: number): T[] {
    const result: T[] = [];
    this.root.collect(page, result);
    return result;
  }
}

class IntervalNode<T> {
  private readonly center: number;
  private readonly byStart: Entry<T>[];
  private readonly byEnd: Entry<T>[];
  private readonly left?: IntervalNode<T>;
  private readonly right?: IntervalNode<T>;

  constructor(items: Entry<T>[]) {
    const midpoints = items.map(item => (item.start + item.end) / 2).sort((a, b) => a - b);
    this.center = midpoints[Math.floor(midpoints.length / 2)] ?? 0;
    const left: Entry<T>[] = [], right: Entry<T>[] = [], cross: Entry<T>[] = [];
    for (const item of items) {
      if (item.end < this.center) left.push(item);
      else if (item.start > this.center) right.push(item);
      else cross.push(item);
    }
    this.byStart = [...cross].sort((a, b) => a.start - b.start);
    this.byEnd = [...cross].sort((a, b) => b.end - a.end);
    if (left.length) this.left = new IntervalNode(left);
    if (right.length) this.right = new IntervalNode(right);
  }

  collect(page: number, result: T[]): void {
    if (page <= this.center) {
      for (const item of this.byStart) {
        if (item.start > page) break;
        result.push(item.value);
      }
      this.left?.collect(page, result);
    } else {
      for (const item of this.byEnd) {
        if (item.end < page) break;
        result.push(item.value);
      }
      this.right?.collect(page, result);
    }
  }
}
