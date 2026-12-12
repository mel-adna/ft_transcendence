import { useMemo, useRef, useState } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  List,
  CheckCircle,
  Clock,
  Layers,
  CheckSquare,
  Activity,
  UserX,
  PieChart as PieIcon,
  BarChart3,
  TrendingUp,
  Users,
  FileDown,
  Loader2,
} from 'lucide-react';
import { useWorkspaceStats } from './useWorkspaceStats';
import { buildActivityFeed } from './activityLog';
import Avatar from '../../components/Avatar';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Spinner from '../../components/Spinner';
import interLatinUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';

const CHART_HEIGHT = 240;

// The charts and the PDF export need plain colour values, so they are read from the design
// tokens in index.css once the page is styled. The values below are only used if a token is
// missing.
const TOKEN_FALLBACK = {
  accent: '#3B82F6',
  ink: '#ededed',
  muted: '#8f8f8f',
  line: '#262626',
  panel: '#111111',
  canvas: '#0a0a0a',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
};

// Darkest step of the neutral ramp the status and priority charts share. It keeps 3:1 against
// the panel, so the faintest mark is still readable.
const RAMP_FAINT = '#606060';

// The PDF export draws the dashboard inside an image, where the page's fonts are not
// available. Handing it Inter keeps every text the same width as on screen, so nothing wraps
// or gets cut in the PDF.
let exportFontCss = null;

async function loadExportFontCss() {
  if (exportFontCss) return exportFontCss;
  const blob = await (await fetch(interLatinUrl)).blob();
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  exportFontCss = `@font-face{font-family:'Inter Variable';font-style:normal;font-weight:100 900;src:url(${dataUrl}) format('woff2');}`;
  return exportFontCss;
}

function readChartTokens() {
  const styles = getComputedStyle(document.documentElement);
  const token = (name, fallback) => styles.getPropertyValue(name).trim() || fallback;
  return {
    accent: token('--color-primary', TOKEN_FALLBACK.accent),
    ink: token('--color-ink', TOKEN_FALLBACK.ink),
    muted: token('--color-muted', TOKEN_FALLBACK.muted),
    line: token('--color-card', TOKEN_FALLBACK.line),
    panel: token('--color-panel', TOKEN_FALLBACK.panel),
    canvas: token('--color-canvas', TOKEN_FALLBACK.canvas),
    mono: token('--font-mono', TOKEN_FALLBACK.mono),
  };
}

const RANGE_OPTIONS = [
  { value: 7, label: '7 Days' },
  { value: 14, label: '14 Days' },
  { value: 30, label: '30 Days' },
  { value: 0, label: 'All Time' },
];

const STATUS_FILTERS = [
  { value: 'TODO', label: 'To Do' },
  { value: 'DOING', label: 'In Progress' },
  { value: 'DONE', label: 'Done' },
];

const PRIORITY_FILTERS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
];

const NO_FILTERS = { status: '', priority: '', assigneeId: '' };

const controlClass =
  'rounded-lg border border-muted/25 bg-canvas px-2 py-1 text-xs font-medium text-white focus:border-primary focus:outline-none';

const tileClass = 'min-w-0 rounded-xl border border-card bg-panel';

const scrollClass = '[scrollbar-color:var(--color-card)_transparent] [scrollbar-width:thin]';

function toDateInput(date) {
  return date.toLocaleDateString('en-CA');
}

const TONE_STYLE = {
  done: 'border-success/30 bg-success/10 text-success',
  active: 'border-muted/30 bg-white/5 text-body',
  danger: 'border-danger/30 bg-danger/10 text-danger',
  neutral: 'border-muted/30 bg-muted/10 text-muted',
};

