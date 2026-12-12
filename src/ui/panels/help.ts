import { audio } from '../../systems/audio';
import type { UIContext } from '../context';
import { button, el, searchBox, section } from '../uiKit';

interface HelpRow {
  label: string;
  /** Keyboard keys or touch words, shown as little keycaps. Empty for plain tips. */
  keys: string[];
  text: string;
}

const DAILY_LOOP: HelpRow[] = [
  { label: 'Start the day', keys: [], text: 'Glance at the weather and clock in the top bar. Rain waters every tilled tile for you.' },
  { label: 'Tend the farm', keys: [], text: 'Hoe the soil, plant a seed, then water it. Feed animals (F) and collect their produce (E).' },
  { label: 'Harvest', keys: [], text: 'Click a ripe crop, press G beside it, or stand at a field gate and press R to harvest the whole field. Also pick wild forage on open ground.' },
  { label: 'Sell smart', keys: ['M'], text: 'Open the Market. One item pays double each day (hot demand) and prices trend up or down — sell into the highs.' },
  { label: 'Watch energy', keys: ['U'], text: 'Every job spends energy. Sleep refills it, and cooked dishes restore it. The Community panel (U) shows professions, bundles and mail.' },
  { label: 'Sleep', keys: [], text: 'The Sleep button grows your crops, refills energy, pays overnight shipping sales and starts a fresh day.' },
  { label: 'Out of season?', keys: ['B'], text: 'Crops only grow in their seasons. A Greenhouse (Build menu) lets you plant anything, any time.' }
];

const CONTROLS: HelpRow[] = [
  { label: 'Move', keys: ['WASD', 'Arrows'], text: 'On touch screens, use the joystick. Mouse wheel zooms the farm.' },
  { label: 'Use tool / seed', keys: ['Click'], text: 'Click a tile with the selected hotbar item, or tap USE on touch screens.' },
  { label: 'Hotbar', keys: ['1', '0'], text: 'Number keys 1 to 0 pick a hotbar slot. Tools never break.' },
  { label: 'Harvest ripe crop', keys: ['G'], text: 'Or click the crop. At a field gate, R harvests every ripe crop in that field.' },
  { label: 'Feed animals', keys: ['F'], text: 'Tend the animals in front of you.' },
  { label: 'Collect animal produce', keys: ['E'], text: 'Pick up eggs, milk and other daily products.' },
  { label: 'Map (walk anywhere)', keys: ['P'], text: 'Click a spot on the map and your farmer walks there. The HOME button returns to the farmhouse.' },
  { label: 'This help', keys: ['?'], text: 'You are here. Shift + / also works.' },
  { label: 'Pause', keys: ['Esc'], text: 'Pause menu with save, settings and controls.' }
];

