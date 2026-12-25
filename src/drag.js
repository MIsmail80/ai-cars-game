// ============================================================
//  Drag to turn — grab the empty part of a menu screen and spin the model behind it
// ============================================================

// turn(dx): pixels moved sideways — hold(on): grabbed / let go
export function dragToTurn(screen, turn, hold) {
  let lastX = null, pointer = null;
  screen.addEventListener('pointerdown', (e) => {
    if (e.target !== screen || e.button !== 0 || pointer !== null) return;
    pointer = e.pointerId;
    lastX = e.clientX;
    screen.setPointerCapture(pointer);
    hold(true);
  });
  screen.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer) return;
    turn(e.clientX - lastX);
    lastX = e.clientX;
  });
  screen.addEventListener('lostpointercapture', (e) => { // also when the screen closes mid-drag
    if (e.pointerId !== pointer) return;
    pointer = null;
    hold(false);
  });
}
