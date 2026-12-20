import { Component, computed, input } from '@angular/core';
import type { EChartsOption } from 'echarts'; // types only: adds nothing to the bundle
import { NgxEchartsDirective } from 'ngx-echarts';

const ANIMATION_MS = 300; // architecture.md §10
// Charts draw on a canvas, so the CSS reduced-motion rule can't reach them: switch it off here.
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Donut: online vs offline. The base options are set once; new numbers go in through [merge],
// so ECharts animates from the old slices to the new ones instead of redrawing from zero.
@Component({
  selector: 'app-status-chart',
  standalone: true,
  imports: [NgxEchartsDirective],
  template: `
    <h2>Status</h2>
    <div echarts class="chart" [options]="options" [merge]="data()"></div>
  `,
  styles: `
    :host {
      display: block;
      height: 360px;
      padding: 16px;
      box-sizing: border-box;
      background: #fff;
      border-radius: 8px;
    }
    h2 {
      margin: 0;
      font-size: 16px;
    }
    .chart {
      height: calc(100% - 24px);
    }
  `,
})
export class StatusChartComponent {
  readonly online = input(0);
  readonly offline = input(0);

  readonly options: EChartsOption = {
    animation: !REDUCED_MOTION,
    animationDuration: ANIMATION_MS,
    animationDurationUpdate: ANIMATION_MS,
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { bottom: 0 },
    series: [{ type: 'pie', radius: ['50%', '75%'], label: { show: false }, data: [] }],
  };

  // Colours from §10; the legend and tooltip also name each slice, so colour is never alone.
  readonly data = computed<EChartsOption>(() => ({
    series: [
      {
        data: [
          { name: 'Online', value: this.online(), itemStyle: { color: '#059669' } },
          { name: 'Offline', value: this.offline(), itemStyle: { color: '#DC2626' } },
        ],
      },
    ],
  }));
}
