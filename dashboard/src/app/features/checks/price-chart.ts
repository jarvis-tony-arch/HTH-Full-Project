import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  ChartConfiguration,
  LinearScale,
  LineController,
  LineElement,
  Point,
  PointElement,
  Tooltip,
} from 'chart.js';
import { BaseChartDirective, provideCharts } from 'ng2-charts';

import { PricePoint } from '../../models/analysis';
import { rupees } from '../../shared/format';

// Chart.js draws on a canvas and can't read CSS variables: HTH's colours.
const CORAL = '#ff8a77';
const GOOD = '#5ed39a';
const USUAL = 'rgba(255, 248, 236, 0.55)';
const LABEL = 'rgba(233, 222, 200, 0.7)';
const GRID = 'rgba(255, 255, 255, 0.08)';

/** "2026-12-02" (an IST day) → a timestamp, kept in UTC so the day never shifts. */
export function dayToMs(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

const DAY_LABEL = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
export const dayLabel = (ms: number) => DAY_LABEL.format(ms);

/** Up to `max` axis labels, on days that have a price, spread evenly, first and last included. */
export function tickDays(xs: readonly number[], max = 6): number[] {
  if (xs.length <= max) return [...xs];
  const step = (xs.length - 1) / (max - 1);
  return [...new Set(Array.from({ length: max }, (_, i) => xs[Math.round(i * step)]))];
}

/**
 * Price over time (one point per day), a dashed line at the usual price and
 * a green dot at the lowest. The x axis is real time, so a gap of two weeks
 * looks like two weeks.
 */
@Component({
  selector: 'hth-price-chart',
  imports: [BaseChartDirective],
  providers: [
    provideCharts({
      registerables: [LineController, LineElement, PointElement, LinearScale, Tooltip],
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="chart">
      <canvas
        baseChart
        type="line"
        [data]="data()"
        [options]="options()"
        role="img"
        [attr.aria-label]="summary()"
      ></canvas>
    </div>
    <p class="legend" aria-hidden="true">
      <span class="key line"></span> Price
      @if (typical() !== null) {
        <span class="key dash"></span> Usual
      }
      @if (lowest()) {
        <span class="key dot"></span> Lowest
      }
    </p>
    <div class="visually-hidden">
      <table>
        <caption>
          Lowest price each day
        </caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Price</th>
          </tr>
        </thead>
        <tbody>
          @for (p of points(); track p.date) {
            <tr>
              <th scope="row">{{ label(p.date) }}</th>
              <td>{{ money(p.price) }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    .chart {
      position: relative;
      height: 220px;
    }
    .legend {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 8px 0 0;
      font-size: 13px;
      color: var(--hth-label);
    }
    .key {
      display: inline-block;
      margin-left: 10px;
    }
    .key:first-child {
      margin-left: 0;
    }
    .line {
      width: 16px;
      height: 3px;
      border-radius: 2px;
      background: ${CORAL};
    }
    .dash {
      width: 16px;
      border-top: 2px dashed ${USUAL};
    }
    .dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: ${GOOD};
    }
  `,
})
export class PriceChart {
  readonly points = input.required<readonly PricePoint[]>();
  readonly typical = input<number | null>(null);
  readonly lowest = input<{ readonly price: number; readonly date: string } | null>(null);

  protected readonly money = rupees;
  protected readonly label = (day: string) => dayLabel(dayToMs(day));

  private readonly xy = computed<Point[]>(() =>
    this.points().map((p) => ({ x: dayToMs(p.date), y: p.price })),
  );

  protected readonly data = computed<ChartConfiguration<'line', Point[]>['data']>(() => {
    const xy = this.xy();
    const typical = this.typical();
    const lowest = this.lowest();
    const datasets: ChartConfiguration<'line', Point[]>['data']['datasets'] = [
      {
        label: 'Price',
        data: xy,
        borderColor: CORAL,
        backgroundColor: CORAL,
        borderWidth: 2.5,
        pointRadius: xy.length > 30 ? 0 : 3,
        pointHoverRadius: 5,
        tension: 0,
      },
    ];
    if (typical !== null && xy.length) {
      datasets.push({
        label: 'Usual',
        data: [
          { x: xy[0].x, y: typical },
          { x: xy[xy.length - 1].x, y: typical },
        ],
        borderColor: USUAL,
        borderDash: [6, 4],
        borderWidth: 1.5,
        pointRadius: 0,
        pointHitRadius: 0,
      });
    }
    if (lowest) {
      datasets.push({
        label: 'Lowest',
        data: [{ x: dayToMs(lowest.date), y: lowest.price }],
        showLine: false,
        pointRadius: 6,
        pointHoverRadius: 7,
        backgroundColor: GOOD,
        borderColor: GOOD,
      });
    }
    return { datasets };
  });

  protected readonly summary = computed(() => {
    const pts = this.points();
    if (!pts.length) return 'No prices yet';
    const first = pts[0];
    const last = pts[pts.length - 1];
    const parts = [
      `Price from ${this.label(first.date)} to ${this.label(last.date)}: ` +
        `${rupees(first.price)} at first, ${rupees(last.price)} most recently`,
    ];
    const typical = this.typical();
    const lowest = this.lowest();
    if (typical !== null) parts.push(`usually ${rupees(typical)}`);
    if (lowest) parts.push(`lowest ${rupees(lowest.price)} on ${this.label(lowest.date)}`);
    return parts.join('; ') + '.';
  });

  protected readonly options = computed<ChartConfiguration<'line', Point[]>['options']>(() => {
    const xs = this.points().map((p) => dayToMs(p.date));
    const day = 86_400_000;
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'nearest', intersect: false },
      scales: {
        x: {
          type: 'linear',
          // A little room either side, so the first and last dots aren't cut in half.
          min: Math.min(...xs) - day / 2,
          max: Math.max(...xs) + day / 2,
          // Labels only on days with a price, not on Chart.js's round numbers.
          afterBuildTicks: (axis) => {
            axis.ticks = tickDays(xs).map((value) => ({ value }));
          },
          ticks: { color: LABEL, callback: (v) => dayLabel(Number(v)) },
          grid: { color: GRID },
        },
        y: {
          grace: '10%',
          ticks: { color: LABEL, maxTicksLimit: 5, callback: (v) => rupees(Number(v)) },
          grid: { color: GRID },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (items) => dayLabel(items[0]?.parsed.x ?? 0),
            label: (ctx) => `${ctx.dataset.label}: ${rupees(ctx.parsed.y ?? 0)}`,
          },
        },
      },
    };
  });
}
