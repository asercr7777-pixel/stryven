import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Clock3, Dumbbell, Target, Zap } from 'lucide-react';
import { SegmentedTabs } from '../ui/SegmentedTabs';

export interface ChartRow {
  date: string;
  label: string;
  xp: number;
  tasks: number;
  workouts: number;
  minutes: number;
}

interface AnalyticsChartsProps {
  chartData: ChartRow[];
  range: '7' | '14' | '30';
  onRangeChange: (next: '7' | '14' | '30') => void;
}

const tooltipStyle = {
  contentStyle: {
    backgroundColor: '#0d111a',
    border: '1px solid rgba(255,255,255,0.14)',
    borderRadius: 12,
    color: '#f4f7ff',
    fontSize: 12,
  },
  labelStyle: { color: '#94a3b8' },
};

export function AnalyticsCharts({ chartData, range, onRangeChange }: AnalyticsChartsProps) {
  return (
    <section className="sv-panel p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow-label text-accent-400">Performance Charts</p>
          <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Activity Timeline</h2>
          <p className="text-xs text-ink-400 mt-0.5">All series reflect saved logs from the selected window.</p>
        </div>
        <SegmentedTabs
          ariaLabel="Analytics time range"
          value={range}
          onChange={onRangeChange}
          items={[
            { id: '7', label: '7D' },
            { id: '14', label: '14D' },
            { id: '30', label: '30D' },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="sv-well p-4 space-y-2">
          <h3 className="font-display text-sm font-bold text-ink-100 flex items-center gap-2">
            <Zap size={14} className="text-accent-400" /> XP Earned
          </h3>
          <div className="h-[205px]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="evXpFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgb(var(--accent-500))" stopOpacity={0.36} />
                    <stop offset="100%" stopColor="rgb(var(--accent-500))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis width={42} tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="xp"
                  name="XP"
                  stroke="rgb(var(--accent-400))"
                  strokeWidth={2}
                  fill="url(#evXpFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="sv-well p-4 space-y-2">
          <h3 className="font-display text-sm font-bold text-ink-100 flex items-center gap-2">
            <Target size={14} className="text-accent-sec-400" /> Quests Completed
          </h3>
          <div className="h-[205px]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={chartData}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis width={34} allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="tasks" name="Quests" fill="rgb(var(--accent-sec-400))" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="sv-well p-4 space-y-2">
          <h3 className="font-display text-sm font-bold text-ink-100 flex items-center gap-2">
            <Dumbbell size={14} className="text-danger-400" /> Training Sessions
          </h3>
          <div className="h-[205px]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={chartData}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis width={34} allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="workouts" name="Sessions" fill="#fb7185" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="sv-well p-4 space-y-2">
          <h3 className="font-display text-sm font-bold text-ink-100 flex items-center gap-2">
            <Clock3 size={14} className="text-emerald-400" /> Training Duration (min)
          </h3>
          <div className="h-[205px]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={chartData}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis width={36} tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltipStyle} />
                <Line type="monotone" dataKey="minutes" name="Minutes" stroke="#34d399" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}

export default AnalyticsCharts;
