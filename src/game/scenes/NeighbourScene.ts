import Phaser from 'phaser';
import { SEASON_INFO, TILE } from '../../data/definitions';
import type { NeighbourCell } from '../../systems/neighbours';
import {
  neighbourGarden,
  neighbourGrowing
} from '../../systems/neighbours';
import type { NeighbourFarmDef, NeighbourGardenState, Season } from '../../types';
import { audio } from '../../systems/audio';
import { clamp } from '../../systems/util';

/*
 * A neighbour's farm, walked through in person.
 *
 * The visit is a real place, not a message: you walk in from the valley road,
 * the farmer stands by the house, and the crops, garden beds, hens and pond are
 * all things you can put a hand to. Everything you may do once a day is
 * remembered by index in the save, so the farm you come back to is the farm you
 * left.
 */

const MAP_W = 18;
const MAP_H = 13;

/**
 * The full-size farm you actually walk on. The mini-map in the panel is a
 * smaller sketch; this is the same valley drawn at walking scale.
 */
function buildFarmMap(): NeighbourCell[][] {
  const cells: NeighbourCell[][] = [];
  for (let y = 0; y < MAP_H; y++) {
    const row: NeighbourCell[] = [];
    for (let x = 0; x < MAP_W; x++) row.push('grass');
    cells.push(row);
  }

  // The road runs straight up the middle from the gate.
  for (let y = 0; y < MAP_H; y++) cells[y][8] = 'path';
  // A spur that leads across to the beds.
  for (let x = 3; x <= 8; x++) cells[10][x] = 'path';

  // Houses at the top, either side of the road.
  for (let y = 0; y <= 2; y++) {
    for (let x = 2; x <= 4; x++) cells[y][x] = 'building';
    for (let x = 12; x <= 14; x++) cells[y][x] = 'building';
  }

  // The pond in the bottom right corner.
  for (let y = 10; y < MAP_H; y++) {
    for (let x = 14; x < MAP_W; x++) cells[y][x] = 'water';
  }

  return cells;
}

/** How close the farmer must stand to use something, in pixels. */
const REACH = TILE * 2.4;

type InteractionKind = 'talk' | 'water' | 'pick' | 'pet' | 'fish' | 'gate';

interface Interaction {
  kind: InteractionKind;
  x: number;
  y: number;
  /** The neighbour's garden index this belongs to, when it has one. */
  index: number;
  /** Planted bed, ripe bed or a bare bed. */
  bed?: 'growing' | 'ripe' | 'bare';
  label: string;
  sprite?: Phaser.GameObjects.Image;
  ring?: Phaser.GameObjects.Arc;
}

export interface NeighbourSceneData {
  def: NeighbourFarmDef;
  season: Season;
  garden: NeighbourGardenState;
  /** Called whenever something is used, so the save can be written. */
  onUsed: (index: number, action: 'water' | 'pick' | 'pet' | 'fish') => string;
  onTalk: () => string;
  onLeave: () => void;
}

interface Controls {
  cursors: Phaser.Types.Input.Keyboard.CursorKeys;
  keys: Record<string, Phaser.Input.Keyboard.Key>;
}

export class NeighbourScene extends Phaser.Scene {
  private payload!: NeighbourSceneData;
  private def!: NeighbourFarmDef;
  private cells: NeighbourCell[][] = [];
  private controls!: Controls;
  private farmer!: Phaser.GameObjects.Sprite;
  private farmerTalked = false;
  private interactions: Interaction[] = [];
  private nearLabelText?: Phaser.GameObjects.Text;
  private current?: Interaction;
  private walkTarget: { x: number; y: number } | null = null;
  private facing: 'down' | 'up' | 'left' | 'right' = 'down';
  private animTime = 0;
  private moving = false;
  private grassTiles: string[] = [];
  private waterTimer?: Phaser.Time.TimerEvent;
  private leaving = false;
  private toastEl?: HTMLElement;

