import {
  ACCESSORIES,
  APPEARANCE_DEFAULT,
  BOOT_COLORS,
  BUILDS,
  EYE_COLORS,
  EYE_STYLES,
  FACE_DETAILS,
  FACIAL_HAIR,
  HAIR_COLORS,
  HAIR_STYLES,
  HAT_COLORS,
  HAT_STYLES,
  OUTFIT_STYLES,
  PANTS_COLORS,
  PRONOUNS,
  SHIRT_COLORS,
  SHIRT_PATTERNS,
  SKIN_TONES
} from '../data/definitions';
import type { AppearanceSave } from '../types';
import { applyAppearance } from '../game/textures';
import { designerIconImg } from './designerIcons';
import { el } from './uiKit';

export interface FarmerDesignerOptions {
  scene: Phaser.Scene;
  /** Called with the finished look, or with null if the player backs out. */
  onDone: (look: AppearanceSave | null) => void;
}

type LookKey = keyof AppearanceSave;
type ColorKey = Exclude<LookKey, 'name'>;
type ChoiceKey =
  | 'eyeStyle'
  | 'face'
  | 'facialHair'
  | 'build'
  | 'pronouns'
  | 'hairStyle'
  | 'pattern'
  | 'outfit'
  | 'hatStyle'
  | 'accessory';
type PreviewDir = 'down' | 'up' | 'left' | 'right';
type Pose = 'idle' | 'walk';

/** The look properties "Surprise me" is allowed to change. */
const RANDOM_KEYS: ColorKey[] = [
  'skin',
  'hairStyle',
  'hair',
  'eye',
  'eyeStyle',
  'face',
  'facialHair',
  'build',
  'shirt',
  'pattern',
  'outfit',
  'pants',
  'boots',
  'hat',
  'hatStyle',
  'accessory'
];

/** How many entries each random key can land on. */
const RANDOM_SIZES: Record<ColorKey, number> = {
  skin: SKIN_TONES.length,
  hairStyle: HAIR_STYLES.length,
  hair: HAIR_COLORS.length,
  eye: EYE_COLORS.length,
  eyeStyle: EYE_STYLES.length,
  face: FACE_DETAILS.length,
  facialHair: FACIAL_HAIR.length,
  build: BUILDS.length,
  pronouns: PRONOUNS.length,
  shirt: SHIRT_COLORS.length,
  pattern: SHIRT_PATTERNS.length,
  outfit: OUTFIT_STYLES.length,
  pants: PANTS_COLORS.length,
  boots: BOOT_COLORS.length,
  hat: HAT_COLORS.length,
  hatStyle: HAT_STYLES.length,
  accessory: ACCESSORIES.length
};

/** Layer groups the lock toggles control. */
const LOCK_GROUPS: Array<{ id: string; label: string; keys: ColorKey[] }> = [
  { id: 'skin', label: 'Skin', keys: ['skin'] },
  { id: 'hair', label: 'Hair', keys: ['hairStyle', 'hair'] },
  { id: 'face', label: 'Face', keys: ['eye', 'eyeStyle', 'face', 'facialHair'] },
  { id: 'clothes', label: 'Clothes', keys: ['outfit', 'shirt', 'pattern', 'pants', 'boots'] },
  { id: 'headwear', label: 'Hat', keys: ['hatStyle', 'hat'] }
];

const PREVIEW_DIRS: Array<{ key: PreviewDir; label: string }> = [
  { key: 'down', label: 'Front' },
  { key: 'up', label: 'Back' },
  { key: 'left', label: 'Left' },
  { key: 'right', label: 'Right' }
];

interface Preset {
  label: string;
  look: Partial<AppearanceSave>;
}

