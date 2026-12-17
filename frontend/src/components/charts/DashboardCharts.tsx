import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  CategoryDistributionItem,
  OfficialWorkloadItem,
  TrendPoint,
} from "../../types";

const CHART_COLORS = [
  "#142B4A",
  "#2563EB",
  "#0D9488",
  "#D97706",
  "#6366F1",
  "#16A34A",
  "#DC2626",
  "#64748B",
];

export function TrendsChart({ data }: { data: TrendPoint[] }) {
  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center text-xs text-[#64748B]">
        No trend data recorded yet.
      </div>
    );
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis dataKey="period" tick={{ fontSize: 12, fill: "#64748B" }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748B" }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line
            type="monotone"
            dataKey="registered"
            name="Registered"
            stroke="#2563EB"
            strokeWidth={2.5}
            dot={{ r: 3 }}
          />
          <Line
            type="monotone"
            dataKey="resolved"
            name="Resolved / Closed"
            stroke="#16A34A"
            strokeWidth={2.5}
            dot={{ r: 3 }}
          />
          <Line
            type="monotone"
            dataKey="pending"
            name="Open / Pending"
            stroke="#D97706"
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryBarChart({ data }: { data: CategoryDistributionItem[] }) {
  const nonZero = data.filter((d) => d.total > 0);
  if (!nonZero.length) {
    return (
      <div className="flex h-64 items-center justify-center text-xs text-[#64748B]">
        No category records available.
      </div>
    );
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={nonZero} margin={{ top: 8, right: 16, left: -12, bottom: 20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis
            dataKey="category_name"
            tick={{ fontSize: 10, fill: "#64748B" }}
            interval={0}
            angle={-18}
            textAnchor="end"
            height={52}
          />
          <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748B" }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="pending" name="Pending" fill="#2563EB" radius={[4, 4, 0, 0]} />
          <Bar dataKey="resolved" name="Resolved" fill="#16A34A" radius={[4, 4, 0, 0]} />
          <Bar dataKey="overdue" name="Overdue" fill="#DC2626" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StatusPieChart({
  data,
}: {
  data: { name: string; value: number }[];
}) {
  const filtered = data.filter((item) => item.value > 0);
  if (!filtered.length) {
    return (
      <div className="flex h-64 items-center justify-center text-xs text-[#64748B]">
        No status distribution data available.
      </div>
    );
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={filtered}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={48}
            outerRadius={82}
            paddingAngle={2}
          >
            {filtered.map((entry, idx) => (
              <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function OfficialWorkloadChart({ data }: { data: OfficialWorkloadItem[] }) {
  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center text-xs text-[#64748B]">
        No official workload data available.
      </div>
    );
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 16, left: -12, bottom: 16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis
            dataKey="official_name"
            tick={{ fontSize: 11, fill: "#64748B" }}
            tickFormatter={(val: string) => val.split(" (")[0]}
          />
          <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748B" }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="active_petitions" name="Active Cases" fill="#142B4A" radius={[4, 4, 0, 0]} />
          <Bar dataKey="overdue_petitions" name="Overdue" fill="#DC2626" radius={[4, 4, 0, 0]} />
          <Bar
            dataKey="completed_petitions"
            name="Completed"
            fill="#0D9488"
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
