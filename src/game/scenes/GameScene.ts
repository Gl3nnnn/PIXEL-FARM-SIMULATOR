import Phaser from 'phaser';
import {
  ANIMALS,
  APPEARANCE_DEFAULT,
  BUILDINGS,
  CROPS,
  FARMHOUSE,
  ITEMS,
  NPC_SPOTS,
  PLOTS,
  SEASON_INFO,
  START_MINUTE,
  TILE,
  WEATHER_INFO,
  WORLD_H,
  WORLD_W
} from '../../data/definitions';
import { soilName } from '../../data/mutations';
import { GameState } from '../../systems/gameState';
import { SaveManager } from '../../systems/save';
import { audio, moodFor } from '../../systems/audio';
import { clamp, formatTime, tileKey } from '../../systems/util';
import {
  FLOWERS,
  MINE_NODES,
  fenceRing,
  isFenceTile,
  isMineNodeTile,
  isObstacleTile,
  isPathTile,
  isPlotInterior,
  isWaterTile,
  mineNodeAt,
  plotIndexAt,
  worldToTile
} from '../../systems/world';
import { GameUI } from '../../ui/gameUI';
import { applyAppearance } from '../textures';
import { animalScale } from '../animalArt';
import type { DaySummary, Facing, SaveData, Season } from '../../types';

interface AnimalView {
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  bubble: Phaser.GameObjects.Text;
  species: string;
  toggle: number;
}

interface TileVisual {
  soil: Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Image;
  crop?: Phaser.GameObjects.Image;
  ready?: Phaser.GameObjects.Text;
}

interface FireflyView {
  core: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  /** Where it loops around; re-anchored when the farmer wanders off. */
  baseX: number;
  baseY: number;
  phase: number;
  speed: number;
  radius: number;
}

interface NpcView {
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  homeX: number;
  homeY: number;
  tx: number;
  ty: number;
  /** Tile-by-tile route to tx/ty, found with the same pathfinding the player uses. */
  path: Array<{ x: number; y: number }>;
  waitUntil: number;
  greeted: boolean;
  facing: 'left' | 'right';
}

interface LightSource {
  image: Phaser.GameObjects.Image;
  strength: number;
  phase: number;
}

interface MineView {
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
}

function randomRectSource(rect: Phaser.Geom.Rectangle): Phaser.Types.GameObjects.Particles.RandomZoneSource {
  return {
    getRandomPoint: (point: Phaser.Types.Math.Vector2Like): void => {
      point.x = rect.x + Math.random() * rect.width;
      point.y = rect.y + Math.random() * rect.height;
    }
  };
}

export class GameScene extends Phaser.Scene {
  private state!: GameState;
  private slot = 1;
  private ui!: GameUI;
  private player!: Phaser.GameObjects.Sprite;
  private playerShadow!: Phaser.GameObjects.Image;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>;
  private facing: Facing = 'down';
  private zoomLevel = 1;
  private baseZoom = 1;

  private groundBase?: Phaser.GameObjects.TileSprite;
  private groundImages: Phaser.GameObjects.GameObject[] = [];
  private waterImages: Array<{ image: Phaser.GameObjects.Image; frame: number }> = [];
  private weatherPuddles: Phaser.GameObjects.Image[] = [];
  private fogLayer!: Phaser.GameObjects.Graphics;
  private windStreaks!: Phaser.GameObjects.Graphics;
  private miniOpen = false;
  private miniModal: HTMLDivElement | null = null;
  private miniEsc?: (event: KeyboardEvent) => void;
  private walkPath: Array<{ x: number; y: number }> = [];
  private walkTile: { x: number; y: number } | null = null;
  private walkGfx?: Phaser.GameObjects.Graphics;
  private plotDecor: Array<Phaser.GameObjects.GameObject> = [];
  /** Price tags on locked plots: shown only when the farmer walks close. */
  private plotLabels: Phaser.GameObjects.Text[] = [];
  /** Wooden boards behind each price tag, faded in step with their label. */
  private plotSigns: Phaser.GameObjects.Image[] = [];
  private festivalDecor: Phaser.GameObjects.GameObject[] = [];
  private tileVisuals = new Map<string, TileVisual>();
  private buildingSprites = new Map<string, Phaser.GameObjects.Image>();
  private buildingShadows: Phaser.GameObjects.Image[] = [];
  private lightSources: LightSource[] = [];
  private animalViews = new Map<string, AnimalView>();
  private npcViews = new Map<string, NpcView>();
  private mineViews = new Map<string, MineView>();
  private blockedBuildings = new Set<string>();
  private lastNpcCheck = 0;
  /** Tile the hover drawing was last built for, so a still pointer costs nothing. */
  private lastHoverKey = '';
  /** Last moment the animal bubbles and shadows were repositioned. */
  private lastBubbleSync = 0;
  /** Last moment the swarming fireflies were re-anchored near the farmer. */
  private lastFireflyAnchor = 0;
  private fireflies: FireflyView[] = [];
  private butterflies: Array<{ image: Phaser.GameObjects.Image; variant: number }> = [];
  private birds: Phaser.GameObjects.Image[] = [];
  private ambientFrame = 0;

  private hoverGfx!: Phaser.GameObjects.Graphics;
  private ghost!: Phaser.GameObjects.Image;
  private ghostGfx!: Phaser.GameObjects.Graphics;
  private lightOverlay?: Phaser.GameObjects.Rectangle;
  private ambientOverlay?: Phaser.GameObjects.Graphics;
  private vignetteOverlay?: Phaser.GameObjects.Image;
  private playerLamp?: Phaser.GameObjects.Image;
  private stars: Phaser.GameObjects.Image[] = [];
  private rainEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private splashEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private snowEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private leafEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private pollenEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private rainZone?: Phaser.Geom.Rectangle;
  private splashZone?: Phaser.Geom.Rectangle;
  private snowZone?: Phaser.Geom.Rectangle;
  private leafZone?: Phaser.Geom.Rectangle;
  private pollenZone?: Phaser.Geom.Rectangle;

  private dragLastTile: string | null = null;
  private nightWarnedDay = -1;
  private cropLabel?: Phaser.GameObjects.Text;
  private buildMode: string | null = null;
  private manageUid: string | null = null;
  private pendingBuild: { x: number; y: number } | null = null;
  private sleeping = false;
  private forageViews: Phaser.GameObjects.Image[] = [];
  private lastGroundSeason: Season | null = null;
  private lastLightUpdate = 0;
  private waterFrameTimer?: Phaser.Time.TimerEvent;
  private waterRippleTimer?: Phaser.Time.TimerEvent;
  private ambientFrameTimer?: Phaser.Time.TimerEvent;
  private animalTimer?: Phaser.Time.TimerEvent;
  private wanderTimer?: Phaser.Time.TimerEvent;
  private stormTimer?: Phaser.Time.TimerEvent;
  private autosaveTimer: number | null = null;
  private unsubs: Array<() => void> = [];

  constructor() {
    super({ key: 'GameScene' });
  }

  init(data: { state: GameState; slot: number }): void {
    this.state = data.state;
    this.slot = data.slot ?? 1;
    this.facing = this.state.data.player.facing ?? 'down';
    this.zoomLevel = 1;
    this.sleeping = false;
    this.buildMode = null;
    this.pendingBuild = null;
    this.lastGroundSeason = null;
  }

  create(): void {
    this.lightOverlay = undefined;
    this.ambientOverlay = undefined;
    this.vignetteOverlay = undefined;
    this.rainEmitter = undefined;
    this.splashEmitter = undefined;
    this.snowEmitter = undefined;
    this.leafEmitter = undefined;
    this.rainZone = undefined;
    this.splashZone = undefined;
    this.snowZone = undefined;
    this.leafZone = undefined;
    this.groundBase = undefined;
    this.groundImages = [];
    this.waterImages = [];
    this.weatherPuddles = [];
    this.plotDecor = [];
    this.festivalDecor = [];
    this.buildingShadows = [];
    this.lightSources = [];
    this.fireflies = [];
    this.butterflies = [];
    this.birds = [];
    this.tileVisuals.clear();
    this.buildingSprites.clear();
    this.animalViews.clear();
    this.npcViews.clear();
    this.mineViews.clear();
    this.blockedBuildings.clear();
    this.lastNpcCheck = 0;
    this.lastHoverKey = '';
    this.lastBubbleSync = 0;
    this.lastFireflyAnchor = 0;

    this.buildGround();
    this.lastGroundSeason = this.state.data.season;
    this.buildFarmVisuals();
    this.buildBuildings();
    this.buildLockedPlots();
    this.buildMineNodes();
    this.buildNpcs();
    this.drawForage();
    this.buildFestivalDecor();
    this.createAnimals();
    this.createPlayer();
    applyAppearance(this, this.state.data.appearance ?? APPEARANCE_DEFAULT);
    this.setupCamera();
    this.setupInput();
    this.createLighting();
    this.createWeather();
    this.createMinimap();
    this.createAmbientWildlife();
    this.hoverGfx = this.add.graphics().setDepth(850);
    this.ghostGfx = this.add.graphics().setDepth(851);
    this.ghost = this.add.image(0, 0, 'b_coop').setVisible(false).setAlpha(0.7).setDepth(852);

    this.setupUI();
    this.registerStateEvents();
    this.startTimers();
    this.lastLightUpdate = 400;
    this.updateLighting(0);
    this.applyWeather();
    // Paint the corner map once the farm exists, then only when the feet tile
    // changes: a whole-canvas redraw belongs on a tile step, not a frame.
    this.refreshMiniMap(true);

    const save = (): void => {
      void this.saveGame();
    };
    // Phones do not always fire pagehide when you switch apps, so watch visibility too.
    const saveIfHidden = (): void => {
      if (document.visibilityState === 'hidden') void this.saveGame();
    };
    // The update banner asks for this right before a new version takes over,
    // so nothing played in the last few minutes is lost in the reload.
    const saveBeforeUpdate = (): void => {
      void this.saveGame();
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.unsubs.push(() => window.removeEventListener('pagehide', save));
    this.unsubs.push(() => document.removeEventListener('visibilitychange', saveIfHidden));
    this.unsubs.push(() => window.removeEventListener('pfs:before-update', saveBeforeUpdate));
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', saveIfHidden);
    window.addEventListener('pfs:before-update', saveBeforeUpdate);

    void this.saveGame(true);
  }

  // --------------------------------------------------------------- building

  private setupUI(): void {
    this.ui = new GameUI(this, this.state, {
      save: () => this.saveGame(),
      sleep: () => this.sleep(),
      exitToMenu: () => this.exitToMenu(),
      beginBuild: (id) => this.setBuildMode(id),
      beginManage: (uid) => this.setManageMode(uid),
      toggleMap: () => this.toggleMinimap(),
      warpHome: () => this.warpHome(),
      actionButton: () => this.useNearby(),
      legacyRestart: (data) => this.startLegacyFarm(data),
      visitNeighbour: (id) => this.visitNeighbour(id),
      panelClosed: () => this.resumeNpcWalks()
    });
    this.ui.mount();
    this.ui.setSaveStatus(`Saved locally · slot ${this.slot}`);
  }

  private registerStateEvents(): void {
    this.unsubs.push(
      this.state.emitter.on('day', () => {
        if (this.lastGroundSeason !== this.state.data.season) {
          this.buildGround();
          this.createAmbientWildlife();
          this.lastGroundSeason = this.state.data.season;
        }
        this.buildFarmVisuals();
        this.buildMineNodes();
        this.buildNpcs();
        this.buildFestivalDecor();
        this.syncAnimals();
        this.applyWeather();
      }),
      this.state.emitter.on('build', () => {
        this.buildBuildings();
        this.buildFarmVisuals();
      }),
      this.state.emitter.on('expand', () => {
        this.buildLockedPlots();
        this.buildFarmVisuals();
      }),
      this.state.emitter.on('farmhouse', () => {
        this.buildBuildings();
      }),
      this.state.emitter.on('animalBought', () => this.syncAnimals()),
      this.state.emitter.on('birth', () => this.syncAnimals()),
      this.state.emitter.on('change', () => this.syncAnimalBubbles())
    );
  }

  private startTimers(): void {
    this.waterFrameTimer = this.time.addEvent({
      delay: 420,
      loop: true,
      callback: () => {
        for (const w of this.waterImages) {
          w.frame = (w.frame + 1) % 3;
          w.image.setTexture(`water${w.frame}`);
        }
      }
    });
    this.waterRippleTimer = this.time.addEvent({
      delay: 1200,
      loop: true,
      callback: () => {
        if (this.state.paused || this.waterImages.length === 0) return;
        const spot = this.waterImages[Phaser.Math.Between(0, this.waterImages.length - 1)].image;
        this.spawnWaterRipple(spot.x + Phaser.Math.Between(8, TILE * 2 - 8), spot.y + Phaser.Math.Between(8, TILE * 2 - 8));
      }
    });
    this.ambientFrameTimer = this.time.addEvent({
      delay: 180,
      loop: true,
      callback: () => {
        if (this.state.paused) return;
        this.ambientFrame ^= 1;
        for (const butterfly of this.butterflies) {
          butterfly.image.setTexture(`butterfly_${butterfly.variant}_${this.ambientFrame}`);
        }
        for (const bird of this.birds) bird.setTexture(`bird_${this.ambientFrame}`);
      }
    });
    this.animalTimer = this.time.addEvent({
      delay: 450,
      loop: true,
      callback: () => {
        if (this.state.paused) return;
        this.animalViews.forEach((view) => {
          const animal = this.state.getAnimal(view.sprite.getData('uid') as string);
          if (!animal) return;
          view.toggle = (view.toggle + 1) % 2;
          view.sprite.setTexture(`animal_${view.species}_${view.toggle}`);
        });
      }
    });
    this.wanderTimer = this.time.addEvent({
      delay: 4200,
      loop: true,
      callback: () => {
        if (this.state.paused) return;
        this.animalViews.forEach((view) => {
          if (Math.random() > 0.4) return;
          const sprite = view.sprite;
          const targetX = clamp(sprite.x + Phaser.Math.Between(-50, 50), TILE * 2, (WORLD_W - 2) * TILE);
          const targetY = clamp(sprite.y + Phaser.Math.Between(-30, 30), TILE * 2, (WORLD_H - 2) * TILE);
          sprite.setFlipX(targetX < sprite.x);
          this.tweens.add({
            targets: sprite,
            x: targetX,
            y: targetY,
            duration: 1600,
            ease: 'Sine.inOut',
            onUpdate: () => {
              sprite.setDepth(sprite.y);
            }
          });
        });
      }
    });
    this.stormTimer = this.time.addEvent({
      delay: 7000,
      loop: true,
      callback: () => {
        if (this.state.paused) return;
        if (this.state.data.weather === 'storm') {
          if (!audio.settings.reduceFlashing) this.cameras.main.flash(140, 190, 210, 255);
        }
      }
    });
    this.autosaveTimer = window.setInterval(() => {
      if (!this.state.paused) void this.saveGame();
    }, 45000);
  }

  // ------------------------------------------------------------------ world

  private buildGround(): void {
    this.groundBase?.destroy();
    this.tweens.killTweensOf(this.groundImages);
    this.groundImages.forEach((img) => img.destroy());
    this.groundImages = [];
    this.waterImages = [];
    const season = this.state.data.season;
    const seasonIndex = ['spring', 'summer', 'fall', 'winter'].indexOf(season);
    const edgeColor = SEASON_INFO[season].grass2;
    const edges = this.add.graphics().setDepth(2);
    this.groundImages.push(edges);

    this.groundBase = this.add
      .tileSprite(0, 0, WORLD_W * TILE, WORLD_H * TILE, `field_${season}`)
      .setOrigin(0)
      .setTileScale(2)
      .setDepth(-1);

    for (let y = 0; y < WORLD_H; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        const key = tileKey(x, y);
        const px = x * TILE;
        const py = y * TILE;
        const roll = (x * 37 + y * 61 + seasonIndex * 53) % 41;
        if (isWaterTile(x, y)) {
          const img = this.add.image(px, py, 'water0').setOrigin(0).setScale(2).setDepth(2);
          this.waterImages.push({ image: img, frame: 0 });
          this.groundImages.push(img);
          this.drawShore(edges, x, y, px, py, roll);
          if (roll % 17 === 0) {
            const reed = this.add
              .image(px + 6 + (roll % 3) * 9, py + TILE - 2, 'reed')
              .setOrigin(0.5, 1)
              .setScale(1.7)
              .setDepth(py + TILE + 1);
            this.groundImages.push(reed);
          }
          if (roll % 23 === 0) {
            const pad = this.add
              .image(px + TILE / 2, py + TILE / 2, 'lilypad')
              .setScale(1.8)
              .setAlpha(0.92)
              .setDepth(4);
            this.groundImages.push(pad);
          }
          if (roll === 7) {
            const glint = this.add
              .image(px + TILE / 2, py + TILE / 2, 'sparkle')
              .setTint(0xe8fbff)
              .setScale(1.2)
              .setAlpha(0.35)
              .setDepth(4);
            this.tweens.add({
              targets: glint,
              alpha: { from: 0.12, to: 0.72 },
              scale: { from: 0.8, to: 1.35 },
              duration: 1200 + (roll % 5) * 220,
              yoyo: true,
              repeat: -1,
              delay: roll * 20,
              ease: 'Sine.inOut'
            });
            this.groundImages.push(glint);
          }
          continue;
        }
        if (isPathTile(x, y)) {
          const img = this.add.image(px, py, 'path').setOrigin(0).setScale(2).setDepth(1);
          this.groundImages.push(img);
          this.drawPathFringe(edges, x, y, px, py, edgeColor);
          continue;
        }

        const obstacle = isObstacleTile(x, y);
        if (obstacle) {
          const shadow = this.add
            .image(px + TILE / 2, py + TILE - 2, 'shadow_soft')
            .setScale(0.72)
            .setAlpha(0.7)
            .setDepth(py + TILE - 2);
          this.groundImages.push(shadow);
          const tree = this.add
            .image(px + TILE / 2, py + TILE, `tree_${season}`)
            .setOrigin(0.5, 1)
            .setScale(2)
            .setDepth(py + TILE);
          this.tweens.add({
            targets: tree,
            angle: { from: -0.7, to: 0.7 },
            duration: 2300 + (roll % 9) * 210,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.inOut',
            delay: roll * 28
          });
          this.groundImages.push(tree);
          continue;
        }

        const flower = FLOWERS.get(key);
        if (flower !== undefined) {
          const img = this.add
            .image(px + TILE / 2, py + TILE / 2, `flower_${flower}`)
            .setScale(2)
            .setDepth(3);
          this.tweens.add({
            targets: img,
            angle: { from: -2, to: 2 },
            duration: 1800 + (roll % 7) * 240,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.inOut',
            delay: roll * 33
          });
          this.groundImages.push(img);
          continue;
        }

        const offsetX = 6 + ((roll * 7) % 20);
        const offsetY = 6 + ((roll * 11) % 20);
        if (roll === 0 || roll === 19) {
          const pebble = this.add
            .image(px + offsetX, py + offsetY, roll === 0 ? 'pebble_0' : 'pebble_1')
            .setScale(1.6)
            .setDepth(2);
          this.groundImages.push(pebble);
        } else if (roll === 2 || roll === 27) {
          const patch = this.add
            .image(px + offsetX, py + offsetY, 'dirt_patch')
            .setScale(1.7)
            .setAlpha(0.8)
            .setDepth(2);
          this.groundImages.push(patch);
        } else if (roll === 4 || roll === 31) {
          const tuft = this.add
            .image(px + offsetX, py + offsetY, 'tuft')
            .setScale(1.7)
            .setAlpha(0.88)
            .setDepth(3);
          this.tweens.add({
            targets: tuft,
            angle: { from: -2.5, to: 2.5 },
            duration: 1900 + (roll % 8) * 200,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.inOut',
            delay: roll * 25
          });
          this.groundImages.push(tuft);
        } else if (season === 'winter' && (roll === 6 || roll === 33)) {
          const snow = this.add
            .image(px + offsetX, py + offsetY, 'snow_patch')
            .setScale(1.5)
            .setAlpha(0.75)
            .setDepth(2);
          this.groundImages.push(snow);
        } else if (season === 'fall' && roll === 8) {
          const leaf = this.add
            .image(px + offsetX, py + offsetY, 'leaf')
            .setScale(1.5)
            .setAlpha(0.85)
            .setDepth(3);
          this.groundImages.push(leaf);
        }
      }
    }
  }

