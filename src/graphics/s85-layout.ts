/** Mechanical dimensions from BMW's December 2004 M6 press kit (the same
 * S85 as M5): 92 × 75.2 mm, 98 mm cylinder centres, 140.7 mm connecting rod,
 * 27.4 mm compression height. World scale retains the existing 0.56 bore.
 * Outer casting margins and 0.11 bank stagger are authored, not measured CAD.
 * https://www.press.bmwgroup.com/usa/article/attachment/T0017405EN_US/34639 */
export const s85Mm = (mm: number) => (mm / 92) * 0.56;
export const s85Bore = s85Mm(92);
export const s85Pitch = s85Mm(98);
export const s85RodLength = s85Mm(140.7);
export const s85CompressionHeight = s85Mm(27.4);
export const s85CrankRadius = s85Mm(75.2) / 2;
export const s85PinHeight = (phase: number) => {
  const lateral = s85CrankRadius * Math.sin(phase);
  return (
    s85CrankRadius * Math.cos(phase) +
    Math.sqrt(s85RodLength ** 2 - lateral ** 2)
  );
};
export const s85DeckHeight =
  s85CrankRadius + s85RodLength + s85CompressionHeight;
// Authored healthy squish/gasket clearance, not a measured BMW specification.
export const s85HeadGap = s85Mm(1.2);
export const s85StationX = (station: number) => -1.48 + station * s85Pitch;
export const s85LocalX = (cylinder: number) => s85StationX(cylinder % 5);
export const s85BankOffset = (bank: number) => (bank ? 0.11 : 0);
export const s85WorldX = (cylinder: number) =>
  s85LocalX(cylinder) + s85BankOffset(cylinder >= 5 ? 1 : 0);
/** Changes to longitudinal accessory/shell positions shorten only the five-bore
 * span. Bore cross-sections themselves are generated as true circles. */
export const s85Shortening = 4 * (0.67 - s85Pitch);
export const s85ShellX = (x: number) => -1.48 + (x + 1.48) * (s85Pitch / 0.67);
