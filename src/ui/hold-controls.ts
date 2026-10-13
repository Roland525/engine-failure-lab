/** A captured pointer and button keys remain independent from other controls. */
export function bindHoldControl(
  button: HTMLButtonElement,
  dispatch: (held: boolean, source?: string) => void,
) {
  let pointer: number | undefined;
  let physicalClick = false;
  const keys = new Set<string>();
  button.addEventListener("pointerdown", (event) => {
    if (button.disabled || event.button !== 0 || pointer !== undefined) return;
    event.preventDefault();
    button.focus({ preventScroll: true });
    button.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    physicalClick = true;
    dispatch(true, "pointer");
  });
  const releasePointer = (event: PointerEvent) => {
    if (pointer === undefined || event.pointerId !== pointer) return;
    pointer = undefined;
    dispatch(false, "pointer");
  };
  window.addEventListener("pointerup", releasePointer);
  window.addEventListener("pointercancel", releasePointer);
  button.addEventListener("lostpointercapture", releasePointer);
  button.addEventListener("keydown", (event) => {
    if (button.disabled || !["Space", "Enter"].includes(event.code)) return;
    event.preventDefault();
    physicalClick = true;
    if (keys.has(event.code)) return;
    keys.add(event.code);
    dispatch(true, "button-" + event.code);
  });
  window.addEventListener("keyup", (event) => {
    if (keys.delete(event.code)) dispatch(false, "button-" + event.code);
  });
  button.addEventListener("blur", () => {
    for (const key of keys) dispatch(false, "button-" + key);
    keys.clear();
  });
  window.addEventListener("blur", () => {
    pointer = undefined;
    keys.clear();
    dispatch(false);
  });
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    // A screen-reader click has no preceding physical hold. Native keyboard
    // clicks follow keydown/keyup and must never latch the control back on.
    if (!button.disabled && event.detail === 0 && !physicalClick)
      dispatch(button.getAttribute("aria-pressed") !== "true", "assistive");
    physicalClick = false;
  });
}
