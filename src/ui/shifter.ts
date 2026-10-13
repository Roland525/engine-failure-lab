export interface LeverPoint {
  x: number;
  y: number;
}
export const shifterMarkup = `<div id="shifter-plate" class="h-pattern physical-shifter"><svg viewBox="0 0 120 110" aria-hidden="true"><defs><linearGradient id="gate-metal" x2="1" y2="1"><stop stop-color="#bbc8cd"/><stop offset=".3" stop-color="#4e626b"/><stop offset=".6" stop-color="#99aab0"/><stop offset="1" stop-color="#3c505a"/></linearGradient><linearGradient id="shaft-metal"><stop stop-color="#7a919c"/><stop offset=".45" stop-color="#edf5f6"/><stop offset="1" stop-color="#6b828c"/></linearGradient></defs><rect x="4" y="4" width="112" height="102" rx="12" fill="url(#gate-metal)" stroke="#b3c0c5"/><rect x="9" y="9" width="102" height="92" rx="8" fill="#13212a"/><path d="M20 20V90M60 20V90M100 20V55M20 55h80" fill="none" stroke="#6d8390" stroke-width="11" stroke-linecap="round"/><path d="M20 20V90M60 20V90M100 20V55M20 55h80" fill="none" stroke="#071118" stroke-width="7" stroke-linecap="round"/><circle cx="60" cy="55" r="16" fill="#081117" stroke="#475b64" stroke-width="2"/><circle cx="60" cy="55" r="11" fill="#253039" stroke="#61727c"/><line id="lever-shaft" x1="60" y1="55" x2="60" y2="55" stroke="url(#shaft-metal)" stroke-width="7" stroke-linecap="round"/></svg><button id="gear-lever" class="gear-lever" aria-label="Рычаг коробки: N. Перетаскивай по пазам или нажми 1–5/N"><span class="knob-cap"><small>1 3 5<br>2 4 ·</small><b>N</b></span></button>${[1, 3, 5, 2, 4].map((n) => `<button data-action="gear" data-value="${n}" class="gear-gate gate-${n}" aria-label="Передача ${n}" aria-pressed="false">${n}</button>`).join("")}<button class="gear-neutral" data-action="gear" data-value="0" aria-label="Нейтральная передача" aria-pressed="true">N</button></div>`;
export function gatePoint(gear: number): LeverPoint {
  return {
    x: gear === 1 || gear === 2 ? 20 : gear === 5 ? 100 : 60,
    y:
      gear === 1 || gear === 3 || gear === 5
        ? 20
        : gear === 2 || gear === 4
          ? 90
          : 55,
  };
}
export function routeLever(
  previous: LeverPoint,
  wanted: LeverPoint,
): LeverPoint {
  const y = Math.max(20, Math.min(90, wanted.y));
  // A broad entrance tolerates diagonal finger motion; a seated detent still
  // requires returning through neutral before crossing to another gate.
  if (Math.abs(previous.y - 55) < 30 || Math.abs(y - 55) < 10) {
    const x = Math.max(20, Math.min(100, wanted.x));
    if (Math.abs(y - 55) < 10) return { x, y: 55 };
    const lane = x < 40 ? 20 : x < 80 ? 60 : 100;
    return { x: lane, y: lane === 100 ? Math.min(55, y) : y };
  }
  return { x: previous.x, y: previous.x === 100 ? Math.min(55, y) : y };
}
export function detentGear(point: LeverPoint) {
  if (Math.abs(point.y - 55) < 20) return 0;
  if (point.y < 55) return point.x < 40 ? 1 : point.x < 80 ? 3 : 5;
  return point.x < 40 ? 2 : point.x < 80 ? 4 : 0;
}
export class GearLever {
  private point = gatePoint(0);
  private pointer?: number;
  private gear = 0;
  private paintedAt = performance.now();
  constructor(
    private plate: HTMLElement,
    private knob: HTMLButtonElement,
    private choose: (gear: number) => void,
  ) {
    knob.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || knob.disabled || this.pointer !== undefined) return;
      e.preventDefault();
      this.pointer = e.pointerId;
      knob.setPointerCapture(e.pointerId);
      knob.focus({ preventScroll: true });
      plate.classList.add("dragging");
    });
    knob.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this.pointer) return;
      const r = plate.getBoundingClientRect();
      this.point = routeLever(this.point, {
        x: ((e.clientX - r.left) / r.width) * 120,
        y: ((e.clientY - r.top) / r.height) * 110,
      });
      this.paint();
    });
    knob.addEventListener("pointerup", (e) => {
      if (e.pointerId !== this.pointer) return;
      this.pointer = undefined;
      plate.classList.remove("dragging");
      this.choose(detentGear(this.point));
      this.paint();
    });
    const cancel = () => {
      if (this.pointer === undefined) return;
      this.pointer = undefined;
      plate.classList.remove("dragging");
      this.point = gatePoint(this.gear);
      this.paint();
    };
    knob.addEventListener("pointercancel", cancel);
    knob.addEventListener("lostpointercapture", cancel);
    window.addEventListener("blur", cancel);
    knob.addEventListener("keydown", (e) => {
      const map: Record<string, number> = {
        Digit0: 0,
        KeyN: 0,
        Digit1: 1,
        Digit2: 2,
        Digit3: 3,
        Digit4: 4,
        Digit5: 5,
      };
      if (e.code in map) {
        e.preventDefault();
        this.choose(map[e.code]);
      }
    });
    this.paint();
  }
  update(gear: number, disabled: boolean) {
    this.gear = gear;
    this.knob.disabled = disabled;
    this.knob.setAttribute(
      "aria-label",
      `Рычаг коробки: ${gear || "N"}. Перетаскивай по пазам или нажми 1–5/N`,
    );
    if (disabled) {
      this.pointer = undefined;
      this.plate.classList.remove("dragging");
    }
    if (this.pointer === undefined) {
      const now = performance.now();
      const factor =
        1 - Math.exp(-Math.min(0.1, (now - this.paintedAt) / 1000) * 22);
      const end = gatePoint(gear);
      // Cross between lanes through the neutral rail, then enter the detent.
      const wanted =
        Math.abs(end.x - this.point.x) > 0.5 &&
        Math.abs(this.point.y - 55) > 0.5
          ? { x: this.point.x, y: 55 }
          : Math.abs(end.x - this.point.x) > 0.5
            ? { x: end.x, y: 55 }
            : end;
      this.point = {
        x: this.point.x + (wanted.x - this.point.x) * factor,
        y: this.point.y + (wanted.y - this.point.y) * factor,
      };
      if (Math.hypot(wanted.x - this.point.x, wanted.y - this.point.y) < 0.5)
        this.point = wanted;
      this.paintedAt = now;
      this.paint();
    } else {
      this.paintedAt = performance.now();
    }
  }
  private paint() {
    // Top-down projection of a fixed-length shaft pivoting in the central ball socket.
    // Neutral is upright; its projected shaft is hidden by the knob.
    this.knob.style.left = `${(this.point.x / 120) * 100}%`;
    this.knob.style.top = `${(this.point.y / 110) * 100}%`;
    this.plate
      .querySelector("#lever-shaft")
      ?.setAttribute("x2", String(this.point.x));
    this.plate
      .querySelector("#lever-shaft")
      ?.setAttribute("y2", String(this.point.y));
    const label = this.knob.querySelector("b");
    if (label)
      label.textContent = String(
        this.pointer === undefined
          ? this.gear || "N"
          : detentGear(this.point) || "N",
      );
  }
}