const PRESETS: Preset[] = [
  { label: 'Classic', look: { ...APPEARANCE_DEFAULT } },
  {
    label: 'Sunny',
    look: {
      skin: 1,
      hairStyle: 6,
      hair: 4,
      eye: 1,
      eyeStyle: 1,
      face: 1,
      shirt: 3,
      pattern: 1,
      outfit: 3,
      pants: 1,
      hat: 0,
      hatStyle: 4,
      accessory: 6
    }
  },
  {
    label: 'Ranger',
    look: {
      skin: 3,
      hairStyle: 9,
      hair: 2,
      eye: 2,
      eyeStyle: 2,
      face: 0,
      facialHair: 1,
      build: 2,
      shirt: 2,
      pattern: 3,
      outfit: 2,
      pants: 2,
      boots: 1,
      hat: 2,
      hatStyle: 2,
      accessory: 8
    }
  },
  {
    label: 'Cozy',
    look: {
      skin: 0,
      hairStyle: 7,
      hair: 1,
      eye: 0,
      eyeStyle: 2,
      face: 2,
      shirt: 1,
      pattern: 2,
      outfit: 1,
      pants: 3,
      boots: 4,
      hat: 4,
      hatStyle: 3,
      accessory: 3
    }
  },
  {
    label: 'Wild',
    look: {
      skin: 4,
      hairStyle: 8,
      hair: 5,
      eye: 4,
      eyeStyle: 3,
      face: 0,
      facialHair: 4,
      build: 2,
      shirt: 4,
      pattern: 4,
      outfit: 0,
      pants: 4,
      boots: 2,
      hat: 5,
      hatStyle: 0,
      accessory: 5
    }
  },
  {
    label: 'Miner',
    look: {
      skin: 2,
      hairStyle: 0,
      hair: 5,
      eye: 0,
      eyeStyle: 2,
      face: 0,
      facialHair: 1,
      build: 2,
      shirt: 5,
      pattern: 0,
      outfit: 2,
      pants: 3,
      boots: 1,
      hat: 2,
      hatStyle: 2,
      accessory: 8
    }
  },
  {
    label: 'Artist',
    look: {
      skin: 5,
      hairStyle: 7,
      hair: 3,
      eye: 3,
      eyeStyle: 1,
      face: 1,
      build: 0,
      shirt: 4,
      pattern: 1,
      outfit: 1,
      pants: 5,
      boots: 2,
      hat: 3,
      hatStyle: 5,
      accessory: 7
    }
  }
];

/** Name pools for the dice button beside the name field. */
const NAME_POOLS: Record<string, string[]> = {
  Cozy: ['Wren', 'Mabel', 'Otto', 'Hazel', 'Bram', 'Juniper', 'Elio', 'Poppy'],
  Botanical: ['Fern', 'Clover', 'Basil', 'Sage', 'Ivy', 'Sorrel', 'Rowan', 'Linnea'],
  Classic: ['Ada', 'Arthur', 'Rosa', 'Hugo', 'Nell', 'Alfred', 'Clara', 'Edwin'],
  Whimsical: ['Pip', 'Moonshine', 'Bramble', 'Tilly', 'Fig', 'Wisp', 'Dandelion', 'Nim']
};

type StepId = 'look' | 'face' | 'hair' | 'headwear' | 'outfit' | 'extras';

interface DesignerStep {
  id: StepId;
  label: string;
  icon: string;
  title: string;
  hint: string;
}

const STEPS: DesignerStep[] = [
  {
    id: 'look',
    label: 'You',
    icon: 'you',
    title: 'Make this farmer yours',
    hint: 'Add a name and pronouns, choose a build, then pick a preset or skip ahead.'
  },
  {
    id: 'face',
    label: 'Face',
    icon: 'face',
    title: 'Face and expression',
    hint: 'Choose skin, eye colour and shape, a face detail and facial hair.'
  },
  {
    id: 'hair',
    label: 'Hair',
    icon: 'hair',
    title: 'Hair',
    hint: 'Pick a cut and a colour.'
  },
  {
    id: 'headwear',
    label: 'Headwear',
    icon: 'headwear',
    title: 'Headwear',
    hint: 'Try a hat, a cap, a headscarf or a turban.'
  },
  {
    id: 'outfit',
    label: 'Outfit',
    icon: 'outfit',
    title: 'Clothes',
    hint: 'Choose the outfit style, shirt colour and pattern, then pants and boots.'
  },
  {
    id: 'extras',
    label: 'Extras',
    icon: 'extras',
    title: 'Finishing touches',
    hint: 'Add one small accessory - glasses, jewellery, a hearing aid or an eyepatch.'
  }
];