  constructor() {
    super({ key: 'NeighbourScene' });
  }

  init(data: NeighbourSceneData): void {
    this.payload = data;
    this.def = data.def;
    this.cells = buildFarmMap();
    this.farmerTalked = false;
    this.interactions = [];
    this.walkTarget = null;
    this.leaving = false;
  }

  create(): void {
    this.grassTiles = [
      `grass_${this.payload.season}_0`,
      `grass_${this.payload.season}_1`,
      `grass_${this.payload.season}_2`
    ];

    this.buildGround();
    this.buildScenery();
    this.buildFarmer();
    this.buildInteractions();
    this.buildPlayer();
    this.setupCamera();
    this.setupInput();
    this.buildHud();

    this.waterTimer = this.time.addEvent({
      delay: 620,
      loop: true,
      callback: () => this.animateWater()
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.cameras.main.fadeIn(320, 12, 20, 14);
    document.body.classList.add('visiting-neighbour');
  }

  // ------------------------------------------------------------------ ground

  private isWalkable(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return false;
    const cell = this.cells[y]?.[x];
    return cell !== 'water' && cell !== 'building';
  }

  private buildGround(): void {
    const season = this.payload.season;
    const edge = SEASON_INFO[season].grass2;

    this.add
      .tileSprite(0, 0, MAP_W * TILE, MAP_H * TILE, `field_${season}`)
      .setOrigin(0)
      .setTileScale(2)
      .setDepth(-2);

    const border = this.add.graphics().setDepth(-1);
    border.fillStyle(0x2f4a22, 0.5);
    border.fillRect(-TILE, -TILE, MAP_W * TILE + TILE * 2, TILE);
    border.fillRect(-TILE, MAP_H * TILE, MAP_W * TILE + TILE * 2, TILE);
    border.fillRect(-TILE, 0, TILE, MAP_H * TILE);
    border.fillRect(MAP_W * TILE, 0, TILE, MAP_H * TILE);

    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const cell = this.cells[y][x];
        const px = x * TILE;
        const py = y * TILE;
        const roll = (x * 31 + y * 57) % 97;

        if (cell === 'water') {
          const water = this.add
            .image(px, py, 'water0')
            .setOrigin(0)
            .setScale(2)
            .setDepth(1)
            .setName('pond water');
          water.setData('frame', 0);
          this.drawBank(water, x, y, edge);
          if (roll % 11 === 0) {
            this.add
              .image(px + TILE - 3, py + TILE - 2, 'reed')
              .setOrigin(1, 1)
              .setScale(1.8)
              .setDepth(py + TILE + 2);
          }
          if (roll % 17 === 0) {
            this.add
              .image(px + TILE / 2, py + TILE / 2, 'lilypad')
              .setScale(1.8)
              .setAlpha(0.95)
              .setDepth(4);
          }
          const glint = this.add
            .image(px + TILE / 2, py + TILE / 2, 'sparkle')
            .setTint(0xe8fbff)
            .setScale(1.1)
            .setAlpha(0.3)
            .setDepth(4);
          this.tweens.add({
            targets: glint,
            alpha: { from: 0.1, to: 0.6 },
            duration: 1500 + (roll % 6) * 220,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.inOut'
          });
          continue;
        }

        if (cell === 'path') {
          this.add.image(px, py, 'path').setOrigin(0).setScale(2).setDepth(1);
          continue;
        }

        if (cell === 'building') continue;

        const grassKey = this.grassTiles[(x * 7 + y * 13) % 3];
        this.add.image(px, py, grassKey).setOrigin(0).setScale(2).setDepth(0).setAlpha(0.35);

        if (roll % 29 === 0) {
          this.add
            .image(px + 8, py + 9, `flower_${roll % 4}`)
            .setScale(1.7)
            .setDepth(3)
            .setAlpha(0.9);
        } else if (roll % 19 === 0) {
          this.add
            .image(px + 10, py + 12, 'tuft')
            .setScale(1.6)
            .setDepth(3)
            .setAlpha(0.75);
        }
      }
    }

    // A white picket fence around the whole farm, with a gap for the gate.
    for (let x = 0; x < MAP_W; x++) {
      if (x !== 8) {
        this.add.image(x * TILE, -2, 'fence').setOrigin(0, 1).setScale(2).setDepth(-2);
        this.add
          .image(x * TILE, MAP_H * TILE - 2, 'fence')
          .setOrigin(0, 1)
          .setScale(2)
          .setDepth(MAP_H * TILE + 40);
      }
    }
    for (let y = 0; y < MAP_H; y++) {
      this.add.image(-2, y * TILE, 'fence').setOrigin(0, 0).setScale(2).setDepth(y * TILE + 40);
      this.add
        .image(MAP_W * TILE - 2, y * TILE, 'fence')
        .setOrigin(0, 0)
        .setScale(2)
        .setDepth(y * TILE + 40);
    }
    this.add
      .image(8 * TILE, -2, 'fence_gate_post')
      .setOrigin(0, 0)
      .setScale(2)
      .setDepth(40);
  }

