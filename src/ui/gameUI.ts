import { BUILDINGS, FISH, ITEMS, PRONOUNS, SEASON_INFO, WEATHER_INFO, xpProgress } from '../data/definitions';
import { audio } from '../systems/audio';
import { celebrate } from '../systems/celebrate';
import type { GameState } from '../systems/gameState';
import { formatNumber, formatTime } from '../systems/util';
import type { DaySummary, SaveData } from '../types';
import { iconKeyFor } from '../game/textures';
import type { PanelBuilder, UIContext } from './context';
import { button, confirmDialog, el, iconImg, progressBar } from './uiKit';
import { renderShop } from './panels/shop';
import { renderMarket } from './panels/market';
import { renderInventory } from './panels/inventory';
import { renderBuild } from './panels/build';
import { renderAnimals } from './panels/animals';
import { renderCraft } from './panels/craft';
import { renderQuests } from './panels/quests';
import { renderAlmanac } from './panels/almanac';
import { renderStats } from './panels/stats';
import { renderSettings } from './panels/settings';
import { renderHelp } from './panels/help';
import { renderFestival } from './panels/festival';
import { renderPeople } from './panels/people';
import { renderCommunity } from './panels/community';
import { renderTown } from './panels/town';
import { renderMine } from './panels/mine';
import { renderShipping } from './panels/shipping';
import { renderMuseum } from './panels/museum';
import { renderHomestead } from './panels/homestead';
import { renderNeighbours } from './panels/neighbours';
import { renderLegacy } from './panels/legacy';
import { renderEvents } from './panels/events';
import { renderOrders } from './panels/orders';
import { renderPlaces } from './panels/places';
import { npcLine } from '../systems/npcs';
import type Phaser from 'phaser';

function farmerName(data: SaveData): string {
  return data.appearance.name.trim() || 'Farmer';
}

export interface GameUIHandlers {
  save(): Promise<void> | void;
  sleep(): void;
  exitToMenu(): void;
  beginBuild(buildingId: string | null): void;
  beginManage(uid: string | null): void;
  toggleMap(): void;
  warpHome(): void;
  actionButton(): void;
  /** Replaces the farm with a fresh save, after a legacy restart. */
  legacyRestart(data: SaveData): void;
  /** Walks the player onto a neighbour's farm. */
  visitNeighbour?(id: string): void;
  panelClosed?(): void;
}

interface TutorialStep {
  text: string;
  hint: string;
  check: (ui: GameUI) => boolean;
}

const PANEL_META: Record<string, { title: string; subtitle: string }> = {
  shop: { title: 'Store', subtitle: 'Seeds, supplies, tools, and permanent upgrades.' },
  market: { title: 'Market', subtitle: 'Watch the daily trends and sell your goods at the best price.' },
  inventory: { title: 'Backpack', subtitle: 'Organise your tools, seeds, produce, and treasures.' },
  build: { title: 'Build & Expand', subtitle: 'Place buildings, unlock fields, and hire farm helpers.' },
  animals: { title: 'Animals', subtitle: 'Feed, pet, breed, and collect from your livestock.' },
  craft: { title: 'Workshop', subtitle: 'Turn raw goods into valuable products.' },
  quests: { title: 'Quest Journal', subtitle: 'Complete objectives and seasonal contracts for rewards.' },
  almanac: { title: 'Farm Almanac', subtitle: 'Plan crops, livestock, fishing, and your collection.' },
  stats: { title: 'Statistics', subtitle: 'A snapshot of your farming journey and lifetime totals.' },
  festival: { title: 'Festival Day', subtitle: 'Show the judges your finest goods. One entry per year.' },
  people: { title: 'People', subtitle: 'Talk, fulfill requests, and build friendships with farm visitors.' },
  community: { title: 'Community', subtitle: 'Manage your energy, professions, community bundles, and mail.' },
  town: { title: 'Valley Town', subtitle: 'Shops, the clinic, the museum, the old mine, and the saloon.' },
  mine: { title: 'Old Mine', subtitle: 'Descend the shaft, mine ore, fight monsters, and unlock the elevator.' },
  shipping: { title: 'Shipping Bin', subtitle: 'Leave goods overnight and the trader sells them by morning.' },
  museum: { title: 'Town Museum', subtitle: 'Donate artifacts and claim the curator rewards.' },
  home: { title: 'Homestead', subtitle: 'Family, pets, the stable, and furniture for the farmhouse.' },
  neighbours: { title: 'Neighbour Farms', subtitle: 'Three farms along the valley road. Say hello once a day.' },
  legacy: { title: 'Legacy', subtitle: 'Seal this farm and hand its gains to the next one.' },
  events: { title: 'Valley Events', subtitle: 'What is happening in the valley today, and what it pays.' },
  orders: { title: 'Order Board', subtitle: 'Fill orders the town posted, and deliver the weekly contract.' },
  places: { title: 'Far Places', subtitle: 'Walk beyond the farm gate for goods the farm cannot grow.' },
  settings: { title: 'Settings', subtitle: 'Adjust sound and manage your local save.' },
  help: { title: 'Help & Controls', subtitle: 'How to play, every shortcut, and what each panel does.' }
};

export class GameUI {
  private scene: Phaser.Scene;
  readonly state: GameState;
  private handlers: GameUIHandlers;
  private root!: HTMLElement;
  private hud!: HTMLElement;
  private hotbar!: HTMLElement;
  private coinsEl!: HTMLElement;
  private questBadge!: HTMLElement;
  private moreBadge!: HTMLElement;
  /** Small counters inside the More menu, on the People, Town and Community entries. */
  private moreItemBadges: {
    people?: HTMLElement;
    town?: HTMLElement;
    mail?: HTMLElement;
    events?: HTMLElement;
    orders?: HTMLElement;
  } = {};
  private dateEl!: HTMLElement;
  private clockEl!: HTMLElement;
  private weatherEl!: HTMLElement;
  private energyEl!: HTMLElement;
  private nextUnlockEl!: HTMLElement;
  private levelEl!: HTMLElement;
  private levelBar!: HTMLElement;
  private saveEl!: HTMLElement;
  private toastStack!: HTMLElement;
  private tutorialCard!: HTMLElement;
  private panelLayer!: HTMLElement;
  private panelShell!: HTMLElement;
  private panelReturnFocus: HTMLElement | null = null;
  private panelContent!: HTMLElement;
  private panelTitle!: HTMLElement;
  private panelSubtitle!: HTMLElement;
  private navMore!: HTMLElement;
  private navMoreButton!: HTMLButtonElement;
  private navMoreMenu!: HTMLElement;
  private pauseLayer!: HTMLElement;
  private buildBanner!: HTMLElement;
  private buildName!: HTMLElement;
  private selectedToolEl!: HTMLElement;
  private joystickBase!: HTMLElement;
  private joystickStick!: HTMLElement;
  private panelRefresh: (() => void) | null = null;
  private currentPanel: string | null = null;
  private pauseOpen = false;
  private iconCache = new Map<string, string>();
  private textureCache = new Map<string, string>();
  private avatarCache = new Map<string, string>();
  private joystick = { x: 0, y: 0 };
  private moveAccum = 0;
  private clockTimer: number | null = null;
  private tutorialMoved = false;
  private tutorialMapOpened = false;
  private unsubs: Array<() => void> = [];
  private buildMode = false;
  private fishingOverlay: HTMLElement | null = null;
  private fishingTimer: number | null = null;
  private fishingRaf: number | null = null;
  private fishingCleanup: (() => void) | null = null;
  private static fishingEasy = (() => {
    try {
      return window.localStorage.getItem('pfs.fishingEasy') === '1';
    } catch {
      return false;
    }
  })();

  private readonly panelBuilders: Record<string, PanelBuilder> = {
    shop: renderShop,
    market: renderMarket,
    inventory: renderInventory,
    build: renderBuild,
    animals: renderAnimals,
    craft: renderCraft,
    quests: renderQuests,
    almanac: renderAlmanac,
    stats: renderStats,
    festival: renderFestival,
    people: renderPeople,
    community: renderCommunity,
    town: renderTown,
    mine: renderMine,
    shipping: renderShipping,
    museum: renderMuseum,
    home: renderHomestead,
    neighbours: renderNeighbours,
    legacy: renderLegacy,
    events: renderEvents,
    orders: renderOrders,
    places: renderPlaces,
    settings: renderSettings,
    help: renderHelp
  };

  private readonly ctx: UIContext;