  private drawPathFringe(
    gfx: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    px: number,
    py: number,
    color: number
  ): void {
    gfx.fillStyle(color, 0.72);
    if (!isPathTile(x, y - 1) && !isWaterTile(x, y - 1)) {
      for (const ox of [4, 12, 23]) gfx.fillRect(px + ox, py - 2, 2, 4);
    }
    if (!isPathTile(x, y + 1) && !isWaterTile(x, y + 1)) {
      for (const ox of [7, 17, 27]) gfx.fillRect(px + ox, py + TILE - 1, 2, 4);
    }
    if (!isPathTile(x - 1, y) && !isWaterTile(x - 1, y)) {
      for (const oy of [5, 15, 24]) gfx.fillRect(px - 2, py + oy, 4, 2);
    }
    if (!isPathTile(x + 1, y) && !isWaterTile(x + 1, y)) {
      for (const oy of [8, 18]) gfx.fillRect(px + TILE - 1, py + oy, 4, 2);
    }
  }

  private drawShore(
    gfx: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    px: number,
    py: number,
    roll: number
  ): void {
    const foam = 0xdaf6ff;
    const wet = 0x3d7ea8;
    // A soft wet edge hugs the bank, with a short broken foam line that
    // only partly covers each side — like a gentle shore, not a frame.
    if (!isWaterTile(x, y - 1)) {
      gfx.fillStyle(wet, 0.55);
      gfx.fillRect(px, py, TILE, 3);
      gfx.fillStyle(foam, 0.38);
      gfx.fillRect(px + 2 + (roll % 6), py + 1, 9, 1);
      gfx.fillStyle(foam, 0.2);
      gfx.fillRect(px + 6, py + 3, 13, 1);
    }
    if (!isWaterTile(x, y + 1)) {
      gfx.fillStyle(wet, 0.55);
      gfx.fillRect(px, py + TILE - 3, TILE, 3);
      gfx.fillStyle(foam, 0.34);
      gfx.fillRect(px + 4, py + TILE - 2, 10, 1);
      gfx.fillStyle(foam, 0.18);
      gfx.fillRect(px + 8, py + TILE - 4, 12, 1);
    }
    if (!isWaterTile(x - 1, y)) {
      gfx.fillStyle(wet, 0.55);
      gfx.fillRect(px, py, 3, TILE);
      gfx.fillStyle(foam, 0.34);
      gfx.fillRect(px + 1, py + 3 + (roll % 5), 1, 9);
      gfx.fillStyle(foam, 0.18);
      gfx.fillRect(px + 3, py + 7, 1, 12);
    }
    if (!isWaterTile(x + 1, y)) {
      gfx.fillStyle(wet, 0.55);
      gfx.fillRect(px + TILE - 3, py, 3, TILE);
      gfx.fillStyle(foam, 0.34);
      gfx.fillRect(px + TILE - 2, py + 5, 1, 9);
      gfx.fillStyle(foam, 0.18);
      gfx.fillRect(px + TILE - 4, py + 9, 1, 11);
    }
  }

  private drawForage(): void {
    if (this.forageViews) {
      this.forageViews.forEach((sprite) => sprite.destroy());
    }
    this.forageViews = [];
    for (const spot of this.state.data.forage ?? []) {
      const sprite = this.add
        .image(spot.x * TILE + TILE / 2, spot.y * TILE + TILE / 2, `icon_${spot.itemId}`)
        .setDepth(540)
        .setScale(0.7);
      sprite.setAlpha(0.95);
      this.tweens.add({
        targets: sprite,
        y: sprite.y - 2,
        duration: 1400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.InOut'
      });
      this.forageViews.push(sprite);
    }
  }

  private buildFarmVisuals(): void {
    this.tileVisuals.forEach((vis) => {
      this.tweens.killTweensOf([vis.crop, vis.ready]);
      vis.soil.destroy();
      vis.shadow?.destroy();
      vis.crop?.destroy();
      vis.ready?.destroy();
    });
    this.tileVisuals.clear();
    for (const [key, tile] of Object.entries(this.state.data.tiles)) {
      if (!tile.tilled) continue;
      const [sx, sy] = key.split(',').map(Number);
      this.createTileVisual(sx, sy, tile.tilled, tile.watered, tile.fertilized, tile.crop?.id, tile.crop?.growth);
    }
  }

  private createTileVisual(
    x: number,
    y: number,
    tilled: boolean,
    watered: boolean,
    fertilized: boolean,
    cropId?: string,
    growth = 0
  ): void {
    if (!tilled) return;
    const key = tileKey(x, y);
    const soil = this.add
      .image(x * TILE + TILE / 2, y * TILE + TILE / 2, 'soil')
      .setScale(2)
      .setDepth(y * TILE + 4);
    const visual: TileVisual = { soil };
    if (cropId) {
      const def = CROPS[cropId];
      if (def) {
        const stage = Math.min(3, Math.floor((growth / Math.max(1, def.growthDays)) * 3));
        const shadow = this.add
          .image(x * TILE + TILE / 2, y * TILE + TILE - 3, 'shadow')
          .setScale(1.35, 0.9)
          .setAlpha(0.28)
          .setDepth(y * TILE + 14);
        const crop = this.add
          .image(x * TILE + TILE / 2, y * TILE + TILE - 2, `crop_${cropId}_${stage}`)
          .setOrigin(0.5, 1)
          .setScale(2)
          .setDepth(y * TILE + 20);
        this.tweens.add({
          targets: crop,
          angle: { from: -1.4, to: 1.4 },
          duration: 1700 + ((x * 13 + y * 7) % 8) * 180,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.inOut',
          delay: (x * 37 + y * 19) % 1200
        });
        visual.shadow = shadow;
        visual.crop = crop;
        if (growth >= def.growthDays) visual.ready = this.createReadyMarker(x, y);
      }
    }
    this.updateSoilTexture(visual, watered, fertilized);
    this.tileVisuals.set(key, visual);
  }

  private updateSoilTexture(visual: TileVisual, watered: boolean, fertilized: boolean): void {
    visual.soil.setTexture(fertilized ? 'soil_fert' : watered ? 'soil_wet' : 'soil');
  }

  private createReadyMarker(x: number, y: number): Phaser.GameObjects.Text {
    const marker = this.add
      .text(x * TILE + TILE / 2, y * TILE - 7, '!', {
        fontFamily: '"Courier New", monospace',
        fontSize: '15px',
        color: '#ffe066',
        stroke: '#2a1a0a',
        strokeThickness: 4
      })
      .setOrigin(0.5, 1)
      .setDepth(y * TILE + 22);
    this.tweens.add({
      targets: marker,
      y: marker.y - 4,
      scale: { from: 0.94, to: 1.08 },
      duration: 720,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });
    return marker;
  }

  private refreshTile(x: number, y: number): void {
    const key = tileKey(x, y);
    const tile = this.state.tileAt(x, y);
    const vis = this.tileVisuals.get(key);
    if (!tile || !tile.tilled) {
      vis?.soil.destroy();
      vis?.shadow?.destroy();
      vis?.crop?.destroy();
      vis?.ready?.destroy();
      this.tileVisuals.delete(key);
      return;
    }
    if (!vis) {
      this.createTileVisual(
        x,
        y,
        true,
        tile.watered,
        tile.fertilized,
        tile.crop?.id,
        tile.crop?.growth ?? 0
      );
      return;
    }
    this.updateSoilTexture(vis, tile.watered, tile.fertilized);
    if (tile.crop) {
      const def = CROPS[tile.crop.id];
      if (def) {
        const stage = Math.min(3, Math.floor((tile.crop.growth / Math.max(1, def.growthDays)) * 3));
        if (!vis.crop) {
          vis.shadow = this.add
            .image(x * TILE + TILE / 2, y * TILE + TILE - 3, 'shadow')
            .setScale(1.35, 0.9)
            .setAlpha(0.28)
            .setDepth(y * TILE + 14);
          vis.crop = this.add
            .image(x * TILE + TILE / 2, y * TILE + TILE - 2, `crop_${tile.crop.id}_${stage}`)
            .setOrigin(0.5, 1)
            .setScale(2)
            .setDepth(y * TILE + 20);
          this.tweens.add({
            targets: vis.crop,
            angle: { from: -1.4, to: 1.4 },
            duration: 1700 + ((x * 13 + y * 7) % 8) * 180,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.inOut',
            delay: (x * 37 + y * 19) % 1200
          });
        } else {
          vis.crop.setTexture(`crop_${tile.crop.id}_${stage}`);
        }
      }
    } else if (vis.crop) {
      vis.crop.destroy();
      vis.crop = undefined;
      vis.shadow?.destroy();
      vis.shadow = undefined;
    }

    const mature = tile.crop ? this.state.cropMature(x, y) : false;
    if (mature && !vis.ready) {
      vis.ready = this.createReadyMarker(x, y);
    } else if (!mature && vis.ready) {
      vis.ready.destroy();
      vis.ready = undefined;
    }
  }

  private buildBuildings(): void {
    this.buildingSprites.forEach((sprite) => sprite.destroy());
    this.buildingSprites.clear();
    this.buildingShadows.forEach((shadow) => shadow.destroy());
    this.buildingShadows = [];
    this.lightSources.forEach((source) => source.image.destroy());
    this.lightSources = [];
    this.blockedBuildings.clear();

    for (const building of this.state.data.buildings) {
      const def = BUILDINGS[building.id];
      if (!def) continue;
      const depth = (building.y + def.h) * TILE;
      const bx = building.x * TILE;
      const by = building.y * TILE;
      const shadow = this.add
        .image(bx + (def.w * TILE) / 2, by + def.h * TILE - 4, 'shadow_soft')
        .setScale((def.w * TILE) / 64, 0.7)
        .setAlpha(0.7)
        .setDepth(depth - 2);
      this.buildingShadows.push(shadow);
      const sprite = this.add
        .image(bx, by, `b_${building.id}`)
        .setOrigin(0)
        .setScale(2)
        .setDepth(depth);
      this.buildingSprites.set(building.uid, sprite);
      this.addBuildingGlow(bx, by, def.id, def.w, def.h, depth, building.x * 3 + building.y * 5);
      if (def.kind !== 'decor') {
        for (let y = building.y; y < building.y + def.h; y++) {
          for (let x = building.x; x < building.x + def.w; x++) {
            this.blockedBuildings.add(tileKey(x, y));
          }
        }
      }
    }
  }

