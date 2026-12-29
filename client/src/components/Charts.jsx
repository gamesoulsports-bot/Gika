import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend, Filler } from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend, Filler);
ChartJS.defaults.font.family = 'Inter, system-ui, sans-serif';
ChartJS.defaults.font.size = 11;
ChartJS.defaults.color = '#5f5f5f';

export const PALETTE = ['#111111', '#E8C547', '#8C8C8C', '#B8901A', '#4A4A4A', '#F3DF8C', '#C9C9C9'];

const base = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#f3efdf' } } },
};

export function LineChart({ labels, series, yPercent }) {
  return (
    <div className="chart-box">
      <Line
        data={{
          labels,
          datasets: series.map((s, i) => ({ label: s.label, data: s.data, borderColor: PALETTE[i], backgroundColor: PALETTE[i] + '22', fill: series.length === 1, tension: 0.25, pointRadius: 3, spanGaps: true })),
        }}
        options={{
          ...base,
          plugins: { legend: { display: series.length > 1, position: 'bottom' } },
          scales: { ...base.scales, y: { ...base.scales.y, beginAtZero: false, ticks: yPercent ? { callback: (v) => v + '%' } : {} } },
        }}
      />
    </div>
  );
}

export function BarChart({ labels, series, stacked, horizontal, colors }) {
  return (
    <div className="chart-box">
      <Bar
        data={{ labels, datasets: series.map((s, i) => ({ label: s.label, data: s.data, backgroundColor: s.color || colors?.[i] || PALETTE[i], borderRadius: 4, maxBarThickness: 36 })) }}
        options={{
          ...base,
          indexAxis: horizontal ? 'y' : 'x',
          plugins: { legend: { display: series.length > 1, position: 'bottom' } },
          scales: { x: { stacked, grid: { display: false }, ticks: { precision: 0 } }, y: { stacked, beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#f3efdf' } } },
        }}
      />
    </div>
  );
}

export function DoughnutChart({ items }) {
  const nonZero = items.filter((i) => i.value > 0);
  if (!nonZero.length) return <div className="empty">Sem dados no momento.</div>;
  return (
    <div className="chart-box">
      <Doughnut
        data={{ labels: nonZero.map((i) => i.label), datasets: [{ data: nonZero.map((i) => i.value), backgroundColor: PALETTE, borderWidth: 2, borderColor: '#fff' }] }}
        options={{ responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'right' } } }}
      />
    </div>
  );
}
