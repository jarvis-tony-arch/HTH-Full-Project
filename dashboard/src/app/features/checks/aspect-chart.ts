import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  BarController,
  BarElement,
  CategoryScale,
  ChartConfiguration,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { BaseChartDirective, provideCharts } from 'ng2-charts';

import { AnalysisResult, Aspect } from '../../models/analysis';

export interface AspectRow {
  readonly key: string;
  readonly label: string;
  /** Share of buyers happy with it, 0–1, balanced by star rating (as in the app). */
  readonly share: number;
  /** Reviews that praise or criticise it. */
  readonly rated: number;
  readonly aspect: Aspect;
}

/** Topics that stay even when product-specific ones exist (web-shared/result-view.js). */
const ALWAYS_BROAD = new Set(['value', 'delivery', 'authenticity', 'durability']);
/** Fewer rated mentions than this is too little to show a percentage. */
export const MIN_RATED = 3;

/**
 * The same topics, in the same order, as "What buyers say" in the app and on
 * the website: product-specific topics first, then the broad ones.
 */
export function aspectRows(r: Pick<AnalysisResult, 'aspects' | 'details'>): AspectRow[] {
  const details = r.details ?? [];
  const rated = (a: Aspect) => (a.positive || 0) + (a.negative || 0);
  const row = (key: string, a: Aspect): AspectRow => ({
    key,
    label: a.label,
    share: a.positive_share ?? (rated(a) ? a.positive / rated(a) : 0),
    rated: rated(a),
    aspect: a,
  });
  const broad = Object.entries(r.aspects ?? {})
    .filter(([k, a]) => rated(a) >= MIN_RATED && (!details.length || ALWAYS_BROAD.has(k)))
    .sort(([, a], [, b]) => (b.mentions || 0) - (a.mentions || 0))
    .map(([k, a]) => row(k, a));
  return [
    ...details.filter((a) => rated(a) >= MIN_RATED).map((a) => row(`d:${a.key}`, a)),
    ...broad,
  ];
}

// Chart.js draws on a canvas and can't read CSS variables: HTH's verdict colours.
const GOOD = '#5ed39a';
const CAUTION = '#f5be5b';
const BAD = '#ff7b8a';
const LABEL = 'rgba(233, 222, 200, 0.7)';
const GRID = 'rgba(255, 255, 255, 0.08)';

/** Same thresholds as the app's Ask answers. */
export function shareColor(share: number): string {
  return share >= 0.6 ? GOOD : share > 0.4 ? CAUTION : BAD;
}

/**
 * "What buyers say": one bar per topic, the percentage of buyers happy with
 * it. Screen readers get the same numbers as a table, since a canvas has no
 * text inside it.
 */
@Component({
  selector: 'hth-aspect-chart',
  imports: [BaseChartDirective],
  // Only the Chart.js parts this chart uses, and only in this lazy page.
  providers: [
    provideCharts({
      registerables: [BarController, BarElement, CategoryScale, LinearScale, Tooltip],
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="chart" [style.height.px]="height()">
      <canvas
        baseChart
        type="bar"
        [data]="data()"
        [options]="options()"
        role="img"
        [attr.aria-label]="summary()"
      ></canvas>
    </div>
    <!-- A table ignores width: 1px, so the wrapper does the hiding. -->
    <div class="visually-hidden">
      <table>
        <caption>
          How happy buyers are with each topic
        </caption>
        <thead>
          <tr>
            <th scope="col">Topic</th>
            <th scope="col">Buyers happy</th>
            <th scope="col">Reviews mentioning it</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.key) {
            <tr>
              <th scope="row">{{ row.label }}</th>
              <td>{{ percent(row.share) }}%</td>
              <td>{{ row.rated }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    .chart {
      position: relative;
    }
  `,
})
export class AspectChart {
  readonly rows = input.required<readonly AspectRow[]>();

  protected readonly height = computed(() => 48 + this.rows().length * 36);
  protected readonly percent = (share: number) => Math.round(share * 100);

  protected readonly data = computed<ChartConfiguration<'bar'>['data']>(() => ({
    labels: this.rows().map((r) => r.label),
    datasets: [
      {
        label: 'Buyers happy',
        data: this.rows().map((r) => this.percent(r.share)),
        backgroundColor: this.rows().map((r) => shareColor(r.share)),
        borderRadius: 4,
        maxBarThickness: 22,
        // So a 0% topic still shows a sliver of red instead of nothing.
        minBarLength: 4,
      },
    ],
  }));

  protected readonly summary = computed(
    () =>
      'How happy buyers are with each topic: ' +
      this.rows()
        .map((r) => `${r.label} ${this.percent(r.share)}% from ${r.rated} reviews`)
        .join('; '),
  );

  protected readonly options = computed<ChartConfiguration<'bar'>['options']>(() => {
    const rows = this.rows();
    return {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: {
        x: {
          min: 0,
          max: 100,
          ticks: { color: LABEL, callback: (v) => `${v}%` },
          grid: { color: GRID },
          title: { display: true, text: 'Buyers happy with it', color: LABEL },
        },
        y: { ticks: { color: LABEL }, grid: { display: false } },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.parsed.x}% happy · ${rows[ctx.dataIndex]?.rated ?? 0} reviews`,
          },
        },
      },
    };
  });
}
