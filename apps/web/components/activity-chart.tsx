"use client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
export function ActivityChart({
  rows,
  days,
  now,
}: {
  rows: { time: bigint; revocationTime: bigint }[];
  days: number;
  now: number;
}) {
  const count = days === 30 ? 15 : 13;
  const bins = Array.from({ length: count }, (_, i) => ({
    period:
      i === 0
        ? days + " days ago"
        : i === count - 1
          ? "Today"
          : Math.round(days - (i * days) / count) + " days ago",
    issued: 0,
    revoked: 0,
  }));
  for (const r of rows) {
    const revokedAge = (now - Number(r.revocationTime)) / 86400;
    if (r.revocationTime && revokedAge >= 0 && revokedAge < days)
      bins[count - 1 - Math.floor((revokedAge / days) * count)].revoked++;
    const age = (now - Number(r.time)) / 86400;
    if (age >= 0 && age < days)
      bins[count - 1 - Math.floor((age / days) * count)].issued++;
  }
  return (
    <div
      className="chart"
      role="img"
      aria-label={
        "Issuance counts by period: " + bins.map((b) => b.issued).join(", ")
      }
    >
      <ResponsiveContainer width="100%" height={170} minWidth={0}>
        <BarChart data={bins} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
          <CartesianGrid
            vertical={false}
            stroke="#252b36"
            strokeDasharray="3 3"
          />
          <XAxis dataKey="period" hide />
          <YAxis hide allowDecimals={false} />
          <Tooltip
            contentStyle={{
              background: "#171c26",
              border: "1px solid #303744",
              borderRadius: 8,
            }}
            cursor={{ fill: "#252b36" }}
          />
          <Bar
            dataKey="issued"
            name="Issued"
            fill="#818cf8"
            radius={[4, 4, 0, 0]}
            maxBarSize={45}
            isAnimationActive={false}
          />
          <Bar
            dataKey="revoked"
            name="Revoked"
            fill="#fb7185"
            radius={[4, 4, 0, 0]}
            maxBarSize={45}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
      <div className="axis">
        <span>{days} days ago</span>
        <span>Today</span>
      </div>
    </div>
  );
}
