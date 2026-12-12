import { ITEMS, QUALITY_LABEL } from '../../data/definitions';
import { audio } from '../../systems/audio';
import { formatNumber } from '../../systems/util';
import type { UIContext } from '../context';
import { button, confirmDialog, el, emptyState, iconImg, pill, searchBox, section } from '../uiKit';

type MarketSort = 'name' | 'price-desc' | 'price-asc' | 'qty-desc';

export function renderMarket(ctx: UIContext, root: HTMLElement): void {
  const content = el('div', 'panel-content');
  const body = el('div');
  let query = '';
  let sortMode: MarketSort = 'price-desc';
  const searchRow = el('div', 'panel-toolbar panel-search-row');
  searchRow.appendChild(
    searchBox('Search your goods…', (value) => {
      query = value;
      render();
    })
  );
  const sort = document.createElement('select');
  sort.className = 'panel-sort';
  sort.setAttribute('aria-label', 'Sort goods');
  const sortOptions: Array<[MarketSort, string]> = [
    ['price-desc', 'Price: high to low'],
    ['price-asc', 'Price: low to high'],
    ['name', 'Name A–Z'],
    ['qty-desc', 'Most in stock']
  ];
  for (const [value, label] of sortOptions) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    sort.appendChild(opt);
  }
  sort.value = sortMode;
  sort.addEventListener('change', () => {
    sortMode = sort.value as MarketSort;
    render();
  });
  searchRow.appendChild(sort);
  content.append(searchRow, body);
  const render = () => {
    body.innerHTML = '';
    const state = ctx.state;
    const toolbar = el('div', 'panel-toolbar');
    toolbar.appendChild(el('p', 'hint', 'Prices shift each morning and reset overnight. Quality adds a bonus.'));
    toolbar.appendChild(el('div', 'inline-coins', `${formatNumber(state.data.coins)} coins`));
    body.appendChild(toolbar);

    // The town pays double for one crop today: the reason to sell now.
    const hotId = state.hotItem();
    const hotDef = ITEMS[hotId];
    if (hotDef) {
      const hot = el('div', 'hot-demand-card');
      const text = el('div', 'hot-demand-text');
      text.appendChild(el('span', 'hot-demand-eyebrow', 'Hot demand today'));
      text.appendChild(el('strong', 'hot-demand-name', `${hotDef.name} pays double`));
      text.appendChild(el('span', 'hint', 'Only today do these pay 2x.'));
      hot.append(text, iconImg(ctx.icon(hotId), 44, hotDef.name));
      body.appendChild(hot);
    }

    const sec = section('Your goods', 'Silver and gold quality items sell for more.');
    const list = el('div', 'list');
    const q = query.trim().toLowerCase();
    const entries = state.data.inventory
      .map((stack, index) => {
        if (!stack) return null;
        const def = ITEMS[stack.itemId];
        if (!def || def.type === 'tool') return null;
        const unit = state.sellPrice(stack.itemId, stack.quality);
        return { stack, index, def, unit };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
      .filter((entry) =>
        !q ||
        `${entry.def.name} ${QUALITY_LABEL[entry.stack.quality]}`.toLowerCase().includes(q)
      );
    entries.sort((a, b) => {
      switch (sortMode) {
        case 'price-asc':
          return a.unit - b.unit;
        case 'name':
          return a.def.name.localeCompare(b.def.name);
        case 'qty-desc':
          return b.stack.qty - a.stack.qty;
        default:
          return b.unit - a.unit;
      }
    });
    const any = entries.length > 0;
    for (const { stack, index, def, unit } of entries) {
      const row = el('div', 'list-row');
      row.appendChild(iconImg(ctx.icon(stack.itemId), 36, def.name));
      const info = el('div', 'list-info');
      const name = stack.quality === 'normal' ? def.name : `${QUALITY_LABEL[stack.quality]} ${def.name}`;
      const trend = Math.round((state.marketTrend(stack.itemId) - 1) * 100);
      info.appendChild(el('strong', undefined, name));
      info.appendChild(el('span', 'hint', `${unit}g each · ×${stack.qty}`));
      const tags = el('div', 'tag-row');
      if (trend !== 0) {
        tags.appendChild(
          pill(`${trend > 0 ? '+' : ''}${trend}% today`, trend > 0 ? 'good' : 'warn')
        );
      }
      if (stack.itemId === hotId) tags.appendChild(pill('Hot 2x', 'good'));
      if (stack.locked) tags.appendChild(pill('Locked', 'warn'));
      info.appendChild(tags);
      row.appendChild(info);
      const actions = el('div', 'row-actions');
      actions.appendChild(
        button('Sell 1', {
          disabled: stack.locked === true,
          small: true,
          onClick: () => {
            const result = state.sellStack(index, 1);
            ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
            audio.play(result.ok ? 'coin' : 'error');
            if (result.ok) ctx.requestSave();
            render();
          }
        })
      );
      actions.appendChild(
        button(`Sell all (${formatNumber(unit * stack.qty)}g)`, {
          disabled: stack.locked === true,
          small: true,
          variant: 'gold',
          onClick: () => {
            const result = state.sellStack(index, stack.qty);
            ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
            audio.play(result.ok ? 'coin' : 'error');
            if (result.ok) ctx.requestSave();
            render();
          }
        })
      );
      row.appendChild(actions);
      list.appendChild(row);
    }
    if (!any)
      list.appendChild(
        emptyState(
          q
            ? 'No goods match your search. Clear it to see everything you can sell.'
            : 'Nothing to sell yet. Harvest some crops first!'
        )
      );
    sec.appendChild(list);
    body.appendChild(sec);

    const sellable = state.data.inventory.reduce((sum, stack) => {
      const def = stack ? ITEMS[stack.itemId] : undefined;
      if (!stack || !def || def.type === 'tool' || stack.locked) return sum;
      return sum + state.sellPrice(stack.itemId, stack.quality) * stack.qty;
    }, 0);
    const footer = el('div', 'panel-footer');
    footer.appendChild(
      button('Sell everything', {
        variant: 'gold',
        disabled: sellable <= 0,
        onClick: () => {
          confirmDialog(
            root,
            'Sell everything?',
            `Sell every unlocked item except tools for ${formatNumber(sellable)} coins? Seeds, feed and fertilizer are included. Locked items are kept. This cannot be undone.`,
            'Sell all',
            () => {
              const result = state.sellAll();
              ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
              audio.play(result.ok ? 'coin' : 'error');
              if (result.ok) ctx.requestSave();
              render();
            }
          );
        }
      })
    );
    footer.appendChild(
      button('Close', {
        onClick: () => ctx.closePanel()
      })
    );
    body.appendChild(footer);
  };

  root.appendChild(content);
  render();
  ctx.setPanelRefresh(render);
}