const STORAGE_KEY = 'pfs_farmer_presets_v1';

/**
 * The farmer designer shown before a brand-new farm starts. It walks through
 * the look one step at a time so each screen stays readable, while the live
 * sprite preview stays in view the whole way through.
 */
export class FarmerDesigner {
  private look: AppearanceSave = { ...APPEARANCE_DEFAULT };
  private root: HTMLElement | null = null;
  private preview: HTMLImageElement | null = null;
  private previewDir: PreviewDir = 'down';
  private previewFrame = 0;
  private previewTimer: number | null = null;
  private pose: Pose = 'walk';
  private zoom = 2;
  private locked = new Set<string>();
  private stepNav: HTMLElement | null = null;
  private stepPanel: HTMLElement | null = null;
  private stepButtons: Array<{ node: HTMLButtonElement; check: HTMLElement }> = [];
  private stepIndex = 0;
  private prevButton: HTMLButtonElement | null = null;
  private nextButton: HTMLButtonElement | null = null;
  private walkButton: HTMLButtonElement | null = null;
  private idleButton: HTMLButtonElement | null = null;
  private zoomButton: HTMLButtonElement | null = null;
  private readonly scene: Phaser.Scene;
  private readonly onDone: (look: AppearanceSave | null) => void;

  constructor(options: FarmerDesignerOptions) {
    this.scene = options.scene;
    this.onDone = options.onDone;
  }

  mount(): void {
    applyAppearance(this.scene, this.look);

    const overlay = el('div', 'fd-overlay');
    const card = el('div', 'fd-card');

    card.appendChild(this.buildHeader());
    card.appendChild(this.buildStage());

    this.stepNav = el('div', 'fd-tabs');
    card.appendChild(this.stepNav);
    this.buildStepNav();

    this.stepPanel = el('div', 'fd-panel');
    card.appendChild(this.stepPanel);

    card.appendChild(this.buildFooter());

    overlay.appendChild(card);
    document.body.appendChild(overlay);
    this.root = overlay;

    this.renderStep();
    this.refresh();
    this.startPose();
  }

  // ---------------------------------------------------------------- chrome

  private buildHeader(): HTMLElement {
    const head = el('div', 'fd-head');

    const titles = el('div', 'fd-titles');
    titles.appendChild(el('h2', 'fd-title', 'Design your farmer'));
    titles.appendChild(el('p', 'fd-sub', 'A cosy pixel farmer, made by you.'));
    head.appendChild(titles);

    const tools = el('div', 'fd-head-tools');

    const dice = el('button', 'fd-icon-btn');
    dice.type = 'button';
    dice.title = 'Surprise me - randomise the unlocked layers';
    dice.setAttribute('aria-label', 'Surprise me');
    dice.appendChild(designerIconImg('dice', 3));
    dice.addEventListener('click', () => this.randomize());
    tools.appendChild(dice);

    const reset = el('button', 'fd-icon-btn');
    reset.type = 'button';
    reset.title = 'Reset to the default look';
    reset.setAttribute('aria-label', 'Reset look');
    reset.appendChild(designerIconImg('reset', 3));
    reset.addEventListener('click', () => this.applyPreset(PRESETS[0]));
    tools.appendChild(reset);

    const close = el('button', 'fd-icon-btn fd-close');
    close.type = 'button';
    close.title = 'Close and go back';
    close.setAttribute('aria-label', 'Close');
    close.appendChild(designerIconImg('close', 3));
    close.addEventListener('click', () => this.close(null));
    tools.appendChild(close);

    head.appendChild(tools);
    return head;
  }

