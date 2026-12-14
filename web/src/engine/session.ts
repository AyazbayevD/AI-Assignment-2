/** Shared by worker scheduling and UI message admission; reset invalidates queued work. */
export class Session {
  private current = 0
  private cancelled = false
  start(id: number) { this.current = id; this.cancelled = false }
  cancel(id: number) { if (id === this.current) this.cancelled = true }
  accepts(id: number) { return id === this.current && !this.cancelled }
}
