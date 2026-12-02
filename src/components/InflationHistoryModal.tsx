import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
} from 'recharts';
import { X, TrendingUp, CheckCircle2, Sparkles, Info } from 'lucide-react';
import { useTheme } from '../ThemeContext';
import { trackEvent } from '../analytics';

interface InflationHistoryModalProps {
  currentInflationRate: number;
  onApplyRate: (rate: number) => void;
  onClose: () => void;
}

// US Bureau of Labor Statistics (BLS) CPI-U Annual Average Inflation (%) over the past 30 years
export const US_INFLATION_30_YEARS = [
  { year: 1996, rate: 3.0 },
  { year: 1997, rate: 2.3 },
  { year: 1998, rate: 1.6 },
  { year: 1999, rate: 2.2 },
  { year: 2000, rate: 3.4 },
  { year: 2001, rate: 2.8 },
  { year: 2002, rate: 1.6 },
  { year: 2003, rate: 2.3 },
  { year: 2004, rate: 2.7 },
  { year: 2005, rate: 3.4 },
  { year: 2006, rate: 3.2 },
  { year: 2007, rate: 2.8 },
  { year: 2008, rate: 3.8 },
  { year: 2009, rate: -0.4 },
  { year: 2010, rate: 1.6 },
  { year: 2011, rate: 3.2 },
  { year: 2012, rate: 2.1 },
  { year: 2013, rate: 1.5 },
  { year: 2014, rate: 1.6 },
  { year: 2015, rate: 0.1 },
  { year: 2016, rate: 1.3 },
  { year: 2017, rate: 2.1 },
  { year: 2018, rate: 2.4 },
  { year: 2019, rate: 1.8 },
  { year: 2020, rate: 1.2 },
  { year: 2021, rate: 4.7 },
  { year: 2022, rate: 8.0 },
  { year: 2023, rate: 4.1 },
  { year: 2024, rate: 2.9 },
  { year: 2025, rate: 2.6 },
];

export const RECOMMENDED_INFLATION_RATE = 2.5;