  private readonly tutorialSteps: TutorialStep[] = [
    { text: 'Walk around your farm', hint: 'Use WASD / arrow keys (or the joystick).', check: (ui) => ui.tutorialMoved },
    { text: 'Open the farm map', hint: 'Press P (or tap MAP) to see the whole farm and walk anywhere.', check: (ui) => ui.tutorialMapOpened },
    { text: 'Till some soil', hint: 'Select the Hoe and click a field tile.', check: (ui) => ui.state.data.stats.tills > 0 },
    { text: 'Plant a seed', hint: 'Pick a seed from the hotbar and click tilled soil.', check: (ui) => ui.state.data.stats.planted > 0 },
    { text: 'Water your crop', hint: 'Select the Watering Can and click the planted tile.', check: (ui) => ui.state.data.stats.waters > 0 },
    { text: 'Sleep to end the day', hint: 'Press the Sleep button, then check your crop.', check: (ui) => ui.state.data.stats.daysPlayed > 0 },
    { text: 'Harvest a mature crop', hint: 'Click a fully grown crop to harvest it.', check: (ui) => ui.state.data.stats.harvests > 0 },
    { text: 'Sell your harvest', hint: 'Open the Market and sell something.', check: (ui) => ui.state.data.stats.cropsSold > 0 }
  ];

  constructor(scene: Phaser.Scene, state: GameState, handlers: GameUIHandlers) {
    this.scene = scene;
    this.state = state;
    this.handlers = handlers;
    this.ctx = {
      state,
      icon: (id) => this.icon(id),
      texture: (key) => this.texture(key),
      toast: (msg, kind) => this.toast(msg, kind),
      refresh: () => this.refresh(),
      closePanel: () => this.closePanel(),
      requestSave: () => void this.requestSave(),
      sleep: () => this.requestSleep(),
      beginBuild: (id) => this.beginBuild(id),
      beginManage: (uid) => this.beginManage(uid),
      toggleMap: () => this.handlers.toggleMap(),
      warpHome: () => this.handlers.warpHome(),
      exitToMenu: () => this.confirmExit(),
      openPanel: (id) => this.openPanel(id),
      isBuildMode: () => this.buildMode,
      setPanelRefresh: (fn) => {
        this.panelRefresh = fn;
      },
      legacyRestart: (data) => this.handlers.legacyRestart(data),
      visitNeighbour: (id) => this.handlers.visitNeighbour?.(id)
    };
  }

