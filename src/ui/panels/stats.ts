import { PLOTS, SEASON_INFO, xpProgress } from '../../data/definitions';
import { functionalBuildingCount } from '../../systems/quests';
import { formatNumber } from '../../systems/util';
import type { UIContext } from '../context';
import { el, pill, progressBar, section, statRow } from '../uiKit';

let activeWealthChart: { destroy: () => void } | null = null;
let activeWealthObserver: MutationObserver | null = null;

/** Destroy the current wealth chart and stop watching for its panel closing.
 *  Chart.js keeps a window resize listener alive, so a chart whose panel was
 *  closed without destroy() would leak on every Stats visit. */
function releaseWealthChart(): void {
  activeWealthObserver?.disconnect();
  activeWealthObserver = null;
  activeWealthChart?.destroy();
  activeWealthChart = null;
}

/** Draws the wealth diary with Chart.js. Loaded on demand so the chart code
 *  only downloads and runs when this panel actually opens. */
async function drawWealthChart(
  canvas: HTMLCanvasElement,
  history: number[],
  insight: HTMLElement
): Promise<void> {
  const { Chart, registerables } = await import('chart.js');
  Chart.register(...registerables);
  releaseWealthChart();
  const ctx2d = canvas.getContext('2d');
  if (!ctx2d) throw new Error('no canvas');
  const gradient = ctx2d.createLinearGradient(0, 0, 0, 180);
  gradient.addColorStop(0, 'rgba(93, 148, 68, 0.45)');
  gradient.addColorStop(1, 'rgba(93, 148, 68, 0.02)');
  const chart = new Chart(ctx2d, {
    type: 'line',
    data: {
      labels: history.map((_, i) => `Day ${i + 1}`),
      datasets: [
        {
          label: 'Coins at day start',
          data: history,
          borderColor: '#3f6b32',
          backgroundColor: gradient,
          fill: true,
          tension: 0.35,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: '#e0b254',
          borderWidth: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (item) => `${formatNumber(Number(item.parsed.y ?? 0))} coins`
          }
        }
      },
      scales: {
        x: {
          ticks: { maxTicksLimit: 8, color: '#5c4a2e', font: { size: 10 } },
          grid: { display: false }
        },
        y: {
          beginAtZero: true,
          ticks: {
            maxTicksLimit: 5,
            color: '#5c4a2e',
            font: { size: 10 },
            callback: (v) => formatNumber(Number(v))
          },
          grid: { color: 'rgba(169, 138, 85, 0.25)' }
        }
      }
    }
  });
  activeWealthChart = chart;
  // Panels are rebuilt from scratch, so the canvas leaves the page when
  // Stats closes — tear the chart down then instead of leaking it.
  activeWealthObserver = new MutationObserver(() => {
    if (!canvas.isConnected) releaseWealthChart();
  });
  activeWealthObserver.observe(document.body, { childList: true, subtree: true });
  const delta = history[history.length - 1] - history[0];
  insight.textContent =
    delta >= 0
      ? `Up ${formatNumber(delta)} coins across these ${history.length} days.`
      : `Down ${formatNumber(-delta)} coins across these ${history.length} days — the diary keeps good days and bad.`;
}

