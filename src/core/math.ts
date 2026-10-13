export const clamp = (v: number, min = 0, max = 1) =>
  Math.max(min, Math.min(max, v));
export const approach = (a: number, b: number, rate: number, dt: number) =>
  a + (b - a) * (1 - Math.exp(-rate * dt));