const PANELS: HelpRow[] = [
  { label: 'Store', keys: ['H'], text: 'Seeds, supplies, tools and permanent upgrades. Search and the season filter help tame 114 crops.' },
  { label: 'Market', keys: ['M'], text: 'Sell goods at daily prices. Look for the hot-demand item that pays double today.' },
  { label: 'Backpack', keys: ['I'], text: 'Search, sort, lock items away from sales, and equip tools and seeds.' },
  { label: 'Build & Expand', keys: ['B'], text: 'Place buildings, unlock fields, upgrade the farmhouse and hire overnight helpers.' },
  { label: 'Workshop', keys: ['C'], text: 'Craft goods from raw produce. Needs a Workshop building first.' },
  { label: 'Quest Journal', keys: ['Q'], text: 'Seasonal contracts, daily quests and achievements.' },
  { label: 'Animals', keys: ['More'], text: 'Feed, pet, breed and collect from livestock — 90 kinds to raise.' },
  { label: 'Farm Almanac', keys: ['L'], text: 'Crop profits, livestock returns, fish records and your collection pages.' },
  { label: 'People', keys: ['T'], text: 'Five valley visitors: talk, gift, birthdays, hearts and romance.' },
  { label: 'Community', keys: ['U'], text: 'Energy dishes, skill professions, donation bundles and your mailbox.' },
  { label: 'Valley Town', keys: ['Y'], text: 'Clinic, saloon, museum, mine entrance and shipping in one place.' },
  { label: 'Old Mine', keys: ['N'], text: '120 floors of ore and monsters. Riding the elevator every 5 floors saves your place.' },
  { label: 'Shipping Bin', keys: ['V'], text: 'Leave goods in the bin; the trader sells them overnight at market price.' },
  { label: 'Town Museum', keys: ['X'], text: 'Donate the six artifacts for curator rewards.' },
  { label: 'Homestead', keys: ['O'], text: 'Adoption and children, a dog or cat, a horse, and farmhouse furniture with perks.' },
  { label: 'Neighbour Farms', keys: ['More'], text: 'Three farms down the valley road. Say hello once a day.' },
  { label: 'Valley Events', keys: ['More'], text: 'What is happening in the valley today, and what it pays.' },
  { label: 'Order Board', keys: ['More'], text: 'Fill town orders and deliver the weekly contract.' },
  { label: 'Far Places', keys: ['More'], text: 'Walk beyond the farm gate for goods the farm cannot grow.' },
  { label: 'Statistics', keys: ['More'], text: 'Lifetime totals for your farming journey.' },
  { label: 'Settings', keys: ['Esc'], text: 'Sound and music, saving, and three spare backup copies of your farm.' },
  { label: 'Mega Pack: 100 new features', keys: ['?'], text: '20 new crops (dragon fruit, kiwi, date, olive, pawpaw, pomegranate and more), 15 new animals (ring dove to platypus), 10 new buildings, 20 new recipes, 10 new fish, 10 new wild forage plants, 8 master tools, 4 endgame achievements, 2 council letters and a Mega Pack collection album. Find them in the Store, Animals, Build, Workshop, the pond and the wild field edges.' }
];

export function renderHelp(ctx: UIContext, root: HTMLElement): void {
  const content = el('div', 'panel-content');
  let query = '';

  const toolbar = el('div', 'panel-toolbar');
  const box = searchBox('Search help — try “water”, “sell” or “mine”…', (value) => {
    query = value.trim().toLowerCase();
    applyFilter();
  });
  toolbar.appendChild(box);
  content.appendChild(toolbar);

  const sections: Array<{ wrap: HTMLElement; rows: Array<{ el: HTMLElement; haystack: string }> }> = [];

  const addSection = (title: string, hint: string, rows: HelpRow[]): void => {
    const sec = section(title, hint);
    sec.classList.add('help-section');
    const list = el('div', 'help-list');
    const tracked: Array<{ el: HTMLElement; haystack: string }> = [];
    for (const row of rows) {
      const item = el('div', 'help-row');
      const head = el('div', 'help-row-head');
      head.appendChild(el('strong', undefined, row.label));
      for (const key of row.keys) head.appendChild(el('span', 'keycap help-key', key));
      item.appendChild(head);
      item.appendChild(el('span', 'hint', row.text));
      list.appendChild(item);
      tracked.push({
        el: item,
        haystack: `${row.label} ${row.keys.join(' ')} ${row.text}`.toLowerCase()
      });
    }
    sec.appendChild(list);
    content.appendChild(sec);
    sections.push({ wrap: sec, rows: tracked });
  };

  addSection('A good day', 'The loop experienced farmers follow', DAILY_LOOP);
  addSection('Controls', 'Keyboard, mouse and touch', CONTROLS);
  addSection('Every panel', 'What opens what — also under the More button', PANELS);

  const applyFilter = (): void => {
    for (const sec of sections) {
      let visible = 0;
      for (const row of sec.rows) {
        const show = !query || row.haystack.includes(query);
        row.el.classList.toggle('hidden', !show);
        if (show) visible += 1;
      }
      sec.wrap.classList.toggle('hidden', visible === 0);
    }
  };

  const saveNote = el(
    'p',
    'hint center',
    'Your farm autosaves in this browser. Settings (Esc › Settings) keeps three spare backups — export one from Load Game to move it to another device.'
  );
  content.appendChild(saveNote);

  const footer = el('div', 'panel-footer');
  footer.appendChild(
    button('Open Settings', {
      variant: 'secondary',
      onClick: () => {
        audio.play('click');
        ctx.openPanel('settings');
      }
    })
  );
  footer.appendChild(button('Close', { onClick: () => ctx.closePanel() }));
  content.appendChild(footer);

  root.appendChild(content);
}