  private buildStage(): HTMLElement {
    const stage = el('div', 'fd-stage');

    const spot = el('div', 'fd-spot');

    const podium = el('div', 'fd-podium');
    const shadow = el('span', 'fd-podium-shadow');
    spot.appendChild(podium);
    spot.appendChild(shadow);

    this.preview = el('img', 'fd-preview');
    this.preview.alt = 'Your farmer';
    this.preview.draggable = false;
    spot.appendChild(this.preview);

    const zoomBtn = el('button', 'fd-zoom');
    zoomBtn.type = 'button';
    zoomBtn.title = 'Change preview size';
    zoomBtn.setAttribute('aria-label', 'Change preview size');
    zoomBtn.appendChild(designerIconImg('zoom', 2));
    zoomBtn.appendChild(el('span', undefined, '1x'));
    zoomBtn.addEventListener('click', () => this.toggleZoom());
    spot.appendChild(zoomBtn);
    this.zoomButton = zoomBtn;

    stage.appendChild(spot);

    const dirs = el('div', 'fd-dirs');
    for (const { key, label } of PREVIEW_DIRS) {
      const btn = el('button', 'fd-dir');
      btn.type = 'button';
      btn.textContent = label;
      btn.dataset.dir = key;
      btn.addEventListener('click', () => this.setPreviewDir(key));
      dirs.appendChild(btn);
    }
    stage.appendChild(dirs);

    const poses = el('div', 'fd-poses');
    this.idleButton = el('button', 'fd-pose');
    this.idleButton.type = 'button';
    this.idleButton.appendChild(designerIconImg('idle', 2));
    this.idleButton.appendChild(el('span', undefined, 'Idle'));
    this.idleButton.addEventListener('click', () => this.setPose('idle'));
    poses.appendChild(this.idleButton);

    this.walkButton = el('button', 'fd-pose');
    this.walkButton.type = 'button';
    this.walkButton.appendChild(designerIconImg('walk', 2));
    this.walkButton.appendChild(el('span', undefined, 'Walk'));
    this.walkButton.addEventListener('click', () => this.setPose('walk'));
    poses.appendChild(this.walkButton);

    stage.appendChild(poses);
    this.syncStageChrome();
    return stage;
  }

  private buildFooter(): HTMLElement {
    const foot = el('div', 'fd-foot');

    const cancel = el('button', 'fd-btn fd-btn-wood');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => this.close(null));
    foot.appendChild(cancel);

    const skip = el('button', 'fd-btn fd-btn-quiet');
    skip.type = 'button';
    skip.textContent = 'Skip to farm';
    skip.title = 'Start farming with this look right now';
    skip.addEventListener('click', () => this.close({ ...this.look }));
    foot.appendChild(skip);

    const spacer = el('div', 'fd-foot-spacer');
    foot.appendChild(spacer);

    this.prevButton = el('button', 'fd-btn fd-btn-wood');
    this.prevButton.type = 'button';
    this.prevButton.textContent = 'Previous';
    this.prevButton.addEventListener('click', () => this.goToStep(this.stepIndex - 1));
    foot.appendChild(this.prevButton);

    this.nextButton = el('button', 'fd-btn fd-btn-green');
    this.nextButton.type = 'button';
    this.nextButton.textContent = 'Next';
    this.nextButton.addEventListener('click', () => this.advance());
    foot.appendChild(this.nextButton);

