import type { UIContext } from '../context';
import { button, el, pill, progressBar } from '../uiKit';

/**
 * The far places beyond the farm. Each card shows what the place turns up, how
 * many trips are left today, and either a walk button or what still has to be
 * done before it opens.
 */
export function renderPlaces(ctx: UIContext, root: HTMLElement): void {
  const content = el('div', 'panel-content');

  const render = () => {
    content.innerHTML = '';
    const state = ctx.state;
    const board = state.placesBoard();

    const head = el('div', 'place-hero');
    head.appendChild(el('h3', undefined, 'Beyond the farm gate'));
    head.appendChild(
      el(
        'p',
        'hint',
        'Every place opens as the farm proves itself. A trip costs energy and turns up goods, coin and a little experience. Trips come back each morning.'
      )
    );
    content.appendChild(head);

    const grid = el('div', 'place-grid');
    for (const entry of board) {
      const card = el('div', 'place-card');
      card.style.setProperty('--place-a', entry.def.color);
      card.style.setProperty('--place-b', entry.def.color2);

      const top = el('div', 'place-top');
      const name = el('h4', 'place-name', entry.def.name);
      top.appendChild(name);
      top.appendChild(
        entry.unlocked
          ? pill(`${entry.tripsLeft} / ${entry.def.trips} trips left`, entry.tripsLeft > 0 ? 'good' : 'warn')
          : pill('Locked', 'warn')
      );
      const scene = el('div', 'place-scene');
      scene.appendChild(el('span', 'place-scene-sky'));
      scene.appendChild(el('span', 'place-scene-ground'));
      card.append(scene, top);

      card.appendChild(el('p', 'place-blurb', entry.def.blurb));

      const finds = el('div', 'tag-row place-finds');
      for (const find of entry.def.finds) {
        finds.appendChild(pill(find.name, 'season-spring'));
      }
      card.appendChild(finds);

      const detail = el('div', 'place-detail');
      detail.appendChild(pill(`${entry.def.energy} energy`, 'warn'));
      detail.appendChild(pill(`${entry.def.coins[0]}–${entry.def.coins[1]}g`, 'gold'));
      if (entry.def.trips > 1) detail.appendChild(pill(`${entry.def.trips} trips a day`));
      card.appendChild(detail);

      if (!entry.unlocked) {
        const lock = el('div', 'place-lock');
        lock.appendChild(el('span', 'hint', entry.def.unlockLabel));
        lock.appendChild(
          progressBar(
            entry.progress,
            entry.def.unlockAt,
            `${entry.progress} / ${entry.def.unlockAt}`,
            'xp'
          )
        );
        card.appendChild(lock);
      }

      const actions = el('div', 'row-actions place-actions');
      actions.appendChild(
        button(entry.tripsLeft > 0 ? 'Walk there' : 'Come back tomorrow', {
          small: false,
          variant: 'gold',
          disabled: !entry.unlocked || entry.tripsLeft <= 0,
          onClick: () => {
            const result = state.explorePlace(entry.def.id);
            ctx.toast(result.message ?? '', result.ok ? 'reward' : 'error');
            if (result.ok) {
              ctx.requestSave();
              ctx.refresh();
            }
            render();
          }
        })
      );
      card.appendChild(actions);

      grid.appendChild(card);
    }
    content.appendChild(grid);

    const footer = el('div', 'panel-footer');
    footer.appendChild(button('Close', { onClick: () => ctx.closePanel() }));
    content.appendChild(footer);
  };

  root.appendChild(content);
  render();
  ctx.setPanelRefresh(render);
}