export function renderStats(ctx: UIContext, root: HTMLElement): void {
  const content = el('div', 'panel-content');
  const state = ctx.state;
  const d = state.data;
  const xp = xpProgress(state.totalXp());
  const levelCard = el('div', 'level-card');
  const left = el('div');
  left.appendChild(el('h3', undefined, `Farmer Level ${xp.level}`));
  left.appendChild(el('p', 'hint', `${formatNumber(xp.into)} / ${formatNumber(xp.need)} XP to next level`));
  levelCard.appendChild(left);
  levelCard.appendChild(progressBar(xp.into, xp.need, undefined, 'xp'));
  content.appendChild(levelCard);

  const skills = section('Skills');
  const skillGrid = el('div', 'two-col');
  (['farming', 'animal', 'crafting', 'business', 'fishing', 'mining'] as const).forEach((skill) => {
    const totalXp = d.xp[skill];
    const prog = xpProgress(totalXp);
    const wrap = el('div', 'skill-block');
    wrap.appendChild(
      el(
        'span',
        'stat-label',
        `${skill.charAt(0).toUpperCase() + skill.slice(1)} · level ${prog.level}`
      )
    );
    wrap.appendChild(progressBar(prog.into, prog.need, undefined, `skill-${skill}`));
    wrap.appendChild(el('span', 'hint', `${formatNumber(totalXp)} XP total`));
    skillGrid.appendChild(wrap);
  });
  skills.appendChild(skillGrid);
  content.appendChild(skills);

  const farm = section('Farm');
  farm.appendChild(statRow('Day', `${d.day} · ${SEASON_INFO[d.season].name} · Year ${d.year}`));
  farm.appendChild(statRow('Coins', formatNumber(d.coins)));
  farm.appendChild(statRow('Fields owned', `${d.unlockedPlots} / ${PLOTS.length}`));
  farm.appendChild(statRow('Buildings', String(functionalBuildingCount(d))));
  farm.appendChild(statRow('Animals', String(d.animals.length)));
  farm.appendChild(statRow('Inventory', `${d.inventory.filter(Boolean).length} / ${state.capacity()}`));
  content.appendChild(farm);

  // Wealth diary: a Chart.js line of starting coins, one point per day slept.
  const wealth = section('Wealth diary', 'Your coins at the start of each day. Sleeping adds a new point.');
  const chartBox = el('div', 'wealth-chart');
  chartBox.style.position = 'relative';
  chartBox.style.height = '190px';
  chartBox.style.marginTop = '4px';
  const chartCanvas = el('canvas') as HTMLCanvasElement;
  chartCanvas.setAttribute('aria-label', 'Line chart of your starting coins each day');
  chartBox.appendChild(chartCanvas);
  wealth.appendChild(chartBox);
  const wealthInsight = el('p', 'hint', 'Loading chart…');
  wealth.appendChild(wealthInsight);
  const wealthHistory = (d.wealthHistory ?? []).slice(-56);
  if (wealthHistory.length >= 2) {
    void drawWealthChart(chartCanvas, wealthHistory, wealthInsight).catch(() => {
      wealthInsight.textContent = 'The chart could not load on this device.';
    });
  } else {
    wealthInsight.textContent =
      wealthHistory.length === 1
        ? 'One day recorded so far — sleep to grow the chart.'
        : 'No days recorded yet — sleep tonight to start your wealth diary.';
  }
  content.appendChild(wealth);

  const life = section('Lifetime totals');
  life.appendChild(statRow('Crops harvested', formatNumber(d.stats.harvests)));
  life.appendChild(statRow('Gold harvests', formatNumber(d.stats.goldHarvests)));
  life.appendChild(statRow('Lucky harvests', formatNumber(d.stats.luckyHarvests)));
  life.appendChild(statRow('Goods sold', formatNumber(d.stats.cropsSold)));
  life.appendChild(statRow('Products collected', formatNumber(d.stats.productsCollected)));
  life.appendChild(statRow('Coins earned', formatNumber(d.stats.coinsEarned)));
  life.appendChild(statRow('Crops planted', formatNumber(d.stats.planted)));
  life.appendChild(statRow('Tiles watered', formatNumber(d.stats.waters)));
  life.appendChild(statRow('Tiles tilled', formatNumber(d.stats.tills)));
  life.appendChild(statRow('Items crafted', formatNumber(d.stats.crafts)));
  life.appendChild(statRow('Fish caught', formatNumber(d.stats.fishCaught)));
  life.appendChild(statRow('Fishing casts', formatNumber(d.stats.fishingCasts)));
  life.appendChild(statRow('Rocks mined', formatNumber(d.stats.rocksMined)));
  life.appendChild(statRow('Ore collected', formatNumber(d.stats.oresMined)));
  const collection = state.collectionState();
  life.appendChild(statRow('Collection entries', `${collection.total.found} / ${collection.total.total}`));
  life.appendChild(statRow('Festival ribbons', String(d.ribbons.length)));
  life.appendChild(statRow('Days played', formatNumber(d.stats.daysPlayed)));
  content.appendChild(life);

  // The old farmer's verdict, and what he looked at, all in one place.
  const review = state.evaluationReport();
  const grade = section(
    'Farm evaluation',
    review.saved
      ? 'The old farmer has already visited. This is what he found.'
      : 'The old farmer visits once year two begins and lights a candle for each thing you have built.'
  );
  const candleRow = el('div', 'tag-row');
  for (let i = 0; i < 4; i++) {
    candleRow.appendChild(
      pill(i < review.candles ? 'Candle lit' : 'Dark candle', i < review.candles ? 'gold' : 'warn')
    );
  }
  grade.appendChild(candleRow);
  const goalList = el('div', 'two-col');
  for (const line of review.lines) {
    const done = line.value >= line.goal;
    const wrap = el('div', 'skill-block');
    wrap.appendChild(progressBar(Math.min(line.value, line.goal), line.goal, line.label, undefined));
    wrap.appendChild(el('span', 'hint', done ? 'Done' : `${formatNumber(line.value)} of ${formatNumber(line.goal)}`));
    goalList.appendChild(wrap);
  }
  grade.appendChild(goalList);
  content.appendChild(grade);

  content.appendChild(el('p', 'hint center', 'Progress saves automatically. Local saves stay on this browser.'));
  const footer = el('div', 'panel-footer');
  const close = el('button', 'btn secondary');
  close.type = 'button';
  close.textContent = 'Close';
  close.addEventListener('click', () => ctx.closePanel());
  footer.appendChild(close);
  content.appendChild(footer);
  root.appendChild(content);
}
