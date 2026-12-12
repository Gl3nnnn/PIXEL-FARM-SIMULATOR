import { CROPS, ITEMS, SEASON_INFO, SEED_IDS, TOOLS, UPGRADES, cropForSeed, levelFromXp } from '../../data/definitions';
import { iconKeyFor, upgradeIconKeyFor } from '../../game/textures';
import { audio } from '../../systems/audio';
import { formatNumber } from '../../systems/util';
import type { UIContext } from '../context';
import { button, el, iconImg, pill, searchBox, section, tabs } from '../uiKit';

const TOOL_EFFECT_LABEL: Record<string, string> = {
  till: 'Tilling',
  water: 'Watering',
  speed: 'Speed',
  bag: 'Backpack',
  luck: 'Luck',
  rod: 'Fishing',
  mine: 'Mining'
};

export function renderShop(ctx: UIContext, root: HTMLElement): void {
  let tab = 0;
  let query = '';
  let seedFilter: 'all' | 'season' | 'affordable' = 'all';
  const content = el('div', 'panel-content');
  const body = el('div');
  const searchRow = el('div', 'panel-toolbar panel-search-row');
  searchRow.appendChild(
    searchBox('Search seeds, tools, upgrades…', (value) => {
      query = value;
      render();
    })
  );
  content.append(searchRow, body);
  const matches = (...texts: Array<string | undefined>): boolean => {
    const q = query.trim().toLowerCase();
    return !q || texts.filter(Boolean).join(' ').toLowerCase().includes(q);
  };

  const render = () => {
    body.innerHTML = '';
    const state = ctx.state;
    const toolbar = el('div', 'panel-toolbar');
    toolbar.appendChild(
      el('p', 'hint', `Farming level ${levelFromXp(state.data.xp.farming)} · Farmer level ${state.level}`)
    );
    toolbar.appendChild(el('div', 'inline-coins', `${formatNumber(state.data.coins)} coins`));
    body.appendChild(toolbar);
    body.appendChild(tabs(['Seeds', 'Supplies', 'Tools', 'Upgrades'], tab, (i) => {
      tab = i;
      render();
    }));

    if (tab === 0) {
      const sec = section('Seeds', 'Season restrictions apply unless you own a greenhouse.');
      const chipRow = el('div', 'inv-filters');
      const chipFor = (id: typeof seedFilter, label: string): HTMLButtonElement => {
        const chip = button(label, {
          small: true,
          variant: seedFilter === id ? 'primary' : 'secondary',
          onClick: () => {
            seedFilter = id;
            audio.play('click');
            render();
          }
        });
        chip.classList.add('inv-filter-chip');
        chip.setAttribute('aria-pressed', seedFilter === id ? 'true' : 'false');
        return chip;
      };
      chipRow.append(
        chipFor('all', 'All seeds'),
        chipFor('season', 'In season now'),
        chipFor('affordable', 'Affordable')
      );
      sec.appendChild(chipRow);
      const grid = el('div', 'card-grid');
      for (const seedId of SEED_IDS) {
        const item = ITEMS[seedId];
        const crop = cropForSeed(seedId);
        if (!item || !crop) continue;
        if (!matches(item.name, item.desc, crop.seasons.map((s) => SEASON_INFO[s].name).join(' '))) continue;
        if (seedFilter === 'season' && !state.canPlantCrop(crop.id)) continue;
        if (seedFilter === 'affordable' && state.data.coins < item.price) continue;
        const card = el('div', 'shop-card');
        card.appendChild(iconImg(ctx.icon(seedId), 40, item.name));
        const info = el('div', 'shop-info');
        info.appendChild(el('strong', undefined, item.name));
        info.appendChild(el('span', 'hint', `${crop.growthDays} days · ${crop.regrowDays ? 'regrows' : 'replant'}`));
        const tags = el('div', 'tag-row');
        for (const season of crop.seasons) {
          tags.appendChild(pill(SEASON_INFO[season].name, `season-${season}`));
        }
        if (!state.canPlantCrop(crop.id)) tags.appendChild(pill('Out of season', 'warn'));
        info.appendChild(tags);
        card.appendChild(info);
        const actions = el('div', 'shop-actions');
        actions.appendChild(el('span', 'price', `${item.price}g`));
        for (const qty of [1, 5, 10]) {
          const btn = button(`+${qty}`, {
            small: true,
            disabled: state.data.coins < item.price * qty,
            onClick: () => {
              const result = state.buyItem(seedId, qty);
              ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
              audio.play(result.ok ? 'coin' : 'error');
              if (result.ok) ctx.requestSave();
              render();
            }
          });
          actions.appendChild(btn);
        }
        card.appendChild(actions);
        grid.appendChild(card);
      }
      if (grid.childElementCount === 0) sec.appendChild(el('p', 'empty-state', 'Nothing matches — clear the search or try another word.'));
      sec.appendChild(grid);
      body.appendChild(sec);
    } else if (tab === 1) {
      const sec = section('Supplies', 'Feed, bait and the tools you need at the pond and quarry.');
      const grid = el('div', 'card-grid');
      for (const id of ['feed', 'fertilizer', 'bait', 'fishing_rod', 'pickaxe']) {
        const item = ITEMS[id];
        if (!matches(item.name, item.desc)) continue;
        const card = el('div', 'shop-card');
        card.appendChild(iconImg(ctx.icon(id), 40, item.name));
        const info = el('div', 'shop-info');
        info.appendChild(el('strong', undefined, item.name));
        info.appendChild(el('span', 'hint', item.desc));
        info.appendChild(el('span', 'hint', `In inventory: ${state.countItem(id)}`));
        card.appendChild(info);
        const actions = el('div', 'shop-actions');
        actions.appendChild(el('span', 'price', `${item.price}g`));
        for (const qty of item.stack <= 1 ? [1] : [1, 5, 10]) {
          actions.appendChild(
            button(`+${qty}`, {
              small: true,
              disabled: state.data.coins < item.price * qty,
              onClick: () => {
                const result = state.buyItem(id, qty);
                ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
                audio.play(result.ok ? 'coin' : 'error');
                if (result.ok) ctx.requestSave();
                render();
              }
            })
          );
        }
        card.appendChild(actions);
        grid.appendChild(card);
      }
      if (grid.childElementCount === 0) sec.appendChild(el('p', 'empty-state', 'Nothing matches — clear the search or try another word.'));
      sec.appendChild(grid);
      body.appendChild(sec);
    } else if (tab === 2) {
      const sec = section(
        'Farm Tools',
        'Buy tools to work faster. Only the best tool you own for each job counts.'
      );
      const grid = el('div', 'card-grid wide');
      for (const tool of TOOLS) {
        const owned = state.hasTool(tool.id);
        const locked = state.level < tool.unlockLevel;
        if (!matches(tool.name, tool.desc)) continue;
        const card = el('div', 'shop-card column');
        card.appendChild(iconImg(ctx.texture(iconKeyFor(tool.id)), 40, tool.name));
        const info = el('div', 'shop-info');
        info.appendChild(el('strong', undefined, tool.name));
        info.appendChild(el('span', 'hint', tool.desc));
        const tags = el('div', 'tag-row');
        tags.appendChild(pill(TOOL_EFFECT_LABEL[tool.effect]));
        if (owned) tags.appendChild(pill('Owned', 'good'));
        if (locked) tags.appendChild(pill(`Level ${tool.unlockLevel}`, 'warn'));
        info.appendChild(tags);
        card.appendChild(info);
        const actions = el('div', 'shop-actions');
        if (owned) {
          actions.appendChild(pill('Equipped', 'good'));
        } else {
          actions.appendChild(el('span', 'price', `${tool.price}g`));
          actions.appendChild(
            button('Buy', {
              small: true,
              variant: 'primary',
              disabled: locked || state.data.coins < tool.price,
              onClick: () => {
                const result = state.buyTool(tool.id);
                ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
                audio.play(result.ok ? 'level' : 'error');
                if (result.ok) ctx.requestSave();
                render();
              }
            })
          );
        }
        card.appendChild(actions);
        grid.appendChild(card);
      }
      if (grid.childElementCount === 0) sec.appendChild(el('p', 'empty-state', 'Nothing matches — clear the search or try another word.'));
      sec.appendChild(grid);
      body.appendChild(sec);
    } else {
      const sec = section('Tool Upgrades', 'Permanent improvements to your daily work.');
      const grid = el('div', 'card-grid wide');
      for (const up of UPGRADES) {
        const level = state.data.upgrades[up.id] ?? 0;
        const maxed = level >= up.maxLevel;
        const cost = up.baseCost * (level + 1);
        const locked = state.level < up.unlockLevel;
        if (!matches(up.name, up.desc)) continue;
        const card = el('div', 'shop-card column');
        card.appendChild(iconImg(ctx.texture(upgradeIconKeyFor(up.id)), 40, up.name));
        const info = el('div', 'shop-info');
        info.appendChild(el('strong', undefined, up.name));
        info.appendChild(el('span', 'hint', up.desc));
        info.appendChild(el('span', 'hint', `Level ${level} / ${up.maxLevel}`));
        if (locked) info.appendChild(pill(`Farmer level ${up.unlockLevel} required`, 'warn'));
        card.appendChild(info);
        const actions = el('div', 'shop-actions');
        if (maxed) {
          actions.appendChild(pill('Maxed out', 'good'));
        } else {
          actions.appendChild(el('span', 'price', `${cost}g`));
          actions.appendChild(
            button('Upgrade', {
              small: true,
              variant: 'primary',
              disabled: locked || state.data.coins < cost,
              onClick: () => {
                const result = state.upgradeTool(up.id);
                ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
                audio.play(result.ok ? 'level' : 'error');
                if (result.ok) ctx.requestSave();
                render();
              }
            })
          );
        }
        card.appendChild(actions);
        grid.appendChild(card);
      }
      if (grid.childElementCount === 0) sec.appendChild(el('p', 'empty-state', 'Nothing matches — clear the search or try another word.'));
      sec.appendChild(grid);
      body.appendChild(sec);
    }

  };

  root.appendChild(content);
  render();
  ctx.setPanelRefresh(render);
}
