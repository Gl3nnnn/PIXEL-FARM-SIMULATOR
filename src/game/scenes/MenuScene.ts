import Phaser from 'phaser';
import { SaveManager } from '../../systems/save';
import { createNewSave, GameState } from '../../systems/gameState';
import { APPEARANCE_DEFAULT } from '../../data/definitions';
import type { SaveData } from '../../types';
import { MainMenu } from '../../ui/menu';
import { FarmerDesigner } from '../../ui/farmerDesigner';
import { StoryIntro } from '../../ui/storyIntro';
import { applyAppearance } from '../textures';
import { paintTitleBackdrop, type TitleBackdrop } from '../menuBackdrop';

export class MenuScene extends Phaser.Scene {
  private menu: MainMenu | null = null;
  private backdrop: TitleBackdrop | null = null;

  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#7fc4e8');
    this.buildBackdrop();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize);
    this.menu = new MainMenu({
      onStart: (slot, mode) => this.handleStart(slot, mode)
    });
    void this.menu.mount().then(() => {
      // Tells the loading screen the title menu is clickable, so it fades at
      // exactly the right moment instead of guessing with a timer.
      window.dispatchEvent(new CustomEvent('pfs:menu-ready'));
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize);
      this.menu?.destroy();
      this.menu = null;
      this.backdrop?.destroy();
      this.backdrop = null;
    });
  }

  private handleResize = (): void => {
    this.tweens.killAll();
    this.backdrop?.destroy();
    this.backdrop = null;
    this.buildBackdrop();
  };

  private buildBackdrop(): void {
    this.backdrop = paintTitleBackdrop(this, this.scale.width, this.scale.height);
  }

  private async handleStart(slot: number, mode: 'new' | 'continue'): Promise<void> {
    if (mode === 'new') {
      const data = createNewSave();
      const story = new StoryIntro({
        onDone: () => this.openDesigner(slot, data)
      });
      story.mount();
      return;
    }
    const data = await SaveManager.load(slot);
    if (!data) throw new Error('That save could not be loaded.');
    applyAppearance(this, data.appearance ?? APPEARANCE_DEFAULT);
    const state = new GameState(data);
    this.launch(state, slot);
  }

  private openDesigner(slot: number, data: SaveData): void {
    const designer = new FarmerDesigner({
      scene: this,
      onDone: (look) => {
        if (!look) {
          this.menu?.cancelStart();
          return;
        }
        data.appearance = look;
        applyAppearance(this, look);
        void this.beginFarm(slot, data);
      }
    });
    designer.mount();
  }

  /** Save the brand-new farm with the chosen look, then start playing. */
  private async beginFarm(slot: number, data: SaveData): Promise<void> {
    try {
      await SaveManager.save(slot, data);
    } catch {
      /* storage unavailable - still playable in memory */
    }
    const state = new GameState(data);
    this.launch(state, slot);
  }

  private launch(state: GameState, slot: number): void {
    this.menu?.destroy();
    this.menu = null;
    this.scene.start('GameScene', { state, slot });
  }
}