  private addBuildingGlow(
    bx: number,
    by: number,
    id: string,
    w: number,
    h: number,
    depth: number,
    seed: number
  ): void {
    const windows: Array<[number, number, number]> = [];
    if (id === 'farmhouse') {
      windows.push([10 + 4.5, 26 + 4, 0.62], [w - 20 + 4.5, 26 + 4, 0.62]);
    } else if (id === 'barn') {
      windows.push([8 + 3.5, 24 + 2.5, 0.4], [w - 15 + 3.5, 24 + 2.5, 0.4]);
    } else if (id === 'coop') {
      windows.push([18 + 3, 10 + 2.5, 0.38]);
    } else if (id === 'workshop') {
      windows.push([16 + 3, 16 + 2.5, 0.46]);
    } else if (id === 'helper_hut') {
      windows.push([8 + 3.5, 20 + 3, 0.48], [w - 15 + 3.5, 20 + 3, 0.48]);
    } else if (id === 'greenhouse') {
      windows.push([w / 2, h - 4, 0.3]);
    } else if (id === 'well') {
      windows.push([w / 2, 18, 0.24]);
    }
    for (const [tx, ty, scale] of windows) {
      const glow = this.add
        .image(bx + tx * 2, by + ty * 2, 'glow')
        .setTint(id === 'greenhouse' ? 0xc8ffd8 : 0xffc46a)
        .setScale(scale)
        .setAlpha(0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(946);
      this.lightSources.push({
        image: glow,
        strength: scale > 0.5 ? 0.78 : 0.52,
        phase: (seed + tx * 3 + ty * 7) % 100
      });
    }
  }

  private buildLockedPlots(): void {
    this.plotDecor.forEach((obj) => obj.destroy());
    this.plotDecor = [];
    this.plotLabels = [];
    const state = this.state.data;
    for (const plot of PLOTS) {
      const locked = plot.id >= state.unlockedPlots;
      const { ring, gate } = fenceRing(plot);
      // A soft hedge strip hugs the outer edge so the field reads as a garden bed.
      for (let x = plot.x - 1; x <= plot.x + plot.w; x++) {
        for (const y of [plot.y - 1, plot.y + plot.h]) {
          if (isWaterTile(x, y) || isPathTile(x, y)) continue;
          const hedge = this.add
            .image(x * TILE, y * TILE + 6, 'hedge_strip')
            .setOrigin(0)
            .setScale(2)
            .setAlpha(0.45)
            .setDepth(y * TILE + 1);
          this.plotDecor.push(hedge);
        }
      }
      // Timber rails: horizontal along the top and bottom, upright down the sides.
      for (const tile of ring) {
        if (isWaterTile(tile.x, tile.y) || isPathTile(tile.x, tile.y)) continue;
        const fence = this.add
          .image(tile.x * TILE, tile.y * TILE, tile.vertical ? 'b_fence_v' : 'b_fence')
          .setOrigin(0)
          .setScale(2)
          .setAlpha(locked ? 0.94 : 1)
          .setDepth(tile.y * TILE + TILE);
        this.plotDecor.push(fence);
      }
      // Gate posts stand on either side of the opening, on rails that really exist.
      const gateXs = gate.map((t) => t.x).sort((a, b) => a - b);
      const gateY = gate[0].y;
      for (const gx of [gateXs[0] - 1, gateXs[gateXs.length - 1] + 1]) {
        const key = tileKey(gx, gateY);
        if (isWaterTile(gx, gateY) || isPathTile(gx, gateY)) continue;
        if (!ring.some((t) => tileKey(t.x, t.y) === key)) continue;
        const post = this.add
          .image(gx * TILE + TILE / 2, gateY * TILE + TILE, 'fence_gate_post')
          .setOrigin(0.5, 1)
          .setScale(2)
          .setDepth(gateY * TILE + TILE + 2);
        this.plotDecor.push(post);
      }
      if (!locked) continue;
      const affordable = state.coins >= plot.cost;
      const cx = plot.x * TILE + (plot.w * TILE) / 2;
      const cy = plot.y * TILE + (plot.h * TILE) / 2;

      // A real board on a post, so the price looks planted in the field.
      // Depth sits above the weather and night wash: a sign you cannot read
      // after dark is worse than no sign at all.
      const label = this.add
        .text(cx, cy - 40, `${plot.name}\n${plot.cost} coins to buy`, {
          fontFamily: '"Fredoka Variable", "Trebuchet MS", sans-serif',
          fontSize: '13px',
          color: '#4a3319',
          align: 'center',
          lineSpacing: 2
        })
        .setOrigin(0.5)
        .setDepth(949)
        // Only the field you are standing near shows its price: a wall of
        // pricetags over every locked plot hid the farm behind it.
        .setAlpha(0);

      // The board is stretched to the words, so a long field name is never
      // sliced off at the sign's edge.
      const sign = this.add
        .image(cx, cy + 26, 'plot_sign')
        .setOrigin(0.5, 1)
        .setDisplaySize(Math.max(96, label.width + 26), 88)
        .setDepth(948)
        .setAlpha(0);
      sign.setData('plotId', plot.id);
      this.plotSigns.push(sign);
      this.plotDecor.push(sign);

      label.setData('plotId', plot.id);
      this.plotLabels.push(label);
      this.plotDecor.push(label);

      // The sign is the button: clicking the price buys the field, so nobody
      // has to guess that E works standing inside a locked plot.
      const prompt = this.add
        .text(cx, cy + 32, affordable ? 'Click to buy' : 'Need more coins', {
          fontFamily: '"Fredoka Variable", "Trebuchet MS", sans-serif',
          fontSize: '12px',
          color: affordable ? '#2f6b2f' : '#8a3b2a',
          backgroundColor: '#fff8e6',
          padding: { x: 6, y: 3 }
        })
        .setOrigin(0.5, 0)
        .setDepth(949)
        .setAlpha(0);
      prompt.setData('plotId', plot.id);
      label.setData('prompt', prompt);
      sign.setData('prompt', prompt);
      this.plotLabels.push(prompt);
      this.plotDecor.push(prompt);

      label.setInteractive({ useHandCursor: true });
      label.on('pointerup', () => this.buyPlot(plot.id));
      sign.setInteractive({ useHandCursor: true });
      sign.on('pointerup', () => this.buyPlot(plot.id));
    }
  }


  private buildMineNodes(): void {
    this.mineViews.forEach((view) => {
      view.sprite.destroy();
      view.shadow.destroy();
      view.label.destroy();
    });
    this.mineViews.clear();
    for (const node of MINE_NODES) {
      const info = this.state.mineNodeState(node.id);
      if (!info) continue;
      const broken = info.hp <= 0;
      const shadow = this.add
        .image(node.x * TILE + TILE / 2, node.y * TILE + TILE - 2, 'shadow')
        .setScale(1.4, 0.9)
        .setAlpha(0.32)
        .setDepth(node.y * TILE + TILE - 1);
      const sprite = this.add
        .image(node.x * TILE + TILE / 2, node.y * TILE + TILE, broken ? 'rock_broken' : `rock_${node.kind}`)
        .setOrigin(0.5, 1)
        .setScale(2)
        .setDepth(node.y * TILE + TILE)
        .setAlpha(broken ? 0.55 : 1);
      const label = this.add
        .text(
          node.x * TILE + TILE / 2,
          node.y * TILE - 2,
          broken ? '' : `${info.hp}/${info.maxHp}`,
          {
            fontFamily: '"Courier New", monospace',
            fontSize: '10px',
            color: '#f7e6c4',
            stroke: '#2a1a0a',
            strokeThickness: 3
          }
        )
        .setOrigin(0.5, 1)
        .setDepth(node.y * TILE + TILE + 2);
      this.mineViews.set(node.id, { sprite, shadow, label });
    }
  }

  private refreshMineNode(id: string): void {
    const view = this.mineViews.get(id);
    const info = this.state.mineNodeState(id);
    if (!view || !info) return;
    const broken = info.hp <= 0;
    view.sprite.setTexture(broken ? 'rock_broken' : `rock_${info.node.kind}`);
    view.sprite.setAlpha(broken ? 0.55 : 1);
    view.label.setText(broken ? '' : `${info.hp}/${info.maxHp}`);
  }

  private buildNpcs(): void {
    this.npcViews.forEach((view) => {
      this.tweens.killTweensOf(view.sprite);
      view.sprite.destroy();
      view.shadow.destroy();
      view.label.destroy();
    });
    this.npcViews.clear();
    for (const entry of this.state.npcList()) {
      const spot = NPC_SPOTS[entry.npc.id];
      if (!spot) continue;
      const px = spot.x * TILE + TILE / 2;
      const py = spot.y * TILE + TILE;
      const shadow = this.add
        .image(px, py - 2, 'shadow')
        .setScale(1.15, 0.8)
        .setAlpha(0.36)
        .setDepth(py - 1);
      const sprite = this.add
        .image(px, py, `npc_${entry.npc.id}`)
        .setOrigin(0.5, 1)
        .setScale(2)
        .setDepth(py + 2);
      const label = this.add
        .text(px, py - 34, entry.npc.name, {
          fontFamily: '"Courier New", monospace',
          fontSize: '10px',
          color: '#fff3d0',
          backgroundColor: '#1c2b1e',
          padding: { x: 3, y: 1 }
        })
        .setOrigin(0.5, 1)
        .setDepth(py + 3);
      this.npcViews.set(entry.npc.id, {
        sprite,
        shadow,
        label,
        homeX: px,
        homeY: py,
        tx: px,
        ty: py,
        path: [],
        // Greet the morning already on the move, instead of standing still.
        waitUntil: 0,
        greeted: false,
        facing: 'right'
      });
    }
    this.updateNpcVisibility();
  }

  private updateNpcVisibility(): void {
    const available = new Set(
      this.state
        .npcList()
        .filter((entry) => entry.available)
        .map((entry) => entry.npc.id)
    );
    this.npcViews.forEach((view, id) => {
      const show = available.has(id);
      view.sprite.setVisible(show);
      view.shadow.setVisible(show);
      view.label.setVisible(show);
    });
  }

  /**
   * Villagers stroll the yard and the lanes in front of the fields. They stop
   * the moment you greet them, and stay put to chat. Every stroll follows a
   * real route around fences, buildings, trees and water - never a straight
   * line through them.
   */
  private updateNpcWander(delta: number): void {
    if (this.state.paused || this.sleeping) return;
    const dt = Math.min(delta, 80) / 1000;
    const now = this.time.now;
    this.npcViews.forEach((view) => {
      if (!view.sprite.visible) return;
      if (!view.greeted) {
        if (view.path.length === 0 && now >= view.waitUntil) {
          // Pick a fresh spot on open ground around this villager's patch,
          // and only keep it if a real walk there exists.
          const feet = worldToTile(view.sprite.x, view.sprite.y);
          const origin = this.walkable(feet.x, feet.y)
            ? feet
            : this.nearestWalkable(feet.x, feet.y);
          if (origin) {
            for (let tries = 0; tries < 12; tries++) {
              const gx = view.homeX + Phaser.Math.Between(-4, 4) * TILE;
              const gy = view.homeY + Phaser.Math.Between(-3, 3) * TILE;
              const tile = worldToTile(gx, gy);
              if (!this.walkable(tile.x, tile.y)) continue;
              if (isMineNodeTile(tile.x, tile.y)) continue;
              if (isPlotInterior(tile.x, tile.y)) continue;
              const route = this.findWalkPath(origin, tile);
              const alreadyThere = origin.x === tile.x && origin.y === tile.y;
              if (route.length === 0 && !alreadyThere) continue;
              view.path = route;
              view.tx = tile.x * TILE + TILE / 2;
              view.ty = tile.y * TILE + TILE / 2;
              break;
            }
          }
          view.waitUntil = now + Phaser.Math.Between(1100, 3200);
        }
        const stepTile = view.path[0];
        if (stepTile) {
          const wx = stepTile.x * TILE + TILE / 2;
          const wy = stepTile.y * TILE + TILE / 2;
          const dx = wx - view.sprite.x;
          const dy = wy - view.sprite.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= 3) {
            view.path.shift();
          } else {
            const step = Math.min(dist, 64 * dt);
            const startX = view.sprite.x;
            const startY = view.sprite.y;
            const nx = view.sprite.x + (dx / dist) * step;
            const ny = view.sprite.y + (dy / dist) * step;
            // Same foot collision as the player, one axis at a time, so a
            // villager can never clip through a wall even mid-route.
            if (!this.isFootBlocked(nx, view.sprite.y)) view.sprite.x = nx;
            if (!this.isFootBlocked(view.sprite.x, ny)) view.sprite.y = ny;
            if (Math.abs(dx) > 0.5) view.facing = dx < 0 ? 'left' : 'right';
            view.sprite.setFlipX(view.facing === 'left');
            if (Math.hypot(view.sprite.x - startX, view.sprite.y - startY) < 0.05) {
              // Blocked somehow (a building appeared mid-walk): drop the
              // route and pick a new one after a short pause.
              view.path = [];
              view.waitUntil = now + 1000;
            }
          }
        }
      }
      // A gentle bob, drawn cheaply, replaces the old wobbling tween.
      const bob = view.greeted ? 0 : Math.sin(now / 210 + view.homeX) * 1.5;
      view.sprite.setDepth(view.sprite.y + 2);
      view.shadow.setPosition(view.sprite.x, view.sprite.y - 2);
      view.shadow.setDepth(view.sprite.y - 1);
      view.label.setPosition(view.sprite.x, view.sprite.y - 34 + bob);
      view.label.setDepth(view.sprite.y + 3);
    });
  }

  private buildFestivalDecor(): void {
    this.festivalDecor.forEach((obj) => obj.destroy());
    this.festivalDecor = [];
    if (!this.state.festivalAvailable()) return;
    const stall = this.add
      .image(49 * TILE, 9 * TILE, 'festival_stall')
      .setOrigin(0)
      .setScale(2)
      .setDepth(10 * TILE);
    const banner = this.add
      .image(19 * TILE + TILE / 2, 8 * TILE, 'festival_banner')
      .setOrigin(0.5, 1)
      .setScale(2)
      .setDepth(9 * TILE);
    const banner2 = this.add
      .image(25 * TILE + TILE / 2, 8 * TILE, 'festival_banner')
      .setOrigin(0.5, 1)
      .setScale(2)
      .setDepth(9 * TILE);
    this.festivalDecor.push(stall, banner, banner2);
  }

  private npcAt(wx: number, wy: number): string | null {
    for (const [id, view] of this.npcViews) {
      if (!view.sprite.visible) continue;
      if (Phaser.Geom.Rectangle.Contains(view.sprite.getBounds(), wx, wy)) return id;
    }
    return null;
  }

