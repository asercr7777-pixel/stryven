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
    backgroundColor: 'rgb(var(--bg-elevated-1))',
    border: '1px solid rgb(var(--line-hairline) / 0.2)',
    borderRadius: 6,
    color: 'rgb(var(--ink-100))',
    fontSize: 12,
    fontFamily: 'JetBrains Mono, monospace',
  },
  labelStyle: { color: 'rgb(var(--ink-400))' },
};

export function AnalyticsCharts({ chartData, range, onRangeChange }: AnalyticsChartsProps) {
  return (
    <section className="border border-white/[0.1] rounded-md bg-elevated1/65 overflow-hidden">
      <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08]">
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

      {/* Hairline 2x2 Quadrant Chart Grid (Zero nested boxes) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 divide-white/[0.08]">
        <div className="p-5 space-y-3 lg:border-b lg:border-r border-white/[0.08]">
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

        <div className="p-5 space-y-3 lg:border-b border-white/[0.08]">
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
                <Bar dataKey="tasks" name="Quests" fill="rgb(var(--accent-sec-400))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 space-y-3 lg:border-r border-white/[0.08]">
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
                <Bar dataKey="workouts" name="Sessions" fill="#fb7185" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 space-y-3">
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
