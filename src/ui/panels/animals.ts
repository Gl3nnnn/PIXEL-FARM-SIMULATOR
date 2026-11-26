import { ANIMALS, ITEMS } from '../../data/definitions';
import type { HousingId } from '../../types';
import { animalTexture } from '../../game/textures';
import { audio } from '../../systems/audio';
import {
  growthStage,
  patternDef,
  personalityDef,
  qualityLabel,
  traitSellBonus
} from '../../systems/animalTraits';
import { formatNumber } from '../../systems/util';
import type { UIContext } from '../context';
import {
  button,
  el,
  emptyState,
  pill,
  previewImg,
  progressBar,
  section
} from '../uiKit';

const HOME_PANELS: Array<{ id: HousingId; label: string }> = [
  { id: 'coop', label: 'Coop' },
  { id: 'barn', label: 'Barn' },
  { id: 'pond', label: 'Pond' },
  { id: 'stable', label: 'Stable' },
  { id: 'apiary', label: 'Apiary' },
  { id: 'hutch', label: 'Hutch' },
  { id: 'kennel', label: 'Kennel' },
  { id: 'aviary', label: 'Aviary' },
  { id: 'pasture', label: 'Pasture' }
];

function housingLabel(id: HousingId): string {
  return HOME_PANELS.find((home) => home.id === id)?.label ?? id;
}

/** The 1–5 breeding quality of one animal, clamped for older saves. */
function pairQualityOf(animal: { quality?: number }): number {
  return Math.max(1, Math.min(5, Math.round(animal.quality ?? 1)));
}