  private interactNpc(id: string): void {
    const entry = this.state.npcList().find((item) => item.npc.id === id);
    if (!entry) return;
    const view = this.npcViews.get(id);
    if (!view) return;
    const dist = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      view.sprite.x,
      view.sprite.y
    );
    if (dist > TILE * 3.2) {
      this.ui.notify(`Move closer to talk to ${entry.npc.name}.`, 'error');
      audio.play('error');
      return;
    }
    if (!entry.available) {
      this.ui.notify(`${entry.npc.name} is not here right now.`, 'info');
      return;
    }
    // They stop walking and turn to face you while you talk.
    view.greeted = true;
    view.path = [];
    view.tx = view.sprite.x;
    view.ty = view.sprite.y;
    view.facing = this.player.x < view.sprite.x ? 'left' : 'right';
    view.sprite.setFlipX(view.facing === 'left');
    this.ui.openNpcDialogue(id);
  }

  /**
   * Called when a panel closes: whoever you greeted carries on with their walk
   * a moment later, so the farm never freezes after a chat.
   */
  resumeNpcWalks(): void {
    const now = this.time.now;
    this.npcViews.forEach((view) => {
      if (!view.greeted) return;
      view.greeted = false;
      view.waitUntil = now + 1400;
    });
  }

  // ----------------------------------------------------------------- player

  private createPlayer(): void {
    const p = this.state.data.player;
    this.playerShadow = this.add.image(p.x, p.y, 'shadow').setScale(1.6).setAlpha(0.6);
    this.player = this.add.sprite(p.x, p.y, `player_${this.facing}_0`).setOrigin(0.5, 1).setScale(2);
    this.player.setDepth(p.y);
    this.playerShadow.setDepth(p.y - 1);
  }

  private setupCamera(): void {
    this.cameras.main.setBounds(0, 0, WORLD_W * TILE, WORLD_H * TILE);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.setRoundPixels(true);
    this.cameras.main.setBackgroundColor('#4f8c3a');
    this.handleScaleResize();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleScaleResize);
  }

  private handleScaleResize = (): void => {
    const width = this.scale.width;
    const height = this.scale.height;
    const worldWidth = WORLD_W * TILE;
    const worldHeight = WORLD_H * TILE;
    this.baseZoom = Math.max(1, width / worldWidth, height / worldHeight);
    this.cameras.main.setSize(width, height);
    this.applyZoom();
    this.lightOverlay?.setSize(width, height);
    this.vignetteOverlay?.setDisplaySize(width, height);
    this.createStars();
    this.lastLightUpdate = 400;
    this.resizeWeatherZones(width, height);
  };

  private resizeWeatherZones(width: number, height: number): void {
    if (this.rainZone) {
      this.rainZone.setTo(0, -12, width, 4);
    }
    if (this.splashZone) {
      this.splashZone.setTo(0, height * 0.35, width, Math.max(20, height * 0.65 - 20));
    }
    if (this.snowZone) {
      this.snowZone.setTo(0, -10, width, height * 0.55);
    }
    if (this.leafZone) {
      this.leafZone.setTo(0, -12, width, height * 0.55);
    }
    if (this.pollenZone) {
      this.pollenZone.setTo(-16, 0, width * 0.55, height);
    }
  }

  private applyZoom(): void {
    this.cameras.main.setZoom(this.baseZoom * this.zoomLevel);
  }

  private setupInput(): void {
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = this.input.keyboard!.addKeys('W,A,S,D') as typeof this.wasd;
    this.input.mouse?.disableContextMenu();
    this.input.keyboard!.on('keydown-G', () => this.harvestNearby());
    this.input.keyboard!.on('keydown-F', () => this.feedAllAnimals());
    this.input.keyboard!.on('keydown-E', () => this.collectNearbyProducts());
    this.input.keyboard!.on('keydown-R', () => this.harvestCurrentField());
    this.input.keyboard!.on('keydown-H', () => this.warpHome());

    // Mouse wheel zooms the camera: from the normal view up to 2.5x closer.
    this.input.on('wheel', (_pointer: Phaser.Input.Pointer, _over: Phaser.GameObjects.GameObject[], _dx: number, dy: number) => {
      if (this.state.paused) return;
      this.zoomLevel = clamp(this.zoomLevel * (dy > 0 ? 0.9 : 1 / 0.9), 1, 2.5);
      this.applyZoom();
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.state.paused || this.sleeping) return;
      const wp = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      if (pointer.rightButtonDown()) {
        if (this.manageUid) {
          this.setManageMode(null);
          this.ui.buildPlaced();
          this.ui.notify('Manage mode closed.', 'info');
          return;
        }
        if (this.buildMode) {
          this.setBuildMode(null);
          this.ui.buildPlaced();
          this.ui.notify('Placement cancelled.', 'info');
        }
        return;
      }
      if (this.manageUid) {
        this.tryMoveManaged(wp.x, wp.y);
        return;
      }
      if (this.buildMode) {
        if (pointer.wasTouch) this.previewTouchBuild(wp.x, wp.y);
        else this.tryPlaceBuild(wp.x, wp.y);
        return;
      }
      this.dragLastTile = tileKey(worldToTile(wp.x, wp.y).x, worldToTile(wp.x, wp.y).y);
      this.handleWorldClick(wp.x, wp.y);
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.state.paused) return;
      const wp = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      if (this.manageUid) {
        const b = this.state.data.buildings.find((entry) => entry.uid === this.manageUid);
        const def = b ? BUILDINGS[b.id] : undefined;
        if (b && def) {
          const tile = worldToTile(wp.x, wp.y);
          const gx = clamp(tile.x - Math.floor(def.w / 2), 0, WORLD_W - def.w);
          const gy = clamp(tile.y - Math.floor(def.h / 2), 0, WORLD_H - def.h);
          this.ghost.setVisible(true);
          this.ghost.setPosition(gx * TILE, gy * TILE);
          const ok = this.state.canMoveBuilding(this.manageUid, gx, gy).ok;
          this.ghost.setTint(ok ? 0x9dffb0 : 0xff9a9a);
          this.ghost.setAlpha(0.7);
        }
        return;
      }
      if (this.buildMode) this.updateGhost(wp.x, wp.y);
      else {
        this.updateHover(wp.x, wp.y);
        this.dragAcross(pointer, wp.x, wp.y);
      }
    });
  }

  private isFootBlocked(x: number, y: number): boolean {
    const points: Array<[number, number]> = [
      [x - 8, y - 2],
      [x + 8, y - 2],
      [x - 8, y - 12],
      [x + 8, y - 12]
    ];
    for (const [px, py] of points) {
      const tx = Math.floor(px / TILE);
      const ty = Math.floor(py / TILE);
      if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return true;
      const key = tileKey(tx, ty);
      if (
        isWaterTile(tx, ty) ||
        isObstacleTile(tx, ty) ||
        isFenceTile(tx, ty) ||
        this.blockedBuildings.has(key)
      )
        return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- actions

  private handleWorldClick(wx: number, wy: number): void {
    // Clicking the farm takes the wheel back from a map walk.
    if (this.walkTile) {
      this.stopWalk();
      return;
    }
    const stall = this.festivalDecor[0];
    if (
      stall instanceof Phaser.GameObjects.Image &&
      Phaser.Geom.Rectangle.Contains(stall.getBounds(), wx, wy)
    ) {
      this.ui.openPanel('festival');
      return;
    }
    const clickedNpc = this.npcAt(wx, wy);
    if (clickedNpc) {
      this.interactNpc(clickedNpc);
      return;
    }
    const clickedAnimal = this.animalAt(wx, wy);
    if (clickedAnimal) {
      this.interactWithAnimal(clickedAnimal);
      return;
    }
    const { x, y } = worldToTile(wx, wy);
    const building = this.state.data.buildings.find((entry) => {
      const def = BUILDINGS[entry.id];
      if (!def) return false;
      return x >= entry.x && x < entry.x + def.w && y >= entry.y && y < entry.y + def.h;
    });
    if (building) {
      if (building.id === 'shipping_bin') {
        this.ui.openPanel('shipping');
        return;
      }
      if (BUILDINGS[building.id]?.kind === 'farmhouse') {
        this.ui.openPanel('home');
        return;
      }
    }
    this.performTileAction(x, y);
  }

  private animalAt(wx: number, wy: number): string | null {
    let bestUid: string | null = null;
    let bestDist = Infinity;
    for (const [uid, view] of Array.from(this.animalViews.entries())) {
      const b = view.sprite.getBounds();
      if (!Phaser.Geom.Rectangle.Contains(b, wx, wy)) continue;
      const dist = Phaser.Math.Distance.Between(wx, wy, view.sprite.x, view.sprite.y);
      if (dist < bestDist) {
        bestDist = dist;
        bestUid = uid;
      }
    }
    if (!bestUid) return null;
    const animal = this.state.getAnimal(bestUid);
    if (!animal) return null;
    const near = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      animal.x,
      animal.y
    ) <= TILE * 3;
    return near ? bestUid : null;
  }

  private interactWithAnimal(uid: string): void {
    const animal = this.state.getAnimal(uid);
    if (!animal) return;
    if (animal.productReady) {
      const res = this.state.collectAnimal(uid);
      this.ui.notify(res.message ?? '', res.ok ? 'success' : 'error');
      if (res.ok) {
        audio.play('harvest');
        this.floatText(`+1 ${ITEMS[ANIMALS[animal.species]?.productId ?? '']?.name ?? 'product'}`, 0xffe080, animal.x, animal.y - 30);
        void this.saveGame();
      } else {
        audio.play('error');
      }
    } else {
      const res = this.state.petAnimal(uid);
      this.ui.notify(res.message ?? '', res.ok ? 'success' : 'error');
      audio.play(res.ok ? 'animal' : 'error');
      if (res.ok) this.floatText('♥', 0xff9ab0, animal.x, animal.y - 30);
    }
    this.syncAnimalBubbles();
  }

  private performTileAction(x: number, y: number): void {
    // A locked field answers to E anywhere inside it, not just on its gate:
    // the whole plot is the target, so no one has to hunt for a click spot.
    const plotHere = plotIndexAt(x, y);
    if (plotHere >= 0) {
      const plot = PLOTS[plotHere];
      if (plot && plot.id >= this.state.data.unlockedPlots) {
        this.buyPlot(plot.id);
        return;
      }
    }
    if (!this.state.isWithinInteraction(x, y)) {
      this.ui.notify('Move closer to work that tile.', 'error');
      audio.play('error');
      return;
    }
    const item = this.state.selectedItem();
    const wild = this.state.forageAt(x, y);
    if (wild) {
      const picked = this.state.pickForage(wild.uid);
      if (picked.ok) {
        audio.play('harvest');
        this.ui.notify(picked.message ?? 'Picked.', 'success');
        this.spawnActionParticles(x, y, 'sparkle');
        this.drawForage();
        void this.saveGame();
      } else {
        audio.play('error');
        this.ui.notify(picked.message ?? 'You cannot pick that.', 'error');
      }
      return;
    }
    const node = this.state.mineNodeAtTile(x, y);
    if (node) {
      if (item !== 'pickaxe') {
        this.ui.notify('Select the pickaxe to mine this rock.', 'info');
        audio.play('error');
        return;
      }
      const res = this.state.mineNode(node.id);
      if (res.ok) {
        audio.play('till');
        this.ui.notify(res.message ?? 'The rock cracks.', 'success');
        this.playSwing();
        this.spawnActionParticles(x, y, 'soil');
        if (!audio.settings.reduceFlashing) this.cameras.main.shake(70, 0.0014);
        this.refreshMineNode(node.id);
        for (const loot of res.loot ?? []) {
          this.floatText(
            `+${loot.qty} ${ITEMS[loot.itemId]?.name ?? loot.itemId}`,
            0xffe080,
            x * TILE + TILE / 2,
            y * TILE
          );
        }
        void this.saveGame();
      } else {
        audio.play('error');
        this.ui.notify(res.message ?? 'You cannot mine that rock.', 'error');
      }
      return;
    }

    if (isWaterTile(x, y)) {
      if (item === 'fishing_rod') {
        this.ui.openFishingGame();
        return;
      }
      this.ui.notify('Select the fishing rod, then click the water to cast.', 'info');
      return;
    }

    const wasMature = this.state.cropMature(x, y);
    let result: { ok: boolean; message?: string; items?: number; tiles?: number; lucky?: boolean; combo?: number } = { ok: false };
    let sfx: 'till' | 'water' | 'plant' | 'harvest' | 'error' = 'error';
    let particle: 'soil' | 'water' | 'sparkle' | null = null;

    if (wasMature) {
      result = this.state.harvestAt(x, y);
      sfx = 'harvest';
      particle = 'sparkle';
    } else if (item === 'hoe') {
      result = this.state.tillAt(x, y);
      sfx = 'till';
      particle = 'soil';
    } else if (item === 'watering_can') {
      result = this.state.waterAt(x, y);
      sfx = 'water';
      particle = 'water';
    } else if (item === 'fertilizer') {
      result = this.state.fertilizeAt(x, y);
      sfx = 'till';
      particle = 'soil';
    } else if (item.endsWith('_seed')) {
      result = this.state.plantSweep(x, y, item);
      sfx = 'plant';
      particle = 'sparkle';
    } else {
      this.ui.notify('Select a tool or seeds from the hotbar.', 'info');
      return;
    }

    if (result.ok) {
      audio.play(sfx);
      if (result.message) this.ui.notify(result.message, 'success');
      this.playSwing();
      if (particle) this.spawnActionParticles(x, y, particle);
      const wx = x * TILE + TILE / 2;
      const wy = y * TILE + TILE / 2;
      if (wasMature) {
        this.floatText(`+${result.items ?? 1}`, 0xffe080, wx, wy - 22);
        this.spawnImpactRing(wx, wy, 0xffedaa);
        // A rare lucky harvest gets its own bigger shout.
        if (result.lucky) {
          this.floatText('LUCKY! x2 coins', 0xfff4a0, wx, wy - 52);
          this.spawnActionParticles(x, y, 'sparkle');
        }
        const combo = this.state.comboCount();
        if (combo >= 3) this.floatText(`${combo} in a row`, 0xbfe08a, wx, wy - 72);
      } else if (item === 'hoe' && (result.tiles ?? 0) > 1) {
        this.floatText(`${result.tiles} tilled`, 0xd8c08a, wx, wy - 20);
      } else if (item === 'watering_can' && (result.tiles ?? 0) > 1) {
        this.floatText(`${result.tiles} watered`, 0x9ad8f8, wx, wy - 20);
      } else if (item.endsWith('_seed') && (result.tiles ?? 0) > 1) {
        this.floatText(`${result.tiles} planted`, 0xbfe08a, wx, wy - 20);
      }
      this.refreshTileAndNeighbours(x, y);
      this.syncAnimalBubbles();
      void this.saveGame();
    } else {
      audio.play('error');
      if (result.message) this.ui.notify(result.message, 'error');
    }
  }

  private refreshTileAndNeighbours(x: number, y: number): void {
    const radius = 2;
    for (let yy = y - radius; yy <= y + radius; yy++) {
      for (let xx = x - radius; xx <= x + radius; xx++) {
        if (!this.state.tileAt(xx, yy)) {
          const vis = this.tileVisuals.get(tileKey(xx, yy));
          if (vis) this.refreshTile(xx, yy);
          continue;
        }
        this.refreshTile(xx, yy);
      }
    }
  }

  /**
   * Buys the next field in order. Locked plots are bought one at a time, so the
   * only plot that can ever be bought is the one the state calls next: asking
   * for a later plot returns the same answer as walking up to it.
   */
  private buyPlot(plotId: number): void {
    if (this.state.paused || this.sleeping) return;
    const plot = PLOTS[plotId];
    if (!plot) return;
    const next = this.state.nextPlot();
    if (!next || next.id !== plotId) {
      this.ui.notify(`${next ? next.name : 'The next field'} is the one for sale.`, 'info');
      return;
    }
    const result = this.state.expandLand();
    if (result.ok) {
      audio.play('level');
      this.ui.notify(result.message ?? `${plot.name} unlocked!`, 'reward');
      this.spawnActionParticles(
        plot.x + Math.floor(plot.w / 2),
        plot.y + Math.floor(plot.h / 2),
        'sparkle'
      );
      void this.saveGame();
    } else {
      audio.play('error');
      this.ui.notify(result.message ?? `Need ${plot.cost} coins for ${plot.name}.`, 'error');
    }
  }

  private useNearby(): void {
    if (this.state.paused || this.sleeping) return;
    let closestNpc: string | null = null;
    let bestNpcDist = Infinity;
    this.npcViews.forEach((view, id) => {
      if (!view.sprite.visible) return;
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        view.sprite.x,
        view.sprite.y
      );
      if (dist < TILE * 2.6 && dist < bestNpcDist) {
        bestNpcDist = dist;
        closestNpc = id;
      }
    });
    if (closestNpc) {
      this.interactNpc(closestNpc);
      return;
    }
    let closest: string | null = null;
    let bestDist = Infinity;
    this.animalViews.forEach((view, uid) => {
      const animal = this.state.getAnimal(uid);
      if (!animal) return;
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, animal.x, animal.y);
      if (dist < TILE * 2.4 && dist < bestDist) {
        bestDist = dist;
        closest = uid;
      }
    });
    if (closest) {
      this.interactWithAnimal(closest);
      return;
    }
    const dirs: Record<Facing, [number, number]> = {
      down: [0, 1],
      up: [0, -1],
      left: [-1, 0],
      right: [1, 0]
    };
    const [dx, dy] = dirs[this.facing];
    const tx = Math.floor(this.player.x / TILE) + dx;
    const ty = Math.floor(this.player.y / TILE) + dy;
    this.performTileAction(tx, ty);
  }

  // ------------------------------------------------------------------ build

  private harvestCurrentField(): void {
    if (this.state.paused || this.sleeping) return;
    const tx = Math.floor(this.player.x / TILE);
    const ty = Math.floor(this.player.y / TILE);
    let plot = plotIndexAt(tx, ty);
    if (plot < 0) {
      for (let dy = -2; dy <= 2 && plot < 0; dy++) {
        for (let dx = -2; dx <= 2 && plot < 0; dx++) plot = plotIndexAt(tx + dx, ty + dy);
      }
    }
    if (plot < 0) {
      this.ui.notify('Stand next to a field gate to harvest the whole field.', 'info');
      return;
    }
    const result = this.state.harvestField(plot);
    this.ui.notify(result.message ?? '', result.ok ? 'success' : 'error');
    if (result.ok) {
      audio.play('harvest');
      this.spawnImpactRing(this.player.x, this.player.y, 0xffedaa);
      this.buildFarmVisuals();
      void this.saveGame();
    } else {
      audio.play('error');
    }
  }

  private setManageMode(uid: string | null): void {
    this.manageUid = uid;
    if (!uid) {
      this.setBuildMode(null);
      return;
    }
    const b = this.state.data.buildings.find((entry) => entry.uid === uid);
    if (!b) return;
    this.buildMode = null;
    this.pendingBuild = null;
    this.ghost.setTexture(`b_${b.id}`);
    this.ghost.setVisible(true);
    this.hoverGfx.clear();
    this.lastHoverKey = '';
  }

  removeManagedBuilding(): void {
    if (!this.manageUid) return;
    const result = this.state.removeBuilding(this.manageUid);
    this.ui.notify(result.message ?? '', result.ok ? 'success' : 'error');
    if (result.ok) {
      audio.play('craft');
      this.setManageMode(null);
      this.ui.buildPlaced();
      this.buildBuildings();
      this.buildFarmVisuals();
      void this.saveGame();
    } else {
      audio.play('error');
    }
  }

  private setBuildMode(buildingId: string | null): void {
    if (buildingId) this.manageUid = null;
    this.buildMode = buildingId;
    this.pendingBuild = null;
    if (!buildingId) {
      this.ghost.setVisible(false);
      this.ghostGfx.clear();
      return;
    }
    const def = BUILDINGS[buildingId];
    if (!def) return;
    this.ghost.setTexture(`b_${buildingId}`);
    this.ghost.setVisible(true);
    this.hoverGfx.clear();
    this.lastHoverKey = '';
  }

  private previewTouchBuild(wx: number, wy: number): void {
    if (!this.buildMode) return;
    const { x, y } = worldToTile(wx, wy);
    const check = this.state.canPlaceBuilding(this.buildMode, x, y);
    this.updateGhost(wx, wy);
    if (!check.ok) {
      this.pendingBuild = null;
      this.ui.notify(check.message ?? 'Cannot place here.', 'error');
      audio.play('error');
      return;
    }
    if (this.pendingBuild?.x === x && this.pendingBuild?.y === y) {
      this.tryPlaceBuild(wx, wy);
      return;
    }
    this.pendingBuild = { x, y };
    this.ui.notify('Tap the highlighted spot again to confirm.', 'info');
  }

  private updateGhost(wx: number, wy: number): void {
    if (!this.buildMode) return;
    const def = BUILDINGS[this.buildMode];
    if (!def) return;
    const { x, y } = worldToTile(wx, wy);
    this.ghost.setVisible(true);
    this.ghost.setPosition(x * TILE, y * TILE);
    const check = this.state.canPlaceBuilding(this.buildMode, x, y);
    this.ghost.setTint(check.ok ? 0x9dffb0 : 0xff9a9a);
    this.ghost.setAlpha(0.7);
    this.ghostGfx.clear();
    this.drawWatchRing(x, y, def.w, def.h, def.radius ?? 0);
    for (let ty = y; ty < y + def.h; ty++) {
      for (let tx = x; tx < x + def.w; tx++) {
        this.ghostGfx.fillStyle(check.ok ? 0x4fbe6a : 0xd44a4a, 0.28);
        this.ghostGfx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
        this.ghostGfx.lineStyle(1, check.ok ? 0x8fffa8 : 0xff8080, 0.8);
        this.ghostGfx.strokeRect(tx * TILE, ty * TILE, TILE, TILE);
      }
    }
  }

  private tryMoveManaged(wx: number, wy: number): void {
    if (!this.manageUid) return;
    const b = this.state.data.buildings.find((entry) => entry.uid === this.manageUid);
    const def = b ? BUILDINGS[b.id] : undefined;
    if (!b || !def) return;
    const tile = worldToTile(wx, wy);
    const gx = clamp(tile.x - Math.floor(def.w / 2), 0, WORLD_W - def.w);
    const gy = clamp(tile.y - Math.floor(def.h / 2), 0, WORLD_H - def.h);
    const check = this.state.canMoveBuilding(this.manageUid, gx, gy);
    if (!check.ok) {
      this.ui.notify(check.message ?? 'Cannot move it there.', 'error');
      audio.play('error');
      return;
    }
    const result = this.state.moveBuilding(this.manageUid, gx, gy);
    this.ui.notify(result.message ?? '', result.ok ? 'success' : 'error');
    if (result.ok) {
      audio.play('craft');
      this.setManageMode(null);
      this.ui.buildPlaced();
      this.buildBuildings();
      this.buildFarmVisuals();
      void this.saveGame();
    } else {
      audio.play('error');
    }
  }

  private tryPlaceBuild(wx: number, wy: number): void {
    if (!this.buildMode) return;
    const def = BUILDINGS[this.buildMode];
    if (!def) return;
    const { x, y } = worldToTile(wx, wy);
    const check = this.state.canPlaceBuilding(this.buildMode, x, y);
    if (!check.ok) {
      this.ui.notify(check.message ?? 'Cannot place here.', 'error');
      audio.play('error');
      return;
    }
    const result = this.state.build(this.buildMode, x, y);
    this.ui.notify(result.message ?? '', result.ok ? 'success' : 'error');
    if (result.ok) {
      audio.play('craft');
      this.setBuildMode(null);
      this.ui.buildPlaced();
      this.buildBuildings();
      this.buildFarmVisuals();
      this.buildLockedPlots();
      this.refreshTileAndNeighbours(x, y);
      void this.saveGame();
    } else {
      audio.play('error');
    }
  }

  // ---------------------------------------------------------------- visuals

  // Hold the mouse button and drag: hoe, watering can and seeds work on each new tile.
  private dragAcross(pointer: Phaser.Input.Pointer, wx: number, wy: number): void {
    if (!pointer.isDown || this.sleeping || pointer.rightButtonDown()) {
      this.dragLastTile = null;
      return;
    }
    const item = this.state.selectedItem();
    if (!(item === 'hoe' || item === 'watering_can' || item.endsWith('_seed'))) return;
    const { x, y } = worldToTile(wx, wy);
    const key = tileKey(x, y);
    if (key === this.dragLastTile) return;
    this.dragLastTile = key;
    if (this.state.mineNodeAtTile(x, y) || isWaterTile(x, y) || this.state.cropMature(x, y)) return;
    this.performTileAction(x, y);
  }

  private keyboardTyping(): boolean {
    const tag = document.activeElement?.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  // Press G: harvest every ripe crop within 3 tiles of the player.
  private harvestNearby(): void {
    if (this.state.paused || this.sleeping || this.keyboardTyping()) return;
    const px = Math.floor(this.player.x / TILE);
    const py = Math.floor(this.player.y / TILE);
    let harvested = 0;
    let lastError = '';
    for (let y = py - 3; y <= py + 3; y++) {
      for (let x = px - 3; x <= px + 3; x++) {
        if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
        if (!this.state.cropMature(x, y)) continue;
        const res = this.state.harvestAt(x, y);
        if (!res.ok) {
          lastError = res.message ?? '';
          continue;
        }
        harvested += 1;
        this.spawnActionParticles(x, y, 'sparkle');
        this.refreshTileAndNeighbours(x, y);
      }
    }
    if (harvested > 0) {
      audio.play('harvest');
      this.ui.notify(`Harvested ${harvested} crop${harvested === 1 ? '' : 's'} nearby.`, 'success');
      void this.saveGame();
    } else {
      this.ui.notify(lastError || 'No ripe crops within reach.', lastError ? 'error' : 'info');
    }
  }

  // Press E: collect every ready animal product within 3 tiles of the player.
  private collectNearbyProducts(): void {
    if (this.state.paused || this.sleeping || this.keyboardTyping()) return;
    let collected = 0;
    let lastError = '';
    for (const animal of [...this.state.data.animals]) {
      if (!animal.productReady) continue;
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, animal.x, animal.y) > TILE * 3) continue;
      const res = this.state.collectAnimal(animal.uid);
      if (!res.ok) {
        lastError = res.message ?? '';
        continue;
      }
      collected += 1;
      this.floatText('+1', 0xffe080, animal.x, animal.y - 30);
    }
    if (collected > 0) {
      audio.play('harvest');
      this.ui.notify(`Collected ${collected} product${collected === 1 ? '' : 's'} nearby.`, 'success');
      this.syncAnimalBubbles();
      void this.saveGame();
    } else {
      this.ui.notify(lastError || 'No products ready near you.', lastError ? 'error' : 'info');
    }
  }

  // Press F: feed all your animals in one go.
  private feedAllAnimals(): void {
    if (this.state.paused || this.sleeping || this.keyboardTyping()) return;
    const res = this.state.feedAll();
    this.ui.notify(res.message ?? '', res.ok ? 'success' : 'error');
    if (res.ok) {
      audio.play('click');
      this.syncAnimalBubbles();
      void this.saveGame();
    }
  }

  // Blue ring around a well or sprinkler: the tiles it will water.
  private drawWatchRing(x: number, y: number, w: number, h: number, radius: number): void {
    if (radius <= 0) return;
    this.ghostGfx.fillStyle(0x6ab8ff, 0.22);
    for (let ty = y - radius; ty < y + h + radius; ty++) {
      for (let tx = x - radius; tx < x + w + radius; tx++) {
        if (tx >= x && tx < x + w && ty >= y && ty < y + h) continue;
        this.ghostGfx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
      }
    }
  }

  // Small label over a planted tile: crop name and days left.
  private updateCropLabel(x: number, y: number): void {
    const inside = x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H;
    const tile = inside ? this.state.tileAt(x, y) : undefined;
    const def = tile?.crop ? CROPS[tile.crop.id] : undefined;
    if (!tile?.crop || !def) {
      this.cropLabel?.setVisible(false);
      return;
    }
    const left = Math.max(0, def.growthDays - tile.crop.growth);
    const timing = left === 0 ? 'ready' : `${left} day${left === 1 ? '' : 's'} left`;
    const harvest = def.yieldMin === def.yieldMax ? `${def.yieldMin}` : `${def.yieldMin}-${def.yieldMax}`;
    const fertilized = tile.fertilized ? ' \u00b7 fertilized' : '';
    const soil = soilName(tile.soil ?? 0);
    const text = `${def.name} \u00b7 ${timing} \u00b7 harvest ${harvest}${fertilized} \u00b7 ${soil} soil`;
    if (!this.cropLabel) {
      this.cropLabel = this.add
        .text(0, 0, '', {
          fontFamily: '"Fredoka Variable", "Inter Variable", "Trebuchet MS", sans-serif',
          fontSize: '12px',
          color: '#fff5d0',
          backgroundColor: '#1a2a1ae0',
          padding: { x: 5, y: 3 }
        })
        .setOrigin(0.5, 1)
        .setDepth(860);
    }
    // The texture is only rebuilt when the words really change, not every frame.
    if (this.cropLabel.text !== text) this.cropLabel.setText(text);
    this.cropLabel.setPosition(x * TILE + TILE / 2, y * TILE - 4).setVisible(true);
  }

  private updateHover(wx: number, wy: number): void {
    const { x, y } = worldToTile(wx, wy);
    const within = x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H && this.state.isWithinInteraction(x, y);
    const mature = x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H && this.state.cropMature(x, y);
    // Pointer held still on the same tile with the same state: the drawing is already right.
    const key = `${x},${y},${within ? 1 : 0},${mature ? 1 : 0},${this.state.data.day}`;
    if (key === this.lastHoverKey) return;
    this.lastHoverKey = key;

    this.updateCropLabel(x, y);
    this.hoverGfx.clear();
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
    const color = mature ? 0xffe082 : within ? 0xffffff : 0xff8a8a;
    this.hoverGfx.lineStyle(2, color, within || mature ? 0.9 : 0.5);
    this.hoverGfx.strokeRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
    if (within) {
      this.hoverGfx.fillStyle(color, 0.08);
      this.hoverGfx.fillRect(x * TILE, y * TILE, TILE, TILE);
    }
  }

  private playSwing(): void {
    this.tweens.add({
      targets: this.player,
      angle: this.facing === 'left' ? -8 : this.facing === 'right' ? 8 : 0,
      scaleY: 1.94,
      duration: 90,
      yoyo: true,
      onComplete: () => {
        this.player.setAngle(0);
        this.player.setScale(2);
      }
    });
  }

  private spawnActionParticles(x: number, y: number, kind: 'soil' | 'water' | 'sparkle'): void {
    const texture = kind === 'water' ? 'water_drop' : kind === 'soil' ? 'pebble_0' : 'sparkle';
    const baseX = x * TILE + TILE / 2;
    const baseY = y * TILE + TILE / 2;
    const color = kind === 'water' ? 0x9ad8f8 : kind === 'soil' ? 0xc9a06a : 0xffe9a0;
    for (let i = 0; i < 7; i++) {
      const img = this.add
        .image(baseX + Phaser.Math.Between(-8, 8), baseY + Phaser.Math.Between(-4, 8), texture)
        .setDepth(820)
        .setScale(kind === 'soil' ? 1.2 : 1.6)
        .setTint(color);
      this.tweens.add({
        targets: img,
        x: baseX + Phaser.Math.Between(-26, 26),
        y: baseY + Phaser.Math.Between(-30, -6),
        angle: kind === 'soil' ? Phaser.Math.Between(-80, 80) : 0,
        alpha: 0,
        scale: 0.45,
        duration: 460 + i * 34,
        ease: 'Quad.out',
        onComplete: () => img.destroy()
      });
    }
    if (kind !== 'soil') this.spawnImpactRing(baseX, baseY, kind === 'water' ? 0x9ad8f8 : 0xffedaa);
  }

  private spawnImpactRing(x: number, y: number, color: number): void {
    const ring = this.add
      .image(x, y, 'ripple')
      .setDepth(819)
      .setScale(0.8)
      .setAlpha(0.75)
      .setTint(color);
    this.tweens.add({
      targets: ring,
      scale: 2.2,
      alpha: 0,
      duration: 420,
      ease: 'Sine.out',
      onComplete: () => ring.destroy()
    });
  }

  private floatText(text: string, color: number, x: number, y: number): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: '"Courier New", monospace',
        fontSize: '13px',
        color: `#${color.toString(16).padStart(6, '0')}`,
        stroke: '#1a2a1a',
        strokeThickness: 3
      })
      .setOrigin(0.5)
      .setDepth(860);
    this.tweens.add({
      targets: label,
      y: y - 28,
      alpha: 0,
      duration: 1100,
      ease: 'Sine.out',
      onComplete: () => label.destroy()
    });
  }

  private createAnimals(): void {
    this.animalViews.forEach((v) => {
      this.tweens.killTweensOf([v.sprite, v.bubble]);
      v.sprite.destroy();
      v.shadow.destroy();
      v.bubble.destroy();
    });
    this.animalViews.clear();
    for (const animal of this.state.data.animals) {
      const def = ANIMALS[animal.species];
      if (!def) continue;
      const mature = this.state.animalMature(animal);
      const shadow = this.add
        .image(animal.x, animal.y - 1, 'shadow')
        .setScale(mature ? 1.25 : 0.9, mature ? 0.9 : 0.65)
        .setAlpha(0.34)
        .setDepth(animal.y - 1);
      const speciesDef = ANIMALS[animal.species];
      const sprite = this.add
        .image(animal.x, animal.y, `animal_${animal.species}_0`)
        .setOrigin(0.5, 1)
        .setScale(speciesDef ? animalScale(speciesDef, mature) : mature ? 2 : 1.4)
        .setDepth(animal.y);
      sprite.setData('uid', animal.uid);
      this.tweens.add({
        targets: sprite,
        angle: { from: -1.2, to: 1.2 },
        duration: 900 + ((animal.uid.length * 131) % 700),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
        delay: (animal.uid.length * 211) % 900
      });
      const bubble = this.add
        .text(animal.x, animal.y - 44, '!', {
          fontFamily: '"Courier New", monospace',
          fontSize: '18px',
          color: '#ffe066',
          stroke: '#2a1a0a',
          strokeThickness: 4
        })
        .setOrigin(0.5)
        .setDepth(animal.y + 1)
        .setVisible(animal.productReady);
      this.tweens.add({
        targets: bubble,
        scale: { from: 0.95, to: 1.12 },
        duration: 760,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut'
      });
      this.animalViews.set(animal.uid, { sprite, shadow, bubble, species: animal.species, toggle: 0 });
    }
    this.syncAnimalBubbles();
  }

  private syncAnimals(): void {
    this.createAnimals();
    this.animalViews.forEach((view, uid) => {
      const animal = this.state.getAnimal(uid);
      if (!animal) return;
      view.sprite.setScale(this.state.animalMature(animal) ? 2 : 1.4);
    });
  }

  private syncAnimalBubbles(): void {
    this.animalViews.forEach((view, uid) => {
      const animal = this.state.getAnimal(uid);
      if (!animal) return;
      view.bubble.setVisible(animal.productReady);
      view.bubble.setPosition(animal.x, animal.y - 44);
      view.bubble.setDepth(animal.y + 1);
    });
  }

  // ------------------------------------------------------------------ sleep

  private sleep(): void {
    if (this.sleeping) return;
    this.sleeping = true;
    this.stopWalk();
    this.player.setPosition(this.player.x, this.player.y);
    audio.play('sleep');
    this.cameras.main.fadeOut(480, 6, 12, 24);
    this.time.delayedCall(520, () => {
      const summary: DaySummary = {
        ...this.state.advanceDay(),
        season: this.state.data.season,
        year: this.state.data.year
      };
      this.state.data.minute = START_MINUTE;
      this.facing = 'down';
      this.player.setTexture('player_down_0');
      this.lastLightUpdate = 400;
      this.drawForage();
      this.updateLighting(0);
      this.cameras.main.fadeIn(520, 6, 12, 24);
      this.sleeping = false;
      void this.saveGame().then(() => {
        this.ui.showDaySummary(summary);
      });
    });
  }

  /** Swaps the running farm for the fresh save a legacy restart built. */
  private startLegacyFarm(data: SaveData): void {
    const state = new GameState(data);
    void SaveManager.save(this.slot, state.serialize())
      .catch(() => undefined)
      .then(() => {
        this.ui?.destroy();
        this.scene.restart({ state, slot: this.slot });
      });
  }

  private async saveGame(quiet = false): Promise<void> {
    if (!this.player) return;
    this.state.setPlayer(this.player.x, this.player.y, this.facing);
    try {
      await SaveManager.save(this.slot, this.state.serialize());
      if (!quiet) {
        this.ui?.setSaveStatus(
          `Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · slot ${this.slot}`
        );
      }
    } catch {
      this.ui?.setSaveStatus('Storage unavailable');
    }
  }

  // ------------------------------------------------------- neighbour visits

  /**
   * Walks the player onto a neighbour's farm. The farm itself is paused and
   * hidden underneath, so the player returns to the exact spot they left.
   */
  private visitNeighbour(id: string): void {
    const setup = this.state.neighbourVisitSetup(id);
    if (!setup) {
      this.ui.notify('There is no farm by that name.', 'error');
      return;
    }

    this.ui.closePanel();
    void this.saveGame();
    this.state.paused = true;

    this.scene.launch('NeighbourScene', {
      def: setup.def,
      season: setup.season,
      garden: setup.garden,
      onUsed: (index: number, action: 'water' | 'pick' | 'pet' | 'fish') => {
        const result = this.state.useNeighbourSpot(id, index, action);
        if (result.ok) void this.saveGame();
        return result.message ?? '';
      },
      onTalk: () => {
        const result = this.state.collectNeighbourGift(id);
        if (result.ok) {
          void this.saveGame();
          return result.message ?? '';
        }
        return `${setup.def.farmer} smiles. "Good to see you on the road again."`;
      },
      onLeave: () => this.returnFromNeighbour(id)
    });
    this.scene.pause();
  }

  /** Comes back with the player exactly where they stood, and saves the visit. */
  private returnFromNeighbour(id: string): void {
    const view = this.state.neighbourFarms().find((entry) => entry.def.id === id);
    this.scene.resume();
    this.state.paused = false;
    this.ui.notifyBack();
    void this.saveGame();
    if (view) {
      this.ui.notify(`Back from ${view.def.farmName}. Everything you gathered is in your bag.`, 'success');
    }
  }

  private exitToMenu(): void {
    this.state.setPlayer(this.player.x, this.player.y, this.facing);
    void this.saveGame().finally(() => {
      this.ui?.destroy();
      this.scene.start('MenuScene');
    });
  }

  private cleanup(): void {
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleScaleResize);
    if (this.autosaveTimer !== null) window.clearInterval(this.autosaveTimer);
    this.unsubs.forEach((fn) => fn());
    this.unsubs = [];
    this.waterFrameTimer?.remove();
    this.waterRippleTimer?.remove();
    this.ambientFrameTimer?.remove();
    this.animalTimer?.remove();
    this.wanderTimer?.remove();
    this.stormTimer?.remove();
    this.closeMinimap();
    this.ui?.destroy();
  }

  // ------------------------------------------------------------------ main

  private createLighting(): void {
    this.ambientOverlay = this.add.graphics().setScrollFactor(0).setDepth(9000);
    // One soft blue wash only — nothing else darkens the world on top of it.
    this.lightOverlay = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x16294a, 0)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(9002);
    this.vignetteOverlay = this.add
      .image(0, 0, 'vignette')
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(9004)
      .setDisplaySize(this.scale.width, this.scale.height)
      .setAlpha(0.4);
    this.createStars();
    // A pale moonlight pool keeps the farmer readable after dark.
    this.playerLamp = this.add
      .image(0, 0, 'moon_lamp')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9003)
      .setAlpha(0);
  }

  private createStars(): void {
    this.stars.forEach((star) => star.destroy());
    this.stars = [];
    for (let i = 0; i < 34; i++) {
      const star = this.add
        .image((i * 137 + 53) % Math.max(1, this.scale.width), ((i * 97 + 31) % Math.max(1, Math.round(this.scale.height * 0.45))) + 4, 'star')
        .setScrollFactor(0)
        .setDepth(9001)
        .setAlpha(0)
        .setScale(1 + (i % 3) * 0.4);
      this.tweens.add({
        targets: star,
        alpha: { from: 0.12, to: 0.5 + (i % 4) * 0.1 },
        duration: 1500 + (i % 7) * 320,
        yoyo: true,
        repeat: -1,
        delay: (i * 211) % 2400
      });
      this.stars.push(star);
    }
  }

  private updateLighting(delta: number): void {
    this.lastLightUpdate += delta;
    if (this.lastLightUpdate < 400) return;
    this.lastLightUpdate = 0;
    const minute = this.state.data.minute;
    let night = 0;
    if (minute < 330) night = 1;
    else if (minute < 450) night = 1 - (minute - 330) / 120;
    else if (minute < 1020) night = 0;
    else if (minute < 1140) night = ((minute - 1020) / 120) * 0.75;
    else night = Math.min(1, 0.75 + (minute - 1140) / 120);

    const weather = this.state.data.weather;
    const weatherDark = weather === 'storm' ? 0.11 : weather === 'rain' ? 0.07 : weather === 'fog' ? 0.06 : weather === 'snow' ? 0.03 : weather === 'wind' ? 0.02 : weather === 'cloudy' ? 0.04 : 0;
    // Night is a moonlit blue, never a black curtain: 0.26 was too weak - a
    // 9:31 PM field still read as bright green daytime, so the farm never
    // looked like evening. 0.42 keeps every tile and fence legible while the
    // hue clearly shifts to moonlight.
    let overlayColor = 0x14233f;
    let overlayAlpha = Math.max(night * 0.42, weatherDark);
    if (minute >= 330 && minute < 470) {
      // Golden dawn wash as the sun comes up.
      overlayColor = 0xffb57a;
      overlayAlpha = Math.max(overlayAlpha, (1 - Math.abs(minute - 400) / 70) * 0.1);
    } else if (minute >= 470 && minute < 990) {
      // Faint warm grade at midday, kept subtle so it never washes the farm out.
      overlayColor = 0xffe9b0;
      overlayAlpha = Math.max(weatherDark, 0.015);
    }
    if (minute >= 990 && minute < 1150) {
      overlayColor = 0xff9a5c;
      overlayAlpha = Math.max(overlayAlpha, (1 - Math.abs(minute - 1070) / 80) * 0.14);
    }
    if (this.lightOverlay) this.lightOverlay.setFillStyle(overlayColor, overlayAlpha);
    // Light touch at the edges; the corners only sink slightly after dark.
    this.vignetteOverlay?.setAlpha(0.34 + night * 0.1);

    if (this.ambientOverlay) {
      // Moonlit sky above, cool shadow below — both faint enough to keep colour alive.
      const top = minute < 450 ? 0x4d7fb8 : minute < 1020 ? 0x9fd8e8 : minute < 1150 ? 0x5a67a0 : 0x35528c;
      const bottom = minute < 450 ? 0xffd0a0 : minute < 1020 ? 0xe8f5d8 : minute < 1150 ? 0xffab74 : 0x0f1c36;
      const topAlpha = minute < 450 ? 0.1 : minute < 1020 ? 0.015 : minute < 1150 ? 0.09 : 0.18;
      const bottomAlpha = minute < 450 ? 0.08 : minute < 1020 ? 0.01 : minute < 1150 ? 0.1 : 0.14;
      this.ambientOverlay.clear();
      this.ambientOverlay.fillGradientStyle(
        top,
        top,
        bottom,
        bottom,
        topAlpha + weatherDark * 0.3,
        topAlpha + weatherDark * 0.3,
        bottomAlpha + weatherDark * 0.3,
        bottomAlpha + weatherDark * 0.3
      );
      this.ambientOverlay.fillRect(0, 0, this.scale.width, this.scale.height);
    }

    // Lamp and window light, plus a soft halo around the farmer.
    const glowAlpha = Math.min(1, Math.max(0, night * 0.9 + weatherDark * 0.15));
    const time = this.time.now;
    for (const source of this.lightSources) {
      const flicker = 0.88 + Math.sin(time * 0.0017 + source.phase) * 0.08 + Math.sin(time * 0.0041 + source.phase * 2) * 0.04;
      source.image.setAlpha(glowAlpha * source.strength * flicker);
    }
    if (this.playerLamp) {
      const pulse = 0.94 + Math.sin(time * 0.0013) * 0.06;
      this.playerLamp.setAlpha(night * 1.0 * pulse);
      this.playerLamp.setVisible(night > 0.05);
      this.playerLamp.setPosition(this.player.x, this.player.y - 16);
      this.playerLamp.setScale(0.72 + night * 0.22);
    }
    for (const star of this.stars) star.setVisible(night > 0.35);

    // The soundtrack follows the season, the clock and the sky.
    audio.setMood(moodFor(String(this.state.data.season), minute, weather));
    audio.setAmbience(
      weather === 'rain' || weather === 'storm' ? 'rain' : weather === 'wind' ? 'wind' : night > 0.5 ? 'night' : 'none'
    );
  }

  private createWeather(): void {
    this.rainZone = new Phaser.Geom.Rectangle(0, -12, this.scale.width, 4);
    this.rainEmitter = this.add
      .particles(0, 0, 'rain', {
        emitZone: { type: 'random', source: randomRectSource(this.rainZone!) },
        lifespan: 1400,
        speedY: { min: 520, max: 720 },
        speedX: { min: -95, max: -45 },
        quantity: 3,
        frequency: 18,
        scale: { min: 0.8, max: 1.5 },
        alpha: { start: 0.85, end: 0.35 },
        blendMode: Phaser.BlendModes.NORMAL
      })
      .setScrollFactor(0)
      .setDepth(900);
    this.rainEmitter.stop();

    this.splashZone = new Phaser.Geom.Rectangle(
      0,
      this.scale.height * 0.35,
      this.scale.width,
      Math.max(20, this.scale.height * 0.65 - 20)
    );
    this.splashEmitter = this.add
      .particles(0, 0, 'rain_splash', {
        emitZone: { type: 'random', source: randomRectSource(this.splashZone!) },
        lifespan: 460,
        speedX: { min: -8, max: 8 },
        speedY: { min: -14, max: -2 },
        quantity: 1,
        frequency: 95,
        scale: { min: 0.8, max: 1.7 },
        alpha: { start: 0.8, end: 0 },
        blendMode: Phaser.BlendModes.ADD
      })
      .setScrollFactor(0)
      .setDepth(899);
    this.splashEmitter.stop();

    this.snowZone = new Phaser.Geom.Rectangle(0, -10, this.scale.width, this.scale.height * 0.55);
    this.snowEmitter = this.add
      .particles(0, 0, 'snowflake', {
        emitZone: { type: 'random', source: randomRectSource(this.snowZone!) },
        lifespan: 6200,
        speedY: { min: 26, max: 54 },
        speedX: { min: -18, max: 18 },
        quantity: 2,
        frequency: 70,
        scale: { min: 0.9, max: 2 },
        alpha: { start: 0.9, end: 0.25 },
        rotate: { min: 0, max: 360 },
        blendMode: Phaser.BlendModes.NORMAL
      })
      .setScrollFactor(0)
      .setDepth(898);
    this.snowEmitter.stop();

    this.leafZone = new Phaser.Geom.Rectangle(0, -12, this.scale.width, this.scale.height * 0.55);
    this.leafEmitter = this.add
      .particles(0, 0, 'leaf', {
        emitZone: { type: 'random', source: randomRectSource(this.leafZone!) },
        lifespan: 7400,
        speedY: { min: 24, max: 54 },
        speedX: { min: -42, max: -8 },
        quantity: 1,
        frequency: 220,
        scale: { min: 0.9, max: 1.6 },
        alpha: { start: 0.9, end: 0.1 },
        rotate: { start: 0, end: 360 },
        blendMode: Phaser.BlendModes.NORMAL
      })
      .setScrollFactor(0)
      .setDepth(897);
    this.leafEmitter.stop();

    this.pollenZone = new Phaser.Geom.Rectangle(-16, 0, this.scale.width * 0.55, this.scale.height);
    this.pollenEmitter = this.add
      .particles(0, 0, 'pollen', {
        emitZone: { type: 'random', source: randomRectSource(this.pollenZone) },
        lifespan: 9000,
        speedX: { min: 10, max: 26 },
        speedY: { min: -12, max: 8 },
        quantity: 1,
        frequency: 320,
        scale: { min: 0.7, max: 1.5 },
        alpha: { start: 0, end: 0.55 },
        blendMode: Phaser.BlendModes.ADD
      })
      .setScrollFactor(0)
      .setDepth(896);

    this.createWeatherPuddles();
    this.createFogAndWind();
    this.applyWeather();
  }

  private createMinimap(): void {
    this.input.keyboard!.on('keydown-P', () => this.toggleMinimap());
  }

  private toggleMinimap(): void {
    if (this.miniOpen) this.closeMinimap();
    else this.openMinimap();
  }

  private openMinimap(): void {
    if (this.miniOpen || this.state.paused || this.sleeping) return;
    this.miniOpen = true;

    const modal = document.createElement('div');
    modal.className = 'farm-map-modal';

    const card = document.createElement('div');
    card.className = 'farm-map-card';

    const head = document.createElement('div');
    head.className = 'farm-map-head';
    const title = document.createElement('h2');
    title.className = 'farm-map-title';
    title.textContent = 'Farm map';
    const hint = document.createElement('p');
    hint.className = 'farm-map-hint';
    hint.textContent = 'Click anywhere on the map to walk there. Press P or Esc to close.';
    head.append(title, hint);

    const cell = 12;
    const canvas = document.createElement('canvas');
    canvas.className = 'farm-map-canvas';
    canvas.width = WORLD_W * cell;
    canvas.height = WORLD_H * cell;
    this.drawMinimapCanvas(canvas, cell);

    card.append(head, canvas);
    modal.appendChild(card);

    modal.addEventListener('pointerdown', (event) => {
      if (event.target === modal) {
        this.closeMinimap();
        return;
      }
      if (event.target !== canvas) return;
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const tx = clamp(Math.floor(((event.clientX - rect.left) / rect.width) * WORLD_W), 0, WORLD_W - 1);
      const ty = clamp(Math.floor(((event.clientY - rect.top) / rect.height) * WORLD_H), 0, WORLD_H - 1);
      this.closeMinimap();
      this.startWalkTo(tx, ty);
    });

    document.body.appendChild(modal);
    this.miniModal = modal;
    this.ui?.noteMapOpened();
    this.miniEsc = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      this.closeMinimap();
    };
    window.addEventListener('keydown', this.miniEsc, true);
  }

  private closeMinimap(): void {
    this.miniOpen = false;
    if (this.miniEsc) {
      window.removeEventListener('keydown', this.miniEsc, true);
      this.miniEsc = undefined;
    }
    this.miniModal?.remove();
    this.miniModal = null;
  }

  private drawMinimapCanvas(canvas: HTMLCanvasElement, cell: number): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const colorOf = (value: number): string => `#${value.toString(16).padStart(6, '0')}`;

    for (let y = 0; y < WORLD_H; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        let color = 0x4e7a3a;
        if (isWaterTile(x, y)) color = 0x3f7fa8;
        else if (isPathTile(x, y)) color = 0xb09a6a;
        else if (isFenceTile(x, y)) color = 0x8a6a3a;
        else if (isMineNodeTile(x, y)) color = 0x6a6a72;
        else if (isObstacleTile(x, y)) color = 0x2f5228;
        else {
          const plot = plotIndexAt(x, y);
          if (plot >= 0) color = plot < this.state.data.unlockedPlots ? 0x8a6a3a : 0x5a4a34;
        }
        ctx.fillStyle = colorOf(color);
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }

    for (const b of this.state.data.buildings) {
      const def = BUILDINGS[b.id];
      if (!def) continue;
      ctx.fillStyle = colorOf(b.id === 'farmhouse' ? 0xe8c46a : 0xc8b088);
      ctx.fillRect(b.x * cell, b.y * cell, def.w * cell, def.h * cell);
      ctx.strokeStyle = 'rgba(30, 20, 10, 0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(b.x * cell, b.y * cell, def.w * cell, def.h * cell);
    }

    const px = (this.player.x / TILE + 0.5) * cell;
    const py = (this.player.y / TILE + 0.5) * cell;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(3, cell * 0.45), 0, Math.PI * 2);
    ctx.fillStyle = '#ff5a4a';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff4d8';
    ctx.stroke();
  }

  // ------------------------------------------------------- walk where you click

  /** Same rules as the feet: water, trees, rocks, fences and buildings all block a walk. */
  private walkable(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return false;
    if (isWaterTile(x, y) || isFenceTile(x, y) || isObstacleTile(x, y)) return false;
    return !this.blockedBuildings.has(tileKey(x, y));
  }

  /** Best walkable tile near a clicked spot, so a click on a field or a tree still walks. */
  private nearestWalkable(x: number, y: number): { x: number; y: number } | null {
    if (this.walkable(x, y)) return { x, y };
    for (let r = 1; r <= 6; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (this.walkable(x + dx, y + dy)) return { x: x + dx, y: y + dy };
        }
      }
    }
    return null;
  }

  /** A* over the farm, eight ways, with the search capped so a long walk stays fast. */
  private findWalkPath(start: { x: number; y: number }, goal: { x: number; y: number }): Array<{ x: number; y: number }> {
    if (start.x === goal.x && start.y === goal.y) return [];
    const key = (x: number, y: number): number => y * WORLD_W + x;
    const open = new Map<number, number>([[key(start.x, start.y), 0]]);
    const cameFrom = new Map<number, number>();
    const costSoFar = new Map<number, number>([[key(start.x, start.y), 0]]);
    const startKey = key(start.x, start.y);
    const goalKey = key(goal.x, goal.y);
    let guard = 0;

    while (open.size > 0 && guard++ < 30000) {
      let bestK = -1;
      let bestF = Infinity;
      for (const [k, f] of open) {
        if (f < bestF) {
          bestF = f;
          bestK = k;
        }
      }
      if (bestK < 0) break;
      open.delete(bestK);
      if (bestK === goalKey) break;

      const bx = bestK % WORLD_W;
      const by = Math.floor(bestK / WORLD_W);
      const base = costSoFar.get(bestK) ?? 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = bx + dx;
          const ny = by + dy;
          if (!this.walkable(nx, ny)) continue;
          // Never cut a corner between two blocked tiles.
          if (dx && dy && (!this.walkable(bx + dx, by) || !this.walkable(bx, by + dy))) continue;
          const step = dx && dy ? 1.4142 : 1;
          const next = base + step;
          const nk = key(nx, ny);
          if (next >= (costSoFar.get(nk) ?? Infinity)) continue;
          costSoFar.set(nk, next);
          cameFrom.set(nk, bestK);
          const h = Math.max(Math.abs(nx - goal.x), Math.abs(ny - goal.y)) +
            0.4142 * Math.min(Math.abs(nx - goal.x), Math.abs(ny - goal.y));
          open.set(nk, next + h);
        }
      }
    }

    if (!cameFrom.has(goalKey)) return [];
    const path: Array<{ x: number; y: number }> = [];
    let k = goalKey;
    while (k !== startKey) {
      path.push({ x: k % WORLD_W, y: Math.floor(k / WORLD_W) });
      const prev = cameFrom.get(k);
      if (prev === undefined) return [];
      k = prev;
    }
    path.reverse();
    return path;
  }

  private startWalkTo(tx: number, ty: number): void {
    const goal = this.nearestWalkable(tx, ty);
    if (!goal) {
      this.ui.notify('There is no way to walk there.', 'error');
      return;
    }
    const start = worldToTile(this.player.x, this.player.y);
    const origin = this.walkable(start.x, start.y) ? start : (this.nearestWalkable(start.x, start.y) ?? start);
    const path = this.findWalkPath(origin, goal);
    if (path.length === 0) {
      if (goal.x === origin.x && goal.y === origin.y) {
        this.ui.notify('You are already standing there.', 'info');
      } else {
        this.ui.notify('There is no way to walk there.', 'error');
      }
      return;
    }
    this.walkPath = path;
    this.walkTile = path[0];
    audio.play('click');
    this.drawWalkTrail();
  }

  private stopWalk(): void {
    this.walkPath = [];
    this.walkTile = null;
    this.walkGfx?.clear();
  }

  /** One step of the click-to-walk follow. Returns true while it is steering the player. */
  private updateWalk(dt: number): boolean {
    if (!this.walkTile) return false;
    const tx = this.walkTile.x * TILE + TILE / 2;
    const ty = this.walkTile.y * TILE + TILE / 2;
    const dx = tx - this.player.x;
    const dy = ty - this.player.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 4) {
      this.walkPath.shift();
      this.walkTile = this.walkPath[0] ?? null;
      if (!this.walkTile) {
        this.walkGfx?.clear();
        this.ui.notify('You have arrived.', 'info');
        return false;
      }
      this.drawWalkTrail();
      return true;
    }

    const boots = this.state.data.upgrades.boots ?? 0;
    let speed =
      150 *
      (1 +
        boots * 0.12 +
        this.state.toolBonus('speed') +
        this.state.buffSum('speed') +
        this.state.horseSpeedBonus());
    const feet = worldToTile(this.player.x, this.player.y);
    if (isPathTile(feet.x, feet.y)) speed *= 1.25;

    const ix = dx / dist;
    const iy = dy / dist;
    const step = Math.min(speed * dt, dist);
    const before = { x: this.player.x, y: this.player.y };
    const nx = this.player.x + ix * step;
    const ny = this.player.y + iy * step;
    if (!this.isFootBlocked(nx, this.player.y)) this.player.x = nx;
    if (!this.isFootBlocked(this.player.x, ny)) this.player.y = ny;
    this.player.x = clamp(this.player.x, TILE, (WORLD_W - 1) * TILE);
    this.player.y = clamp(this.player.y, TILE * 1.5, (WORLD_H - 1) * TILE);

    if (Math.abs(ix) > Math.abs(iy)) this.facing = ix > 0 ? 'right' : 'left';
    else this.facing = iy > 0 ? 'down' : 'up';
    this.player.anims.play(`walk_${this.facing}`, true);
    if (this.ui) this.ui.noteMovement(Math.hypot(this.player.x - before.x, this.player.y - before.y));

    // Something solid stopped us: wait a moment, then give up on the walk.
    const moved = Math.hypot(this.player.x - before.x, this.player.y - before.y);
    if (moved < 0.4) {
      this.stopWalk();
      this.ui.notify('Something is in the way.', 'error');
      return false;
    }
    return true;
  }

  /** The dotted trail on the farm ground, so the route is visible while walking. */
  private drawWalkTrail(): void {
    if (!this.walkGfx) {
      this.walkGfx = this.add.graphics().setDepth(6);
    }
    const g = this.walkGfx;
    g.clear();
    if (!this.walkTile) return;
    g.fillStyle(0xffe9a8, 0.75);
    for (const step of this.walkPath) {
      g.fillCircle(step.x * TILE + TILE / 2, step.y * TILE + TILE / 2, 3.5);
    }
  }

  warpHome(): void {
    if (this.state.paused || this.sleeping) return;
    // Stand on the path just below the farmhouse door, never inside the walls.
    const doorX = FARMHOUSE.x + Math.floor(FARMHOUSE.w / 2);
    const doorY = FARMHOUSE.y + FARMHOUSE.h + 1;
    this.warpToTile(doorX, doorY);
  }

  private warpToTile(tx: number, ty: number): void {
    this.stopWalk();
    this.player.setPosition(tx * TILE + TILE / 2, ty * TILE + TILE / 2);
    this.playerShadow.setPosition(this.player.x, this.player.y);
    this.state.data.player = { x: this.player.x, y: this.player.y, facing: this.facing };
    this.cameras.main.centerOn(this.player.x, this.player.y);
    audio.play('click');
  }

  private createFogAndWind(): void {
    this.fogLayer?.destroy();
    this.windStreaks?.destroy();
    this.fogLayer = this.add.graphics().setScrollFactor(0).setDepth(895).setVisible(false);
    for (let i = 0; i < 9; i++) {
      const y = (i / 9) * this.scale.height + 20;
      this.fogLayer.fillStyle(0xdfe6e2, 0.1 + (i % 3) * 0.022);
      this.fogLayer.fillEllipse(this.scale.width / 2, y, this.scale.width * 1.5, 130 + (i % 4) * 34);
    }
    this.windStreaks = this.add.graphics().setScrollFactor(0).setDepth(896).setVisible(false);
    for (let i = 0; i < 26; i++) {
      const x = (i * 137) % this.scale.width;
      const y = ((i * 89) % Math.floor(this.scale.height * 0.8)) + 30;
      const len = 26 + (i % 5) * 16;
      this.windStreaks.lineStyle(1.5, 0xf4f8ff, 0.16 + (i % 3) * 0.05);
      this.windStreaks.beginPath();
      this.windStreaks.moveTo(x, y);
      this.windStreaks.lineTo(x + len, y - 4 - (i % 4));
      this.windStreaks.strokePath();
    }
  }

  private createWeatherPuddles(): void {
    this.tweens.killTweensOf(this.weatherPuddles);
    this.weatherPuddles.forEach((puddle) => puddle.destroy());
    this.weatherPuddles = [];
    for (let i = 0; i < 12; i++) {
      const x = TILE * 3 + ((i * 7919) % (WORLD_W * TILE - TILE * 6));
      const y = TILE * 3 + ((i * 6151 + 311) % (WORLD_H * TILE - TILE * 6));
      if (isWaterTile(Math.floor(x / TILE), Math.floor(y / TILE))) continue;
      const puddle = this.add
        .image(x, y, 'puddle')
        .setScale(1.4 + (i % 3) * 0.4)
        .setAlpha(0)
        .setDepth(5);
      this.weatherPuddles.push(puddle);
      this.tweens.add({
        targets: puddle,
        scaleX: puddle.scaleX * 1.08,
        duration: 1800 + (i % 4) * 300,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut'
      });
    }
  }

  private applyWeather(): void {
    if (!this.rainEmitter || !this.splashEmitter || !this.snowEmitter || !this.leafEmitter) return;
    const w = this.state.data.weather;
    const rainy = w === 'rain' || w === 'storm';
    if (rainy) {
      this.rainEmitter.start();
      this.splashEmitter.start();
    } else {
      this.rainEmitter.stop();
      this.splashEmitter.stop();
    }
    const season = this.state.data.season;
    const snowing = w === 'snow';
    if ((season === 'winter' && !rainy) || snowing) this.snowEmitter.start();
    else this.snowEmitter.stop();
    const leafing = w === 'wind' ? season !== 'winter' : season === 'fall' && !rainy;
    if (leafing) this.leafEmitter.start();
    else this.leafEmitter.stop();
    if (w === 'wind') {
      this.leafEmitter.frequency = 55;
      this.leafEmitter.setParticleSpeed(-120, 60);
    } else {
      this.leafEmitter.frequency = 220;
      this.leafEmitter.setParticleSpeed(-25, 42);
    }
    if (w === 'snow') this.snowEmitter.frequency = 26;
    else this.snowEmitter.frequency = 70;
    if (this.pollenEmitter) {
      const pollen = season !== 'winter' && !rainy;
      if (pollen) this.pollenEmitter.start();
      else this.pollenEmitter.stop();
      this.pollenEmitter.frequency = w === 'wind' ? 120 : 320;
    }
    for (const puddle of this.weatherPuddles) {
      puddle.setAlpha(rainy ? 0.82 : 0);
    }
    this.fogLayer.setVisible(w === 'fog');
    this.windStreaks.setVisible(w === 'wind');
  }

  private spawnWaterRipple(x: number, y: number): void {
    const ripple = this.add
      .image(x, y, 'ripple')
      .setScale(1.1)
      .setAlpha(0.7)
      .setDepth(6);
    this.tweens.add({
      targets: ripple,
      scale: 2.5,
      alpha: 0,
      duration: 1500,
      ease: 'Sine.out',
      onComplete: () => ripple.destroy()
    });
    // A second, smaller ring follows a beat later, like a real wavelet.
    const inner = this.add
      .image(x, y, 'ripple')
      .setScale(0.55)
      .setAlpha(0.55)
      .setDepth(6);
    this.tweens.add({
      targets: inner,
      scale: 1.5,
      alpha: 0,
      duration: 1100,
      delay: 280,
      ease: 'Sine.out',
      onComplete: () => inner.destroy()
    });
  }

  /**
   * How many fireflies should be out right now. They rise at dusk, hold through
   * the evening and thin away in the small hours, which is when real ones do it.
   */
  private fireflyAmount(minute: number, weather: string): number {
    if (weather === 'storm') return 0;
    let amount: number;
    if (minute >= 1020 && minute < 1110) {
      amount = (minute - 1020) / 90;
    } else if (minute >= 1110 && minute < 1350) {
      amount = 1;
    } else if (minute >= 1350) {
      amount = Math.max(0, 1 - (minute - 1350) / 240);
    } else {
      amount = minute < 240 ? 0.5 * (1 - minute / 240) : 0;
    }
    // Damp air keeps them low and few.
    return weather === 'rain' ? amount * 0.35 : amount;
  }

  /** A free patch of ground near the farmer for one firefly to loop around. */
  private pickFireflySpot(home: { x: number; y: number }): { x: number; y: number } | null {
    const spread = TILE * 7;
    for (let attempt = 0; attempt < 8; attempt++) {
      const x = clamp(home.x + Phaser.Math.Between(-spread, spread), TILE * 1.5, (WORLD_W - 2) * TILE);
      const y = clamp(home.y + Phaser.Math.Between(-spread, spread), TILE * 1.5, (WORLD_H - 2) * TILE);
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      if (isWaterTile(tx, ty) || isObstacleTile(tx, ty) || isFenceTile(tx, ty)) continue;
      return { x, y };
    }
    return null;
  }

  /**
   * Drives every firefly: slow looping flight near the farmer, each one blinking
   * on its own rhythm so the swarm never pulses in time.
   */
  private updateFireflies(time: number): void {
    const amount = this.fireflyAmount(this.state.data.minute, String(this.state.data.weather));
    if (amount <= 0.01) {
      for (const fly of this.fireflies) {
        if (fly.core.visible) {
          fly.core.setVisible(false);
          fly.glow.setVisible(false);
        }
      }
      return;
    }

    // Keep the swarm in sight without measuring the distance every frame.
    if (time - this.lastFireflyAnchor > 2500) {
      this.lastFireflyAnchor = time;
      for (const fly of this.fireflies) {
        if (Phaser.Math.Distance.Between(fly.baseX, fly.baseY, this.player.x, this.player.y) > TILE * 12) {
          const spot = this.pickFireflySpot(this.player);
          if (spot) {
            fly.baseX = spot.x;
            fly.baseY = spot.y;
          }
        }
      }
    }

    const seconds = time * 0.001;
    for (const fly of this.fireflies) {
      const wobble = seconds * fly.speed + fly.phase;
      const x = fly.baseX + Math.cos(wobble) * fly.radius;
      const y = fly.baseY + Math.sin(wobble * 1.37) * fly.radius * 0.55 - 6;
      const blink = 0.5 + 0.5 * Math.sin(seconds * (0.8 + fly.speed) + fly.phase * 2);
      fly.core.setPosition(x, y).setAlpha(amount * (0.22 + blink * 0.78)).setVisible(true);
      fly.glow.setPosition(x, y).setAlpha(amount * (0.12 + blink * 0.46)).setVisible(true);
    }
  }

  /**
   * Sends each butterfly wandering to a fresh patch of grass, so the meadow has
   * traffic instead of butterflies hovering on one spot. Each one retargets as
   * soon as it lands, giving a slow, restless drift.
   */
  private startButterflyDrift(): void {
    for (const butterfly of this.butterflies) {
      const glide = (): void => {
        if (!butterfly.image.active) return;
        if (this.state.paused) {
          this.time.delayedCall(400, glide);
          return;
        }
        const image = butterfly.image;
        let targetX = image.x;
        let targetY = image.y;
        for (let attempt = 0; attempt < 6; attempt++) {
          const tryX = clamp(image.x + Phaser.Math.Between(-110, 110), TILE * 2, (WORLD_W - 2) * TILE);
          const tryY = clamp(image.y + Phaser.Math.Between(-70, 70), TILE * 2, (WORLD_H - 2) * TILE);
          if (!isWaterTile(Math.floor(tryX / TILE), Math.floor(tryY / TILE))) {
            targetX = tryX;
            targetY = tryY;
            break;
          }
        }
        image.setFlipX(targetX < image.x);
        const distance = Phaser.Math.Distance.Between(image.x, image.y, targetX, targetY);
        this.tweens.add({
          targets: image,
          x: targetX,
          y: targetY,
          duration: 1400 + distance * 14,
          ease: 'Sine.inOut',
          onUpdate: () => image.setDepth(image.y + 3),
          onComplete: () => {
            if (this.state.paused) {
              this.time.delayedCall(500, glide);
              return;
            }
            this.time.delayedCall(Phaser.Math.Between(200, 1400), glide);
          }
        });
      };
      this.time.delayedCall(Phaser.Math.Between(0, 1800), glide);
    }
  }

  private createAmbientWildlife(): void {
    this.tweens.killTweensOf(this.butterflies.map((butterfly) => butterfly.image));
    this.tweens.killTweensOf(this.birds);
    this.fireflies.forEach((fly) => {
      fly.core.destroy();
      fly.glow.destroy();
    });
    this.butterflies.forEach((butterfly) => butterfly.image.destroy());
    this.birds.forEach((bird) => bird.destroy());
    this.fireflies = [];
    this.butterflies = [];
    this.birds = [];
    const season = this.state.data.season;

    // Fireflies gather near the farmer, so dusk always has something to watch.
    const home = { x: this.player.x, y: this.player.y };
    for (let i = 0; i < 18; i++) {
      const spot = this.pickFireflySpot(home);
      if (!spot) continue;
      const glow = this.add
        .image(spot.x, spot.y, 'firefly_halo')
        .setScale(0.5 + (i % 4) * 0.1)
        .setAlpha(0)
        .setDepth(943)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setVisible(false);
      const core = this.add
        .image(spot.x, spot.y, 'firefly')
        .setScale(1.2 + (i % 3) * 0.3)
        .setAlpha(0)
        .setDepth(944)
        .setVisible(false);
      this.fireflies.push({
        core,
        glow,
        baseX: spot.x,
        baseY: spot.y,
        phase: (i * 1.71) % (Math.PI * 2),
        speed: 0.55 + (i % 5) * 0.13,
        radius: 9 + (i % 4) * 7
      });
    }

    if (season !== 'winter') {
      for (let i = 0; i < 9; i++) {
        const x = TILE * 3 + ((i * 3301 + 211) % (WORLD_W * TILE - TILE * 6));
        const y = TILE * 4 + ((i * 4127 + 89) % (WORLD_H * TILE - TILE * 8));
        if (isWaterTile(Math.floor(x / TILE), Math.floor(y / TILE))) continue;
        const variant = i % 2;
        const image = this.add.image(x, y, `butterfly_${variant}_0`).setScale(1.4).setDepth(y + 3);
        this.tweens.add({
          targets: image,
          y: y - 5,
          duration: 700 + (i % 4) * 120,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.inOut'
        });
        this.butterflies.push({ image, variant });
      }
      this.startButterflyDrift();
    }

    if (season !== 'winter') {
      const width = this.scale.width;
      for (let i = 0; i < 3; i++) {
        const direction = i % 2 === 0 ? 1 : -1;
        const startX = direction > 0 ? -40 : width + 40;
        const endX = direction > 0 ? width + 40 : -40;
        const bird = this.add
          .image(startX, 64 + i * 44, 'bird_0')
          .setScrollFactor(0)
          .setScale(1.5)
          .setAlpha(0.68)
          .setFlipX(direction < 0)
          .setDepth(930);
        this.tweens.add({
          targets: bird,
          x: endX,
          duration: 16000 + i * 3500,
          repeat: -1,
          ease: 'Linear',
          delay: i * 3100
        });
        this.tweens.add({
          targets: bird,
          angle: { from: -5, to: 5 },
          duration: 1100 + i * 160,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.inOut'
        });
        this.birds.push(bird);
      }
    }
  }

  /**
   * Fades each locked plot's price tag in only when the farmer is close.
   * Runs every frame but only touches labels whose target alpha changed, so
   * it costs a distance check per plot and nothing else.
   *
   * The distance is measured to the nearest edge of the plot, not its centre:
   * standing at a gate should show the price straight away, even on a field
   * several tiles wide.
   */
  private updatePlotLabels(): void {
    if (this.plotLabels.length === 0 || !this.player) return;
    const feet = worldToTile(this.player.x, this.player.y);
    for (const label of this.plotLabels) {
      const plot = PLOTS.find((p) => p.id === label.getData('plotId'));
      if (!plot) continue;
      const dx = Math.max(plot.x - feet.x, 0, feet.x - (plot.x + plot.w - 1));
      const dy = Math.max(plot.y - feet.y, 0, feet.y - (plot.y + plot.h - 1));
      const near = Math.max(dx, dy) <= 3;
      const target = near ? 0.96 : 0;
      // The board, its words and the hint all fade together.
      const sign = this.plotSigns.find((s) => s.getData('plotId') === label.getData('plotId'));
      if (sign && Math.abs(sign.alpha - target) >= 0.01) {
        this.tweens.add({ targets: sign, alpha: target, duration: 160, ease: 'Sine.out' });
      }
      const prompt = label.getData('prompt') as Phaser.GameObjects.Text | undefined;
      if (prompt) {
        if (Math.abs(prompt.alpha - target) >= 0.01) {
          this.tweens.add({ targets: prompt, alpha: target, duration: 160, ease: 'Sine.out' });
        }
        // Clicking is the pointer, E is the keyboard: the hint names whichever
        // one can actually be used right now.
        const wanted = this.state.data.coins >= (PLOTS[label.getData('plotId')]?.cost ?? Infinity)
          ? 'Click to buy · or press E'
          : 'Need more coins';
        if (prompt.text !== wanted) prompt.setText(wanted);
        prompt.setColor(
          this.state.data.coins >= (PLOTS[label.getData('plotId')]?.cost ?? Infinity) ? '#2f6b2f' : '#8a3b2a'
        );
      }
      if (Math.abs(label.alpha - target) < 0.01) continue;
      this.tweens.add({
        targets: label,
        alpha: target,
        duration: 160,
        ease: 'Sine.out'
      });
    }
  }

  /**
   * Pushes the farmer's tile to the corner map. Throttled to tile changes so
   * the canvas is not repainted while walking across a single tile, and the
   * dot never jitters between pixels.
   */
  private lastMiniTile = { x: -1, y: -1 };

  private refreshMiniMap(force = false): void {
    if (!this.ui || !this.player) return;
    const feet = worldToTile(this.player.x, this.player.y);
    if (!force && feet.x === this.lastMiniTile.x && feet.y === this.lastMiniTile.y) return;
    this.lastMiniTile = feet;
    this.ui.refreshMiniMap(feet.x, feet.y);
  }

  update(_time: number, delta: number): void {
    if (!this.player) return;
    const dt = Math.min(delta, 80) / 1000;
    this.updatePlotLabels();
    this.refreshMiniMap();

    if (!this.state.paused && !this.sleeping) {
      const boots = this.state.data.upgrades.boots ?? 0;
      let speed =
      150 *
      (1 +
        boots * 0.12 +
        this.state.toolBonus('speed') +
        this.state.buffSum('speed') +
        this.state.horseSpeedBonus());
      const feetTile = worldToTile(this.player.x, this.player.y);
      if (isPathTile(feetTile.x, feetTile.y)) speed *= 1.25;

      let ix = 0;
      let iy = 0;
      if (!this.miniOpen) {
        if (this.cursors.left.isDown || this.wasd.A.isDown) ix -= 1;
        if (this.cursors.right.isDown || this.wasd.D.isDown) ix += 1;
        if (this.cursors.up.isDown || this.wasd.W.isDown) iy -= 1;
        if (this.cursors.down.isDown || this.wasd.S.isDown) iy += 1;
        const joy = this.ui?.getJoystick();
        if (joy && (Math.abs(joy.x) > 0.18 || Math.abs(joy.y) > 0.18)) {
          ix = joy.x;
          iy = joy.y;
        }
      }
      // Clicking the map starts a walk; any key or the joystick takes the wheel back.
      if (!this.miniOpen && (Math.abs(ix) > 0.05 || Math.abs(iy) > 0.05)) {
        if (this.walkTile) this.stopWalk();
      } else if (!this.miniOpen && this.walkTile) {
        this.updateWalk(dt);
        this.player.setFlipX(this.facing === 'left');
        this.player.setDepth(this.player.y);
        this.playerShadow.setPosition(this.player.x, this.player.y);
        this.playerShadow.setDepth(this.player.y - 1);
        this.state.data.player = { x: this.player.x, y: this.player.y, facing: this.facing };
        const walked = this.state.tickClock(delta);
        if (walked) this.sleep();
        this.updateLighting(delta);
        this.updateAnimalBubbles(_time);
        this.updateHoverFromPointer();
        return;
      }
      const len = Math.hypot(ix, iy);
      if (len > 1) {
        ix /= len;
        iy /= len;
      }
      const moving = Math.abs(ix) > 0.05 || Math.abs(iy) > 0.05;
      if (moving) {
        const nx = this.player.x + ix * speed * dt;
        if (!this.isFootBlocked(nx, this.player.y)) {
          this.player.x = nx;
        }
        const ny = this.player.y + iy * speed * dt;
        if (!this.isFootBlocked(this.player.x, ny)) {
          this.player.y = ny;
        }
        this.player.x = clamp(this.player.x, TILE, (WORLD_W - 1) * TILE);
        this.player.y = clamp(this.player.y, TILE * 1.5, (WORLD_H - 1) * TILE);
        if (Math.abs(ix) > Math.abs(iy)) this.facing = ix > 0 ? 'right' : 'left';
        else this.facing = iy > 0 ? 'down' : 'up';
        this.player.anims.play(`walk_${this.facing}`, true);
        if (this.ui) this.ui.noteMovement(Math.abs(ix * speed * dt) + Math.abs(iy * speed * dt));
      } else {
        this.player.anims.stop();
        this.player.setTexture(`player_${this.facing}_0`);
      }
      this.player.setFlipX(this.facing === 'left');
      this.player.setDepth(this.player.y);
      this.playerShadow.setPosition(this.player.x, this.player.y);
      this.playerShadow.setDepth(this.player.y - 1);
      this.state.data.player = { x: this.player.x, y: this.player.y, facing: this.facing };

      const ended = this.state.tickClock(delta);
      if (ended) this.sleep();
    } else {
      this.player.anims.stop();
    }

    if (_time - this.lastNpcCheck > 1000) {
      this.lastNpcCheck = _time;
      this.updateNpcVisibility();
    }
    this.updateNpcWander(delta);
    if (!this.state.paused && !this.sleeping && this.state.data.minute >= 22 * 60 && this.nightWarnedDay !== this.state.data.day) {
      this.nightWarnedDay = this.state.data.day;
      this.ui.notify('It is getting late. Remember to sleep soon.', 'info');
    }
    this.updateLighting(delta);
    this.updateFireflies(_time);
    this.updateAnimalBubbles(_time);
    this.updateHoverFromPointer();
  }

  private updateAnimalBubbles(time: number): void {
    // Animals stroll slowly, so their furniture only needs nudging a few times a second.
    if (time - this.lastBubbleSync < 90) return;
    this.lastBubbleSync = time;
    this.animalViews.forEach((view, uid) => {
      const animal = this.state.getAnimal(uid);
      if (!animal) return;
      view.bubble.setPosition(animal.x, animal.y - 44);
      view.shadow.setPosition(animal.x, animal.y - 1);
      view.shadow.setDepth(animal.y - 1);
    });
  }

  private updateHoverFromPointer(): void {
    if (this.state.paused || this.buildMode) return;
    const pointer = this.input.activePointer;
    if (!pointer || !pointer.manager || !pointer.active) return;
    const wp = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.updateHover(wp.x, wp.y);
  }

  // Debug helper used by tests / dev console
  debugSummary(): string {
    return `${SEASON_INFO[this.state.data.season].name} ${this.state.data.day} · ${WEATHER_INFO[this.state.data.weather].name} · ${formatTime(this.state.data.minute)} · plots ${plotIndexAt(Math.floor(this.player.x / TILE), Math.floor(this.player.y / TILE))}`;
  }
}
