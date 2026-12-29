// The few things the game asks of the browser: a place to save, a screen that
// stays on, and a Back button that doesn't end the round.

export function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or a full phone: the game still works, it just isn't saved.
  }
}

let wanted = false;
let lock = null;

/** Keeps the screen on while `on`, where the browser allows it. */
export async function keepScreenOn(on) {
  wanted = on;
  if (!('wakeLock' in navigator)) return;
  if (!on) {
    lock?.release().catch(() => {});
    lock = null;
  } else if (!lock && document.visibilityState === 'visible') {
    try {
      const mine = await navigator.wakeLock.request('screen');
      if (!wanted) return void mine.release();
      lock = mine;
      mine.addEventListener('release', () => {
        if (lock === mine) lock = null;
      });
    } catch {
      // Not allowed right now, for example in battery saver.
    }
  }
}
// The browser lets go of the screen when the page is hidden; ask again on return.
document.addEventListener('visibilitychange', () => {
  if (wanted) keepScreenOn(true);
});

let guard = null;
/** While `onBack` is set, the phone's Back button calls it instead of leaving the page. */
export function guardBack(onBack) {
  guard = onBack;
  // One extra history entry is enough; after a reload it's still there.
  if (onBack && !history.state?.spotTheBot) history.pushState({ spotTheBot: true }, '');
}
window.addEventListener('popstate', () => {
  if (!guard) return;
  history.pushState({ spotTheBot: true }, '');
  guard();
});
