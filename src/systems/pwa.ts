/**
 * App install prompt and offline-update handling (progressive web app).
 *
 * Browsers only offer the install prompt once, right after the game first
 * loads — long before anyone opens Settings. So `captureInstallPrompt`
 * listens from page load and keeps the offer safe until Settings asks for it.
 *
 * Updates work the other way round: the service worker now waits politely
 * instead of grabbing control, and Settings offers a "Reload to update"
 * button. Tapping it tells the waiting worker to take over, and this page
 * reloads itself exactly once when that happens.
 */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: InstallPromptEvent | null = null;
let waitingWorker: ServiceWorker | null = null;
let reloadWhenControlled = false;
let listenerArmed = false;
const updateListeners = new Set<() => void>();

function notifyUpdateListeners(): void {
  updateListeners.forEach((cb) => cb());
}

/** Start listening for the browser's one-time install offer. Call once at startup. */
export function captureInstallPrompt(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as unknown as InstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
  });
}

export function canInstall(): boolean {
  return deferredPrompt !== null;
}

/** Show the saved install prompt. Resolves with what the player chose. */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const prompt = deferredPrompt;
  if (!prompt) return 'unavailable';
  deferredPrompt = null;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    return choice.outcome;
  } catch {
    return 'dismissed';
  }
}

export function isUpdateWaiting(): boolean {
  return waitingWorker !== null;
}

/** Runs now (if an update already waits) and again whenever one arrives. */
export function onUpdateWaiting(cb: () => void): () => void {
  updateListeners.add(cb);
  if (waitingWorker) cb();
  return () => {
    updateListeners.delete(cb);
  };
}

/** Watch a registration for updates; an already-waiting update counts too. */
export function watchForUpdate(reg: ServiceWorkerRegistration): void {
  const note = (worker: ServiceWorker | null): void => {
    if (worker && waitingWorker !== worker) {
      waitingWorker = worker;
      notifyUpdateListeners();
    }
  };
  note(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const incoming = reg.installing;
    if (!incoming) return;
    incoming.addEventListener('statechange', () => {
      // "installed" plus an existing controller means: ready, but waiting.
      if (incoming.state === 'installed' && navigator.serviceWorker.controller) note(incoming);
    });
  });
  if (!listenerArmed && 'serviceWorker' in navigator) {
    listenerArmed = true;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloadWhenControlled) window.location.reload();
    });
  }
}

/** Let the waiting update take over; the page reloads itself right after. */
export function applyUpdate(): void {
  if (!waitingWorker) return;
  reloadWhenControlled = true;
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
}