  /** Soft dark edge where the pond meets the grass, so the water sits in the ground. */
  private drawBank(water: Phaser.GameObjects.Image, x: number, y: number, edge: number): void {
    const above = this.cells[y - 1]?.[x];
    const below = this.cells[y + 1]?.[x];
    const left = this.cells[y]?.[x - 1];
    const right = this.cells[y]?.[x + 1];
    const g = this.add.graphics().setDepth(2);
    const px = x * TILE;
    const py = y * TILE;
    const wet = Phaser.Display.Color.IntegerToColor(edge).darken(18).color;
    g.fillStyle(wet, 0.55);
    const lip = 3;
    if (above !== 'water') g.fillRect(px, py, TILE, lip);
    if (below !== 'water') g.fillRect(px, py + TILE - lip, TILE, lip);
    if (left !== 'water') g.fillRect(px, py, lip, TILE);
    if (right !== 'water') g.fillRect(px + TILE - lip, py, lip, TILE);
    water.setData('bank', g);
  }

  // ----------------------------------------------------------------- scenery

  private buildScenery(): void {
    // Farmhouse and barn, drawn from the game's own building art.
    this.placeBuilding(2, 1, 'b_farmhouse');
    this.placeBuilding(14, 1, 'b_barn');

    // Trees around the edges, away from the paths.
    const spots: Array<[number, number]> = [
      [1, 4],
      [1, 9],
      [16, 5],
      [16, 9],
      [4, 11],
      [12, 11],
      [7, 1],
      [10, 1]
    ];
    for (const [x, y] of spots) {
      if (this.cells[y]?.[x] !== 'grass') continue;
      const shadow = this.add
        .image(x * TILE + TILE / 2, y * TILE + TILE - 2, 'shadow_soft')
        .setScale(0.8)
        .setAlpha(0.55)
        .setDepth(1);
      shadow.setName('tree shadow');
      const tree = this.add
        .image(x * TILE + TILE / 2, y * TILE + TILE, `tree_${this.payload.season}`)
        .setOrigin(0.5, 1)
        .setScale(2.1)
        .setDepth(y * TILE + TILE);
      tree.setName('tree');
      this.tweens.add({
        targets: tree,
        angle: { from: -0.8, to: 0.8 },
        duration: 3200 + ((x * 37 + y * 19) % 900),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut'
      });
    }

    // Hedges and small bushes for depth.
    for (let x = 3; x < 15; x += 4) {
      this.add.image(x * TILE, 11 * TILE, 'bush').setOrigin(0, 1).setScale(1.9).setDepth(11 * TILE + TILE);
    }
  }

