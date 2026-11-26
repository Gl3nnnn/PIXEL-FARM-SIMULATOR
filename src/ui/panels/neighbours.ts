import { audio } from '../../systems/audio';
import type { NeighbourCell } from '../../systems/neighbours';
import type { UIContext } from '../context';
import { button, el, pill, section } from '../uiKit';

/** A small coloured grid that shows a neighbour's farm at a glance. */
function miniMap(cells: NeighbourCell[][], tints: string[]): HTMLElement {
  const wrap = el('div', 'neighbour-map');
  const colors: Record<NeighbourCell, string> = {
    grass: tints[0] ?? '#6f9b3a',
    crop: tints[1] ?? '#c84a5a',
    soil: tints[2] ?? '#8a5a2a',
    water: tints[3] ?? '#3f7d8a',
    building: '#c8a06a',
    path: '#d8c8a0'
  };
  for (let y = 0; y < cells.length; y++) {
    for (let x = 0; x < cells[y].length; x++) {
      const cell = el('span', `neighbour-cell ${cells[y][x]}`);
      cell.style.background = colors[cells[y][x]];
      wrap.appendChild(cell);
    }
  }
  wrap.style.gridTemplateColumns = `repeat(${cells[0]?.length ?? 12}, 1fr)`;
  return wrap;
}

export function renderNeighbours(ctx: UIContext, root: HTMLElement): void {
  const content = el('div', 'panel-content');

  const render = () => {
    content.innerHTML = '';
    const state = ctx.state;

    const head = el('div', 'level-card');
    const headText = el('div');
    headText.appendChild(el('h3', undefined, 'Along the valley road'));
    headText.appendChild(
      el(
        'p',
        'hint',
        'Three farms share this valley. A hello once a day comes back as a small gift, and the layout of each farm stays the same so you can learn its corners.'
      )
    );
    head.appendChild(headText);
    content.appendChild(head);

    for (const entry of state.neighbourFarms()) {
      const info = el('div', 'neighbour-info');
      info.appendChild(el('strong', undefined, `${entry.def.farmer} · ${entry.def.farmName}`));
      info.appendChild(el('span', 'hint', entry.def.specialty));
      const tags = el('div', 'tag-row');
      tags.appendChild(pill(entry.canGreet ? 'Not visited today' : 'Visited today', entry.canGreet ? 'gold' : 'good'));
      tags.appendChild(pill(`Growing ${entry.growing.join(', ')}`));
      info.appendChild(tags);
      info.appendChild(el('span', 'hint', entry.news));

      const actions = el('div', 'row-actions');
      actions.appendChild(
        button(entry.canGreet ? 'Say hello' : 'Visit tomorrow', {
          small: true,
          variant: entry.canGreet ? 'primary' : 'secondary',
          disabled: !entry.canGreet,
          onClick: () => {
            const result = state.greetNeighbour(entry.def.id);
            ctx.toast(result.message ?? '', result.ok ? 'reward' : 'error');
            audio.play(result.ok ? 'coin' : 'error');
            if (result.ok) ctx.requestSave();
            render();
          }
        })
      );
      info.appendChild(actions);

      const card = el('div', 'neighbour-card');
      card.appendChild(info);
      card.appendChild(miniMap(entry.cells, entry.def.tints));
      content.appendChild(card);
    }

    content.appendChild(
      section(
        'What a visit gives',
        'Forty-five coins and a little experience, once per farm per day. Nothing is lost by skipping a day.'
      )
    );

    const footer = el('div', 'panel-footer');
    footer.appendChild(button('Close', { onClick: () => ctx.closePanel() }));
    content.appendChild(footer);
  };

  root.appendChild(content);
  render();
  ctx.setPanelRefresh(render);
}