  mount(): void {
    this.root = el('div', 'game-ui');
    this.root.id = 'game-ui';

    this.hud = el('div', 'hud');
    const top = el('div', 'hud-top');
    const left = el('div', 'hud-cluster farm-stats');
    this.coinsEl = el('div', 'hud-chip coins');
    this.dateEl = el('div', 'hud-chip date');
    this.clockEl = el('div', 'hud-chip clock');
    this.weatherEl = el('div', 'hud-chip weather');
    left.append(this.coinsEl, this.dateEl, this.clockEl, this.weatherEl);

    const middle = el('div', 'hud-cluster level-cluster');
    const levelTop = el('div', 'level-top');
    this.levelEl = el('span', 'level-label');
    levelTop.appendChild(this.levelEl);
    const xpWrap = el('div', 'level-bar');
    this.levelBar = el('div', 'level-fill');
    xpWrap.appendChild(this.levelBar);
    this.energyEl = el('div', 'energy-chip');
    this.energyEl.title = 'Energy left today. Sleep refills it.';
    this.nextUnlockEl = el('div', 'next-unlock');
    middle.append(levelTop, xpWrap, this.energyEl, this.nextUnlockEl);

    const right = el('div', 'hud-cluster hud-buttons');
    const mk = (label: string, panel: string, key?: string) => {
      const b = button('', {
        small: true,
        variant: 'ghost',
        title: key ? `${label} (${key})` : label,
        onClick: () => {
          audio.play('click');
          this.openPanel(panel);
        }
      });
      b.classList.add('hud-btn');
      b.setAttribute('aria-label', label);
      b.append(el('span', 'hud-btn-label', label));
      if (key) b.appendChild(el('span', 'keycap', key));
      if (panel === 'quests') {
        this.questBadge = el('span', 'reminder-badge hidden');
        this.questBadge.setAttribute('aria-live', 'polite');
        b.appendChild(this.questBadge);
      }
      return b;
    };
    right.append(
      mk('Store', 'shop', 'H'),
      mk('Market', 'market', 'M'),
      mk('Bag', 'inventory', 'I'),
      mk('Build', 'build', 'B'),
      mk('Quests', 'quests', 'Q'),
      mk('Help', 'help', '?')
    );

    this.navMore = el('div', 'nav-more');
    this.navMoreButton = button('', {
      small: true,
      variant: 'ghost',
      title: 'More panels',
      onClick: () => {
        audio.play('click');
        this.toggleMoreMenu();
      }
    });
    this.navMoreButton.classList.add('hud-btn', 'nav-more-button');
    this.navMoreButton.setAttribute('aria-label', 'More panels');
    this.navMoreButton.setAttribute('aria-expanded', 'false');
    this.navMoreButton.setAttribute('aria-haspopup', 'menu');
    this.navMoreButton.append(el('span', 'hud-btn-label', 'More'));
    this.moreBadge = el('span', 'reminder-badge hidden');
    this.moreBadge.setAttribute('aria-live', 'polite');
    this.navMoreButton.appendChild(this.moreBadge);
    this.navMoreMenu = el('div', 'nav-more-menu hidden');
    this.navMoreMenu.setAttribute('role', 'menu');
    const moreItem = (
      label: string,
      panel: string,
      key?: string,
      badge?: 'people' | 'town' | 'mail' | 'events' | 'orders'
    ) => {
      const item = el('button', 'nav-more-item');
      item.type = 'button';
      item.setAttribute('role', 'menuitem');
      // Spoken name is the plain label: the badge and shortcut letter are decoration.
      item.setAttribute('aria-label', key ? `${label} (${key})` : label);
      const labelWrap = el('span', 'nav-more-label');
      labelWrap.appendChild(el('span', undefined, label));
      if (badge) {
        const count = el('span', 'nav-more-count hidden');
        count.setAttribute('aria-hidden', 'true');
        labelWrap.appendChild(count);
        this.moreItemBadges[badge] = count;
      }
      item.appendChild(labelWrap);
      if (key) {
        const cap = el('span', 'keycap', key);
        cap.setAttribute('aria-hidden', 'true');
        item.appendChild(cap);
      }
      item.addEventListener('click', () => {
        audio.play('click');
        this.closeMoreMenu();
        this.openPanel(panel);
      });
      this.navMoreMenu.appendChild(item);
    };
    moreItem('Animals', 'animals');
    moreItem('Community', 'community', 'U', 'mail');
    moreItem('Workshop', 'craft', 'C');
    moreItem('Almanac', 'almanac', 'L');
    moreItem('People', 'people', 'T', 'people');
    moreItem('Town', 'town', 'Y', 'town');
    moreItem('Old Mine', 'mine', 'N');
    moreItem('Shipping', 'shipping', 'V');
    moreItem('Homestead', 'home', 'O');
    moreItem('Neighbours', 'neighbours');
    moreItem('Events', 'events', undefined, 'events');
    moreItem('Order Board', 'orders', undefined, 'orders');
    moreItem('Far Places', 'places');
    moreItem('Legacy', 'legacy');
    moreItem('Statistics', 'stats');
    moreItem('Help & Controls', 'help', '?');
    this.navMoreMenu.appendChild(el('div', 'nav-more-sep'));
    const bedItem = el('button', 'nav-more-item');
    bedItem.type = 'button';
    bedItem.setAttribute('role', 'menuitem');
    bedItem.append(el('span', undefined, 'Go to bed'));
    bedItem.addEventListener('click', () => {
      audio.play('click');
      this.closeMoreMenu();
      this.requestSleep();
    });
    this.navMoreMenu.appendChild(bedItem);
    const pauseItem = el('button', 'nav-more-item');
    pauseItem.type = 'button';
    pauseItem.setAttribute('role', 'menuitem');
    // Spoken name is the plain label: the shortcut cap is decoration.
    pauseItem.setAttribute('aria-label', 'Pause menu (Esc)');
    const pauseCap = el('span', 'keycap', 'Esc');
    pauseCap.setAttribute('aria-hidden', 'true');
    pauseItem.append(el('span', undefined, 'Pause menu'), pauseCap);
    pauseItem.addEventListener('click', () => {
      audio.play('click');
      this.closeMoreMenu();
      this.openPause();
    });
    this.navMoreMenu.appendChild(pauseItem);
    this.navMore.append(this.navMoreButton, this.navMoreMenu);
    right.appendChild(this.navMore);
    right.appendChild(
      button('Sleep', {
        small: true,
        variant: 'primary',
        title: 'Sleep until the next morning',
        onClick: () => {
          this.ctx.sleep();
        }
      })
    );
    top.append(left, middle, right);
    this.hud.appendChild(top);

    this.saveEl = el('div', 'save-status', 'Saved locally');
    this.hud.appendChild(this.saveEl);

    this.buildBanner = el('div', 'build-banner hidden');
    this.buildName = el('span');
    const cancelBuild = button('Cancel', {
      small: true,
      variant: 'danger',
      onClick: () => this.cancelBuildMode()
    });
    this.buildBanner.append(this.buildName, cancelBuild);
    this.hud.appendChild(this.buildBanner);

    const bottom = el('div', 'hud-bottom');
    this.selectedToolEl = el('div', 'selected-tool');
    this.hotbar = el('div', 'hotbar');
    bottom.append(this.selectedToolEl, this.hotbar);
    this.hud.appendChild(bottom);

    this.toastStack = el('div', 'toast-stack');
    this.toastStack.setAttribute('role', 'status');
    this.toastStack.setAttribute('aria-live', 'polite');
    this.hud.appendChild(this.toastStack);

    this.tutorialCard = el('div', 'tutorial-card hidden');
    this.hud.appendChild(this.tutorialCard);

    const touch = el('div', 'touch-controls');
    this.joystickBase = el('div', 'joystick');
    this.joystickStick = el('div', 'joystick-stick');
    this.joystickBase.appendChild(this.joystickStick);
    const actionBtn = el('button', 'action-btn');
    actionBtn.type = 'button';
    actionBtn.textContent = 'USE';
    actionBtn.setAttribute('aria-label', 'Use selected tool');
    actionBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.resume();
      this.handlers.actionButton();
    });
    touch.append(this.joystickBase, actionBtn);
    const mapBtn = el('button', 'action-btn map-btn');
    mapBtn.type = 'button';
    mapBtn.textContent = 'MAP (P)';
    mapBtn.setAttribute('aria-label', 'Open the farm map (P)');
    mapBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.resume();
      this.handlers.toggleMap();
    });
    const homeBtn = el('button', 'action-btn home-btn');
    homeBtn.type = 'button';
    homeBtn.textContent = 'HOME';
    homeBtn.setAttribute('aria-label', 'Walk back to the farmhouse');
    homeBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.resume();
      this.handlers.warpHome();
    });
    touch.append(this.joystickBase, mapBtn, homeBtn, actionBtn);
    this.hud.appendChild(touch);
    this.setupJoystick();

    this.panelLayer = el('div', 'panel-layer hidden');
    const panel = el('div', 'panel');
    this.panelShell = panel;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'panel-dialog-title');
    panel.tabIndex = -1;
    const panelTop = el('div', 'panel-topbar');
    const heading = el('div', 'panel-topbar-text');
    this.panelTitle = el('h2', 'panel-tab-title');
    this.panelTitle.id = 'panel-dialog-title';
    this.panelSubtitle = el('p', 'panel-subtitle');
    heading.append(this.panelTitle, this.panelSubtitle);
    const closeBtn = button('✕', {
      small: true,
      variant: 'ghost',
      title: 'Close (Esc)',
      onClick: () => this.closePanel()
    });
    closeBtn.classList.add('panel-close');
    closeBtn.setAttribute('aria-label', 'Close panel');
    panelTop.append(heading, closeBtn);
    this.panelContent = el('div', 'panel-body');
    panel.append(panelTop, this.panelContent);
    this.panelLayer.appendChild(panel);
    this.panelLayer.addEventListener('click', (e) => {
      if (e.target === this.panelLayer) this.closePanel();
    });
    this.hud.appendChild(this.panelLayer);

    this.pauseLayer = el('div', 'panel-layer hidden');
    this.hud.appendChild(this.pauseLayer);

    this.root.appendChild(this.hud);
    const uiRoot = document.getElementById('ui-root');
    if (uiRoot) uiRoot.appendChild(this.root);

    this.bindEvents();
    this.refresh();
    this.updateTutorial();

    this.clockTimer = window.setInterval(() => this.refreshClock(), 500);
  }

  destroy(): void {
    if (this.clockTimer !== null) window.clearInterval(this.clockTimer);
    this.closeFishingGame();
    this.unsubs.forEach((fn) => fn());
    this.unsubs = [];
    this.root.remove();
    this.state.paused = false;
  }

  // ------------------------------------------------------------- public API

  icon(itemId: string): string {
    if (this.iconCache.has(itemId)) return this.iconCache.get(itemId)!;
    let url = '';
    try {
      const key = iconKeyFor(itemId);
      url = this.scene.textures.exists(key) ? this.scene.textures.getBase64(key) : '';
    } catch {
      url = '';
    }
    this.iconCache.set(itemId, url);
    return url;
  }

  texture(key: string): string {
    if (this.textureCache.has(key)) return this.textureCache.get(key)!;
    let url = '';
    try {
      url = this.scene.textures.exists(key) ? this.scene.textures.getBase64(key) : '';
    } catch {
      url = '';
    }
    this.textureCache.set(key, url);
    return url;
  }

  private avatar(key: string, label: string): HTMLImageElement {
    if (!this.avatarCache.has(key)) {
      let url = '';
      try {
        url = this.scene.textures.exists(key) ? this.scene.textures.getBase64(key) : '';
      } catch {
        url = '';
      }
      this.avatarCache.set(key, url);
    }
    const img = el('img', 'npc-avatar');
    img.src = this.avatarCache.get(key) ?? '';
    img.alt = label;
    img.width = 64;
    img.height = 96;
    img.draggable = false;
    return img;
  }

  toast(message: string, kind: 'info' | 'success' | 'error' | 'reward' = 'info'): void {
    if (!message) return;
    const node = el('div', `toast ${kind}`);
    node.textContent = message;
    if (kind === 'error') node.setAttribute('role', 'alert');
    this.toastStack.appendChild(node);
    window.setTimeout(() => {
      node.classList.add('leaving');
      window.setTimeout(() => node.remove(), 320);
    }, 3200);
  }

  setSaveStatus(text: string): void {
    if (this.saveEl) this.saveEl.textContent = text;
  }

  noteMovement(distance: number): void {
    if (this.state.data.tutorialDone) return;
    this.moveAccum += distance;
    if (this.moveAccum > 40 && !this.tutorialMoved) {
      this.tutorialMoved = true;
      this.updateTutorial();
    }
  }

  noteMapOpened(): void {
    if (this.state.data.tutorialDone || this.tutorialMapOpened) return;
    this.tutorialMapOpened = true;
    this.updateTutorial();
  }

  buildPlaced(): void {
    this.buildMode = false;
    this.buildBanner.classList.add('hidden');
  }

  cancelBuildMode(): void {
    this.handlers.beginBuild(null);
    this.buildPlaced();
    this.toast('Placement cancelled.', 'info');
  }

  notify(message: string, kind: 'info' | 'success' | 'error' | 'reward' = 'info'): void {
    this.toast(message, kind);
  }

  async requestSave(): Promise<void> {
    // The data has just changed, so refresh the Quests badge now.
    this.refreshReminderBadge();
    this.setSaveStatus('Saving…');
    try {
      await this.handlers.save();
      this.setSaveStatus(`Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
    } catch {
      this.setSaveStatus('Save failed');
      this.toast('Could not save. Browser storage may be unavailable.', 'error');
    }
  }

  showDaySummary(summary: DaySummary): void {
    this.closePanel();
    this.closePause();
    this.closeMoreMenu();
    this.panelLayer.classList.remove('hidden');
    this.panelTitle.textContent = `${SEASON_INFO[summary.season].name} · Day ${summary.day}`;
    this.panelSubtitle.textContent = 'How the night changed your farm.';
    this.panelContent.innerHTML = '';
    const hero = el('div', 'day-summary');
    hero.appendChild(el('h3', undefined, `Year ${summary.year} · ${WEATHER_INFO[summary.weather].name}`));
    const stats = el('div', 'summary-grid');
    stats.appendChild(this.summaryStat('Crops grown', String(summary.grown)));
    stats.appendChild(this.summaryStat('Animals ready', String(summary.products)));
    if (summary.wilted > 0) stats.appendChild(this.summaryStat('Crops lost', String(summary.wilted), 'bad'));
    hero.appendChild(stats);
    if (summary.forecast) {
      const tv = el('div', 'tv-forecast');
      tv.appendChild(el('span', 'tv-label', 'TV forecast'));
      tv.appendChild(el('span', 'tv-text', summary.forecast));
      hero.appendChild(tv);
    }
    for (const msg of summary.messages) {
      hero.appendChild(el('p', 'summary-message', msg));
    }
    hero.appendChild(
      el(
        'p',
        'hint',
        'Watered crops grew overnight. Remember to feed animals each day and water new plants.'
      )
    );
    const actions = el('div', 'row-actions');
    actions.appendChild(
      button('Start the day', {
        variant: 'primary',
        onClick: () => {
          this.panelLayer.classList.add('hidden');
          this.setPaused(false);
          void this.requestSave();
        }
      })
    );
    if (this.state.festivalAvailable()) {
      actions.appendChild(
        button('Visit festival', {
          variant: 'gold',
          onClick: () => {
            this.closePanel();
            this.openPanel('festival');
          }
        })
      );
    }
    hero.appendChild(actions);
    this.panelContent.appendChild(hero);
    this.setPaused(true);
  }

  private requestSleep(): void {
    const chores = this.state.overnightChores();
    const proceed = (): void => {
      this.closePanel();
      this.closePause();
      this.handlers.sleep();
    };
    if (chores.unwateredCrops === 0 && chores.unfedAnimals === 0) {
      const waiting = this.state.todayHighlights();
      const nice: string[] = [];
      if (waiting.readyCrops > 0) {
        nice.push(`${waiting.readyCrops} ripe crop${waiting.readyCrops === 1 ? '' : 's'}`);
      }
      const hotDef = ITEMS[waiting.hotItem];
      if (hotDef) nice.push(`hot item: ${hotDef.name}`);
      if (nice.length > 0) {
        this.toast(`Waiting after you sleep: ${nice.join(', ')}.`, 'info');
      }
      proceed();
      return;
    }
    const parts: string[] = [];
    const effects: string[] = [];
    // A taste of what is waiting on the other side of sleep.
    const nextDoor = this.state.todayHighlights();
    const preview: string[] = [];
    if (nextDoor.readyCrops > 0) {
      preview.push(`${nextDoor.readyCrops} ripe crop${nextDoor.readyCrops === 1 ? '' : 's'} to harvest`);
    }
    if (nextDoor.readyAnimals > 0) {
      preview.push(`${nextDoor.readyAnimals} animal good${nextDoor.readyAnimals === 1 ? '' : 's'} to collect`);
    }
    const hotName = nextDoor.hotItem;
    if (hotName) preview.push('a new hot item at the market');
    if (chores.unwateredCrops > 0) {
      parts.push(
        `${chores.unwateredCrops} crop${chores.unwateredCrops === 1 ? ' still needs' : 's still need'} water`
      );
      effects.push('unwatered crops may lose growth');
    }
    if (chores.unfedAnimals > 0) {
      parts.push(
        `${chores.unfedAnimals} animal${chores.unfedAnimals === 1 ? ' is' : 's are'} unfed`
      );
      effects.push('unfed animals lose happiness');
    }
    const warning = effects.join(' and ');
    const teaser = preview.length > 0 ? ` Waiting after you sleep: ${preview.join(', ')}.` : '';
    confirmDialog(
      this.root,
      'End the day?',
      `${parts.join(' and ')}. ${warning.charAt(0).toUpperCase()}${warning.slice(1)}.${teaser} Sleep anyway?`,
      'Sleep anyway',
      proceed
    );
  }

  private summaryStat(label: string, value: string, kind = ''): HTMLElement {
    const box = el('div', `summary-stat ${kind}`.trim());
    box.appendChild(el('span', 'summary-value', value));
    box.appendChild(el('span', 'hint', label));
    return box;
  }


  openNpcDialogue(id: string): void {
    const entry = this.state.npcList().find((item) => item.npc.id === id);
    if (!entry) return;
    this.panelSubtitle.textContent = 'Talk, fulfill requests, and build a friendship.';
    if (this.buildMode) this.cancelBuildMode();
    if (this.pauseOpen) this.closePause();
    this.currentPanel = 'npc';
    this.panelRefresh = null;
    this.closeMoreMenu();
    this.panelContent.innerHTML = '';
    this.panelTitle.textContent = `${entry.npc.name} · ${entry.npc.role}`;
    let npcSpeech: string | null = null;
    let speechStage: 'idle' | 'player' | 'npc' = 'idle';
    const render = (): void => {
      const current = this.state.npcList().find((item) => item.npc.id === id);
      if (!current) return;
      this.panelContent.innerHTML = '';
      const head = el('div', 'npc-dialogue-head');
      const info = el('div', 'list-info grow');
      info.appendChild(el('h3', undefined, current.npc.name));
      info.appendChild(el('span', 'hint', current.npc.desc));
      const tags = el('div', 'tag-row');
      tags.appendChild(el('span', `pill ${current.status === 'Married' ? 'good' : ''}`, current.status));
      tags.appendChild(el('span', 'pill', `Birthday ${current.birthday}`));
      tags.appendChild(
        el('span', `pill ${current.available ? 'good' : 'warn'}`, current.available ? 'Visiting now' : current.reason)
      );
      info.appendChild(tags);
      head.appendChild(info);
      this.panelContent.appendChild(head);
      this.panelContent.appendChild(
        progressBar(current.hearts, 10, `${current.hearts} / 10 hearts`, 'xp')
      );

      const greeting = current.record.met
        ? npcLine(current.npc, this.state.data)
        : 'A new face at the farm.';
      const talkedToday = current.record.talkedDay === this.state.today;
      const conversation = el('div', 'npc-conversation');

      const playerSide = el('div', 'npc-chat player');
      if (speechStage === 'player') playerSide.classList.add('speaking');
      else if (speechStage === 'npc') playerSide.classList.add('listening');
      const playerFrame = el('div', 'npc-avatar-frame');
      playerFrame.appendChild(this.avatar('player_down_0', 'You'));
      playerSide.append(playerFrame, el('span', 'npc-chat-name', 'You'));
      if (speechStage === 'player') {
        const playerBubble = el('p', 'npc-chat-bubble from-player', `Hi, ${current.npc.name}!`);
        playerBubble.setAttribute('aria-live', 'polite');
        playerSide.appendChild(playerBubble);
      }
      conversation.appendChild(playerSide);

      const npcSide = el('div', 'npc-chat npc');
      if (speechStage === 'npc') npcSide.classList.add('speaking');
      else if (speechStage === 'player') npcSide.classList.add('listening');
      const npcFrame = el('div', 'npc-avatar-frame');
      npcFrame.appendChild(this.avatar(`npc_${current.npc.id}`, current.npc.name));
      npcSide.append(npcFrame, el('span', 'npc-chat-name', current.npc.name));
      if (speechStage === 'npc') {
        const npcBubble = el('p', 'npc-chat-bubble from-npc', npcSpeech ?? greeting);
        npcBubble.setAttribute('aria-live', 'polite');
        npcSide.appendChild(npcBubble);
      }
      conversation.appendChild(npcSide);

      if (speechStage === 'idle') {
        conversation.classList.add('idle');
        conversation.appendChild(
          el(
            'p',
            'npc-chat-idle',
            !current.available
              ? `${current.npc.name} isn't here right now.`
              : talkedToday
                ? `You've already talked with ${current.npc.name} today.`
                : current.record.met
                  ? `Press Talk to chat with ${current.npc.name}.`
                  : 'Press Talk to introduce yourself.'
          )
        );
      }
      this.panelContent.appendChild(conversation);

      const actions = el('div', 'row-actions');
      const canContinue = speechStage === 'player';
      actions.appendChild(
        button(canContinue ? 'Continue' : talkedToday ? 'Talked today' : 'Talk', {
          small: true,
          variant: 'primary',
          disabled: !current.available || (talkedToday && !canContinue),
          title: canContinue
            ? `Hear ${current.npc.name}'s reply.`
            : talkedToday
              ? `You already talked with ${current.npc.name} today.`
              : `Talk with ${current.npc.name}.`,
          onClick: () => {
            if (speechStage === 'player') {
              speechStage = 'npc';
              render();
              return;
            }
            if (talkedToday) return;
            const result = this.state.npcTalk(id);
            audio.play(result.ok ? 'click' : 'error');
            if (result.ok) {
              npcSpeech = (result.message ?? greeting).replace(`${current.npc.name}: `, '');
              speechStage = 'player';
              void this.requestSave();
            } else {
              this.toast(result.message ?? '', 'error');
            }
            render();
          }
        })
      );
      this.panelContent.appendChild(actions);

      const requestSection = el('div', 'gift-section');
      requestSection.appendChild(el('h4', undefined, 'Requested donation'));
      if (current.request.completed) {
        requestSection.appendChild(el('p', 'hint', 'Request fulfilled. A new request arrives next week.'));
      } else {
        const have = this.state.countItem(current.request.itemId);
        const missing = Math.max(0, current.request.qty - have);
        const canDonate = current.available && current.requestReady;
        requestSection.appendChild(
          el(
            'p',
            'hint',
            `${current.npc.name} is asking for ${current.request.qty} x ${current.request.itemName} for ${current.request.coins} coins and ${current.request.xp} XP.`
          )
        );
        requestSection.appendChild(
          el(
            'p',
            `hint ${canDonate ? 'good' : 'warn'}`,
            !current.available
              ? 'Not available right now.'
              : current.requestReady
                ? `Ready to donate. You have ${have} x ${current.request.itemName}.`
                : `Not available. You have ${have} of ${current.request.qty} — need ${missing} more.`
          )
        );
        const requestActions = el('div', 'row-actions');
        requestActions.appendChild(
          button(
            canDonate
              ? `Donate ${current.request.qty} x ${current.request.itemName}`
              : 'Not available',
            {
              small: true,
              variant: 'gold',
              disabled: !canDonate,
              title: canDonate
                ? 'Donate the requested items.'
                : `Requires ${current.request.qty} x ${current.request.itemName}.`,
              onClick: () => {
                const result = this.state.completeNpcRequest(id);
                this.toast(result.message ?? '', result.ok ? 'reward' : 'error');
                audio.play(result.ok ? 'coin' : 'error');
                if (result.ok) void this.requestSave();
                render();
              }
            }
          )
        );
        requestSection.appendChild(requestActions);
      }
      this.panelContent.appendChild(requestSection);

      const giftSection = el('div', 'gift-section');
      giftSection.appendChild(el('h4', undefined, 'Give a gift'));
      const giftedToday = current.record.giftedDay === this.state.today;
      if (giftedToday) {
        giftSection.appendChild(el('p', 'hint', `You already gave ${current.npc.name} a gift today.`));
      } else if (!current.available) {
        giftSection.appendChild(el('p', 'hint', `${current.npc.name} is not here right now.`));
      } else {
        giftSection.appendChild(
          el(
            'p',
            'hint',
            'One gift a day. Loved gifts build friendship fastest, disliked ones set it back.'
          )
        );
      }
      const options = this.state.giftOptions(id).filter((option) => option.giftable);
      if (options.length === 0) {
        giftSection.appendChild(el('p', 'hint', 'Nothing in the bag suits a gift right now.'));
      } else {
        const giftGrid = el('div', 'gift-grid');
        for (const option of options) {
          const tierLabel =
            option.tier === 'love'
              ? 'Loves'
              : option.tier === 'like'
                ? 'Likes'
                : option.tier === 'hate'
                  ? 'Dislikes'
                  : 'Neutral';
          const disabled = giftedToday || !current.available;
          giftGrid.appendChild(
            button(`${option.name} ×${option.qty} · ${tierLabel}`, {
              small: true,
              variant: 'primary',
              disabled,
              title: disabled
                ? giftedToday
                  ? 'Already gifted today.'
                  : 'Not here right now.'
                : `Gift the ${option.name} to ${current.npc.name}.`,
              onClick: () => {
                const result = this.state.giveNpcGift(id, option.itemId);
                this.toast(result.message ?? '', result.ok ? 'reward' : 'error');
                audio.play(result.ok ? 'coin' : 'error');
                if (result.ok) void this.requestSave();
                render();
              }
            })
          );
        }
        giftSection.appendChild(giftGrid);
      }
      this.panelContent.appendChild(giftSection);

      const footer = el('div', 'panel-footer');
      if (
        current.hearts >= 10 &&
        current.npc.romanceable &&
        !this.state.data.spouseId &&
        this.state.data.spouseId !== id
      ) {
        footer.appendChild(
          button('Propose', {
            variant: 'gold',
            onClick: () => {
              const result = this.state.marryNpc(id);
              this.toast(result.message ?? '', result.ok ? 'reward' : 'error');
              audio.play(result.ok ? 'level' : 'error');
              if (result.ok) void this.requestSave();
              render();
            }
          })
        );
      }
      footer.appendChild(button('Close', { onClick: () => this.closePanel() }));
      this.panelContent.appendChild(footer);
    };
    render();
    this.panelRefresh = render;
    this.panelLayer.classList.remove('hidden');
    this.setPaused(true);
    audio.play('click');
  }

  openFishingGame(): void {
    if (!this.state.hasItem('fishing_rod')) {
      this.toast('You need a fishing rod. Buy one at the store.', 'error');
      return;
    }
    const cast = this.state.registerFishingCast();
    if (!cast.ok) {
      this.toast(cast.message ?? 'You cannot fish right now.', 'error');
      return;
    }
    this.closeFishingGame();
    this.state.paused = true;
    audio.play('fishcast');

    const overlay = el('div', 'fishing-overlay');
    const box = el('div', 'fishing-box');
    const title = el('h3', undefined, 'Fishing the pond');
    const status = el('p', 'fishing-status', cast.baitUsed ? 'Bait cast. Watch the bobber…' : 'Casting… watch the bobber…');
    const arena = el('div', 'fishing-arena');
    // A little pond scene above the fight bar: sky and sun, glinting
    // water, the hooked fish silhouette, the bobber on its line, the
    // rod tip and reeds at the edges. The scene follows the fight.
    const sceneEl = el('div', 'fishing-scene');
    const sunEl = el('div', 'fishing-sun');
    const waterEl = el('div', 'fishing-water');
    const glints = el('div', 'fishing-glints');
    const fishEl = el('div', 'fishing-fish');
    const fishTail = el('span', 'fishing-fish-tail');
    const fishBody = el('span', 'fishing-fish-body');
    fishEl.append(fishBody, fishTail);
    const bobberEl = el('div', 'fishing-bobber');
    bobberEl.appendChild(el('span', 'fishing-bobber-top'));
    const lineEl = el('div', 'fishing-line');
    const rodEl = el('div', 'fishing-rod');
    const reedsL = el('div', 'fishing-reeds left');
    const reedsR = el('div', 'fishing-reeds right');
    const ripplesEl = el('div', 'fishing-ripples');
    const bubblesEl = el('div', 'fishing-bubbles');
    const tensionEl = el('div', 'fishing-tension', 'Line slack');
    waterEl.append(glints, fishEl, bobberEl, lineEl, ripplesEl, bubblesEl);
    sceneEl.append(sunEl, waterEl, rodEl, reedsL, reedsR);
    const track = el('div', 'fishing-track');
    const zone = el('div', 'fishing-zone');
    const marker = el('div', 'fishing-marker');
    const meter = el('div', 'fishing-meter');
    const meterFill = el('div', 'fishing-meter-fill');
    const meterLabel = el('span', 'fishing-meter-label', 'Catch');
    meter.append(meterFill, meterLabel);
    track.append(marker, zone);
    arena.append(sceneEl, tensionEl, track, meter);
    let finished = false;
    const result = el('p', 'hint center');
    const caughtCard = el('div', 'fishing-caught hidden');
    const caughtIcon = el('img', 'fishing-caught-icon');
    caughtIcon.alt = '';
    const caughtText = el('span', 'fishing-caught-text');
    caughtCard.append(caughtIcon, caughtText);
    const easyWrap = el('label', 'fishing-easy');
    const easyBox = document.createElement('input');
    easyBox.type = 'checkbox';
    easyBox.checked = GameUI.fishingEasy;
    easyWrap.append(easyBox, el('span', undefined, 'Relaxed pace'));
    const reel = button('Hold to reel', {
      variant: 'gold',
      disabled: true,
      onClick: () => {
        if (finished) this.closeFishingGame();
      }
    });
    box.append(title, status, arena, caughtCard, reel, easyWrap, result);
    overlay.appendChild(box);
    this.root.appendChild(overlay);
    this.fishingOverlay = overlay;

    let biting = false;
    let holding = false;
    let elapsed = 0;
    let last = 0;
    let hook = 30;
    let fish = 60;
    let fishDir = 1;
    let progress = 34;
    let dartTimer = 0;
    let dartBoost = 1;

    const paddleWidth = 16;
    const zoneWidth = (): number => (easyBox.checked ? 38 : cast.baitUsed ? 30 : 22);
    const fishSpeed = (): number => (easyBox.checked ? 15 : 23) + Math.min(15, elapsed * 0.55);

    const spawnBubble = (): void => {
      const b = el('span', 'fishing-bubble');
      b.style.left = `${Math.max(2, Math.min(98, fish + (Math.random() * 8 - 4)))}%`;
      b.style.setProperty('--rise', `${14 + Math.random() * 22}px`);
      bubblesEl.appendChild(b);
      window.setTimeout(() => b.remove(), 1400);
    };
    const spawnRippleAt = (xPct: number): void => {
      const r = el('span', 'fishing-ripple-ring');
      r.style.left = `${xPct}%`;
      ripplesEl.appendChild(r);
      window.setTimeout(() => r.remove(), 1300);
    };

    const step = (dt: number): void => {
      elapsed += dt;
      const half = zoneWidth() / 2;
      // The fish darts in bursts and rests between runs, like a real
      // hooked fish, instead of sliding at one steady speed.
      dartTimer -= dt;
      if (dartTimer <= 0) {
        dartBoost = Math.random() < 0.55 ? 1.6 + Math.random() * 1.8 : 0.25;
        dartTimer = 0.35 + Math.random() * 0.9;
      }
      fish += fishDir * fishSpeed() * dartBoost * dt;
      if (fish > 100 - half) {
        fish = 100 - half;
        fishDir = -1;
        dartBoost = 0.4;
      }
      if (fish < half) {
        fish = half;
        fishDir = 1;
        dartBoost = 0.4;
      }
      if (Math.random() < dt * 0.8) fishDir *= -1;

      const push = easyBox.checked ? 60 : 78;
      hook += (holding ? push : -push * 0.85) * dt;
      if (hook > 100 - paddleWidth / 2) hook = 100 - paddleWidth / 2;
      if (hook < paddleWidth / 2) hook = paddleWidth / 2;

      const overlap = Math.abs(hook - fish) <= (paddleWidth + zoneWidth()) / 2 - 2;
      progress += (overlap ? 31 : -19) * dt;
      if (progress < 0) progress = 0;
      if (progress > 100) progress = 100;

      marker.style.left = `${hook}%`;
      zone.style.left = `${fish - half}%`;
      zone.style.width = `${zoneWidth()}%`;
      meterFill.style.width = `${progress}%`;
      meterFill.classList.toggle('low', progress < 32);
      // The pond scene follows the fight: the fish silhouette sits in
      // the green zone, flips with its runs and thrashes while it
      // darts; the bobber rides the line and dunks when slack.
      fishEl.style.left = `${fish}%`;
      fishEl.classList.toggle('flip', fishDir < 0);
      fishEl.classList.toggle('dart', dartBoost > 1.2);
      fishEl.classList.toggle('near', overlap);
      const bob = Math.sin(elapsed * 5.2) * (dartBoost > 1.2 ? 3 : 1.4);
      bobberEl.style.left = `${hook}%`;
      bobberEl.style.transform = `translate(-50%, ${bob}px)`;
      bobberEl.classList.toggle('taut', holding);
      bobberEl.classList.toggle('dunk', !holding);
      lineEl.style.setProperty('--line-x', `${hook}%`);
      lineEl.classList.toggle('taut', holding);
      tensionEl.textContent = holding
        ? overlap
          ? 'Line taut — perfect pressure'
          : 'Reeling in…'
        : overlap
          ? 'Fish in the zone — hold to reel'
          : dartBoost > 1.2
            ? 'It darted away!'
            : 'Line slack';
      tensionEl.classList.toggle('hot', holding && overlap);
      tensionEl.classList.toggle('warn', !holding && dartBoost > 1.2);
      if (Math.random() < dt * (dartBoost > 1.2 ? 7 : 2.2)) spawnBubble();
      if (!overlap && Math.random() < dt * 1.4) spawnRippleAt(hook);

      if (progress >= 100) finish(true, '');
      else if (progress <= 0) finish(false, 'The line slipped out of the water.');
      else if (elapsed > 26) finish(false, 'It fought for too long and got away.');
    };

    const loop = (now: number): void => {
      if (!biting) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      step(dt);
      if (biting) this.fishingRaf = window.requestAnimationFrame(loop);
    };

    const setHold = (on: boolean): void => {
      holding = on;
    };
    const onDown = (ev: Event): void => {
      ev.preventDefault();
      setHold(true);
    };
    const onUp = (): void => setHold(false);
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.code === 'Space' || ev.key === ' ' || ev.key === 'Enter') {
        ev.preventDefault();
        setHold(true);
      }
    };
    const onKeyUp = (ev: KeyboardEvent): void => {
      if (ev.code === 'Space' || ev.key === ' ' || ev.key === 'Enter') setHold(false);
    };
    reel.addEventListener('pointerdown', onDown);
    reel.addEventListener('pointerleave', onUp);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    easyBox.addEventListener('change', () => {
      GameUI.fishingEasy = easyBox.checked;
      try {
        window.localStorage.setItem('pfs.fishingEasy', easyBox.checked ? '1' : '0');
      } catch {
        // A blocked storage simply means the choice lasts for this session.
      }
    });
    this.fishingCleanup = (): void => {
      reel.removeEventListener('pointerdown', onDown);
      reel.removeEventListener('pointerleave', onUp);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };

    // Little nibbles before the real bite: the bobber dips and the
    // status teases, so the strike feels earned instead of random.
    [380, 760].forEach((delay, i) => {
      window.setTimeout(() => {
        if (!this.fishingOverlay || finished || biting) return;
        bobberEl.classList.add('nibble');
        status.textContent =
          i === 0 ? 'A nibble… something is circling.' : 'Another nibble — get ready…';
        window.setTimeout(() => bobberEl.classList.remove('nibble'), 340);
      }, delay);
    });
    this.fishingTimer = window.setTimeout(() => {
      if (!this.fishingOverlay || finished) return;
      biting = true;
      status.textContent = 'Bite! Hold Reel and keep the hook on the fish.';
      reel.disabled = false;
      audio.play('fishbite');
      bobberEl.classList.add('strike');
      spawnRippleAt(hook);
      spawnBubble();
      window.setTimeout(() => bobberEl.classList.remove('strike'), 520);
      last = 0;
      this.fishingRaf = window.requestAnimationFrame(loop);
    }, 1400 + Math.random() * 1200);

    const finish = (success: boolean, failure: string): void => {
      if (!this.fishingOverlay || finished) return;
      finished = true;
      biting = false;
      holding = false;
      this.fishingCleanup?.();
      this.fishingCleanup = null;
      if (this.fishingRaf !== null) window.cancelAnimationFrame(this.fishingRaf);
      this.fishingRaf = null;
      if (this.fishingTimer !== null) window.clearTimeout(this.fishingTimer);
      this.fishingTimer = null;
      reel.disabled = true;
      if (success) {
        const caught = this.state.catchFish();
        if (caught.ok) {
          status.textContent = `Caught a ${caught.name}!`;
          result.textContent = `${caught.message ?? ''} +10 fishing XP.`;
          audio.play('fishcatch');
          // The catch card: the fish icon, its name and what it sells
          // for, with a little splash of celebration.
          const fishItemId = caught.fishId ? (FISH[caught.fishId]?.itemId ?? caught.fishId) : '';
          const fishItem = ITEMS[fishItemId];
          caughtText.textContent = `${caught.name ?? 'Fish'} · sells for ${formatNumber(fishItem?.sell ?? 0)} coins`;
          try {
            const url: unknown = this.texture(iconKeyFor(fishItemId));
            if (typeof url === 'string' && url) caughtIcon.src = url;
          } catch {
            // The icon is a bonus; the name still shows.
          }
          caughtCard.classList.remove('hidden');
          caughtCard.classList.add('show');
          bobberEl.classList.add('landed');
          spawnRippleAt(hook);
          celebrate(false);
          void this.requestSave();
        } else {
          status.textContent = 'The line went slack.';
          result.textContent = caught.message ?? 'You could not land the fish.';
          audio.play('error');
        }
      } else {
        status.textContent = 'It got away.';
        result.textContent = failure;
        audio.play('error');
        bobberEl.classList.add('escaped');
        tensionEl.textContent = 'It got away…';
        tensionEl.classList.remove('hot', 'warn');
      }
      reel.textContent = 'Close';
      reel.disabled = false;
    };
  }

  closeFishingGame(): void {
    this.fishingCleanup?.();
    this.fishingCleanup = null;
    if (this.fishingTimer !== null) window.clearTimeout(this.fishingTimer);
    if (this.fishingRaf !== null) window.cancelAnimationFrame(this.fishingRaf);
    this.fishingTimer = null;
    this.fishingRaf = null;
    this.fishingOverlay?.remove();
    this.fishingOverlay = null;
    this.setPaused(false);
  }


  // ---------------------------------------------------------------- panels

  openPanel(id: string): void {
    const builder = this.panelBuilders[id];
    if (!builder) return;
    if (this.buildMode) this.cancelBuildMode();
    if (this.pauseOpen) this.closePause();
    this.currentPanel = id;
    this.panelRefresh = null;
    this.closeMoreMenu();
    const meta = PANEL_META[id];
    this.panelTitle.textContent = meta?.title ?? id;
    this.panelSubtitle.textContent = meta?.subtitle ?? '';
    this.panelContent.innerHTML = '';
    builder(this.ctx, this.panelContent);
    if (this.panelLayer.classList.contains('hidden')) {
      const active = document.activeElement;
      this.panelReturnFocus = active instanceof HTMLElement && active !== document.body ? active : null;
    }
    this.panelLayer.classList.remove('hidden');
    this.focusPanel();
    this.setPaused(true);
    audio.play('click');
  }

  /** Moves keyboard focus into the open panel so screen readers and Tab start inside it. */
  private focusPanel(): void {
    const first = this.panelShell.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input, select, textarea'
    );
    (first ?? this.panelShell).focus();
  }

  closePanel(): void {
    this.closeMoreMenu();
    const wasOpen = !this.panelLayer.classList.contains('hidden');
    this.panelLayer.classList.add('hidden');
    this.panelContent.innerHTML = '';
    this.panelRefresh = null;
    this.currentPanel = null;
    if (!this.pauseOpen) this.setPaused(false);
    this.handlers.panelClosed?.();
    if (wasOpen && this.panelReturnFocus && document.contains(this.panelReturnFocus)) {
      this.panelReturnFocus.focus();
    }
    this.panelReturnFocus = null;
  }

  private toggleMoreMenu(): void {
    const open = this.navMoreMenu.classList.contains('hidden');
    this.navMoreMenu.classList.toggle('hidden', !open);
    this.navMoreButton.setAttribute('aria-expanded', String(open));
  }

  private closeMoreMenu(): void {
    if (!this.navMoreMenu) return;
    this.navMoreMenu.classList.add('hidden');
    this.navMoreButton.setAttribute('aria-expanded', 'false');
  }

  private setPaused(paused: boolean): void {
    this.state.paused = paused || this.pauseOpen || this.currentPanel !== null;
  }

  /** Redraws the HUD after returning from somewhere else. */
  notifyBack(): void {
    this.refresh();
  }

  private refresh(): void {
    if (!this.root) return;
    this.refreshHud();
    if (this.panelRefresh && !this.panelLayer.classList.contains('hidden')) {
      this.panelRefresh();
    }
  }

  private refreshHud(): void {
    const d = this.state.data;
    this.coinsEl.innerHTML = `<span class="chip-label">Coins</span><strong>${formatNumber(d.coins)}</strong>`;
    this.dateEl.innerHTML = `<span class="chip-label">Date</span><strong>${SEASON_INFO[d.season].name} ${d.day}, Y${d.year}</strong>`;
    this.clockEl.innerHTML = `<span class="chip-label">Time</span><strong>${formatTime(d.minute)}</strong>`;
    this.weatherEl.innerHTML = `<span class="chip-label">Weather</span><strong>${WEATHER_INFO[d.weather].name}</strong>`;
    const xp = xpProgress(this.state.totalXp());
    this.levelEl.textContent = `${farmerName(d)} Lv ${xp.level}`;
    this.levelBar.style.width = `${Math.max(2, Math.min(100, (xp.into / Math.max(1, xp.need)) * 100))}%`;
    this.refreshReminderBadge();
    this.renderHotbar();
    this.refreshEnergyChip();
    this.refreshNextUnlock();
    this.updateTutorial();
  }

  /**
   * Red dots on the Quests and More buttons: how many rewards are waiting.
   * Quests counts the whole journal, More counts what sits behind its menu.
   */
  private refreshReminderBadge(): void {
    this.paintBadge(this.questBadge, this.state.rewardsReady().total, 'rewards ready to claim');
    const more = this.state.moreRewardsReady();
    this.paintBadge(this.moreBadge, more.total, 'rewards ready in the More menu');
    this.navMoreButton?.classList.toggle('has-badge', more.total > 0);
    this.paintBadge(this.moreItemBadges.people, more.people, 'visitor requests ready');
    this.paintBadge(this.moreItemBadges.town, more.town, 'town rewards ready');
    this.paintBadge(this.moreItemBadges.mail, more.mail, 'unread letters in the mailbox');
    this.paintBadge(this.moreItemBadges.events, more.events, 'event rewards ready');
    this.paintBadge(this.moreItemBadges.orders, more.orders, 'orders ready to fill');
  }

  /** Draws one reminder dot: the count, the hidden state and its spoken label. */
  private paintBadge(badge: HTMLElement | undefined, count: number, label: string): void {
    if (!badge) return;
    badge.textContent = count > 9 ? '9+' : String(count);
    badge.classList.toggle('hidden', count === 0);
    badge.setAttribute('aria-label', `${count} ${label}`);
  }

  /** A small bar that always shows the closest thing just out of reach. */
  private refreshNextUnlock(): void {
    if (!this.nextUnlockEl) return;
    const next = this.state.nextUnlock();
    if (!next) {
      this.nextUnlockEl.classList.add('hidden');
      return;
    }
    this.nextUnlockEl.classList.remove('hidden');
    const pct = Math.max(0, Math.min(100, (next.have / Math.max(1, next.need)) * 100));
    this.nextUnlockEl.innerHTML =
      `<span class="next-unlock-label">${next.label}</span>` +
      `<span class="next-unlock-bar"><span class="next-unlock-fill" style="width:${pct}%"></span></span>` +
      `<strong>${formatNumber(Math.floor(next.have))}/${formatNumber(next.need)}</strong>`;
  }

  private refreshEnergyChip(): void {
    if (!this.energyEl) return;
    const cur = this.state.energy();
    const max = this.state.maxEnergy();
    const pct = Math.max(0, Math.min(100, (cur / Math.max(1, max)) * 100));
    this.energyEl.classList.toggle('low', cur <= max * 0.15);
    this.energyEl.innerHTML =
      `<span class="energy-label">Energy</span>` +
      `<span class="energy-bar"><span class="energy-fill" style="width:${pct}%"></span></span>` +
      `<strong>${cur}/${max}</strong>`;
    this.energyEl.classList.toggle('empty', cur <= 0);
    this.energyEl.setAttribute('aria-label', `${cur} of ${max} energy left today`);
  }

  private refreshClock(): void {
    const d = this.state.data;
    if (this.clockEl) {
      this.clockEl.innerHTML = `<span class="chip-label">Time</span><strong>${formatTime(d.minute)}</strong>`;
    }
    if (this.dateEl) {
      this.dateEl.innerHTML = `<span class="chip-label">Date</span><strong>${SEASON_INFO[d.season].name} ${d.day}, Y${d.year}</strong>`;
    }
    if (this.weatherEl) {
      this.weatherEl.innerHTML = `<span class="chip-label">Weather</span><strong>${WEATHER_INFO[d.weather].name}</strong>`;
    }
  }

  private renderHotbar(): void {
    if (!this.hotbar) return;
    const items = this.state.hotbarItems();
    const selected = this.state.selectedItem();
    this.hotbar.innerHTML = '';
    items.forEach((itemId, index) => {
      const slot = el('button', `hotbar-slot${itemId === selected ? ' active' : ''}`);
      slot.type = 'button';
      slot.setAttribute('aria-label', itemId);
      const keyLabel = el('span', 'slot-key', index === 9 ? '0' : String(index + 1));
      slot.appendChild(keyLabel);
      if (itemId === 'hoe' || itemId === 'watering_can' || itemId === 'fertilizer') {
        slot.appendChild(iconImg(this.icon(itemId), 34, itemId));
      } else {
        slot.appendChild(iconImg(this.icon(itemId), 34, itemId));
        const qty = el('span', 'slot-qty', String(this.state.countItem(itemId)));
        slot.appendChild(qty);
      }
      slot.addEventListener('click', () => {
        this.state.selectItem(itemId);
        audio.play('click');
      });
      this.hotbar.appendChild(slot);
    });
    while (this.hotbar.children.length < 10) {
      const empty = el('div', 'hotbar-slot empty');
      this.hotbar.appendChild(empty);
    }
    this.updateSelectedTool();
  }

  private updateSelectedTool(): void {
    const item = this.state.selectedItem();
    const labels: Record<string, string> = {
      hoe: 'Hoe · Till soil',
      watering_can: 'Watering Can · Water crops',
      fertilizer: 'Fertilizer · Improve soil'
    };
    const nice = labels[item] ?? 'Seeds · Plant on tilled soil';
    this.selectedToolEl.innerHTML = `<span class="chip-label">Tool</span><strong>${nice}</strong>`;
  }

  private beginBuild(buildingId: string | null): void {
    if (!buildingId) {
      this.handlers.beginBuild(null);
      this.buildPlaced();
      return;
    }
    const def = BUILDINGS[buildingId];
    if (!def) return;
    this.buildMode = true;
    this.handlers.beginBuild(buildingId);
    this.buildName.textContent = `Placing ${def.name} (${def.cost}g) — click or tap the ground. On touch, tap twice to confirm. Right-click or Cancel to stop.`;
    this.buildBanner.classList.remove('hidden');
    this.toast('Placement mode: choose a valid spot on the ground.', 'info');
  }

  private beginManage(uid: string | null): void {
    if (!uid) {
      this.handlers.beginManage(null);
      this.buildPlaced();
      return;
    }
    this.buildMode = true;
    this.handlers.beginManage(uid);
    this.buildName.textContent = 'Managing a building — click a new spot to move it, or press Remove. Right-click or Cancel to stop.';
    this.buildBanner.classList.remove('hidden');
    this.toast('Manage mode: pick a new spot, or remove it.', 'info');
  }

  // ---------------------------------------------------------------- tutorial

  private updateTutorial(): void {
    const d = this.state.data;
    this.tutorialCard.classList.toggle('hidden', d.tutorialDone);
    if (d.tutorialDone) return;
    const step = this.tutorialSteps[d.tutorialStep];
    if (!step) {
      this.state.finishTutorial();
      this.toast('Tutorial complete! +75 coins bonus.', 'reward');
      this.tutorialCard.classList.add('hidden');
      return;
    }
    if (step.check(this)) {
      const next = d.tutorialStep + 1;
      this.state.setTutorialStep(next);
      audio.play('click');
      this.updateTutorial();
      if (next >= this.tutorialSteps.length) {
        this.state.finishTutorial();
        this.toast('Tutorial complete! +75 coins bonus.', 'reward');
        this.tutorialCard.classList.add('hidden');
      }
      return;
    }
    this.tutorialCard.innerHTML = '';
    const head = el('div', 'tutorial-head');
    head.appendChild(el('span', 'tutorial-step', `Task ${d.tutorialStep + 1}/${this.tutorialSteps.length}`));
    const skip = button('Skip', {
      small: true,
      variant: 'ghost',
      onClick: () => {
        this.state.finishTutorial();
        this.updateTutorial();
      }
    });
    head.appendChild(skip);
    this.tutorialCard.appendChild(head);
    this.tutorialCard.appendChild(el('p', 'tutorial-text', step.text));
    this.tutorialCard.appendChild(el('p', 'hint', step.hint));
    this.tutorialCard.appendChild(progressBar(d.tutorialStep, this.tutorialSteps.length));
    this.tutorialCard.classList.remove('hidden');
  }

  // ------------------------------------------------------------------ pause

  openPause(): void {
    if (this.pauseOpen) return;
    if (this.currentPanel) this.closePanel();
    this.closeMoreMenu();
    this.pauseOpen = true;
    this.panelLayer.classList.add('hidden');
    this.pauseLayer.classList.remove('hidden');
    this.pauseLayer.innerHTML = '';
    const box = el('div', 'panel pause-panel');
    const head = el('div', 'panel-head');
    head.appendChild(el('h2', 'panel-title', 'Paused'));
    head.appendChild(el('p', 'panel-subtitle', 'The farm is waiting for you.'));
    box.appendChild(head);
    const body = el('div', 'panel-body');
    const actions = el('div', 'pause-actions');
    actions.appendChild(
      button('Resume', {
        variant: 'primary',
        onClick: () => this.closePause()
      })
    );
    actions.appendChild(
      button('Save game', {
        onClick: () => {
          void this.requestSave();
        }
      })
    );
    actions.appendChild(
      button('Go to bed', {
        onClick: () => this.requestSleep()
      })
    );
    actions.appendChild(
      button('Settings', {
        onClick: () => {
          this.closePause();
          this.openPanel('settings');
        }
      })
    );
    actions.appendChild(
      button('Help & Controls', {
        onClick: () => {
          this.closePause();
          this.openPanel('help');
        }
      })
    );
    actions.appendChild(
      button('Main menu', {
        variant: 'danger',
        onClick: () => this.confirmExit()
      })
    );
    body.appendChild(actions);

    const xp = xpProgress(this.state.totalXp());
    const stats = el('div', 'pause-stats');
    const pronouns = PRONOUNS[this.state.data.appearance.pronouns] ?? PRONOUNS[0];
    stats.appendChild(el('span', undefined, `${farmerName(this.state.data)} - ${pronouns}`));
    stats.appendChild(el('span', undefined, `Farmer level ${xp.level}`));
    stats.appendChild(el('span', undefined, `${formatNumber(this.state.data.coins)} coins`));
    stats.appendChild(
      el('span', undefined, `${SEASON_INFO[this.state.data.season].name} ${this.state.data.day}, Year ${this.state.data.year}`)
    );
    body.appendChild(stats);

    const controls = el('div', 'controls-help');
    controls.innerHTML = `
      <h3>Controls</h3>
      <p><b>Move</b> WASD / arrow keys · <b>Use</b> click the world · <b>Zoom</b> mouse wheel</p>
      <p><b>Hotbar</b> 1–0 · <b>Harvest</b> G (whole field: R at a gate) · <b>Feed</b> F · <b>Collect</b> E · <b>Map</b> P</p>
      <p><b>Shop</b> H · <b>Market</b> M · <b>Bag</b> I · <b>Build</b> B · <b>Craft</b> C · <b>Quests</b> Q · <b>Almanac</b> L</p>
      <p><b>People</b> T · <b>Community</b> U · <b>Town</b> Y · <b>Mine</b> N · <b>Shipping</b> V · <b>Homestead</b> O · <b>Museum</b> X</p>
      <p><b>Help</b> ? · <b>Pause</b> Esc · <b>Sleep</b> button in the HUD, or Go to bed in the menus</p>
      <p class="hint">Mobile: joystick and USE button appear on touch screens.</p>
    `;
    body.appendChild(controls);
    body.appendChild(
      el(
        'p',
        'hint',
        'Saves are stored locally in this browser. They do not transfer between devices.'
      )
    );
    box.appendChild(body);
    this.pauseLayer.appendChild(box);
    this.state.paused = true;
    audio.play('click');
  }

  closePause(): void {
    if (!this.pauseOpen) return;
    this.pauseOpen = false;
    this.pauseLayer.classList.add('hidden');
    this.pauseLayer.innerHTML = '';
    this.state.paused = this.currentPanel !== null;
  }

  private confirmExit(): void {
    confirmDialog(
      this.root,
      'Return to main menu?',
      'Your progress will be saved first. Local saves stay on this device.',
      'Save & exit',
      () => {
        void (async () => {
          await this.requestSave();
          this.handlers.exitToMenu();
        })();
      }
    );
  }

  // ------------------------------------------------------------------ input

  private bindEvents(): void {
    this.unsubs.push(
      this.state.emitter.on('change', () => this.refresh()),
      this.state.emitter.on('levelup', (payload) => {
        const p = payload as { type: string; level: number; skill?: string };
        if (p.type === 'farmer') {
          this.toast(`Farmer level ${p.level}! New possibilities unlocked.`, 'reward');
          audio.play('level');
          celebrate(true);
        } else {
          this.toast(`${p.skill ?? 'Skill'} level ${p.level}!`, 'reward');
          audio.play('level');
        }
      }),
      this.state.emitter.on('achievement', (payload) => {
        const p = payload as { quest: { title: string; coins: number } };
        this.toast(`Achievement: ${p.quest.title} (+${p.quest.coins} coins)`, 'reward');
        audio.play('level');
        celebrate(false);
      }),
      this.state.emitter.on('selection', () => this.renderHotbar()),
      this.state.emitter.on('tutorial', () => this.updateTutorial()),
      this.state.emitter.on('tutorialDone', () => {
        this.tutorialCard.classList.add('hidden');
        this.refresh();
      })
    );

    window.addEventListener('keydown', this.onKeyDown);
    this.unsubs.push(() => window.removeEventListener('keydown', this.onKeyDown));

    const onFailure = (event: Event): void => {
      this.toast((event as CustomEvent<string>).detail, 'error');
    };
    window.addEventListener('pfs:failure', onFailure);
    this.unsubs.push(() => window.removeEventListener('pfs:failure', onFailure));

    const closeMoreOnOutside = (event: PointerEvent): void => {
      if (!this.navMoreMenu.classList.contains('hidden') && !this.navMore.contains(event.target as Node)) {
        this.closeMoreMenu();
      }
    };
    document.addEventListener('pointerdown', closeMoreOnOutside);
    this.unsubs.push(() => document.removeEventListener('pointerdown', closeMoreOnOutside));
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    // While visiting a neighbour, their farm owns the keyboard: Escape leaves.
    if (document.body.classList.contains('visiting-neighbour')) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (!this.navMoreMenu.classList.contains('hidden')) {
        this.closeMoreMenu();
      } else if (!this.panelLayer.classList.contains('hidden')) {
        this.closePanel();
      } else if (this.pauseOpen) {
        this.closePause();
      } else if (this.buildMode) {
        this.cancelBuildMode();
      } else {
        this.openPause();
      }
      return;
    }
    if (e.key === '?') {
      e.preventDefault();
      this.openPanel('help');
      return;
    }
    if (e.key >= '0' && e.key <= '9') {
      const index = e.key === '0' ? 9 : Number(e.key) - 1;
      const items = this.state.hotbarItems();
      if (items[index]) {
        this.state.selectItem(items[index]);
        audio.play('click');
      }
      return;
    }
    const keys: Record<string, string> = {
      h: 'shop',
      m: 'market',
      i: 'inventory',
      b: 'build',
      q: 'quests',
      l: 'almanac',
      t: 'people',
      c: 'craft',
      u: 'community',
      y: 'town',
      n: 'mine',
      v: 'shipping',
      o: 'home',
      x: 'museum'
    };
    const panel = keys[e.key.toLowerCase()];
    if (panel && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.openPanel(panel);
    }
  };

  private setupJoystick(): void {
    let active = false;
    let pointerId = -1;
    const rectCenter = () => {
      const r = this.joystickBase.getBoundingClientRect();
      return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    };
    const move = (clientX: number, clientY: number) => {
      const { cx, cy } = rectCenter();
      let dx = clientX - cx;
      let dy = clientY - cy;
      const max = 38;
      const len = Math.hypot(dx, dy);
      if (len > max) {
        dx = (dx / len) * max;
        dy = (dy / len) * max;
      }
      this.joystick = { x: dx / max, y: dy / max };
      this.joystickStick.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const reset = () => {
      active = false;
      pointerId = -1;
      this.joystick = { x: 0, y: 0 };
      this.joystickStick.style.transform = 'translate(0, 0)';
    };
    this.joystickBase.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      active = true;
      pointerId = e.pointerId;
      this.joystickBase.setPointerCapture(e.pointerId);
      move(e.clientX, e.clientY);
    });
    this.joystickBase.addEventListener('pointermove', (e) => {
      if (!active || e.pointerId !== pointerId) return;
      move(e.clientX, e.clientY);
    });
    this.joystickBase.addEventListener('pointerup', reset);
    this.joystickBase.addEventListener('pointercancel', reset);
  }

  getJoystick(): { x: number; y: number } {
    return this.joystick;
  }

  isPanelOpen(): boolean {
    return this.currentPanel !== null || this.pauseOpen || !this.panelLayer.classList.contains('hidden');
  }

  isBuildMode(): boolean {
    return this.buildMode;
  }
}