  private placeBuilding(tx: number, ty: number, key: string): void {
    const tex = this.textures.exists(key) ? key : 'b_unknown';
    const source = this.textures.get(tex).getSourceImage();
    const wide = source.width * 2;
    const tall = source.height * 2;
    this.add
      .image(tx * TILE + wide / 2, ty * TILE + tall - 4, 'shadow_soft')
      .setScale(wide / 64, 0.9)
      .setAlpha(0.5)
      .setDepth(ty * TILE + 1);
    this.add
      .image(tx * TILE, ty * TILE + tall, tex)
      .setOrigin(0, 1)
      .setScale(2)
      .setDepth(ty * TILE + tall);
  }

  // ------------------------------------------------------------------ farmer

  private spriteFor(wanted: string, fallback = 'player_down_0'): string {
    if (this.textures.exists(wanted)) return wanted;
    return this.textures.exists(fallback) ? fallback : 'tuft';
  }

  private buildFarmer(): void {
    const x = 8 * TILE;
    const y = 3 * TILE;
    this.farmer = this.add.sprite(x, y, this.spriteFor(`npc_${this.npcTextureId()}`)).setOrigin(0.5, 1).setScale(2);
    this.farmer.setDepth(y);

    const nameTag = this.add
      .text(x, y - this.farmer.height * 2 - 10, this.def.farmer, {
        fontFamily: 'Fredoka, Verdana, sans-serif',
        fontSize: '15px',
        color: '#3c2a18',
        backgroundColor: '#fdf5e6',
        padding: { x: 8, y: 3 }
      })
      .setOrigin(0.5, 1)
      .setDepth(9000);
    nameTag.setAlpha(0.96);

    this.tweens.add({
      targets: this.farmer,
      y: y - 2,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    const talk: Interaction = {
      kind: 'talk',
      x,
      y,
      index: -1,
      label: `Talk to ${this.def.farmer}`,
      sprite: this.farmer
    };
    this.interactions.push(talk);
    this.addRing(x, y, 0xffd76e);
  }

  /** The farmer wears the villager look that best matches their name. */
  private npcTextureId(): string {
    const prefer: Record<string, string[]> = {
      'n_hazel': ['mira', 'tessa', 'rowan'],
      'n_bram': ['rowan', 'mira', 'tessa'],
      'n_opal': ['tessa', 'mira', 'rowan']
    };
    for (const id of prefer[this.def.id] ?? []) {
      if (this.textures.exists(`npc_${id}`)) return id;
    }
    for (const id of ['mira', 'rowan', 'tessa']) {
      if (this.textures.exists(`npc_${id}`)) return id;
    }
    return 'npc_fallback';
  }

  // ------------------------------------------------------------- interaction

  private buildInteractions(): void {
    const garden = this.payload.garden;
    const growing = neighbourGrowing(this.def);

    // Garden beds sit in two neat rows below the path spur.
    for (const bed of garden.beds) {
      const tx = bed.x;
      const ty = bed.y;
      if (!this.isWalkable(tx, ty)) continue;
      const px = tx * TILE + TILE / 2;
      const py = ty * TILE + TILE / 2;

      const soil = this.add.image(px, py, 'soil').setScale(2).setDepth(2);
      soil.setName('garden bed');

      const state: Interaction['bed'] = bed.ripe ? 'ripe' : bed.planted && !bed.picked ? 'growing' : 'bare';
      if (bed.planted) {
        const crop = this.add
          .image(px, py, `crop_${bed.cropId}_${bed.ripe ? 3 : 1}`)
          .setScale(2)
          .setDepth(3);
        crop.setName('garden crop');
        if (bed.ripe) {
          this.tweens.add({
            targets: crop,
            y: py - 2,
            duration: 1100,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.inOut'
          });
        }
        if (bed.watered) {
          this.add
            .image(px, py, 'water_drop')
            .setScale(1.4)
            .setAlpha(0.7)
            .setDepth(4);
        }
      }

      const label =
        bed.ripe
          ? `Pick ${this.cropName(bed.cropId)}`
          : bed.planted
            ? bed.picked
              ? 'Already picked today'
              : bed.watered
                ? `${this.cropName(bed.cropId)} is watered`
                : `Water ${this.cropName(bed.cropId)}`
            : 'Empty bed';

      const ring = state !== 'bare' ? this.addRing(px, py, 0x9fe07a) : undefined;
      this.interactions.push({
        kind: 'water',
        x: px,
        y: py,
        index: bed.index,
        bed: state,
        label,
        sprite: soil,
        ring
      });
    }

    // Friendly animals wander a pen on the right.
    const animals: Array<{ kind: 'hen' | 'sheep'; x: number; y: number }> = [
      { kind: 'hen', x: 14, y: 6 },
      { kind: 'hen', x: 15, y: 7 },
      { kind: 'sheep', x: 13, y: 8 }
    ];
    for (const animal of animals) {
      const key =
        animal.kind === 'hen'
          ? this.spriteFor('animal_chicken_0', 'animal_chicken')
          : this.spriteFor('animal_sheep_0', 'animal_cow_0');
      if (!this.textures.exists(key)) continue;
      const px = animal.x * TILE + TILE / 2;
      const py = animal.y * TILE + TILE - 4;
      const sprite = this.add.sprite(px, py, key).setOrigin(0.5, 1).setScale(2.1);
      sprite.setDepth(py);
      sprite.setName('neighbour animal');
      this.tweens.add({
        targets: sprite,
        x: { from: px - 14, to: px + 14 },
        duration: 2600 + (animal.x % 5) * 420,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut'
      });
      this.interactions.push({
        kind: 'pet',
        x: px,
        y: py,
        index: -1,
        label: `Pet the ${animal.kind}`,
        sprite,
        ring: this.addRing(px, py, 0xffc9a8)
      });
    }

    // The pond: stand at the bank and cast.
    const pond = this.findPondEdge();
    if (pond) {
      const px = pond.x * TILE + TILE / 2;
      const py = pond.y * TILE + TILE / 2;
      const marker = this.add.image(px, py + 4, 'ripple').setScale(2.2).setAlpha(0.5).setDepth(5);
      this.tweens.add({
        targets: marker,
        scaleX: 3,
        scaleY: 3,
        alpha: 0,
        duration: 2200,
        repeat: -1,
        ease: 'Sine.out'
      });
      this.interactions.push({
        kind: 'fish',
        x: px,
        y: py,
        index: -1,
        label: `Fish the pond (${garden.fishLeft} left)`,
        sprite: marker,
        ring: this.addRing(px, py, 0x8fd8f0)
      });
    }
  }

  private findPondEdge(): { x: number; y: number } | null {
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (this.cells[y][x] !== 'water') continue;
        if (this.isWalkable(x, y - 1)) return { x, y: y - 1 };
        if (this.isWalkable(x - 1, y)) return { x: x - 1, y };
      }
    }
    return null;
  }