    return foot;
  }

  private buildStepNav(): void {
    if (!this.stepNav) return;
    this.stepNav.innerHTML = '';
    this.stepButtons = STEPS.map((step, index) => {
      const tab = el('button', 'fd-tab');
      tab.type = 'button';
      tab.setAttribute('aria-label', `Step ${index + 1}: ${step.title}`);
      tab.addEventListener('click', () => this.goToStep(index));

      tab.appendChild(designerIconImg(step.icon, 2));
      tab.appendChild(el('span', 'fd-tab-label', step.label));

      const check = el('span', 'fd-tab-check', '\u2713');
      tab.appendChild(check);

      this.stepNav!.appendChild(tab);
      return { node: tab, check };
    });
  }

  // ------------------------------------------------------------------ step

  private renderStep(): void {
    if (!this.stepPanel) return;
    const step = STEPS[this.stepIndex];
    this.stepPanel.innerHTML = '';

    const head = el('div', 'fd-step-head');
    head.appendChild(el('span', 'fd-step-count', `Step ${this.stepIndex + 1} of ${STEPS.length}`));
    head.appendChild(el('h3', 'fd-step-title', step.title));
    head.appendChild(el('p', 'fd-step-hint', step.hint));
    this.stepPanel.appendChild(head);

    const body = el('div', 'fd-body');
    if (step.id === 'look') {
      body.appendChild(this.buildIdentity());
      body.appendChild(this.choiceRow('Pronouns', 'pronouns', PRONOUNS));
      body.appendChild(this.choiceRow('Build', 'build', BUILDS));
      body.appendChild(this.buildPresets());
      body.appendChild(this.buildLocks());
      body.appendChild(this.buildSavedPresets());
    } else if (step.id === 'face') {
      body.appendChild(this.swatchRow('Skin', 'skin', SKIN_TONES));
      body.appendChild(this.swatchRow('Eye colour', 'eye', EYE_COLORS));
      body.appendChild(this.choiceRow('Eye shape', 'eyeStyle', EYE_STYLES));
      body.appendChild(this.choiceRow('Detail', 'face', FACE_DETAILS));
      body.appendChild(this.choiceRow('Facial hair', 'facialHair', FACIAL_HAIR));
    } else if (step.id === 'hair') {
      body.appendChild(this.choiceRow('Style', 'hairStyle', HAIR_STYLES));
      body.appendChild(this.swatchRow('Colour', 'hair', HAIR_COLORS));
    } else if (step.id === 'headwear') {
      body.appendChild(this.choiceRow('Hat', 'hatStyle', HAT_STYLES));
      body.appendChild(
        this.swatchRow('Hat colour', 'hat', HAT_COLORS, () => {
          if (this.look.hatStyle === 0) this.look.hatStyle = 1;
        })
      );
    } else if (step.id === 'outfit') {
      body.appendChild(this.choiceRow('Style', 'outfit', OUTFIT_STYLES));
      body.appendChild(this.swatchRow('Shirt', 'shirt', SHIRT_COLORS));
      body.appendChild(this.choiceRow('Pattern', 'pattern', SHIRT_PATTERNS));
      body.appendChild(this.swatchRow('Pants', 'pants', PANTS_COLORS));
      body.appendChild(this.swatchRow('Boots', 'boots', BOOT_COLORS));
    } else {
      body.appendChild(this.choiceRow('Accessory', 'accessory', ACCESSORIES));
    }

    this.stepPanel.appendChild(body);
    this.syncStepChrome();
    this.syncMarks();
    this.stepPanel.scrollTop = 0;
  }

  private buildIdentity(): HTMLElement {
    const row = el('div', 'fd-row');
    row.appendChild(el('span', 'fd-label', 'Name'));

    const wrap = el('div', 'fd-name-wrap');

    const input = el('input', 'fd-name');
    input.type = 'text';
    input.maxLength = 16;
    input.value = this.look.name;
    input.placeholder = 'Your name';
    input.setAttribute('aria-label', 'Your name');
    input.addEventListener('input', () => {
      this.look.name = input.value.slice(0, 16);
    });
    input.addEventListener('keydown', (event) => event.stopPropagation());
    wrap.appendChild(input);

    const dice = el('button', 'fd-dice');
    dice.type = 'button';
    dice.title = 'Random name from any pool';
    dice.setAttribute('aria-label', 'Random name');
    dice.appendChild(designerIconImg('dice', 2));
    dice.addEventListener('click', () => {
      const pools = Object.values(NAME_POOLS);
      const pool = pools[Math.floor(Math.random() * pools.length)];
      const next = pool[Math.floor(Math.random() * pool.length)];
      this.look.name = next;
      input.value = next;
    });
    wrap.appendChild(dice);

    row.appendChild(wrap);

    const pools = el('div', 'fd-chips fd-name-pools');
    pools.appendChild(el('span', 'fd-pool-hint', 'Name ideas:'));
    for (const pool of Object.keys(NAME_POOLS)) {
      const chip = el('button', 'fd-chip');
      chip.type = 'button';
      chip.textContent = pool;
      chip.title = `Fill with a ${pool.toLowerCase()} name`;
      chip.addEventListener('click', () => {
        const names = NAME_POOLS[pool];
        const next = names[Math.floor(Math.random() * names.length)];
        this.look.name = next;
        input.value = next;
      });
      pools.appendChild(chip);
    }

    const holder = el('div', 'fd-row fd-row-stack');
    holder.appendChild(el('span', 'fd-label', ''));
    holder.appendChild(pools);

    const wrapAll = el('div');
    wrapAll.appendChild(row);
    wrapAll.appendChild(holder);
    return wrapAll;
  }

  private buildPresets(): HTMLElement {
    const wrap = el('div', 'fd-presets');
    wrap.appendChild(el('span', 'fd-label', 'Presets'));
    const chips = el('div', 'fd-chips');
    for (const preset of PRESETS) {
      const chip = el('button', 'fd-chip fd-chip-preset');
      chip.type = 'button';
      chip.textContent = preset.label;
      chip.addEventListener('click', () => this.applyPreset(preset));
      chips.appendChild(chip);
    }
    wrap.appendChild(chips);
    return wrap;
  }

  private buildLocks(): HTMLElement {
    const wrap = el('div', 'fd-presets');
    wrap.appendChild(el('span', 'fd-label', 'Lock during surprise'));
    const chips = el('div', 'fd-chips');
    for (const group of LOCK_GROUPS) {
      const chip = el('button', 'fd-chip fd-chip-lock');
      chip.type = 'button';
      chip.dataset.lock = group.id;
      chip.textContent = group.label;
      chip.addEventListener('click', () => {
        if (this.locked.has(group.id)) this.locked.delete(group.id);
        else this.locked.add(group.id);
        this.syncLocks();
      });
      chips.appendChild(chip);
    }
    wrap.appendChild(chips);
    return wrap;
  }

  private buildSavedPresets(): HTMLElement {
    const wrap = el('div', 'fd-presets');
    wrap.appendChild(el('span', 'fd-label', 'Your presets'));

    const chips = el('div', 'fd-chips');
    const save = el('button', 'fd-chip fd-chip-save');
    save.type = 'button';
    save.appendChild(designerIconImg('save', 2));
    save.appendChild(el('span', undefined, 'Save this look'));
    save.addEventListener('click', () => this.savePreset());
    chips.appendChild(save);
    wrap.appendChild(chips);

    const list = el('div', 'fd-chips fd-saved-list');
    const saved = this.readPresets();
    if (saved.length === 0) {
      list.appendChild(el('span', 'fd-empty', 'Nothing saved yet.'));
    } else {
      for (const preset of saved) {
        const chip = el('button', 'fd-chip fd-chip-saved');
        chip.type = 'button';
        chip.textContent = preset.label;
        chip.title = 'Apply this look';
        chip.addEventListener('click', () => {
          const name = this.look.name;
          const pronouns = this.look.pronouns;
          this.look = { ...APPEARANCE_DEFAULT, ...preset.look, name, pronouns };
          this.refresh();
        });

        const remove = el('button', 'fd-saved-del', '\u00d7');
        remove.type = 'button';
        remove.title = `Delete ${preset.label}`;
        remove.setAttribute('aria-label', `Delete ${preset.label}`);
        remove.addEventListener('click', (event) => {
          event.stopPropagation();
          this.deletePreset(preset.id);
        });

        const holder = el('span', 'fd-saved-holder');
        holder.appendChild(chip);
        holder.appendChild(remove);
        list.appendChild(holder);
      }
    }

    wrap.appendChild(list);
    return wrap;
  }

  // ------------------------------------------------------------------ rows

  private swatchRow(
    label: string,
    key: ColorKey,
    colors: string[],
    onPick?: () => void
  ): HTMLElement {
    const row = el('div', 'fd-row');
    row.appendChild(el('span', 'fd-label', label));
    const swatches = el('div', 'fd-swatches');
    colors.forEach((color, index) => {
      const dot = el('button', 'fd-swatch');
      dot.type = 'button';
      dot.style.background = color;
      dot.dataset.key = key;
      dot.dataset.index = String(index);
      dot.title = `${label} ${index + 1}`;
      dot.setAttribute('aria-label', `${label} ${index + 1}`);
      dot.addEventListener('click', () => {
        this.look[key] = index;
        onPick?.();
        this.refresh();
      });
      swatches.appendChild(dot);
    });
    row.appendChild(swatches);
    return row;
  }

  private choiceRow(label: string, key: ChoiceKey, options: string[]): HTMLElement {
    const row = el('div', 'fd-row');
    row.appendChild(el('span', 'fd-label', label));
    const choices = el('div', 'fd-chips');
    options.forEach((name, index) => {
      const chip = el('button', 'fd-chip');
      chip.type = 'button';
      chip.textContent = name;
      chip.dataset.key = key;
      chip.dataset.index = String(index);
      chip.addEventListener('click', () => {
        this.look[key] = index;
        if (key === 'hatStyle' && index > 0 && this.look.hat < 0) this.look.hat = 0;
        this.refresh();
      });
      choices.appendChild(chip);
    });
    row.appendChild(choices);
    return row;
  }

  // --------------------------------------------------------------- actions

  private setPreviewDir(dir: PreviewDir): void {
    this.previewDir = dir;
    this.previewFrame = 0;
    this.syncStageChrome();
    this.refresh();
  }

  private setPose(pose: Pose): void {
    this.pose = pose;
    this.startPose();
    this.syncStageChrome();
  }

  private toggleZoom(): void {
    this.zoom = this.zoom === 2 ? 3 : 2;
    this.syncStageChrome();
    this.syncPreview();
  }

  private startPose(): void {
    if (this.previewTimer !== null) {
      window.clearInterval(this.previewTimer);
      this.previewTimer = null;
    }
    if (this.pose === 'walk') {
      this.previewTimer = window.setInterval(() => {
        this.previewFrame = (this.previewFrame + 1) % 3;
        this.syncPreview();
      }, 180);
    } else {
      this.previewFrame = 0;
      this.syncPreview();
    }
  }

  private applyPreset(preset: Preset): void {
    const name = this.look.name;
    const pronouns = this.look.pronouns;
    this.look = { ...APPEARANCE_DEFAULT, ...preset.look, name, pronouns };
    this.refresh();
  }

  private randomize(): void {
    const blocked = new Set<ColorKey>();
    for (const group of LOCK_GROUPS) {
      if (this.locked.has(group.id)) {
        for (const key of group.keys) blocked.add(key);
      }
    }

    for (const key of RANDOM_KEYS) {
      if (blocked.has(key)) continue;
      const size = RANDOM_SIZES[key];
      if (size > 0) this.look[key] = Math.floor(Math.random() * size);
    }

    this.refresh();
  }

  /** Redraw the sprite textures, then show the new frames in the preview. */
  private refresh(): void {
    applyAppearance(this.scene, this.look);
    this.syncPreview();
    this.syncMarks();
  }

  private syncPreview(): void {
    if (!this.preview) return;
    const textureKey = `player_${this.previewDir}_${this.previewFrame}`;
    try {
      this.preview.src = this.scene.textures.exists(textureKey)
        ? this.scene.textures.getBase64(textureKey)
        : '';
    } catch {
      this.preview.src = '';
    }

    const base = 16;
    this.preview.width = base * this.zoom;
    this.preview.height = 24 * this.zoom;
  }

  private syncMarks(): void {
    const marks = Array.from(
      this.root?.querySelectorAll<HTMLElement>('.fd-swatch, .fd-chip') ?? []
    );
    for (const mark of marks) {
      const key = mark.dataset.key as LookKey | undefined;
      const index = Number(mark.dataset.index ?? '-1');
      mark.classList.toggle('is-picked', key !== undefined && this.look[key] === index);
    }
  }

  private syncLocks(): void {
    const chips = Array.from(this.root?.querySelectorAll<HTMLElement>('.fd-chip-lock') ?? []);
    for (const chip of chips) {
      const id = chip.dataset.lock ?? '';
      chip.classList.toggle('is-picked', this.locked.has(id));
    }
  }

  private syncStageChrome(): void {
    this.root?.querySelectorAll<HTMLElement>('.fd-dir').forEach((view) => {
      view.classList.toggle('is-picked', view.dataset.dir === this.previewDir);
    });
    this.walkButton?.classList.toggle('is-picked', this.pose === 'walk');
    this.idleButton?.classList.toggle('is-picked', this.pose === 'idle');
    if (this.zoomButton) {
      const label = this.zoomButton.querySelector('span');
      if (label) label.textContent = `${this.zoom === 2 ? 1 : 2}x`;
    }
    this.syncLocks();
  }

  private syncStepChrome(): void {
    this.stepButtons.forEach(({ node, check }, index) => {
      node.classList.toggle('is-active', index === this.stepIndex);
      node.classList.toggle('is-done', index < this.stepIndex);
      check.style.visibility = index < this.stepIndex ? 'visible' : 'hidden';
    });
    if (this.prevButton) {
      this.prevButton.style.visibility = this.stepIndex === 0 ? 'hidden' : 'visible';
    }
    if (this.nextButton) {
      this.nextButton.textContent = this.stepIndex === STEPS.length - 1 ? 'Start farming' : 'Next';
    }
  }

  private goToStep(index: number): void {
    const next = Math.max(0, Math.min(STEPS.length - 1, index));
    if (next === this.stepIndex) return;
    this.stepIndex = next;
    this.renderStep();
  }

  private advance(): void {
    if (this.stepIndex === STEPS.length - 1) {
      this.close({ ...this.look });
      return;
    }
    this.goToStep(this.stepIndex + 1);
  }

  // --------------------------------------------------------------- presets

  private readPresets(): Array<{ id: string; label: string; look: AppearanceSave }> {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (entry): entry is { id: string; label: string; look: AppearanceSave } =>
          typeof entry === 'object' &&
          entry !== null &&
          typeof (entry as { id?: unknown }).id === 'string' &&
          typeof (entry as { label?: unknown }).label === 'string' &&
          typeof (entry as { look?: unknown }).look === 'object'
      );
    } catch {
      return [];
    }
  }

  private writePresets(list: Array<{ id: string; label: string; look: AppearanceSave }>): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Storage can be full or blocked; the designer still works without saving.
    }
  }

  private savePreset(): void {
    const list = this.readPresets();
    const label = this.look.name.trim() || `Look ${list.length + 1}`;
    list.push({ id: `${Date.now()}`, label: label.slice(0, 16), look: { ...this.look } });
    this.writePresets(list);
    this.renderStep();
  }

  private deletePreset(id: string): void {
    this.writePresets(this.readPresets().filter((entry) => entry.id !== id));
    this.renderStep();
  }

  // ------------------------------------------------------------------ exit

  private close(look: AppearanceSave | null): void {
    if (this.previewTimer !== null) {
      window.clearInterval(this.previewTimer);
      this.previewTimer = null;
    }
    this.root?.remove();
    this.root = null;
    this.preview = null;
    this.stepNav = null;
    this.stepPanel = null;
    this.stepButtons = [];
    this.prevButton = null;
    this.nextButton = null;
    this.walkButton = null;
    this.idleButton = null;
    this.zoomButton = null;
    this.onDone(look);
  }
}
