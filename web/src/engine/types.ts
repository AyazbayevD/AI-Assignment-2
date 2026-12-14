export type RGB = [number, number, number]
export type Mode = 'guided' | 'classic' | 'bloom'
export type Pixels = Uint8ClampedArray
export interface Target { width: number; height: number; data: Pixels }
export interface Metrics { score: number; sse: number; rmse: number }
export interface Stroke {
  x: number; y: number; radius: number; shape: 'square' | 'diamond' | 'circle'
  color: RGB; opacity: number; softness: number; at: number
}
export interface EngineOptions {
  seed: number; budget: number; brush: number; softness: number
  studio: boolean; background?: RGB
}
export interface Sample extends Metrics { step: number; computeMs: number }
export interface Snapshot extends Sample { pixels: Pixels }
export interface StartMessage {
  type: 'start'; id: number; mode: Mode; target: Target; options: EngineOptions
  timeBudgetMs?: number
}
export type WorkerRequest = StartMessage | { type: 'cancel'; id: number }
export interface UpdateMessage {
  type: 'update'; id: number; mode: Mode; step: number; budget: number
  done: boolean; computeMs: number; wallMs: number; metrics: Metrics
  strokes: Stroke[]; samples: Sample[]; snapshots: Snapshot[]; background: RGB
}
export type WorkerResponse = UpdateMessage | { type: 'error'; id: number; message: string }
