import { AUTOMATION, BUILDINGS, PLOTS } from '../../data/definitions';
import { buildingTexture } from '../../game/textures';
import { audio } from '../../systems/audio';
import { formatNumber } from '../../systems/util';
import type { UIContext } from '../context';
import { button, el, pill, previewImg, searchBox, section } from '../uiKit';

export function renderBuild(ctx: UIContext, root: HTMLElement): void {
  const content = el('div', 'panel-content');
  const body = el('div');
  let query = '';
  const searchRow = el('div', 'panel-toolbar panel-search-row');
  searchRow.appendChild(
    searchBox('Search buildings…', (value) => {
      query = value;
      render();
    })
  );
  content.append(searchRow, body);
  const render = () => {
    body.innerHTML = '';
    const q = query.trim().toLowerCase();
    const state = ctx.state;
    const toolbar = el('div', 'panel-toolbar');
    toolbar.appendChild(el('p', 'hint', 'Choose a building, then place it directly on the farm.'));
    toolbar.appendChild(el('div', 'inline-coins', `${formatNumber(state.data.coins)} coins`));
    body.appendChild(toolbar);

    const owned = (id: string) => state.data.buildings.filter((b) => b.id === id).length;

    const buildingsSec = section('Buildings', 'Select a building, then click the ground to place it.');
    const grid = el('div', 'card-grid wide');
    for (const def of Object.values(BUILDINGS)) {
      if (def.id === 'farmhouse') continue;
      if (q && !`${def.name} ${def.desc} ${def.kind}`.toLowerCase().includes(q)) continue;
      const locked = state.level < def.unlockLevel;
      const count = owned(def.id);
      const card = el('div', 'build-card');
      const preview = el('div', 'preview-frame build-preview');
      preview.appendChild(previewImg(ctx.texture(buildingTexture(def.id)), def.name));
      card.appendChild(preview);
      const info = el('div', 'shop-info');
      info.appendChild(el('strong', undefined, def.name));
      info.appendChild(el('span', 'hint', def.desc));
      const tags = el('div', 'tag-row');
      tags.appendChild(pill(`${def.w}×${def.h}`));
      tags.appendChild(pill(def.kind));
      if (count > 0) tags.appendChild(pill(`owned ${count}`, 'good'));
      if (locked) tags.appendChild(pill(`Level ${def.unlockLevel}`, 'warn'));
      info.appendChild(tags);
      card.appendChild(info);
      const actions = el('div', 'shop-actions');
      actions.appendChild(el('span', 'price', `${def.cost}g`));
      actions.appendChild(
        button('Place', {
          small: true,
          variant: 'primary',
          disabled: locked || state.data.coins < def.cost,
          title: locked ? `Requires farmer level ${def.unlockLevel}` : 'Enter placement mode',
          onClick: () => {
            ctx.closePanel();
            ctx.beginBuild(def.id);
            audio.play('click');
          }
        })
      );
      card.appendChild(actions);
      grid.appendChild(card);
    }
    if (grid.childElementCount === 0)
      buildingsSec.appendChild(el('p', 'empty-state', 'No buildings match your search.'));
    buildingsSec.appendChild(grid);
    body.appendChild(buildingsSec);

    const manageSec = section('Manage Buildings', 'Move or remove what you have already built. Removing refunds half the cost.');
    const placed = state.data.buildings.filter((b) => b.id !== 'farmhouse');
    if (placed.length === 0) {
      manageSec.appendChild(el('p', 'hint', 'Nothing built yet.'));
    } else {
      const list = el('div', 'build-manage-list');
      for (const b of placed) {
        const def = BUILDINGS[b.id];
        if (!def) continue;
        const row = el('div', 'list-row');
        const info = el('div', 'list-info');
        info.appendChild(el('strong', undefined, def.name));
        info.appendChild(el('span', 'hint', `at ${b.x}, ${b.y} · ${def.w}×${def.h}`));
        row.appendChild(info);
        const actions = el('div', 'row-actions');
        actions.appendChild(
          button('Move', {
            small: true,
            onClick: () => {
              ctx.closePanel();
              ctx.beginManage(b.uid);
              audio.play('click');
            }
          })
        );
        actions.appendChild(
          button('Remove', {
            small: true,
            variant: 'danger',
            onClick: () => {
              const result = state.removeBuilding(b.uid);
              ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
              if (result.ok) ctx.requestSave();
              render();
            }
          })
        );
        row.appendChild(actions);
        list.appendChild(row);
      }
      manageSec.appendChild(list);
    }
    body.appendChild(manageSec);

    const landSec = section('Land & Home', 'Unlock new fields to grow your empire.');
    const next = state.nextPlot();
    const landRow = el('div', 'list-row');
    const landInfo = el('div', 'list-info');
    if (next) {
      landInfo.appendChild(el('strong', undefined, `Next field: ${next.name}`));
      landInfo.appendChild(el('span', 'hint', `${next.w}×${next.h} field tiles · costs ${next.cost} coins`));
    } else {
      landInfo.appendChild(el('strong', undefined, 'All fields unlocked'));
      landInfo.appendChild(el('span', 'hint', 'Your farm spans the whole valley.'));
    }
    landRow.appendChild(landInfo);
    const landActions = el('div', 'row-actions');
    landActions.appendChild(
      button(next ? `Buy field (${next.cost}g)` : 'Complete', {
        variant: 'gold',
        disabled: !next || state.data.coins < next.cost,
        onClick: () => {
          const result = state.expandLand();
          ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
          audio.play(result.ok ? 'level' : 'error');
          if (result.ok) ctx.requestSave();
          render();
        }
      })
    );
    landRow.appendChild(landActions);
    landSec.appendChild(landRow);

    const houseRow = el('div', 'list-row');
    const houseInfo = el('div', 'list-info');
    houseInfo.appendChild(el('strong', undefined, `Farmhouse · level ${state.data.farmhouseLevel}`));
    houseInfo.appendChild(
      el('span', 'hint', `Upgrades add 4 backpack slots per level. Max level 3.`)
    );
    houseRow.appendChild(houseInfo);
    const houseActions = el('div', 'row-actions');
    houseActions.appendChild(
      button(
        state.data.farmhouseLevel >= 3 ? 'Maxed' : `Upgrade (${state.farmhouseUpgradeCost()}g)`,
        {
          variant: 'primary',
          disabled: state.data.farmhouseLevel >= 3 || state.data.coins < state.farmhouseUpgradeCost(),
          onClick: () => {
            const result = state.upgradeFarmhouse();
            ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
            audio.play(result.ok ? 'level' : 'error');
            if (result.ok) ctx.requestSave();
            render();
          }
        }
      )
    );
    houseRow.appendChild(houseActions);
    landSec.appendChild(houseRow);

    const unlocked = PLOTS.slice(0, state.data.unlockedPlots);
    landSec.appendChild(
      el(
        'p',
        'hint',
        `Fields owned: ${unlocked.map((p) => p.name).join(', ')}`
      )
    );
    body.appendChild(landSec);

    const helperSec = section(
      'Farm Helpers',
      state.hasHelperHut()
        ? 'Hire helpers, then enable or pause each overnight task.'
        : "Build the Helper's Cottage to unlock overnight automation."
    );
    if (!state.hasHelperHut()) {
      helperSec.appendChild(
        el('p', 'hint', "The Helper's Cottage costs 2,500g and unlocks at farmer level 6.")
      );
    }
    const helperGrid = el('div', 'card-grid wide');
    for (const def of AUTOMATION) {
      const info = state.automationState(def.id);
      if (!info) continue;
      const card = el('div', 'build-card');
      const body = el('div', 'shop-info');
      body.appendChild(el('strong', undefined, def.name));
      body.appendChild(el('span', 'hint', def.desc));
      const tags = el('div', 'tag-row');
      if (info.purchased) tags.appendChild(pill(info.enabled ? 'Active' : 'Paused', info.enabled ? 'good' : 'warn'));
      if (state.level < def.unlockLevel) tags.appendChild(pill(`Level ${def.unlockLevel}`, 'warn'));
      body.appendChild(tags);
      card.appendChild(body);
      const actions = el('div', 'shop-actions');
      if (info.purchased) {
        actions.appendChild(
          button(info.enabled ? 'Pause' : 'Enable', {
            small: true,
            variant: info.enabled ? 'secondary' : 'primary',
            onClick: () => {
              const result = state.toggleAutomation(def.id);
              ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
              audio.play('click');
              if (result.ok) ctx.requestSave();
              render();
            }
          })
        );
      } else {
        actions.appendChild(el('span', 'price', `${def.cost}g`));
        actions.appendChild(
          button('Hire', {
            small: true,
            variant: 'primary',
            disabled:
              !state.hasHelperHut() ||
              state.level < def.unlockLevel ||
              state.data.coins < def.cost,
            onClick: () => {
              const result = state.buyAutomation(def.id);
              ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
              audio.play(result.ok ? 'level' : 'error');
              if (result.ok) ctx.requestSave();
              render();
            }
          })
        );
      }
      card.appendChild(actions);
      helperGrid.appendChild(card);
    }
    helperSec.appendChild(helperGrid);
    body.appendChild(helperSec);

    body.appendChild(
      el(
        'p',
        'hint center',
        'Greenhouse: plant any season · Workshop: crafting · Shed: +24 slots · Coop/Barn: animal housing · Well/Sprinkler: auto-water · Helper’s Cottage: overnight automation.'
      )
    );
    const footer = el('div', 'panel-footer');
    footer.appendChild(button('Close', { onClick: () => ctx.closePanel() }));
    body.appendChild(footer);
  };

  root.appendChild(content);
  render();
  ctx.setPanelRefresh(render);
}
