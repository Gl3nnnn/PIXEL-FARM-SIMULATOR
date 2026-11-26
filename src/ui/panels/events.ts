import { SEASON_INFO } from '../../data/definitions';
import type { UIContext } from '../context';
import { button, el, pill, progressBar } from '../uiKit';

const KIND_LABEL: Record<string, string> = {
  shower: 'Night sky',
  treasure: 'Discovery',
  contest: 'Competition',
  weather: 'Weather',
  quest: 'Odd job',
  merchant: 'Merchant'
};

export function renderEvents(ctx: UIContext, root: HTMLElement): void {
  const content = el('div', 'panel-content');

  const render = () => {
    content.innerHTML = '';
    const state = ctx.state;
    const d = state.data;
    const today = state.worldEventToday();

    const head = el('div', 'event-hero');
    if (!today) {
      const quiet = el('div', 'event-quiet');
      quiet.appendChild(el('h3', undefined, 'A quiet day in the valley'));
      quiet.appendChild(
        el(
          'p',
          'hint',
          'Nothing is happening today. Rest, tend the farm, and watch the board tomorrow.'
        )
      );
      head.appendChild(quiet);
    } else {
      const kind = el('span', 'event-kind', KIND_LABEL[today.event.kind] ?? 'Event');
      const title = el('h3', 'event-name', today.event.name);
      const desc = el('p', 'event-desc', today.event.desc);
      const tags = el('div', 'tag-row');
      tags.appendChild(pill(`${SEASON_INFO[d.season].name} ${d.day}, Y${d.year}`, 'season-spring'));
      if (today.ready > 0) tags.appendChild(pill(`${today.ready} ready`, 'good'));
      if (today.claimed > 0) tags.appendChild(pill(`${today.claimed} claimed`, 'gold'));
      head.append(kind, title, desc, tags);
    }
    content.appendChild(head);

    if (today) {
      const list = el('div', 'event-task-list');
      for (const entry of today.tasks) {
        const row = el('div', 'event-task');
        const info = el('div', 'event-task-info');
        info.appendChild(el('strong', undefined, entry.def.label));
        info.appendChild(el('span', 'hint', entry.def.hint));

        const rewards = el('div', 'tag-row');
        if (entry.def.coins > 0) rewards.appendChild(pill(`+${entry.def.coins}g`, 'gold'));
        if (entry.def.xp > 0) rewards.appendChild(pill(`+${entry.def.xp} XP`));
        if (entry.def.energy) rewards.appendChild(pill(`+${entry.def.energy} energy`, 'good'));
        if (entry.itemName) {
          rewards.appendChild(
            pill(`${entry.def.itemQty ?? 1}× ${entry.itemName}`, 'season-spring')
          );
        }
        if (entry.price > 0) rewards.appendChild(pill(`Costs ${entry.price}g`, 'warn'));
        info.appendChild(rewards);

        if (entry.target > 0) {
          info.appendChild(
            progressBar(entry.progress, entry.target, `${entry.progress} / ${entry.target}`, 'xp')
          );
        }
        row.appendChild(info);

        const actions = el('div', 'row-actions');
        if (entry.claimed) {
          actions.appendChild(pill('Claimed', 'good'));
        } else {
          actions.appendChild(
            button(entry.price > 0 ? 'Buy' : 'Claim', {
              small: true,
              variant: 'gold',
              disabled: !entry.ready,
              onClick: () => {
                const result = state.claimWorldEventTask(entry.def.id);
                ctx.toast(result.message ?? '', result.ok ? 'reward' : 'error');
                if (result.ok) ctx.requestSave();
                render();
              }
            })
          );
        }
        row.appendChild(actions);
        list.appendChild(row);
      }
      content.appendChild(list);
    }

    const foot = el('div', 'hint center');
    foot.textContent =
      'Tasks count what you do today only. A new event rolls each morning, and some days stay quiet.';
    content.appendChild(foot);

    const footer = el('div', 'panel-footer');
    footer.appendChild(button('Close', { onClick: () => ctx.closePanel() }));
    content.appendChild(footer);
  };

  root.appendChild(content);
  render();
  ctx.setPanelRefresh(render);
}
