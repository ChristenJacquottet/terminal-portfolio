/** Apply the same asset budget to a touch handset in either orientation. */
export function compactTouch() {
  return typeof matchMedia === "function" &&
    matchMedia("(pointer: coarse) and (max-width: 640px), (pointer: coarse) and (max-height: 640px)").matches;
}
