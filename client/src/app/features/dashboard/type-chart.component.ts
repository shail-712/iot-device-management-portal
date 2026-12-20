import { Component, computed, input } from '@angular/core';
import type { EChartsOption } from 'echarts'; // types only: adds nothing to the bundle
import { NgxEchartsDirective } from 'ngx-echarts';
import { DEVICE_TYPES, DeviceType } from '../../models/device.model';

const ANIMATION_MS = 300; // architecture.md §10
// Charts draw on a canvas, so the CSS reduced-motion rule can't reach them: switch it off here.
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Bar chart: how many devices of each type. Same [options] + [merge] pattern as the donut.
@Component({
  selector: 'app-type-chart',
  standalone: true,
  imports: [NgxEchartsDirective],
  template: `
    <h2>Devices by type</h2>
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
export class TypeChartComponent {
  readonly byType = input<Record<DeviceType, number> | null>(null);

  readonly options: EChartsOption = {
    animation: !REDUCED_MOTION,
    animationDuration: ANIMATION_MS,
    animationDurationUpdate: ANIMATION_MS,
    tooltip: { trigger: 'axis' },
    grid: { left: 40, right: 16, top: 24, bottom: 32 },
    xAxis: { type: 'category', data: [...DEVICE_TYPES] }, // always the same four bars
    yAxis: { type: 'value', minInterval: 1 }, // whole devices only
    series: [{ type: 'bar', name: 'Devices', barWidth: '50%', color: '#1F7A8C', data: [] }],
  };

  readonly data = computed<EChartsOption>(() => {
    const counts = this.byType();
    return { series: [{ data: DEVICE_TYPES.map((t) => counts?.[t] ?? 0) }] };
  });
}
