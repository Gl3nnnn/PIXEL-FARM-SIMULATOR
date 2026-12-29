import type { GameState } from '../systems/gameState';
import type { SaveData } from '../types';

export interface UIContext {
  state: GameState;
  /**
   * Seals the current farm and carries on with the fresh save the restart built.
   * The scene owns the swapping, so the panel only asks for it.
   */
  legacyRestart(data: SaveData): void;
  icon(itemId: string): string;
  texture(key: string): string;
  toast(message: string, kind?: 'info' | 'success' | 'error' | 'reward'): void;
  refresh(): void;
  closePanel(): void;
  requestSave(): void;
  sleep(): void;
  beginBuild(buildingId: string | null): void;
  beginManage(uid: string | null): void;
  toggleMap(): void;
  warpHome(): void;
  exitToMenu(): void;
  /** Walks the player onto a neighbour's farm. */
  visitNeighbour(id: string): void;
  openPanel(id: string): void;
  isBuildMode(): boolean;
  setPanelRefresh(fn: (() => void) | null): void;
}

export type PanelBuilder = (ctx: UIContext, root: HTMLElement) => void;
