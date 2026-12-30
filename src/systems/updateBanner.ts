/**
 * "A new version is ready" notice.
 *
 * The service worker deliberately waits instead of taking over (that would
 * swap the page out mid-game), but the only control that used it lived inside
 * More -> Settings. Players never saw it, so they could sit on an old cached
 * build for days while every fix looked broken on their screen.
 *
 * This banner announces itself the moment an update is waiting, wherever the
 * player is — title screen or farm — and it also nudges the browser to check
 * for a new build, so a deploy made while the tab sits open is noticed too.
 */
import { applyUpdate, isUpdateWaiting, onUpdateWaiting } from './pwa';

let banner: HTMLElement | null = null;
let dismissedFor = 0;
let checkTimer = 0;

function buildBanner(): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'update-banner';
  wrap.setAttribute('role', 'status');
  wrap.setAttribute('aria-live', 'polite');

  const mark = document.createElement('span');
  mark.className = 'update-banner-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = '\u2726';

  const text = document.createElement('span');
  text.className = 'update-banner-text';
  const strong = document.createElement('strong');
  strong.textContent = 'A new version is ready';
  const small = document.createElement('span');
  small.textContent = 'Save first, then reload to pick up the latest fixes.';
  text.append(strong, small);

  const reload = document.createElement('button');
  reload.type = 'button';
  reload.className = 'update-banner-btn';
  reload.textContent = 'Reload now';
  reload.addEventListener('click', () => {
    // The farm saves itself constantly; this flushes the very latest state
    // before the worker takes over and the page reloads.
    window.dispatchEvent(new CustomEvent('pfs:before-update'));
    reload.disabled = true;
    reload.textContent = 'Reloading…';
    applyUpdate();
  });

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'update-banner-close';
  close.setAttribute('aria-label', 'Dismiss update notice');
  close.textContent = '\u00d7';
  close.addEventListener('click', () => {
    dismissedFor = Date.now();
    hide();
  });

  wrap.append(mark, text, reload, close);
  return wrap;
}

function hide(): void {
  banner?.classList.remove('visible');
}

function show(): void {
  if (Date.now() - dismissedFor < 10 * 60 * 1000) return;
  if (!banner) {
    banner = buildBanner();
    document.body.appendChild(banner);
  }
  // In the farm the menu bar owns the top of the screen, so the notice hangs
  // just under it using the height the HUD measures for itself.
  banner.classList.toggle('below-hud', document.querySelector('.hud') !== null);
  // One frame later so the entrance transition actually runs.
  requestAnimationFrame(() => banner?.classList.add('visible'));
}

/** Ask the browser to look for a new build; a no-op when offline. */
async function checkForUpdate(reg: ServiceWorkerRegistration): Promise<void> {
  try {
    await reg.update();
  } catch {
    /* offline: the cached build is exactly what we want anyway */
  }
}

/**
 * Call once at startup with the page's service-worker registration.
 * Safe to call when a worker is already waiting.
 */
export function announceUpdates(reg: ServiceWorkerRegistration): void {
  onUpdateWaiting(() => {
    if (isUpdateWaiting()) show();
  });

  // A deploy made while this tab sits open is invisible until something asks.
  // Checking on a slow timer and whenever the tab is brought back covers the
  // real cases without hammering the network.
  checkTimer = window.setInterval(() => void checkForUpdate(reg), 15 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void checkForUpdate(reg);
  });
  window.addEventListener('online', () => void checkForUpdate(reg));

  // A little after load, so the first paint is not competing with a fetch.
  window.setTimeout(() => void checkForUpdate(reg), 4000);
}

/** Stop the polling when a test or teardown wants quiet. */
export function stopAnnouncingUpdates(): void {
  if (checkTimer) window.clearInterval(checkTimer);
  checkTimer = 0;
  banner?.remove();
  banner = null;
}