  private addRing(x: number, y: number, color: number): Phaser.GameObjects.Arc {
    const ring = this.add.circle(x, y + 2, TILE * 0.5, color, 0.18).setDepth(2);
    ring.setStrokeStyle(2, color, 0.55);
    this.tweens.add({
      targets: ring,
      scale: { from: 0.9, to: 1.06 },
      alpha: { from: 0.75, to: 0.35 },
      duration: 1700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });
    return ring;
  }

  private cropName(id: string): string {
    return id.charAt(0).toUpperCase() + id.slice(1).replace(/_/g, ' ');
  }

  // ------------------------------------------------------------------ player

  private buildPlayer(): void {
    const sprite = this.add
      .sprite(8 * TILE + TILE / 2, (MAP_H - 2) * TILE, 'player_down_0')
      .setOrigin(0.5, 1)
      .setScale(2);
    sprite.setDepth(sprite.y);
    this.playerSprite = sprite;
    this.cameras.main.startFollow(sprite, true, 0.12, 0.12);
  }

  private playerSprite!: Phaser.GameObjects.Sprite;

  private animateWater(): void {
    for (const obj of this.children.list) {
      if (!(obj instanceof Phaser.GameObjects.Image) || obj.name !== 'pond water') continue;
      const frame = (((obj.getData('frame') as number) ?? 0) + 1) % 3;
      obj.setData('frame', frame);
      obj.setTexture(`water${frame}`);
    }
  }

