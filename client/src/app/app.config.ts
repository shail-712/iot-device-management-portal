import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig } from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter } from '@angular/router';
import { provideEchartsCore } from 'ngx-echarts';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth.interceptor';

// ECharts is downloaded only when the first chart is drawn, and only the parts we use
// (donut + bar), not the whole library (PRD §7 risk: bundle size).
const loadEcharts = async () => {
  const [echarts, charts, components, renderers] = await Promise.all([
    import('echarts/core'),
    import('echarts/charts'),
    import('echarts/components'),
    import('echarts/renderers'),
  ]);
  echarts.use([
    charts.PieChart,
    charts.BarChart,
    components.GridComponent,
    components.LegendComponent,
    components.TooltipComponent,
    renderers.CanvasRenderer,
  ]);
  return echarts;
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    // Material's own animations (dialogs, ripples) switch off under reduced motion too.
    provideAnimationsAsync(
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 'noop' : 'animations',
    ),
    provideHttpClient(withInterceptors([authInterceptor])), // every request passes the interceptor
    provideEchartsCore({ echarts: loadEcharts }),
  ],
};
