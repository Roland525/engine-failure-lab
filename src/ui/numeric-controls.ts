/** Quantize a user-entered setting while preserving the previous value for invalid input. */
export function boundedInput(
  raw: string,
  min: number,
  max: number,
  step: number,
  fallback: number,
): number {
  if (raw.trim() === "" || !Number.isFinite(Number(raw))) return fallback;
  const bounded = Math.max(min, Math.min(max, Number(raw)));
  // At this scale a decimal step is below Number precision; dividing may overflow.
  if (Math.abs((bounded - min) / step) > Number.MAX_SAFE_INTEGER) return bounded;
  const digits = Math.max(0, (String(step).split(".")[1] ?? "").length);
  return Number(
    Math.max(
      min,
      Math.min(max, min + Math.round((bounded - min) / step) * step),
    ).toFixed(digits),
  );
}
