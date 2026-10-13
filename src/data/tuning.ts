import type { Setup } from "../core/types";

export const tunes: Record<
  string,
  { name: string; detail: string; patch: Partial<Setup> }
> = {
  road: {
    name: "Заводская",
    detail: "0.6 bar · 7000 RPM · штатные детали",
    patch: {
      boost: 0.6,
      limiter: 7000,
      afr: 12.8,
      oilGrade: "5W-30",
      parts: {
        rods: "stock",
        pistons: "stock",
        pump: "stock",
        radiator: "stock",
        turbo: "stock",
        springs: "stock",
      },
    },
  },
  sport: {
    name: "Street / Stage 1",
    detail: "1.0 bar · 7200 RPM · больше момента и тепла",
    patch: {
      boost: 1,
      limiter: 7200,
      afr: 12.4,
      oilGrade: "5W-40",
      parts: {
        rods: "stock",
        pistons: "stock",
        pump: "stock",
        radiator: "race-radiator",
        turbo: "stock",
        springs: "stock",
      },
    },
  },
  track: {
    name: "Track / Stage 2",
    detail: "1.5 bar · 8200 RPM · ковка, охлаждение, насос",
    patch: {
      boost: 1.5,
      limiter: 8200,
      afr: 12.2,
      oilGrade: "5W-40",
      parts: {
        rods: "forged-rods",
        pistons: "forged-pistons",
        pump: "race-pump",
        radiator: "race-radiator",
        turbo: "race-turbo",
        springs: "race-springs",
      },
    },
  },
  drag: {
    name: "Drag / Stage 3",
    detail: "2.4 bar · 9500 RPM · высокая тепловая и зубовая нагрузка",
    patch: {
      boost: 2.4,
      limiter: 9500,
      afr: 11.8,
      oilGrade: "10W-40",
      parts: {
        rods: "forged-rods",
        pistons: "forged-pistons",
        pump: "race-pump",
        radiator: "race-radiator",
        turbo: "race-turbo",
        springs: "race-springs",
      },
    },
  },
};
export const gearboxTunes: Record<
  string,
  { name: string; patch: Partial<Setup> }
> = {
  stock: {
    name: "Штатная · 320 Н·м",
    patch: { gearboxRating: 320, clutchRating: 450, finalDrive: 4.1 },
  },
  sport: {
    name: "Усиленная · 500 Н·м",
    patch: { gearboxRating: 500, clutchRating: 650, finalDrive: 4.3 },
  },
  race: {
    name: "Гоночная · 750 Н·м",
    patch: { gearboxRating: 750, clutchRating: 850, finalDrive: 3.6 },
  },
};
