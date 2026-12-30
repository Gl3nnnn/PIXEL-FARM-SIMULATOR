import Phaser from 'phaser';
import '@fontsource-variable/inter/index.css';
import '@fontsource-variable/fredoka/index.css';
// Pixel display + pixel body faces, used by the title screen.
import '@fontsource/silkscreen/400.css';
import '@fontsource/silkscreen/700.css';
import '@fontsource/pixelify-sans/400.css';
import '@fontsource/pixelify-sans/600.css';
import './styles/main.css';
import './styles/accessibility.css';
import './styles/neighbours.css';
// Imported last on purpose: this file owns the in-game HUD layout outright,
// so the older HUD layers in main.css can no longer fight over it.
import './styles/hud-layout.css';
// ...and this one dresses that layout: the player plate, icon chips, corner
// map and quest tracker. It must come after hud-layout.css.
import './styles/hud-modern.css';
// The title screen's own hand-crafted pixel-art layer, loaded last of all.
import './styles/title-screen.css';
import './styles/farmer-designer.css';
import './styles/story-intro.css';
// The morning report's card layout, loaded last so it owns the day summary.
import './styles/morning-report.css';

// The save chip is anchored to the measured bar height, so it must come after
// the HUD layers that position the bar.
import './styles/save-chip.css';
import './styles/update-banner.css';
import { BootScene } from './game/scenes/BootScene';
import { MenuScene } from './game/scenes/MenuScene';
import { GameScene } from './game/scenes/GameScene';
import { NeighbourScene } from './game/scenes/NeighbourScene';
import { audio } from './systems/audio';
import { captureInstallPrompt, watchForUpdate } from './systems/pwa';
import { announceUpdates } from './systems/updateBanner';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: 1024,
  height: 768,
  parent: 'game-container',
  pixelArt: true,
  antialias: false,
  roundPixels: true,
  backgroundColor: '#4f8c3a',
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false
    }
  },
  scene: [BootScene, MenuScene, GameScene, NeighbourScene]
};

function hideBootScreen(): void {
  const boot = document.getElementById('boot-screen');
  if (!boot) return;
  boot.classList.add('boot-done');
  window.setTimeout(() => boot.remove(), 500);
}

/**
 * The loading screen reports real work, not a decorative animation: the bar
 * only moves when a stage has actually finished, so a slow phone shows a slow
 * bar instead of a full one that has clearly done nothing.
 */
const TIPS = [
  'Walk with WASD or the arrow keys. Tap a field with the hoe to till it.',
  'Press G to harvest every ripe crop within reach.',
  'Press E to collect eggs, milk and wool from nearby animals.',
  'Press F to fill every trough on the farm at once.',
  'Press R to harvest your current field in one go.',
  'Press H to walk straight back to the farmhouse.',
  'Press P to hide or show the corner map.',
  'Press Escape at any time to pause, or ? to open help.',
  'Your farm saves to this device as you play, so you can close the tab any time.'
];

let bootStage = 0;
let bootStuck = 0;
let tipTimer = 0;

function setBoot(percent: number, label: string): void {
  bootStage = Math.max(bootStage, percent);
  const bar = document.querySelector<HTMLElement>('#boot-screen .boot-bar');
  const fill = document.querySelector<HTMLElement>('#boot-screen .boot-fill');
  const pct = document.querySelector<HTMLElement>('#boot-screen .boot-pct');
  const step = document.querySelector<HTMLElement>('#boot-screen .boot-step');
  if (fill) fill.style.width = `${bootStage}%`;
  if (pct) pct.textContent = `${bootStage}%`;
  if (step) step.textContent = label;
  if (bar) bar.setAttribute('aria-valuenow', String(bootStage));
}

function startBootTips(): void {
  const hint = document.querySelector<HTMLElement>('#boot-screen .boot-hint');
  if (!hint) return;
  let index = 0;
  tipTimer = window.setInterval(() => {
    index = (index + 1) % TIPS.length;
    hint.classList.add('boot-fading');
    window.setTimeout(() => {
      hint.textContent = TIPS[index] ?? '';
      hint.classList.remove('boot-fading');
    }, 300);
  }, 2600);
}

function stopBootTips(): void {
  if (tipTimer) window.clearInterval(tipTimer);
  tipTimer = 0;
  if (bootStuck) window.clearTimeout(bootStuck);
  bootStuck = 0;
}

function finishBoot(): void {
  stopBootTips();
  setBoot(100, 'Ready');
  // Let the bar visibly reach the end before the screen fades.
  window.setTimeout(hideBootScreen, 260);
}

function showFatal(message: string): void {
  stopBootTips();
  const boot = document.getElementById('boot-screen');
  if (!boot) return;
  const hint = boot.querySelector('.boot-hint');
  if (hint) {
    hint.textContent = message;
    hint.classList.remove('boot-fading');
    hint.classList.add('boot-error');
  }
  boot.querySelector('.boot-bar')?.closest('.boot-bar')?.remove();
  boot.querySelector('.boot-meta')?.remove();
}

// The menu is mounted asynchronously by MenuScene; it announces itself so the
// loading screen can finish exactly when the player can actually click.
window.addEventListener('pfs:menu-ready', finishBoot, { once: true });

startBootTips();
setBoot(10, 'Unpacking the toolbox');

void document.fonts.ready.then(() => setBoot(38, 'Sharpening the pixels'));

try {
  const game = new Phaser.Game(config);
  game.events.once(Phaser.Core.Events.READY, () => {
    setBoot(72, 'Planting the seeds');
  });
  // If the menu never announces itself the player is not left staring at a
  // stalled bar: the screen clears anyway, and "no menu" is obvious on its own.
  bootStuck = window.setTimeout(finishBoot, 12000);
  if (import.meta.env.DEV) {
    (window as unknown as { __farmGame?: Phaser.Game }).__farmGame = game;
  }
} catch (error) {
  showFatal('The game could not start. Try a modern browser with WebGL enabled.');
  console.error(error);
}

window.addEventListener('error', (event) => {
  if (document.getElementById('boot-screen')) {
    showFatal(`Startup error: ${event.message}`);
  }
});

// Failures that happen after startup are never swallowed silently: the player
// gets one calm message instead of a farm that quietly stops responding.
let lastReported = '';
let lastReportedAt = 0;
function reportFailure(detail: string): void {
  const now = Date.now();
  if (detail === lastReported && now - lastReportedAt < 5000) return;
  lastReported = detail;
  lastReportedAt = now;
  window.dispatchEvent(new CustomEvent<string>('pfs:failure', { detail }));
}

window.addEventListener('unhandledrejection', (event) => {
  console.error('Unhandled promise rejection:', event.reason);
  reportFailure('Something did not finish loading. Your farm is still safe.');
});

window.addEventListener('error', (event) => {
  if (event.message && !document.getElementById('boot-screen')) {
    reportFailure('Something went wrong in the game. Try reloading if it keeps happening.');
  }
});

window.addEventListener(
  'pointerdown',
  () => {
    audio.init();
    void audio.resume();
  },
  { once: true }
);

// Offline shell (built versions only): after the first visit the game loads
// from this device, so a farm can be played with no signal at all. New
// versions wait politely until the player chooses to reload (Settings),
// instead of taking over mid-game. The install offer is captured here too,
// because the browser only makes it once, right after the first load.
captureInstallPrompt();
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((reg) => {
        watchForUpdate(reg);
        announceUpdates(reg);
      })
      .catch(() => {
        /* offline support is a bonus, never a blocker */
      });
  });
}
