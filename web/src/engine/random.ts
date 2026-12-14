/** Mulberry32: stable across workers, browsers and the local benchmark. */
export class Random {
  constructor(public state: number) { this.state >>>= 0 }
  next() {
    let t = this.state = (this.state + 0x6d2b79f5) >>> 0
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  int(min: number, max: number) { return min + Math.floor(this.next() * (max - min + 1)) }
}