export const InflationHistoryModal: React.FC<InflationHistoryModalProps> = ({
  currentInflationRate,
  onApplyRate,
  onClose,
}) => {
  const { isDark } = useTheme();
  const chartGridColor = isDark ? '#1e293b' : '#e2e8f0';
  const chartAxisColor = isDark ? '#94a3b8' : '#475569';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    borderColor: isDark ? '#334155' : '#cbd5e1',
    color: isDark ? '#f8fafc' : '#0f172a',
    borderRadius: '0.75rem',
    fontSize: '12px',
  };

  const avg30Yr = Number(
    (
      US_INFLATION_30_YEARS.reduce((sum, d) => sum + d.rate, 0) /
      US_INFLATION_30_YEARS.length
    ).toFixed(2)
  );

  const last10Years = US_INFLATION_30_YEARS.slice(-10);
  const avg10Yr = Number(
    (
      last10Years.reduce((sum, d) => sum + d.rate, 0) / last10Years.length
    ).toFixed(2)
  );

  const chartData = US_INFLATION_30_YEARS.map((item) => ({
    ...item,
    avg30Yr,
  }));

  const presets = [
    {
      label: 'Recommended 30-Year Baseline',
      rate: RECOMMENDED_INFLATION_RATE,
      badge: 'Recommended',
      description: `Matches the 30-year US CPI average (${avg30Yr}%) rounded to 2.5%`,
      highlight: true,
    },
    {
      label: 'Exact 30-Year CPI Average',
      rate: avg30Yr,
      badge: '30-Yr Mean',
      description: 'Arithmetic mean of US CPI-U from 1996 to 2025',
      highlight: false,
    },
    {
      label: 'Recent 10-Year Average',
      rate: avg10Yr,
      badge: '10-Yr Mean',
      description: 'Includes the 2021–2023 post-pandemic inflation spike',
      highlight: false,
    },
    {
      label: 'Conservative FatFIRE Buffer',
      rate: 3.0,
      badge: 'Conservative',
      description: 'Stress-test healthcare, college & lifestyle creep',
      highlight: false,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-6 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-amber-400" />
              <h2 className="text-lg font-bold text-white">
                US Historical Inflation (Past 30 Years: 1996–2025)
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Annual U.S. Consumer Price Index (CPI-U) inflation rate. Click the recommended rate below (or any preset/bar) to apply it to your retirement plan.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Recommended Value Callout Banner (Clickable to Apply) */}
        <div
          onClick={() => {
            trackEvent('inflation_preset_apply', {
              source: 'recommended_banner',
              applied_rate: RECOMMENDED_INFLATION_RATE,
              previous_rate: currentInflationRate,
            });
            onApplyRate(RECOMMENDED_INFLATION_RATE);
            onClose();
          }}
          className="group cursor-pointer rounded-2xl bg-gradient-to-r from-indigo-950/90 via-slate-900 to-emerald-950/80 border-2 border-emerald-500/60 hover:border-emerald-400 p-4 transition flex flex-wrap items-center justify-between gap-4 shadow-lg"
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Recommended Long-Term Retirement Assumption
            </div>
            <div className="text-xl font-bold text-white flex items-baseline gap-3">
              <span>{RECOMMENDED_INFLATION_RATE}% / year</span>
              <span className="text-xs font-normal text-slate-300">
                (30-Year Historical US Average: <strong className="text-amber-300">{avg30Yr}%</strong> • Fed Target: <strong className="text-sky-300">2.0%</strong>)
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Over the last 30 years, US inflation averaged {avg30Yr}% despite the 2008 energy spike and 2021–2022 supply shock. Financial planners typically recommend <strong className="text-white">2.5%</strong> for multi-decade real-dollar retirement projections.
            </p>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              trackEvent('inflation_preset_apply', {
                source: 'recommended_button',
                applied_rate: RECOMMENDED_INFLATION_RATE,
                previous_rate: currentInflationRate,
              });
              onApplyRate(RECOMMENDED_INFLATION_RATE);
              onClose();
            }}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 group-hover:bg-emerald-500 text-white text-sm font-semibold transition flex items-center gap-2 shadow-md cursor-pointer shrink-0"
          >
            <CheckCircle2 className="w-4 h-4" />
            Apply Recommended ({RECOMMENDED_INFLATION_RATE}%)
          </button>
        </div>

        {/* 30-Year US Inflation Graph */}
        <div className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>US CPI-U Annual Inflation Rate (%) — Click any year bar to use that rate</span>
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-amber-400 inline-block" />
                30-Yr Avg ({avg30Yr}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-sky-400 inline-block" />
                Fed Target (2.0%)
              </span>
            </div>
          </div>

          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={chartData}
                margin={{ top: 15, right: 15, left: 0, bottom: 5 }}
                onClick={(state) => {
                  if (state && state.activePayload && state.activePayload[0]) {
                    const clickedRate = state.activePayload[0].payload.rate;
                    const clickedYear = state.activePayload[0].payload.year;
                    if (typeof clickedRate === 'number' && clickedRate >= 0) {
                      trackEvent('inflation_preset_apply', {
                        source: 'history_bar',
                        applied_rate: clickedRate,
                        previous_rate: currentInflationRate,
                        selected_year: clickedYear,
                      });
                      onApplyRate(clickedRate);
                      onClose();
                    }
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
                <XAxis
                  dataKey="year"
                  stroke={chartAxisColor}
                  tick={{ fontSize: 11, fill: chartAxisColor }}
                />
                <YAxis
                  stroke={chartAxisColor}
                  tick={{ fontSize: 11, fill: chartAxisColor }}
                  tickFormatter={(v) => `${v}%`}
                  domain={[-1, 9]}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: number, name: string) => {
                    if (name === 'avg30Yr') return [`${value}%`, '30-Year Average'];
                    return [`${value}%`, 'US CPI Inflation (Click to apply)'];
                  }}
                  labelFormatter={(year) => `Year ${year}`}
                />
                <ReferenceLine
                  y={2.0}
                  stroke="#38bdf8"
                  strokeDasharray="4 4"
                />
                <Bar
                  dataKey="rate"
                  name="US CPI Inflation"
                  radius={[4, 4, 0, 0]}
                  className="cursor-pointer"
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.year}
                      fill={
                        entry.rate >= 4.0
                          ? '#f43f5e'
                          : entry.rate < 0
                          ? '#38bdf8'
                          : '#6366f1'
                      }
                    />
                  ))}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="avg30Yr"
                  stroke="#fbbf24"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Preset Selection Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {presets.map((p) => {
            const isSelected = Math.abs(currentInflationRate - p.rate) < 0.01;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  trackEvent('inflation_preset_apply', {
                    source: 'preset_card',
                    preset_label: p.badge,
                    applied_rate: p.rate,
                    previous_rate: currentInflationRate,
                  });
                  onApplyRate(p.rate);
                  onClose();
                }}
                className={`text-left p-3.5 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-indigo-950/80 border-indigo-400 ring-1 ring-indigo-400'
                    : p.highlight
                    ? 'bg-slate-950/90 border-emerald-500/50 hover:border-emerald-400'
                    : 'bg-slate-950/70 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-lg font-bold font-mono text-white">
                      {p.rate}%
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                        p.highlight
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {p.badge}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-200 mt-1">
                    {p.label}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {p.description}
                  </div>
                </div>
                <div className="mt-3 text-[11px] font-medium text-indigo-400 flex items-center gap-1">
                  <Info className="w-3 h-3" />
                  {isSelected ? 'Currently active' : 'Click to apply'}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
