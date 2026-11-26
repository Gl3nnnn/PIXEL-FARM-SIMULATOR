import type { UIContext } from '../context';
import { button, el, pill, progressBar } from '../uiKit';

/**
 * The order board: what the town is buying off the farm today, and the big
 * standing contract that runs for the week.
 */
export function renderOrders(ctx: UIContext, root: HTMLElement): void {
  const content = el('div', 'panel-content');

  const render = () => {
    content.innerHTML = '';
    const state = ctx.state;
    const board = state.orderBoard();

    const head = el('div', 'order-hero');
    head.appendChild(el('h3', undefined, 'Today\u2019s buyers'));
    head.appendChild(
      el(
        'p',
        'hint',
        'Buyers pay well over the market price for goods they use. Orders are fresh each morning.'
      )
    );
    const tags = el('div', 'tag-row');
    tags.appendChild(pill(`${board.delivered} delivered`, 'good'));
    tags.appendChild(pill(`${board.earned}g earned`, 'gold'));
    if (board.ready > 0) tags.appendChild(pill(`${board.ready} ready to fill`, 'warn'));
    head.appendChild(tags);
    content.appendChild(head);

    if (board.orders.length === 0) {
      content.appendChild(el('div', 'hint center', 'No buyers posted an order today.'));
    }

    const list = el('div', 'event-task-list');
    for (const line of board.orders) {
      const row = el('div', 'event-task');
      const info = el('div', 'event-task-info');
      const title = el('div', 'order-title');
      title.appendChild(el('strong', undefined, line.buyer.name));
      title.appendChild(el('span', 'order-trade', line.buyer.trade));
      info.appendChild(title);
      info.appendChild(el('span', 'hint', line.note));

      const rewards = el('div', 'tag-row');
      rewards.appendChild(pill(`${line.qty}× ${line.itemName}`, 'season-spring'));
      rewards.appendChild(pill(`+${line.coins}g`, 'gold'));
      rewards.appendChild(pill(`+${line.xp} XP`));
      info.appendChild(rewards);

      info.appendChild(
        progressBar(line.have, line.qty, `${line.have} / ${line.qty} ${line.itemName}`, 'xp')
      );
      row.appendChild(info);

      const actions = el('div', 'row-actions');
      if (line.done) {
        actions.appendChild(pill('Filled', 'good'));
      } else {
        actions.appendChild(
          button('Fill order', {
            small: true,
            variant: 'gold',
            disabled: line.have < line.qty,
            onClick: () => {
              const result = state.fillOrder(line.id);
              ctx.toast(result.message ?? '', result.ok ? 'reward' : 'error');
              if (result.ok) ctx.requestSave();
              render();
            }
          })
        );
      }
      row.appendChild(actions);
      list.appendChild(row);
      content.appendChild(list);
    }

    const contract = board.contract;
    if (contract) {
      const card = el('div', 'order-contract');
      card.appendChild(el('span', 'event-kind', 'Standing contract'));
      card.appendChild(el('h4', undefined, `${contract.buyer.name} — ${contract.qty}× ${contract.itemName}`));
      card.appendChild(
        el(
          'p',
          'hint',
          `${contract.daysLeft} day${contract.daysLeft === 1 ? '' : 's'} left this week. ${contract.buyer.blurb}`
        )
      );
      const tags = el('div', 'tag-row');
      tags.appendChild(pill(`+${contract.coins}g`, 'gold'));
      tags.appendChild(pill(`+${contract.xp} XP`));
      card.appendChild(tags);
      card.appendChild(
        progressBar(
          Math.min(contract.qty, state.countItem(contract.itemId)),
          contract.qty,
          `${Math.min(contract.qty, state.countItem(contract.itemId))} / ${contract.qty} ${contract.itemName}`,
          'season'
        )
      );
      const foot = el('div', 'row-actions');
      if (contract.done) {
        foot.appendChild(pill('Delivered', 'good'));
      } else {
        foot.appendChild(
          button('Deliver contract', {
            variant: 'gold',
            disabled: state.countItem(contract.itemId) < contract.qty,
            onClick: () => {
              const result = state.fillOrder(contract.id);
              ctx.toast(result.message ?? '', result.ok ? 'reward' : 'error');
              if (result.ok) ctx.requestSave();
              render();
            }
          })
        );
      }
      card.appendChild(foot);
      content.appendChild(card);
    }

    const footer = el('div', 'panel-footer');
    footer.appendChild(button('Close', { onClick: () => ctx.closePanel() }));
    content.appendChild(footer);
  };

  root.appendChild(content);
  render();
  ctx.setPanelRefresh(render);
}
