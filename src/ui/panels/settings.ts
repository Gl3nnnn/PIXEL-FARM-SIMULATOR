import { audio } from '../../systems/audio';
import { SaveManager, exportSaveText, saveSettings } from '../../systems/save';
import { applyUpdate, canInstall, isUpdateWaiting, onUpdateWaiting, promptInstall } from '../../systems/pwa';
import { SEASON_INFO } from '../../data/definitions';
import type { UIContext } from '../context';
import { button, confirmDialog, el, pill, section } from '../uiKit';

interface BackupRow {
  index: number;
  exists: boolean;
  savedAt?: number;
  day?: number;
  season?: keyof typeof SEASON_INFO;
  year?: number;
  coins?: number;
  name?: string;
}

export function renderSettings(ctx: UIContext, root: HTMLElement): void {
  const content = el('div', 'panel-content');
  let backups: BackupRow[] = [];
  let backupsLoaded = false;

  const makeToggle = (
    label: string,
    value: boolean,
    onChange: (next: boolean) => void
  ): HTMLElement => {
    const row = el('div', 'setting-row');
    row.appendChild(el('span', undefined, label));
    const btn = button(value ? 'ON' : 'OFF', {
      small: true,
      variant: value ? 'primary' : 'secondary',
      onClick: () => {
        onChange(!value);
        audio.play('click');
        renderAll();
      }
    });
    row.appendChild(btn);
    return row;
  };

  const loadBackups = async (): Promise<void> => {
    try {
      backups = (await SaveManager.listBackups()) as BackupRow[];
    } catch {
      backups = [];
    }
    backupsLoaded = true;
    renderAll();
  };

  const renderAll = () => {
    content.innerHTML = '';

    const audioBox = section('Audio');
    audioBox.appendChild(
      makeToggle('Sound effects', audio.settings.sfx, (next) => {
        audio.setSfx(next);
        audio.play('click');
      })
    );
    audioBox.appendChild(
      makeToggle('Music', audio.settings.music, (next) => {
        audio.setMusic(next);
      })
    );
    const volRow = el('div', 'setting-row');
    volRow.appendChild(el('span', undefined, `Volume ${Math.round(audio.settings.volume * 100)}%`));
    const range = el('input', 'volume-range');
    range.type = 'range';
    range.min = '0';
    range.max = '100';
    range.value = String(Math.round(audio.settings.volume * 100));
    range.addEventListener('change', () => {
      audio.setVolume(Number(range.value) / 100);
      saveSettings(audio.settings);
      renderAll();
    });
    volRow.appendChild(range);
    audioBox.appendChild(volRow);
    content.appendChild(audioBox);

    const displayBox = section('Display');
    displayBox.appendChild(
      makeToggle('Reduce flashing', !!audio.settings.reduceFlashing, (next) => {
        audio.settings.reduceFlashing = next;
        saveSettings(audio.settings);
      })
    );
    content.appendChild(displayBox);

    const saveSec = section('Save', 'This game saves locally in this browser.');
    const saveRow = el('div', 'setting-row');
    saveRow.appendChild(el('span', undefined, 'Save your progress now'));
    saveRow.appendChild(
      button('Save game', {
        small: true,
        variant: 'primary',
        onClick: () => {
          ctx.requestSave();
          ctx.toast('Game saved.', 'success');
        }
      })
    );
    saveSec.appendChild(saveRow);
    saveSec.appendChild(
      el(
        'p',
        'hint',
        'Saves are stored on this device only. They do not sync between browsers or devices.'
      )
    );
    content.appendChild(saveSec);

    // --------------------------------------------------------------- backups
    const backupSec = section(
      'Backups',
      'Three spare copies kept in this browser. Restoring one replaces the farm you are playing.'
    );
    if (!backupsLoaded) {
      backupSec.appendChild(el('p', 'hint', 'Reading the backup shelf...'));
      void loadBackups();
    } else {
      for (const slot of backups) {
        const row = el('div', `backup-row${slot.exists ? '' : ' empty'}`);
        const text = el('div', 'list-info grow');
        const title = slot.exists
          ? `Backup ${slot.index} · ${slot.name ? `${slot.name} · ` : ''}${slot.day ?? 1} ${
              slot.season ? SEASON_INFO[slot.season].name : 'Spring'
            }, Y${slot.year ?? 1}`
          : `Backup ${slot.index} · empty`;
        text.appendChild(el('strong', undefined, title));
        text.appendChild(
          el(
            'span',
            'hint',
            slot.exists
              ? `${slot.savedAt ? new Date(slot.savedAt).toLocaleString() : 'Unknown time'} · ${slot.coins ?? 0} coins`
              : 'Write a copy of the farm you are playing into this slot.'
          )
        );
        row.appendChild(text);

        const actions = el('div', 'row-actions');
        actions.appendChild(
          button(slot.exists ? 'Overwrite' : 'Save here', {
            small: true,
            variant: slot.exists ? 'secondary' : 'primary',
            onClick: () => {
              const write = () => {
                void SaveManager.saveBackup(slot.index, ctx.state.serialize())
                  .then(() => {
                    ctx.toast(`Backup ${slot.index} written.`, 'success');
                    audio.play('click');
                    return loadBackups();
                  })
                  .catch(() => ctx.toast('The browser refused to write that backup.', 'error'));
              };
              if (slot.exists) {
                confirmDialog(
                  root,
                  `Overwrite backup ${slot.index}?`,
                  'The copy in this slot is replaced by the farm you are playing now.',
                  'Overwrite',
                  write,
                  true
                );
              } else write();
            }
          })
        );
        if (slot.exists) {
          actions.appendChild(
            button('Restore', {
              small: true,
              variant: 'gold',
              onClick: () => {
                confirmDialog(
                  root,
                  `Restore backup ${slot.index}?`,
                  'The farm you are playing now is replaced by this copy. Save to another backup first if you want to keep it.',
                  'Restore',
                  () => {
                    void SaveManager.loadBackup(slot.index)
                      .then((data) => {
                        if (!data) {
                          ctx.toast('That backup could not be read.', 'error');
                          return;
                        }
                        ctx.toast('Backup restored.', 'reward');
                        audio.play('level');
                        ctx.legacyRestart(data);
                      })
                      .catch(() => ctx.toast('That backup could not be read.', 'error'));
                  },
                  true
                );
              }
            })
          );
        }
        row.appendChild(actions);
        backupSec.appendChild(row);
      }
      backupSec.appendChild(
        el(
          'p',
          'hint',
          'Backups stay in this browser. Clearing site data or switching devices leaves them behind.'
        )
      );
    }
    content.appendChild(backupSec);

    // ------------------------------------------------------------ keepsakes
    const keepSec = section(
      'Keepsakes',
      'Take the farm with you: a photo of the land right now, or a save file you can keep and reload later.'
    );
    const download = (fileName: string, href: string): void => {
      const a = document.createElement('a');
      a.href = href;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    };
    const photoRow = el('div', 'setting-row');
    photoRow.appendChild(el('span', undefined, 'Save a photo of your farm'));
    photoRow.appendChild(
      button('Take photo', {
        small: true,
        variant: 'primary',
        onClick: () => {
          const canvas = document.querySelector<HTMLCanvasElement>(
            '#game-container canvas'
          );
          if (!canvas) {
            ctx.toast('No farm picture is on screen right now.', 'error');
            return;
          }
          download('pixel-farm-photo.png', canvas.toDataURL('image/png'));
          ctx.toast('Farm photo saved to your downloads.', 'success');
          audio.play('click');
        }
      })
    );
    keepSec.appendChild(photoRow);
    const fileRow = el('div', 'setting-row');
    fileRow.appendChild(el('span', undefined, 'Download a copy of this save file'));
    fileRow.appendChild(
      button('Save file', {
        small: true,
        variant: 'secondary',
        onClick: () => {
          const blob = new Blob([exportSaveText(ctx.state.serialize())], {
            type: 'application/json'
          });
          download('pixel-farm-save.json', URL.createObjectURL(blob));
          ctx.toast('Save file downloaded. Keep it somewhere safe.', 'success');
          audio.play('click');
        }
      })
    );
    keepSec.appendChild(fileRow);

    // App install: the browser offers this once after the first visit; the
    // offer is captured at startup and kept here until the player taps.
    const installRow = el('div', 'setting-row');
    installRow.appendChild(el('span', undefined, 'Install the farm as an app on this device'));
    const installBtn = button('Install', {
      small: true,
      variant: 'secondary',
      onClick: async () => {
        const outcome = await promptInstall();
        if (outcome === 'accepted') ctx.toast('Installing the farm app…', 'success');
        else if (outcome === 'dismissed') ctx.toast('No problem — the game still works right here.', 'info');
        else ctx.toast('Your browser did not offer an install right now.', 'info');
        (installBtn as HTMLButtonElement).disabled = !canInstall();
      }
    });
    (installBtn as HTMLButtonElement).disabled = !canInstall();
    installRow.appendChild(installBtn);
    keepSec.appendChild(installRow);

    // App update: a fresh version waits politely; this button swaps it in.
    const updateRow = el('div', 'setting-row');
    updateRow.appendChild(el('span', undefined, 'A newer version of the game is ready'));
    const updateBtn = button('Reload to update', {
      small: true,
      variant: 'primary',
      onClick: () => {
        ctx.toast('Updating the game…', 'success');
        applyUpdate();
      }
    });
    updateBtn.classList.toggle('hidden', !isUpdateWaiting());
    onUpdateWaiting(() => updateBtn.classList.remove('hidden'));
    updateRow.appendChild(updateBtn);
    keepSec.appendChild(updateRow);
    content.appendChild(keepSec);

    const helpSec = section('Help', 'How to play, every shortcut, and what each panel does.');
    const helpRow = el('div', 'setting-row');
    helpRow.appendChild(el('span', undefined, 'Open the Help & Controls guide'));
    helpRow.appendChild(
      button('Help (?)', {
        small: true,
        variant: 'primary',
        onClick: () => {
          audio.play('click');
          ctx.openPanel('help');
        }
      })
    );
    helpSec.appendChild(helpRow);
    content.appendChild(helpSec);

    const danger = section('Session');
    const exitRow = el('div', 'setting-row');
    exitRow.appendChild(el('span', undefined, 'Return to the main menu'));
    exitRow.appendChild(
      button('Main menu', {
        small: true,
        variant: 'danger',
        onClick: () => {
          ctx.exitToMenu();
        }
      })
    );
    danger.appendChild(exitRow);
    content.appendChild(danger);

    const footer = el('div', 'panel-footer');
    footer.appendChild(pill('Backups are local only'));
    footer.appendChild(button('Close', { onClick: () => ctx.closePanel() }));
    content.appendChild(footer);
  };

  root.appendChild(content);
  renderAll();
  ctx.setPanelRefresh(() => void loadBackups());
}
