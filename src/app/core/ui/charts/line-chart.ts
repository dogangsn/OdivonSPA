import { Component, input } from '@angular/core';
import { ApexAxisChartSeries, NgxApexchartsModule } from 'ngx-apexcharts';

/** Gradient area/line chart matching the "Son 7 Gün — Gelir/Gider" / "Günlük Prim Trendi" mockup style. */
@Component({
  selector: 'app-line-chart',
  standalone: true,
  imports: [NgxApexchartsModule],
  template: `
    <apx-chart
      [series]="series()"
      [chart]="{ type: 'area', height: height(), fontFamily: 'Plus Jakarta Sans, sans-serif', toolbar: { show: false } }"
      [xaxis]="{ categories: categories(), labels: { style: { fontSize: '11px' } } }"
      [yaxis]="{
        min: 0,
        forceNiceScale: true,
        labels: { style: { fontSize: '11px' }, formatter: formatAxis },
      }"
      [colors]="colors()"
      [stroke]="{ curve: 'smooth', width: 2 }"
      [dataLabels]="{ enabled: false }"
      [fill]="{ type: 'gradient', gradient: { opacityFrom: 0.35, opacityTo: 0.02 } }"
      [legend]="{ show: series().length > 1, position: 'top', fontSize: '12px' }"
      [grid]="{ borderColor: 'rgba(148,163,184,0.2)', strokeDashArray: 4 }"
      [markers]="{ size: categories().length <= 2 ? 5 : 0, strokeWidth: 2, hover: { size: 6 } }"
      [tooltip]="{ y: { formatter: formatTooltip } }"
    ></apx-chart>
  `,
})
export class LineChart {
  readonly series = input.required<ApexAxisChartSeries>();
  readonly categories = input.required<string[]>();
  readonly colors = input<string[]>(['#22c55e', '#f43f5e']);
  readonly height = input<number>(260);

  /** Compact axis labels (12.500 → 12,5B) so large lira amounts don't crowd the chart. */
  protected readonly formatAxis = (value: number) =>
    new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

  protected readonly formatTooltip = (value: number) =>
    new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(value);
}
