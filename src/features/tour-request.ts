// The terminal can request a tour before the cabin code has even loaded.
// Listen immediately so a second gesture during the loading bar cancels it.
let pending: AbortController | undefined;

export function requestTour() {
  pending?.abort();
  pending = tourControls();
}

export function tourControls() {
  const tour = new AbortController();
  for (const event of ["pointerdown", "keydown", "wheel", "click"]) {
    window.addEventListener(event, e => {
      if (e instanceof KeyboardEvent && e.key === "Escape") e.stopPropagation();
      tour.abort(e);
    }, { capture: true, signal: tour.signal });
  }
  return tour;
}

export function takeTour() {
  const tour = pending;
  pending = undefined;
  if (!tour?.signal.aborted) return tour;
}