  // ------------------------------------------------------------------ camera

  private setupCamera(): void {
    this.cameras.main.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    this.cameras.main.setRoundPixels(true);
    this.cameras.main.fadeIn(300, 12, 20, 14);
    this.handleResize();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize);
  }

  private handleResize = (): void => {
    const width = this.scale.width;
    const height = this.scale.height;
    const zoom = Math.max(1, width / (MAP_W * TILE), height / (MAP_H * TILE)) * 1.15;
    this.cameras.main.setZoom(clamp(zoom, 1, 2.4));
  };

  // ------------------------------------------------------------------- input

  private setupInput(): void {
    const keyboard = this.input.keyboard!;
    this.controls = {
      cursors: keyboard.createCursorKeys(),
      keys: keyboard.addKeys('W,A,S,D,E,SPACE,ENTER') as Record<string, Phaser.Input.Keyboard.Key>
    };
    this.input.mouse?.disableContextMenu();

    keyboard.on('keydown-E', () => this.useNearest());
    keyboard.on('keydown-SPACE', () => this.useNearest());
    keyboard.on('keydown-ENTER', () => this.useNearest());

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.leaving) return;
      const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const tx = Math.floor(world.x / TILE);
      const ty = Math.floor(world.y / TILE);

      // Clicking something within reach uses it; anything else walks there.
      const target = this.interactions.find(
        (entry) => Phaser.Math.Distance.Between(entry.x, entry.y, world.x, world.y) < TILE * 0.9
      );
      if (target) {
        if (Phaser.Math.Distance.Between(target.x, target.y, this.playerSprite.x, this.playerSprite.y) <= REACH) {
          this.current = target;
          this.useNearest();
          return;
        }
        this.walkTarget = { x: target.x, y: target.y };
        return;
      }

      if (!this.isWalkable(tx, ty)) return;
      this.walkTarget = { x: tx * TILE + TILE / 2, y: ty * TILE + TILE - 4 };
    });
  }

  // ------------------------------------------------------------------ update

  update(_time: number, delta: number): void {
    if (this.leaving) return;
    this.movePlayer(delta);
    this.syncPrompt();
  }

  private movePlayer(delta: number): void {
    const speed = 210;
    const step = (speed * delta) / 1000;
    let dx = 0;
    let dy = 0;

    const { cursors, keys } = this.controls;
    if (cursors.left?.isDown || keys.A?.isDown) dx -= 1;
    if (cursors.right?.isDown || keys.D?.isDown) dx += 1;
    if (cursors.up?.isDown || keys.W?.isDown) dy -= 1;
    if (cursors.down?.isDown || keys.S?.isDown) dy += 1;

    if (dx !== 0 || dy !== 0) {
      this.walkTarget = null;
    } else if (this.walkTarget) {
      const toX = this.walkTarget.x - this.playerSprite.x;
      const toY = this.walkTarget.y - this.playerSprite.y;
      const dist = Math.hypot(toX, toY);
      if (dist < step + 2) {
        this.walkTarget = null;
      } else {
        dx = toX / dist;
        dy = toY / dist;
      }
    }

    this.moving = dx !== 0 || dy !== 0;
    if (!this.moving) {
      this.animatePlayer(false);
      return;
    }

    const length = Math.hypot(dx, dy) || 1;
    const vx = (dx / length) * step;
    const vy = (dy / length) * step;

    if (Math.abs(dx) > Math.abs(dy)) this.facing = dx > 0 ? 'right' : 'left';
    else this.facing = dy > 0 ? 'down' : 'up';

    // One axis at a time, so a corner never traps the player.
    if (vx !== 0 && !this.isBlocked(this.playerSprite.x + vx, this.playerSprite.y)) {
      this.playerSprite.x += vx;
    }
    if (vy !== 0 && !this.isBlocked(this.playerSprite.x, this.playerSprite.y + vy)) {
      this.playerSprite.y += vy;
    }

    this.playerSprite.setDepth(this.playerSprite.y);
    this.animatePlayer(true);
  }

  private animatePlayer(walking: boolean): void {
    this.animTime += walking ? 90 : 0;
    const frame = walking && Math.floor(this.animTime / 140) % 2 === 1 ? 1 : 0;
    const key = `player_${this.facing}_${frame}`;
    if (this.textures.exists(key)) this.playerSprite.setTexture(key);
  }

  /** The same foot box collision the farm uses, so walls feel the same. */
  private isBlocked(x: number, y: number): boolean {
    const points: Array<[number, number]> = [
      [x - 8, y - 2],
      [x + 8, y - 2],
      [x - 8, y - 12],
      [x + 8, y - 12]
    ];
    for (const [px, py] of points) {
      if (!this.isWalkable(Math.floor(px / TILE), Math.floor(py / TILE))) return true;
    }
    return false;
  }

  // -------------------------------------------------------------- prompting

  private syncPrompt(): void {
    let best: Interaction | undefined;
    let bestDist = REACH;
    for (const entry of this.interactions) {
      const dist = Phaser.Math.Distance.Between(entry.x, entry.y, this.playerSprite.x, this.playerSprite.y);
      if (dist <= bestDist) {
        best = entry;
        bestDist = dist;
      }
    }

    if (best !== this.current) {
      this.current = best;
      if (!this.nearLabelText) {
        this.nearLabelText = this.add
          .text(0, 0, '', {
            fontFamily: 'Fredoka, Verdana, sans-serif',
            fontSize: '14px',
            color: '#3c2a18',
            backgroundColor: '#fffaf0',
            padding: { x: 8, y: 4 }
          })
          .setOrigin(0.5, 1)
          .setDepth(9600);
      }
      this.nearLabelText?.setText(best ? `${best.label}  ·  E` : '');
      this.nearLabelText?.setVisible(Boolean(best));
    }

    if (best && this.nearLabelText) {
      this.nearLabelText.setPosition(best.x, best.y - TILE * 1.1);
    }
  }

  private useNearest(): void {
    if (this.leaving) return;
    const target = this.current;
    if (!target) {
      this.notify('Walk closer to something first.', 'info');
      return;
    }
    if (
      Phaser.Math.Distance.Between(target.x, target.y, this.playerSprite.x, this.playerSprite.y) > REACH
    ) {
      this.notify('A little closer.', 'info');
      return;
    }

    // Face what is being used.
    const dx = target.x - this.playerSprite.x;
    const dy = target.y - this.playerSprite.y;
    this.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    this.animatePlayer(false);

    if (target.kind === 'talk') {
      const line = this.payload.onTalk();
      this.farmerTalked = true;
      this.notify(line, 'success');
      this.tweens.add({
        targets: this.farmer,
        y: this.farmer.y - 6,
        duration: 140,
        yoyo: true,
        ease: 'Quad.out'
      });
      audio.play('coin');
      return;
    }

    if (target.kind === 'pet') {
      const line = this.payload.onUsed(target.index, 'pet');
      this.notify(line, 'success');
      audio.play('click');
      this.sparkleAt(target.x, target.y);
      return;
    }

    if (target.kind === 'fish') {
      const line = this.payload.onUsed(target.index, 'fish');
      this.notify(line, 'reward');
      audio.play('coin');
      this.sparkleAt(target.x, target.y);
      this.time.delayedCall(60, () => this.buildInteractionsRefresh());
      return;
    }

    if (target.kind === 'water') {
      if (target.bed === 'bare') {
        this.notify('Nothing is planted in this bed today.', 'info');
        return;
      }
      if (target.bed === 'ripe') {
        const line = this.payload.onUsed(target.index, 'pick');
        this.notify(line, 'reward');
        audio.play('coin');
        this.sparkleAt(target.x, target.y);
      } else {
        const line = this.payload.onUsed(target.index, 'water');
        this.notify(line, 'success');
        audio.play('water');
        this.sparkleAt(target.x, target.y, 0x9fe07a);
      }
      this.buildInteractionsRefresh();
    }
  }

  /** Redraws the beds and pond after something was used, so the farm stays true. */
  private buildInteractionsRefresh(): void {
    const keep = { x: this.playerSprite.x, y: this.playerSprite.y };
    for (const entry of this.interactions) {
      if (entry.kind === 'talk') continue;
      entry.sprite?.destroy();
      entry.ring?.destroy();
    }
    this.interactions = this.interactions.filter((entry) => entry.kind === 'talk');
    this.current = undefined;
    for (const child of [...this.children.list]) {
      if (child.name === 'garden crop' || child.name === 'garden bed' || child.name === 'ripple marker') {
        child.destroy();
      }
    }
    this.buildInteractions();
    this.playerSprite.setPosition(keep.x, keep.y);
  }

  private sparkleAt(x: number, y: number, tint = 0xffedaa): void {
    for (let i = 0; i < 5; i++) {
      const spark = this.add
        .image(x + Phaser.Math.Between(-10, 10), y - Phaser.Math.Between(2, 14), 'sparkle')
        .setTint(tint)
        .setDepth(9500)
        .setScale(1.4);
      this.tweens.add({
        targets: spark,
        y: spark.y - Phaser.Math.Between(13, 24),
        alpha: 0,
        duration: 620,
        ease: 'Quad.out',
        onComplete: () => spark.destroy()
      });
    }
  }

  // -------------------------------------------------------------------- HUD

  private buildHud(): void {
    const hud = document.createElement('div');
    hud.className = 'neighbour-hud';
    hud.innerHTML = `
      <div class="neighbour-hud-top">
        <button class="neighbour-back" type="button">‹ Back to my farm</button>
        <div class="neighbour-hud-name">
          <strong>${this.def.farmName}</strong>
          <span>${this.def.farmer} · ${this.def.specialty}</span>
        </div>
      </div>
      <div class="neighbour-hud-hint">Click or tap to walk · <b>E</b> to use · <b>Esc</b> to leave</div>
    `;
    document.body.appendChild(hud);
    this.hudEl = hud;

    const back = hud.querySelector('.neighbour-back');
    back?.addEventListener('click', () => this.leave());
    this.input.keyboard!.on('keydown-ESC', () => this.leave());

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'neighbour-toast';
    document.body.appendChild(this.toastEl);
  }

  private hudEl?: HTMLElement;
  private toastTimer: number | null = null;

  private notify(message: string, kind: 'info' | 'success' | 'reward' | 'error' = 'info'): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.className = `neighbour-toast show ${kind}`;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      if (this.toastEl) this.toastEl.className = 'neighbour-toast';
    }, 3200);
  }

  leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    audio.play('click');
    this.cameras.main.fadeOut(220, 12, 20, 14);
    this.time.delayedCall(230, () => {
      this.payload.onLeave();
      this.scene.stop();
    });
  }

  private cleanup(): void {
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize);
    this.waterTimer?.remove();
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.hudEl?.remove();
    this.toastEl?.remove();
    document.body.classList.remove('visiting-neighbour');
  }
}
