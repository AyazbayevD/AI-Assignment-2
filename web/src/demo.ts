import { Random } from './engine/random'
import type { Target } from './engine/types'

/** An original procedural botanical illustration. No external images or fonts. */
export function botanicalDemo(): Target {
  const canvas = document.createElement('canvas')
  canvas.width = 512; canvas.height = 448
  const c = canvas.getContext('2d')!
  const bg = c.createLinearGradient(0, 0, 512, 448)
  bg.addColorStop(0, '#f4d8c6'); bg.addColorStop(0.52, '#e8d8c5'); bg.addColorStop(1, '#a9bdad')
  c.fillStyle = bg; c.fillRect(0, 0, 512, 448)
  const rng = new Random(1986)
  function leaf(x: number, y: number, length: number, angle: number, color: string) {
    c.save(); c.translate(x, y); c.rotate(angle)
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-length * 0.6, -length * 0.25, -length * 0.4, -length * 0.9, 0, -length)
    c.bezierCurveTo(length * 0.48, -length * 0.7, length * 0.45, -length * 0.12, 0, 0)
    c.fillStyle = color; c.fill()
    c.strokeStyle = '#e5d7a45c'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -length * 0.88); c.stroke(); c.restore()
  }
  const stems = [[116, 128], [327, 96], [407, 235], [229, 249], [176, 340], [70, 265], [415, 66]]
  stems.forEach(([x, y], i) => {
    c.beginPath(); c.moveTo(273 + i * 5, 490); c.bezierCurveTo(215 + i * 9, 370, x - 15, y + 100, x, y)
    c.strokeStyle = i % 2 ? '#52765b' : '#2c6559'; c.lineWidth = 3 + i % 3; c.stroke()
  })
  ;[
    [267, 428, 144, -1.05, '#1d6458'], [301, 427, 139, 0.65, '#357a69'],
    [237, 358, 119, -0.75, '#3a7d6b'], [344, 343, 106, 0.85, '#266b61'],
    [171, 235, 97, -1.2, '#255b50'], [332, 225, 105, 0.8, '#38735d'],
    [109, 207, 72, -0.55, '#739372'], [291, 180, 90, -0.9, '#497c62'],
    [394, 145, 90, 0.44, '#4f856c'], [425, 93, 56, 0.7, '#78916b'],
    [107, 345, 96, -0.85, '#4c8574'], [398, 394, 85, 1.2, '#63907a'],
  ].forEach(([x, y, l, a, color]) => leaf(x as number, y as number, l as number, a as number, color as string))
  function flower(x: number, y: number, radius: number, petals: number, colors: string[], center: string) {
    c.save(); c.translate(x, y)
    for (let layer = 0; layer < 2; layer++) {
      for (let p = 0; p < petals; p++) {
        c.save(); c.rotate(p / petals * Math.PI * 2 + layer * 0.27)
        c.beginPath(); c.ellipse(0, -radius * (0.50 - layer * 0.10), radius * (0.30 - layer * 0.06), radius * (0.58 - layer * 0.12), 0.15, 0, Math.PI * 2)
        c.fillStyle = colors[(p + layer) % colors.length]; c.fill(); c.restore()
      }
    }
    c.fillStyle = center; c.beginPath(); c.arc(0, 0, radius * 0.24, 0, Math.PI * 2); c.fill()
    for (let i = 0; i < 50; i++) {
      const a = rng.next() * Math.PI * 2, d = Math.sqrt(rng.next()) * radius * 0.23
      c.fillStyle = i % 3 ? '#f6cc69' : '#6a3e45'; c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d, 1 + rng.next(), 0, Math.PI * 2); c.fill()
    }
    c.restore()
  }
  flower(117, 129, 83, 8, ['#ef8ba4', '#e37591', '#f4a8b7', '#de6686'], '#622e4c')
  flower(326, 102, 78, 9, ['#e2506c', '#ed7f89', '#db4b65', '#ed9b96'], '#592d3c')
  flower(410, 237, 68, 11, ['#eba253', '#edb76b', '#e39241', '#f2c084'], '#795037')
  flower(231, 254, 61, 8, ['#ba659d', '#d080b0', '#aa4f8e', '#dca1c6'], '#663451')
  flower(172, 350, 57, 8, ['#df6771', '#ed9292', '#d85a67', '#eea6a0'], '#774135')
  flower(64, 272, 29, 7, ['#e8c270', '#f4dba2', '#e1b45f'], '#765134')
  flower(421, 57, 25, 6, ['#d4a3bc', '#e8b6c6', '#c283a5'], '#724557')
  // Fine paper grain belongs to the target illustration, never to the evolving output.
  for (let i = 0; i < 14000; i++) {
    c.fillStyle = rng.next() < 0.5 ? '#ffffff09' : '#402b3c09'
    c.fillRect(rng.next() * 512, rng.next() * 448, 1, 1)
  }
  return { width: 512, height: 448, data: c.getImageData(0, 0, 512, 448).data }
}
