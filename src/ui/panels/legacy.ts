import { audio } from '../../systems/audio';
import { LEGACY_CAPS, LEGACY_STEP } from '../../systems/legacy';
import type { UIContext } from '../context';
import { button, confirmDialog, el, pill, section } from '../uiKit';

/** Legacy restart: seal this farm, start the next one a little stronger. */
export function renderLegacy(ctx: UIContext, root: HTMLElement): void {
  const content = el('div', 'panel-content');

  const render = () => {
    content.innerHTML = '';
    const state = ctx.state;
    const info = state.legacyState();

    const head = el('div', 'level-card legacy-head');
    const headText = el('div');
    headText.appendChild(
      el('h3', undefined, info.generations > 0 ? `Generation ${info.generations + 1}` : 'The first generation')
    );
    headText.appendChild(
      el(
        'p',
        'hint',
        info.generations > 0
          ? `${info.generations} finished ${info.generations === 1 ? 'farm hands' : 'farms hand'} something down to this one.`
          : 'Finish this farm to begin a legacy that carries forward to the next one.'
      )
    );
    head.appendChild(headText);
    content.appendChild(head);

    const perks = section('What carries over', 'These bonuses stay for every future farm.');
    const bonus = el('div', 'legacy-bonus-grid');
    bonus.appendChild(pill(`+${info.bonusCoins} starting coins`, 'gold'));
    bonus.appendChild(pill(`+${info.bonusSlots} backpack slots`, 'good'));
    bonus.appendChild(pill(`${Math.round(info.energyDiscount * 100)}% cheaper work`));
    bonus.appendChild(pill(`+${Math.round(info.luckBonus * 100)}% luck`));
    perks.appendChild(bonus);
    perks.appendChild(
      el(
        'p',
        'hint',
        `Each finished farm adds +${LEGACY_STEP.coins} coins, +${LEGACY_STEP.slots} slot, ${Math.round(
          LEGACY_STEP.energyDiscount * 100
        )}% off work and +${Math.round(LEGACY_STEP.luckBonus * 100)}% luck, up to ${LEGACY_CAPS.coins} coins, ${
          LEGACY_CAPS.slots
        } slots, ${Math.round(LEGACY_CAPS.energyDiscount * 100)}% and ${Math.round(
          LEGACY_CAPS.luckBonus * 100
        )}% luck.`
      )
    );
    content.appendChild(perks);

    const start = section('Begin a new legacy', 'Your farmer look is kept. The farm itself starts fresh.');
    if (!info.unlocked) {
      start.appendChild(
        el(
          'p',
          'hint',
          'A legacy restart opens once the farm reaches year 2, a level 3 farmhouse, or farmer level 15. Every farm needs a history before it can be handed down.'
        )
      );
    } else {
      start.appendChild(
        el(
          'p',
          'hint',
          'This seals the current farm into the ledger and starts a new one with the bonuses above.'
        )
      );
      const actions = el('div', 'row-actions');
      actions.appendChild(
        button('Start the next generation', {
          variant: 'gold',
          onClick: () => {
            confirmDialog(
              root,
              'Seal this farm and start again?',
              'The current farm is written into the ledger. Coins, crops and buildings start over; your farmer look and the ledger bonuses carry across. This cannot be undone.',
              'Start again',
              () => {
                const fresh = state.beginLegacyRestart();
                ctx.toast('A new farm begins. The ledger remembers.', 'reward');
                audio.play('level');
                ctx.legacyRestart(fresh);
              },
              true
            );
          }
        })
      );
      start.appendChild(actions);
    }
    content.appendChild(start);

    const ledger = section('The ledger', 'Every farm that came before, newest last.');
    if (info.ledger.length === 0) {
      ledger.appendChild(el('p', 'hint', 'Nothing written yet. The first finished farm starts the book.'));
    } else {
      for (const entry of info.ledger) {
        const row = el('div', 'legacy-row');
        const text = el('div', 'list-info grow');
        text.appendChild(
          el('strong', undefined, `${entry.name} · ${entry.year} ${entry.year === 1 ? 'year' : 'years'}`)
        );
        text.appendChild(el('span', 'hint', entry.note));
        row.appendChild(text);
        const right = el('div', 'row-actions');
        right.appendChild(pill(`Lv ${entry.level}`, 'good'));
        right.appendChild(pill(`${entry.coins}g`, 'gold'));
        row.appendChild(right);
        ledger.appendChild(row);
      }
    }
    content.appendChild(ledger);

    const footer = el('div', 'panel-footer');
    footer.appendChild(button('Close', { onClick: () => ctx.closePanel() }));
    content.appendChild(footer);
  };

  root.appendChild(content);
  render();
  ctx.setPanelRefresh(render);
}
