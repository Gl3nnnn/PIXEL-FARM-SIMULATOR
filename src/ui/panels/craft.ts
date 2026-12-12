import { ITEMS, RECIPES } from '../../data/definitions';
import { audio } from '../../systems/audio';
import { formatNumber } from '../../systems/util';
import type { UIContext } from '../context';
import {
  button,
  el,
  emptyState,
  iconImg,
  pill,
  searchBox,
  section
} from '../uiKit';

export function renderCraft(ctx: UIContext, root: HTMLElement): void {
  const content = el('div', 'panel-content');
  const body = el('div');
  let query = '';
  let craftableOnly = false;
  const searchRow = el('div', 'panel-toolbar panel-search-row');
  searchRow.appendChild(
    searchBox('Search recipes or ingredients…', (value) => {
      query = value;
      render();
    })
  );
  const craftableBtn = button('Craftable only', {
    small: true,
    variant: 'secondary',
    onClick: () => {
      craftableOnly = !craftableOnly;
      audio.play('click');
      syncCraftableBtn();
      render();
    }
  });
  const syncCraftableBtn = (): void => {
    craftableBtn.classList.toggle('primary', craftableOnly);
    craftableBtn.classList.toggle('secondary', !craftableOnly);
    craftableBtn.setAttribute('aria-pressed', craftableOnly ? 'true' : 'false');
  };
  searchRow.appendChild(craftableBtn);
  content.append(searchRow, body);
  const render = () => {
    body.innerHTML = '';
    const q = query.trim().toLowerCase();
    const state = ctx.state;
    const toolbar = el('div', 'panel-toolbar');
    toolbar.appendChild(el('p', 'hint', 'Each recipe grants crafting XP and raises the value of your goods.'));
    toolbar.appendChild(el('div', 'inline-coins', `${formatNumber(state.data.coins)} coins`));
    body.appendChild(toolbar);

    if (!state.hasWorkshop()) {
      const warn = el('div', 'notice warn');
      warn.textContent = 'You need a Workshop to craft goods. Build one from the Build menu.';
      body.appendChild(warn);
    }

    const sec = section('Recipes', 'Each craft grants crafting XP and increases your profits.');
    const grid = el('div', 'card-grid wide');
    for (const recipe of RECIPES) {
      const out = ITEMS[recipe.output.itemId];
      const locked = state.level < recipe.unlockLevel;
      const haystack = [recipe.name, recipe.desc, out?.name, ...recipe.inputs.map((i) => ITEMS[i.itemId]?.name ?? '')]
        .join(' ')
        .toLowerCase();
      if (q && !haystack.includes(q)) continue;
      if (
        craftableOnly &&
        (locked ||
          !state.hasWorkshop() ||
          recipe.inputs.some((i) => state.countItem(i.itemId) < i.qty) ||
          state.data.coins < recipe.coins)
      )
        continue;
      const card = el('div', 'craft-card');
      card.appendChild(iconImg(ctx.icon(recipe.output.itemId), 44, out?.name ?? recipe.id));
      const info = el('div', 'shop-info grow');
      info.appendChild(el('strong', undefined, recipe.name));
      info.appendChild(el('span', 'hint', recipe.desc));
      const ingredients = el('div', 'ingredient-row');
      for (const input of recipe.inputs) {
        const have = state.countItem(input.itemId);
        const line = el('span', `ingredient${have >= input.qty ? '' : ' missing'}`);
        line.appendChild(iconImg(ctx.icon(input.itemId), 22, ITEMS[input.itemId]?.name ?? input.itemId));
        line.appendChild(el('span', undefined, `${have}/${input.qty}`));
        ingredients.appendChild(line);
      }
      info.appendChild(ingredients);
      const tags = el('div', 'tag-row');
      tags.appendChild(pill(`Sells ${out?.sell ?? 0}g`, 'good'));
      if (recipe.coins > 0) tags.appendChild(pill(`+${recipe.coins}g fee`));
      if (locked) tags.appendChild(pill(`Level ${recipe.unlockLevel}`, 'warn'));
      if (!state.hasWorkshop()) tags.appendChild(pill('Workshop required', 'warn'));
      info.appendChild(tags);
      card.appendChild(info);
      const actions = el('div', 'row-actions');
      const missing = recipe.inputs.some((i) => state.countItem(i.itemId) < i.qty);
      actions.appendChild(
        button('Craft', {
          small: true,
          variant: 'primary',
          disabled: locked || !state.hasWorkshop() || missing || state.data.coins < recipe.coins,
          onClick: () => {
            const result = state.craft(recipe.id);
            ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
            audio.play(result.ok ? 'craft' : 'error');
            if (result.ok) ctx.requestSave();
            render();
          }
        })
      );
      actions.appendChild(
        button('Craft all', {
          small: true,
          variant: 'secondary',
          disabled: locked || !state.hasWorkshop() || missing || state.data.coins < recipe.coins,
          onClick: () => {
            // Keeps crafting until ingredients, coins or space run out. Capped at 99 so it can never loop forever.
            let made = 0;
            let failure = '';
            while (made < 99) {
              const result = state.craft(recipe.id);
              if (!result.ok) {
                failure = result.message ?? '';
                break;
              }
              made += 1;
            }
            if (made > 0) ctx.requestSave();
            ctx.toast(
              made > 0 ? `Crafted ${made} × ${out?.name ?? recipe.name}.` : failure,
              made > 0 ? 'success' : 'error'
            );
            audio.play(made > 0 ? 'craft' : 'error');
            render();
          }
        })
      );
      card.appendChild(actions);
      grid.appendChild(card);
    }
    sec.appendChild(grid);
    if (grid.childElementCount === 0)
      sec.appendChild(
        emptyState(
          q || craftableOnly
            ? 'No recipes match — clear the search or turn off “Craftable only”.'
            : 'No recipes available.'
        )
      );
    body.appendChild(sec);

    const footer = el('div', 'panel-footer');
    footer.appendChild(button('Close', { onClick: () => ctx.closePanel() }));
    body.appendChild(footer);
  };

  root.appendChild(content);
  render();
  ctx.setPanelRefresh(render);
}