export function renderAnimals(ctx: UIContext, root: HTMLElement): void {
  const content = el('div', 'panel-content');
  const render = () => {
    content.innerHTML = '';
    const state = ctx.state;
    const status = el('div', 'housing-status panel-toolbar');
    const homes = HOME_PANELS.filter((home) => state.housingCapacity(home.id) > 0);
    for (const home of homes) {
      status.appendChild(
        el('span', 'pill', `${home.label} ${state.animalsInHousing(home.id)}/${state.housingCapacity(home.id)}`)
      );
    }
    status.appendChild(el('span', 'pill', `Feed ×${state.countItem('feed')}`));
    status.appendChild(el('div', 'inline-coins', `${formatNumber(state.data.coins)} coins`));
    status.appendChild(
      button('Feed all', {
        small: true,
        variant: 'primary',
        disabled: state.data.animals.filter((a) => !a.fed).length === 0 || !state.hasItem('feed'),
        onClick: () => {
          const result = state.feedAll();
          ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
          audio.play(result.ok ? 'animal' : 'error');
          if (result.ok) ctx.requestSave();
          render();
        }
      })
    );
    content.appendChild(status);
    status.appendChild(
      button('Pet all', {
        small: true,
        variant: 'secondary',
        disabled: state.data.animals.filter((a) => !a.petted).length === 0,
        onClick: () => {
          const result = state.petAll();
          ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
          audio.play(result.ok ? 'animal' : 'error');
          if (result.ok) ctx.requestSave();
          render();
        }
      })
    );

    const buySec = section('Buy animals', 'Animals need the matching building with free space.');
    const buyGrid = el('div', 'card-grid wide');
    for (const def of Object.values(ANIMALS)) {
      const cap = state.housingCapacity(def.housing);
      const used = state.animalsInHousing(def.housing);
      const room = used < cap;
      const card = el('div', 'shop-card');
      const preview = el('div', 'preview-frame animal-preview');
      preview.appendChild(previewImg(ctx.texture(animalTexture(def.id, 0)), def.name));
      card.appendChild(preview);
      const info = el('div', 'shop-info');
      info.appendChild(el('strong', undefined, def.name));
      info.appendChild(el('span', 'hint', def.desc));
      info.appendChild(
        el('span', 'hint', `Produces ${ITEMS[def.productId]?.name ?? def.productId} · matures in ${def.maturityDays} days`)
      );
      const tags = el('div', 'tag-row');
      tags.appendChild(pill(housingLabel(def.housing)));
      if (!room) tags.appendChild(pill('No housing space', 'warn'));
      info.appendChild(tags);
      card.appendChild(info);
      const actions = el('div', 'shop-actions');
      actions.appendChild(el('span', 'price', `${def.price}g`));
      actions.appendChild(
        button('Buy', {
          small: true,
          variant: 'primary',
          disabled: !room || state.data.coins < def.price,
          onClick: () => {
            const result = state.buyAnimal(def.id);
            ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
            audio.play(result.ok ? 'animal' : 'error');
            if (result.ok) ctx.requestSave();
            render();
          }
        })
      );
      card.appendChild(actions);
      buyGrid.appendChild(card);
    }
    buySec.appendChild(buyGrid);
    content.appendChild(buySec);

    const listSec = section('Your animals', 'Feed once per day. Happy, fed animals produce goods.');
    if (state.data.animals.length === 0) {
      listSec.appendChild(emptyState('No animals yet. Build a home for them, then buy your first animal.'));
    }
    for (const animal of state.data.animals) {
      const def = ANIMALS[animal.species];
      if (!def) continue;
      const row = el('div', 'animal-row');
      const portrait = el('div', 'animal-portrait');
      portrait.appendChild(previewImg(ctx.texture(animalTexture(def.id, 0)), def.name));
      row.appendChild(portrait);
      const info = el('div', 'list-info grow');
      const title = el('div', 'row-title');
      title.appendChild(el('strong', undefined, def.name));
      const stage = growthStage(animal.ageDays, def.maturityDays);
      if (stage !== 'Adult') {
        title.appendChild(pill(`${stage} · ${animal.ageDays}/${def.maturityDays} days`, 'warn'));
      }
      if (animal.productReady) title.appendChild(pill('Product ready', 'good'));
      if (animal.fed) title.appendChild(pill('Fed', 'good'));
      info.appendChild(title);

      const persona = personalityDef(animal.personality ?? 'gentle');
      const coat = patternDef(animal.pattern ?? 'plain');
      const quality = Math.max(1, Math.min(5, Math.round(animal.quality ?? 1)));
      const traits = el('div', 'tag-row');
      traits.appendChild(pill(persona.name));
      traits.appendChild(pill(coat.name, coat.rare ? 'gold' : undefined));
      traits.appendChild(pill(`${qualityLabel(quality)} ★${quality}`, quality >= 4 ? 'good' : undefined));
      const bonus = traitSellBonus(animal);
      if (bonus > 0) traits.appendChild(pill(`+${Math.round(bonus * 100)}% goods`, 'good'));
      info.appendChild(traits);

      const bars = el('div', 'mini-bars');
      const happyWrap = el('div', 'mini-stat');
      happyWrap.appendChild(el('span', 'hint', `Happiness ${Math.round(animal.happiness)}`));
      happyWrap.appendChild(progressBar(animal.happiness, 100, undefined, 'happy'));
      const healthWrap = el('div', 'mini-stat');
      healthWrap.appendChild(el('span', 'hint', `Health ${Math.round(animal.health)}`));
      healthWrap.appendChild(progressBar(animal.health, 100, undefined, 'health'));
      bars.append(happyWrap, healthWrap);
      info.appendChild(bars);
      row.appendChild(info);
      const actions = el('div', 'row-actions wrap');
      actions.appendChild(
        button(animal.fed ? 'Fed' : 'Feed', {
          small: true,
          disabled: animal.fed || !state.hasItem('feed'),
          onClick: () => {
            const result = state.feedAnimal(animal.uid);
            ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
            audio.play(result.ok ? 'animal' : 'error');
            if (result.ok) ctx.requestSave();
            render();
          }
        })
      );
      actions.appendChild(
        button(animal.petted ? 'Petted' : 'Pet', {
          small: true,
          disabled: animal.petted,
          onClick: () => {
            const result = state.petAnimal(animal.uid);
            ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
            audio.play(result.ok ? 'animal' : 'error');
            if (result.ok) ctx.requestSave();
            render();
          }
        })
      );
      actions.appendChild(
        button('Collect', {
          small: true,
          variant: 'gold',
          disabled: !animal.productReady,
          onClick: () => {
            const result = state.collectAnimal(animal.uid);
            ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
            audio.play(result.ok ? 'harvest' : 'error');
            if (result.ok) ctx.requestSave();
            render();
          }
        })
      );
      row.appendChild(actions);
      listSec.appendChild(row);
    }
    content.appendChild(listSec);

    const breedSec = section(
      'Breeding',
      'Two mature, happy animals + 3 feed = a baby. Quality averages the pair, and a rare coat can pass down.'
    );
    const speciesWithPairs = Object.values(ANIMALS).filter((def) => {
      const group = state.data.animals.filter((a) => a.species === def.id && state.animalMature(a));
      return group.length >= 2;
    });
    if (speciesWithPairs.length === 0) {
      breedSec.appendChild(emptyState('Raise two mature animals of the same species to breed.'));
    } else {
      const breedRow = el('div', 'list-row wrap-actions');
      for (const def of speciesWithPairs) {
        const group = state.data.animals.filter((a) => a.species === def.id && state.animalMature(a));
        const actions = el('div', 'row-actions');
        actions.appendChild(el('span', 'hint', `${def.name} pair`));
        const pairQuality = Math.round((pairQualityOf(group[0]) + pairQualityOf(group[1])) / 2);
        actions.appendChild(pill(`Best ${qualityLabel(pairQuality)}`));
        actions.appendChild(
          button('Breed', {
            small: true,
            disabled: !state.hasItem('feed', 3),
            onClick: () => {
              const result = state.breedAnimals(group[0].uid, group[1].uid);
              ctx.toast(result.message ?? '', result.ok ? 'success' : 'error');
              audio.play(result.ok ? 'level' : 'error');
              if (result.ok) ctx.requestSave();
              render();
            }
          })
        );
        breedRow.appendChild(actions);
      }
      breedSec.appendChild(breedRow);
    }
    content.appendChild(breedSec);

    const footer = el('div', 'panel-footer');
    footer.appendChild(button('Close', { onClick: () => ctx.closePanel() }));
    content.appendChild(footer);
  };

  root.appendChild(content);
  render();
  ctx.setPanelRefresh(render);
}
