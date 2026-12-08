// Keeps the screen on while the mic or camera is in use (handy on a phone propped on a music stand).
const reasons = new Set();
let lock = null;

async function sync() {
  try {
    if (reasons.size && !lock && document.visibilityState === 'visible' && navigator.wakeLock) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    } else if (!reasons.size && lock) {
      await lock.release();
      lock = null;
    }
  } catch { /* not supported or refused: nothing to do */ }
}

/** keepAwake('mic', true) / keepAwake('mic', false) */
export function keepAwake(reason, on) {
  if (on) reasons.add(reason); else reasons.delete(reason);
  sync();
}

// The browser drops the lock when the page is hidden; take it again when we come back.
document.addEventListener('visibilitychange', sync);
