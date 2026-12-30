import { audio } from '../../systems/audio';
import { NPC_MAX_HEARTS, npcScheduleLabel } from '../../systems/npcs';
import { ITEMS } from '../../data/definitions';
import type { UIContext } from '../context';
import { button, el, pill, progressBar, section } from '../uiKit';

/**
 * Friendship levels the romance line uses. Kept local so the panel and the
 * state agree on one scale without importing a number the state owns.
 */
const HEART_TIERS = [
  { at: 10, label: 'Sweetheart', tone: 'gold' },
  { at: 8, label: 'Close friend', tone: 'good' },
  { at: 5, label: 'Friend', tone: 'good' },
  { at: 2, label: 'Acquaintance', tone: '' }
] as const;

function tierFor(hearts: number): { label: string; tone: string } {
  const hit = HEART_TIERS.find((tier) => hearts >= tier.at);
  return hit ? { label: hit.label, tone: hit.tone } : { label: 'Stranger', tone: 'warn' };
}

/**
 * Builds the initial block for a visitor: their initials on a coloured tile.
 * A flat block of text for five people read as a wall, so each visitor gets a
 * face-like card head that can be scanned at a glance.
 */
function portrait(name: string, colors: number[]): HTMLElement {
  const wrap = el('div', 'npc-portrait');
  const shade = colors[0] ?? 0x8a6a3a;
  const hair = colors[1] ?? 0x4a3319;
  wrap.style.setProperty('--npc-shirt', `#${shade.toString(16).padStart(6, '0')}`);
  wrap.style.setProperty('--npc-hair', `#${hair.toString(16).padStart(6, '0')}`);
  wrap.appendChild(el('span', 'npc-portrait-face', name.slice(0, 1).toUpperCase()));
  return wrap;
}

export function renderPeople(ctx: UIContext, root: HTMLElement): void {
  const content = el('div', 'panel-content');
  const render = () => {
    content.innerHTML = '';
    const state = ctx.state;
    const list = state.npcList();

    const met = list.filter((entry) => entry.record.met).length;
    const here = list.filter((entry) => entry.available).length;
    const romanceable = list.filter((entry) => entry.npc.romanceable).length;
    const hearts = list.reduce((sum, entry) => sum + entry.hearts, 0);

    const summary = el('div', 'friendship-summary');
    const heading = el('div', 'friendship-heading');
    heading.appendChild(
      el(
        'h3',
        undefined,
        state.data.spouseId ? `Married to ${state.spouseName}` : 'Looking for connection'
      )
    );
    heading.appendChild(
      el(
        'p',
        'hint',
        state.data.spouseId
          ? 'Your spouse leaves a small gift by the door each morning.'
          : 'Reach 10 hearts with a romanceable visitor before proposing.'
      )
    );
    summary.appendChild(heading);

    const stats = el('div', 'friendship-stats');
    for (const [value, label] of [
      [`${met}/${list.length}`, 'Met'],
      [`${here}`, 'Here now'],
      [`${hearts}`, 'Hearts'],
      [`${romanceable}`, 'Romanceable']
    ] as const) {
      const stat = el('div', 'friendship-stat');
      stat.appendChild(el('strong', undefined, value));
      stat.appendChild(el('span', 'hint', label));
      stats.appendChild(stat);
    }
    summary.appendChild(stats);
    summary.appendChild(
      progressBar(hearts, list.length * NPC_MAX_HEARTS, 'Total hearts', 'xp')
    );
    content.appendChild(summary);

    const visitors = section(
      'Farm Visitors',
      'Visitors appear from 8:00 AM to 6:00 PM on their scheduled days.'
    );
    for (const entry of list) {
      const card = el('div', 'npc-card');
      if (entry.available) card.classList.add('is-here');
      if (entry.birthdayToday) card.classList.add('is-birthday');

      const head = el('div', 'npc-head');
      head.appendChild(portrait(entry.npc.name, entry.npc.colors));
      const info = el('div', 'list-info grow');
      const nameRow = el('div', 'npc-name-row');
      nameRow.appendChild(el('strong', undefined, entry.npc.name));
      nameRow.appendChild(el('span', 'hint', entry.npc.role));
      const tier = tierFor(entry.hearts);
      nameRow.appendChild(pill(tier.label, tier.tone));
      if (entry.status === 'Married') nameRow.appendChild(pill('Married', 'good'));
      if (entry.birthdayToday) nameRow.appendChild(pill('Birthday today', 'gold'));
      info.appendChild(nameRow);
      info.appendChild(el('span', 'hint', entry.npc.desc));
      head.appendChild(info);
      card.appendChild(head);

      const heartRow = el('div', 'npc-heart-row');
      const pips = el('div', 'npc-hearts');
      for (let i = 0; i < NPC_MAX_HEARTS; i++) {
        const pip = el('span', 'npc-heart');
        if (i < entry.hearts) pip.classList.add('is-full');
        pips.appendChild(pip);
      }
      heartRow.appendChild(pips);
      heartRow.appendChild(el('span', 'npc-heart-label', `${entry.hearts}/${NPC_MAX_HEARTS}`));
      const heartEvents = entry.record.heartEvents?.length ?? 0;
      heartRow.appendChild(pill(`Events ${heartEvents}/5`, heartEvents >= 5 ? 'good' : ''));
      card.appendChild(heartRow);

      const tags = el('div', 'tag-row');
      tags.appendChild(pill(npcScheduleLabel(entry.npc)));
      const loves = entry.npc.loves
        .map((itemId) => ITEMS[itemId]?.name)
        .filter((name): name is string => Boolean(name))
        .slice(0, 2);
      if (loves.length > 0) tags.appendChild(pill(`Loves ${loves.join(', ')}`, 'gold'));
      if (!entry.record.met) tags.appendChild(pill('Not met yet', 'warn'));
      card.appendChild(tags);

      const statusRow = el('div', 'npc-status-row');
      statusRow.appendChild(
        pill(entry.available ? 'Visiting now' : entry.reason, entry.available ? 'good' : 'warn')
      );
      statusRow.appendChild(
        pill(
          entry.request.completed
            ? 'Request fulfilled'
            : `Wants ${entry.request.qty} ${entry.request.itemName}`,
          entry.request.completed ? 'good' : entry.requestReady ? 'gold' : 'warn'
        )
      );
      card.appendChild(statusRow);

      card.appendChild(
        progressBar(entry.hearts, NPC_MAX_HEARTS, `${entry.hearts} / ${NPC_MAX_HEARTS} hearts`, 'xp')
      );

      const actions = el('div', 'row-actions');
      if (entry.hearts >= NPC_MAX_HEARTS && entry.npc.romanceable && !state.data.spouseId) {
        actions.appendChild(
          button('Propose', {
            small: true,
            variant: 'gold',
            onClick: () => {
              const result = state.marryNpc(entry.npc.id);
              ctx.toast(result.message ?? '', result.ok ? 'reward' : 'error');
              audio.play(result.ok ? 'level' : 'error');
              if (result.ok) ctx.requestSave();
              render();
            }
          })
        );
      } else if (!entry.available) {
        actions.appendChild(
          el('span', 'hint', `${entry.npc.name} is away. ${entry.reason}`)
        );
      }
      if (actions.childElementCount > 0) card.appendChild(actions);
      visitors.appendChild(card);
    }
    content.appendChild(visitors);

    const footer = el('div', 'panel-footer');
    footer.appendChild(button('Close', { onClick: () => ctx.closePanel() }));
    content.appendChild(footer);
  };
  root.appendChild(content);
  render();
  ctx.setPanelRefresh(render);
}