function formatRelativeTime(value) {
  if (!value) return '';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '';
  const diffMs = Math.max(0, Date.now() - then);
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function StatCard({ icon: Icon, label, value, note, className = '' }) {
  return (
    <div className={`${tileClass} flex min-h-[104px] flex-col justify-between p-4 sm:p-5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-medium text-muted">{label}</span>
        <Icon size={15} className="shrink-0 text-muted" />
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <span className="text-[28px] font-semibold leading-none tracking-tight text-white">
          {typeof value === 'number' ? value.toLocaleString() : value}
        </span>
        {note ? <span className="truncate font-mono text-[11px] text-muted">{note}</span> : null}
      </div>
    </div>
  );
}

function Meter({ percent, label, className = '' }) {
  const width = Math.min(100, Math.max(0, Number(percent) || 0));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={width}
      className={`h-1.5 overflow-hidden rounded-full bg-primary/20 ${className}`}
    >
      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${width}%` }} />
    </div>
  );
}

function TileHeader({ icon: Icon, title, note }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div className="flex items-center gap-2">
        {Icon ? <Icon size={16} className="shrink-0 text-muted" /> : null}
        <h3 className="whitespace-nowrap text-sm font-semibold text-white">{title}</h3>
      </div>
      {note ? <span className="code-comment text-[11px] text-muted">{note}</span> : null}
    </div>
  );
}

function FilterSelect({ label, allLabel, value, options, onChange, className = '' }) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={label}
      className={`${controlClass} ${className}`}
    >
      <option value="">{allLabel}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>{option.label}</option>
      ))}
    </select>
  );
}

function ChartLegend({ items, total }) {
  return (
    <div className="mt-4 grid grid-cols-3 gap-2 border-t border-card pt-3 text-center">
      {items.map((item) => (
        <div key={item.key} className="flex flex-col items-center">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-[2px]" style={{ backgroundColor: item.color }} />
            <span className="whitespace-nowrap text-[11px] font-medium text-muted">{item.name}</span>
          </div>
          <span className="mt-1 text-sm font-semibold text-white">{item.value}</span>
          <span className="font-mono text-[10px] text-muted">{Math.round((item.value / total) * 100)}%</span>
        </div>
      ))}
    </div>
  );
}

function tasksLabel(count) {
  return `${count} task${count === 1 ? '' : 's'}`;
}

function labelOf(options, value) {
  return options.find((option) => option.value === value)?.label;
}

