/** Stops the browser from scrolling, zooming, selecting or opening menus under small busy hands. */
export function blockBrowserGestures(): void {
  const cancel = (e: Event) => {
    // The debug panel still needs ordinary taps.
    if (e.target instanceof Element && e.target.closest('.hud')) return;
    if (e.cancelable) e.preventDefault();
  };
  for (const type of ['touchstart', 'touchmove', 'gesturestart', 'gesturechange', 'contextmenu', 'selectstart', 'dragstart', 'dblclick']) {
    document.addEventListener(type, cancel, { passive: false });
  }
}