export default function StatsDashboard({
  workspaceId,
  activityLogs,
  activityLoading,
  activityError,
  onRetryActivity,
}) {
  const [range, setRange] = useState(7);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [filters, setFilters] = useState(NO_FILTERS);
  const [filtersWorkspaceId, setFiltersWorkspaceId] = useState(workspaceId);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const dashboardRef = useRef(null);
  const chart = useMemo(() => readChartTokens(), []);
  const ramp = [RAMP_FAINT, chart.muted, chart.ink];

  const axisProps = {
    stroke: chart.muted,
    tick: { fill: chart.muted, fontSize: 11, fontFamily: chart.mono },
    tickLine: false,
    axisLine: false,
  };
  const tooltipProps = {
    contentStyle: {
      background: chart.panel,
      border: `1px solid ${chart.line}`,
      borderRadius: '8px',
      padding: '8px 10px',
      fontSize: 12,
    },
    labelStyle: { color: chart.muted, fontFamily: chart.mono, fontSize: 11 },
    itemStyle: { color: chart.ink },
  };

  if (filtersWorkspaceId !== workspaceId) {
    setFiltersWorkspaceId(workspaceId);
    setFilters(NO_FILTERS);
  }

  const params = useMemo(
    () => ({
      ...(range === 'custom' ? { from, to } : { days: range }),
      status: filters.status || undefined,
      priority: filters.priority || undefined,
      assigneeId: filters.assigneeId || undefined,
    }),
    [range, from, to, filters],
  );

  const {
    stats,
    loading: statsLoading,
    error: statsError,
    reload: reloadStats,
  } = useWorkspaceStats(workspaceId, params);

  function selectCustomRange() {
    if (!from) {
      const start = new Date();
      start.setDate(start.getDate() - 6);
      setFrom(toDateInput(start));
      setTo(toDateInput(new Date()));
    }
    setRange('custom');
  }

  function updateFilter(name, value) {
    setFilters((previous) => ({ ...previous, [name]: value }));
  }

  function clearFilters() {
    setFilters(NO_FILTERS);
  }

  async function handleExportPdf() {
    const node = dashboardRef.current;
    if (!node) return;
    setExporting(true);
    setExportError(false);
    try {
      const [{ toJpeg }, { jsPDF }, fontEmbedCSS] = await Promise.all([
        import('html-to-image'),
        import('jspdf'),
        loadExportFontCss().catch(() => null),
      ]);
      const width = node.offsetWidth;
      const height = node.offsetHeight;
      const image = await toJpeg(node, {
        width,
        height,
        backgroundColor: chart.canvas,
        pixelRatio: 2,
        quality: 0.92,
        cacheBust: false,
        imagePlaceholder:
          'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30"><circle cx="15" cy="15" r="15" fill="%23262626"/></svg>',
        filter: (element) => element.dataset?.pdfIgnore === undefined,
        skipFonts: true,
        ...(fontEmbedCSS ? { fontEmbedCSS } : {}),
      });
      const pdf = new jsPDF({
        orientation: width > height ? 'landscape' : 'portrait',
        unit: 'px',
        format: [width, height],
      });
      pdf.addImage(image, 'JPEG', 0, 0, width, height);
      pdf.save('team-pulse-analytics.pdf');
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  }

  const activity = useMemo(() => buildActivityFeed(activityLogs), [activityLogs]);

  const totalTasks = stats.totalTasks ?? 0;
  const completedCount = stats.completedCount ?? 0;
  const inProgressCount = stats.inProgressCount ?? 0;
  const backlogCount = stats.backlogCount ?? stats.todoCount ?? 0;
  const completionRate = stats.completionRate ?? 0;
  const tasksCompletedInPeriod = stats.tasksCompletedInPeriod ?? 0;
  const averageCompletedPerDay = stats.averageCompletedPerDay ?? 0;

  const statusDist = stats.statusDistribution ?? {};
  const statusData = [
    { key: 'TODO', name: 'To Do', value: statusDist.todo ?? 0, color: ramp[0] },
    { key: 'DOING', name: 'In Progress', value: statusDist.inProgress ?? 0, color: ramp[1] },
    { key: 'DONE', name: 'Done', value: statusDist.completed ?? 0, color: ramp[2] },
  ];

  const priorityDist = stats.priorityDistribution ?? {};
  const priorityData = [
    { key: 'LOW', name: 'Low', value: priorityDist.low ?? 0, color: ramp[0] },
    { key: 'MEDIUM', name: 'Medium', value: priorityDist.medium ?? 0, color: ramp[1] },
    { key: 'HIGH', name: 'High', value: priorityDist.high ?? 0, color: ramp[2] },
  ];

  const memberStats = stats.memberStats ?? [];
  const memberOptions = memberStats
    .filter((member) => member.userId != null)
    .map((member) => ({ value: member.userId, label: member.name }));

  const rangeLabel =
    range === 'custom'
      ? `${from} to ${to}`
      : RANGE_OPTIONS.find((opt) => opt.value === range)?.label ?? `${range} Days`;

  const filterLabel =
    [
      labelOf(STATUS_FILTERS, filters.status),
      labelOf(PRIORITY_FILTERS, filters.priority),
      labelOf(memberOptions, filters.assigneeId),
    ]
      .filter(Boolean)
      .join(' · ') || 'All tasks';

  return (
    <div ref={dashboardRef} className="grid grid-cols-2 gap-3 text-left sm:gap-4 lg:grid-cols-6">
      <div className={`${tileClass} col-span-full flex flex-col gap-3 px-4 py-3 sm:px-5 sm:py-4`}>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white sm:text-base">Performance Metrics</h2>
            <p className="code-comment mt-1 text-xs text-muted">
              Viewing workspace data for <span className="font-medium text-white">{rangeLabel}</span>
              {' · '}
              <span className="font-medium text-body">{filterLabel}</span>
            </p>
          </div>
          <div data-pdf-ignore className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <div className="flex flex-wrap items-center gap-0.5 rounded-lg border border-card bg-canvas p-0.5">
              {[...RANGE_OPTIONS, { value: 'custom', label: 'Custom' }].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => (option.value === 'custom' ? selectCustomRange() : setRange(option.value))}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    range === option.value ? 'bg-card text-white' : 'text-muted hover:text-white'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {range === 'custom' && (
              <div className="flex items-center gap-1.5 text-xs text-muted">
                <input
                  type="date"
                  value={from}
                  max={to}
                  onChange={(event) => event.target.value && setFrom(event.target.value)}
                  aria-label="Start date"
                  className={`${controlClass} font-mono`}
                />
                <span>to</span>
                <input
                  type="date"
                  value={to}
                  min={from}
                  onChange={(event) => event.target.value && setTo(event.target.value)}
                  aria-label="End date"
                  className={`${controlClass} font-mono`}
                />
              </div>
            )}
          </div>
        </div>

        <div data-pdf-ignore className="flex flex-wrap items-center gap-2">
          <FilterSelect
            label="Filter by status"
            allLabel="All statuses"
            value={filters.status}
            options={STATUS_FILTERS}
            onChange={(value) => updateFilter('status', value)}
          />
          <FilterSelect
            label="Filter by priority"
            allLabel="All priorities"
            value={filters.priority}
            options={PRIORITY_FILTERS}
            onChange={(value) => updateFilter('priority', value)}
          />
          <FilterSelect
            label="Filter by member"
            allLabel="All members"
            value={filters.assigneeId}
            options={memberOptions}
            onChange={(value) => updateFilter('assigneeId', value)}
            className="max-w-[11rem]"
          />
          {(filters.status || filters.priority || filters.assigneeId) && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-muted transition-colors hover:text-white cursor-pointer"
            >
              Clear
            </button>
          )}
          <div className="flex items-center gap-2 sm:ml-auto">
            {exportError && <span className="text-xs text-danger">PDF export failed</span>}
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-muted/30 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {exporting ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13} />}
              <span>Export PDF</span>
            </button>
          </div>
        </div>
      </div>

      {statsError && (
        <div className={`${tileClass} col-span-full p-5`}>
          <ErrorState
            title="Could not load analytics"
            error={statsError}
            onRetry={() => reloadStats()}
          />
        </div>
      )}

      <div className={`${tileClass} col-span-2 flex flex-col justify-between gap-6 p-5 sm:p-6 lg:row-span-2`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-muted">Completion Rate</span>
          <CheckCircle size={15} className="shrink-0 text-muted" />
        </div>
        <div>
          <div className="flex items-baseline gap-1">
            <span className="text-[56px] font-semibold leading-none tracking-tighter text-white sm:text-[64px]">
              {completionRate}
            </span>
            <span className="text-2xl font-semibold text-muted">%</span>
          </div>
          <p className="mt-3 font-mono text-xs text-muted">
            {completedCount} / {totalTasks} done
          </p>
          <Meter percent={completionRate} label="Completion rate" className="mt-4" />
        </div>
      </div>

      <StatCard
        icon={List}
        label="Total Tasks"
        value={totalTasks}
        note={statsLoading ? 'Updating...' : null}
        className="lg:col-span-2"
      />
      <StatCard
        icon={Clock}
        label="Completed"
        value={tasksCompletedInPeriod}
        note={`in ${rangeLabel.toLowerCase()}`}
        className="lg:col-span-2"
      />
      <StatCard
        icon={Layers}
        label="In Progress"
        value={inProgressCount}
        note="Active"
        className="lg:col-span-2"
      />
      <StatCard
        icon={CheckSquare}
        label="Current Backlog"
        value={backlogCount}
        note="To-Do"
        className="lg:col-span-2"
      />

      <div className={`${tileClass} col-span-2 flex min-h-[220px] flex-col p-5 sm:p-6 lg:col-span-4`}>
        <TileHeader icon={TrendingUp} title="Task Completion Trends" note={rangeLabel} />

        {totalTasks === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
            <p className="text-xs font-medium text-muted">No task completion data yet</p>
            <p className="mt-1 text-[11px] text-muted/80">Complete tasks in this workspace to see progress trends</p>
          </div>
        ) : (
          <>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-2xl font-semibold leading-none tracking-tight text-white">
                {averageCompletedPerDay}
              </span>
              <span className="text-xs text-muted">Avg Done / Day</span>
              <Activity size={13} className="self-center text-muted" />
            </div>
            <div className="mt-4 w-full">
              <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                <AreaChart data={stats.completionTrend} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke={chart.line} strokeOpacity={0.7} vertical={false} />
                  <XAxis dataKey="label" {...axisProps} dy={8} />
                  <YAxis allowDecimals={false} domain={[0, 'auto']} {...axisProps} width={28} />
                  <Tooltip
                    {...tooltipProps}
                    cursor={{ stroke: chart.muted, strokeWidth: 1 }}
                    formatter={(val) => [tasksLabel(val), 'Completed']}
                  />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    stroke={chart.accent}
                    strokeWidth={2}
                    fill={chart.accent}
                    fillOpacity={0.1}
                    activeDot={{ r: 4, fill: chart.accent, stroke: chart.panel, strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>

      <div className={`${tileClass} col-span-2 flex min-h-[220px] flex-col justify-between p-5 sm:p-6`}>
        <div>
          <TileHeader icon={PieIcon} title="Status Distribution" note={tasksLabel(totalTasks)} />

          {totalTasks === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
              <p className="text-xs font-medium text-muted">No task data yet</p>
              <p className="mt-1 text-[11px] text-muted/80">Tasks will appear by status once created</p>
            </div>
          ) : (
            <div className="mt-4 w-full">
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Tooltip {...tooltipProps} formatter={(val, name) => [tasksLabel(val), name]} />
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={74}
                    startAngle={90}
                    endAngle={-270}
                    stroke={chart.panel}
                    strokeWidth={2}
                  >
                    {statusData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {totalTasks > 0 && <ChartLegend items={statusData} total={totalTasks} />}
      </div>

      <div
        className={`${tileClass} col-span-2 flex flex-col justify-between p-5 sm:p-6 ${
          totalTasks === 0 && activity.length === 0 ? 'min-h-[220px] lg:h-[260px]' : 'h-[360px] lg:h-[380px]'
        }`}
      >
        <div>
          <TileHeader icon={BarChart3} title="Priority Breakdown" note="Task urgency" />

          {totalTasks === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center pb-4 pt-8 text-center">
              <p className="text-xs font-medium text-muted">No task data yet</p>
              <p className="mt-1 text-[11px] text-muted/80">Assign priorities to view distribution</p>
            </div>
          ) : (
            <div className="mt-4 w-full">
              <ResponsiveContainer width="100%" height={196}>
                <BarChart data={priorityData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke={chart.line} strokeOpacity={0.7} vertical={false} />
                  <XAxis dataKey="name" {...axisProps} dy={6} />
                  <YAxis allowDecimals={false} domain={[0, 'auto']} {...axisProps} width={28} />
                  <Tooltip
                    {...tooltipProps}
                    cursor={{ fill: chart.ink, fillOpacity: 0.04 }}
                    formatter={(val) => [tasksLabel(val), 'Count']}
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={28}>
                    {priorityData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {totalTasks > 0 && <ChartLegend items={priorityData} total={totalTasks} />}
      </div>

      <div
        className={`${tileClass} col-span-2 flex flex-col p-5 sm:p-6 lg:col-span-4 ${
          totalTasks === 0 && activity.length === 0 ? 'min-h-[220px] lg:h-[260px]' : 'h-[360px] lg:h-[380px]'
        }`}
      >
        <div className="shrink-0">
          <TileHeader title="Recent Activity" note="Latest task events" />
        </div>

        {activityLoading ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <Spinner />
          </div>
        ) : activityError ? (
          <div className="mt-4">
            <ErrorState
              title="Could not load activity"
              error={activityError}
              onRetry={onRetryActivity}
            />
          </div>
        ) : activity.length === 0 ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState
              icon={Activity}
              title="No activity yet"
              message="Task updates and comments will show up here once work starts moving."
            />
          </div>
        ) : (
          <ul className={`mt-3 min-h-0 flex-1 divide-y divide-card/60 overflow-y-auto pr-1.5 ${scrollClass}`}>
            {activity.map((entry, index) => (
              <li key={entry.id} className="flex items-start gap-3 py-2.5">
                <span
                  aria-hidden="true"
                  className="w-5 shrink-0 select-none pt-2 text-right font-mono text-[10px] tabular-nums text-muted/70"
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <Avatar user={entry.user} size={30} />
                <div className="min-w-0 flex-1">
                  {entry.description && (
                    <p className="truncate text-[13px] font-medium text-white">
                      {entry.description}
                    </p>
                  )}
                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className={`inline-flex items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
                        TONE_STYLE[entry.tone] ?? TONE_STYLE.neutral
                      }`}
                    >
                      {entry.label}
                    </span>
                    <span className="whitespace-nowrap font-mono text-[10px] text-muted">
                      {formatRelativeTime(entry.createdAt)}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={`${tileClass} col-span-full p-5 sm:p-6`}>
        <TileHeader icon={Users} title="Team Member Activity" note="Workspace member task activity" />

        {memberStats.length === 0 ? (
          <div className="py-8">
            <EmptyState
              icon={Users}
              title="No member activity"
              message="No members or assigned tasks found in this workspace."
            />
          </div>
        ) : (
          <div className={`mt-4 overflow-x-auto ${scrollClass}`}>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-card font-mono text-[10px] font-medium uppercase tracking-wider text-muted">
                  <th scope="col" className="pb-2.5 pr-4 font-medium">Member</th>
                  <th scope="col" className="pb-2.5 px-3 text-right font-medium">Total Assigned</th>
                  <th scope="col" className="pb-2.5 px-3 text-right font-medium">Done</th>
                  <th scope="col" className="pb-2.5 px-3 text-right font-medium">In Progress</th>
                  <th scope="col" className="pb-2.5 px-3 text-right font-medium">To Do</th>
                  <th scope="col" className="pb-2.5 pl-3 text-right font-medium">Completion Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card/60">
                {memberStats.map((member, idx) => {
                  const isUnassigned = member.userId == null;
                  return (
                    <tr
                      key={member.userId ?? `unassigned-${idx}`}
                      className="transition-colors hover:bg-white/[0.02]"
                    >
                      <td className="py-2.5 pr-4">
                        <div className="flex items-center gap-2.5">
                          {isUnassigned ? (
                            <div className="flex h-7 w-7 items-center justify-center rounded-full border border-muted/30 bg-muted/10 text-muted shrink-0">
                              <UserX size={14} />
                            </div>
                          ) : (
                            <Avatar
                              user={{
                                id: member.userId,
                                firstName: member.name?.split(' ')[0] ?? '',
                                lastName: member.name?.split(' ').slice(1).join(' ') ?? '',
                                avatarUrl: member.avatarUrl,
                              }}
                              size={28}
                            />
                          )}
                          <div className="min-w-0">
                            <span className="block whitespace-nowrap font-semibold text-white">
                              {member.name}
                            </span>
                            {member.email && (
                              <span className="block truncate text-[11px] text-muted">
                                {member.email}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-white">
                        {member.totalAssigned}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-body">
                        {member.completed}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-body">
                        {member.inProgress}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-body">
                        {member.todo}
                      </td>
                      <td className="py-2.5 pl-3">
                        <div className="flex items-center justify-end gap-2.5">
                          <Meter
                            percent={member.completionRate}
                            label={`Completion rate of ${member.name}`}
                            className="hidden w-16 sm:block"
                          />
                          <span className="w-12 text-right font-mono tabular-nums text-white">
                            {member.completionRate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
