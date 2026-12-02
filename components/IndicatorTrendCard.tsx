"use client";

import React from "react";
import { Indikator, Capaian, getJenisPengukuran } from "@/lib/store";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine
} from "recharts";
import { Calendar, BarChart3, CheckCircle2, Target } from "lucide-react";

export interface TimelinePoint {
  num: number;
  name: string;
  short: string;
}

export const FULL_MONTHS_TIMELINE: TimelinePoint[] = [
  { num: 1, name: "Januari", short: "Jan" },
  { num: 2, name: "Februari", short: "Feb" },
  { num: 3, name: "Maret", short: "Mar" },
  { num: 4, name: "April", short: "Apr" },
  { num: 5, name: "Mei", short: "Mei" },
  { num: 6, name: "Juni", short: "Jun" },
  { num: 7, name: "Juli", short: "Jul" },
  { num: 8, name: "Agustus", short: "Agu" },
  { num: 9, name: "September", short: "Sep" },
  { num: 10, name: "Oktober", short: "Okt" },
  { num: 11, name: "November", short: "Nov" },
  { num: 12, name: "Desember", short: "Des" }
];

interface IndicatorChartPoint {
  name: string;
  fullName: string;
  realisasi: number | null;
  target: number;
  status: 'Tercapai' | 'Mendekati Target' | 'Tidak Tercapai' | null;
  numerator?: number;
  denominator?: number;
}

const getStatusColor = (status?: string | null, fallback = '#00A8A8') => {
  if (status === 'Tercapai') return '#10B981';
  if (status === 'Mendekati Target') return '#F59E0B';
  if (status === 'Tidak Tercapai') return '#EF4444';
  return fallback;
};

interface IndicatorTrendCardProps {
  indikator: Indikator;
  capaianList: Capaian[];
  year: number;
  timeline?: TimelinePoint[];
  disableAnimation?: boolean;
  printMode?: boolean;
}

/**
 * Renders a 12-month (or timeline-based) KPI trend chart card for a single indicator.
 * Shared between Grafik Analisis and Annual Report Unit KPI Preview / Printable Document.
 */
export default function IndicatorTrendCard({
  indikator: ind,
  capaianList,
  year,
  timeline = FULL_MONTHS_TIMELINE,
  disableAnimation = false,
  printMode = false
}: IndicatorTrendCardProps) {
  // Deduplicate submitted entries per month, keeping the latest record
  const monthMap = new Map<number, Capaian>();
  capaianList
    .filter(
      c => c.indikator_id === ind.id && Number(c.tahun) === Number(year) && c.status_submit === 'Submitted'
    )
    .forEach(c => {
      const m = Number(c.bulan);
      const existing = monthMap.get(m);
      if (!existing) {
        monthMap.set(m, c);
      } else {
        const existingTime = new Date(existing.created_at || 0).getTime();
        const currTime = new Date(c.created_at || 0).getTime();
        if (currTime >= existingTime || (c.id.startsWith('cap-1') && !existing.id.startsWith('cap-1'))) {
          monthMap.set(m, c);
        }
      }
    });

  const points: IndicatorChartPoint[] = timeline.map(m => {
    const cap = monthMap.get(m.num);
    return {
      name: m.short,
      fullName: m.name,
      realisasi: cap ? Number(cap.capaian) : null,
      target: Number(ind.target),
      status: cap ? cap.status : null,
      numerator: cap?.numerator,
      denominator: cap?.denominator
    };
  });

  const reportedPoints = points.filter(p => p.realisasi !== null);
  const reportedCount = reportedPoints.length;
  const tercapaiCount = reportedPoints.filter(p => p.status === 'Tercapai').length;
  const latestPoint = reportedCount > 0 ? reportedPoints[reportedCount - 1] : null;
  const jenis = getJenisPengukuran(ind);

  const summaryValue = reportedCount > 0
    ? jenis === 'Jumlah'
      ? Math.round(reportedPoints.reduce((acc, p) => acc + (p.realisasi || 0), 0) * 10) / 10
      : Math.round((reportedPoints.reduce((acc, p) => acc + (p.realisasi || 0), 0) / reportedCount) * 10) / 10
    : null;

  const maxDataVal = reportedPoints.reduce((max, p) => Math.max(max, p.realisasi || 0), 0);
  const yMax = jenis === 'Persentase'
    ? Math.max(100, Math.ceil(maxDataVal))
    : Math.max(Math.ceil(Math.max(maxDataVal, Number(ind.target) || 0) * 1.2), 10);

  const satuan = ind.satuan || (jenis === 'Persentase' ? '%' : jenis === 'Durasi' ? 'Menit' : '');
  const targetPrefix = ind.arah_target === 'Semakin Rendah' ? '≤' : '≥';
  const primaryStroke = jenis === 'Durasi' ? '#0284c7' : '#00A8A8';

  const statusBadgeClass = !latestPoint
    ? 'bg-slate-100 text-slate-500 border-slate-200'
    : latestPoint.status === 'Tercapai'
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : latestPoint.status === 'Mendekati Target'
    ? 'bg-amber-50 text-amber-700 border-amber-200'
    : 'bg-red-50 text-red-700 border-red-200';

  const jenisBadgeClass = jenis === 'Persentase'
    ? 'bg-teal-50 text-teal-700'
    : jenis === 'Jumlah'
    ? 'bg-indigo-50 text-indigo-700'
    : 'bg-sky-50 text-sky-700';

  const chartHeight = printMode ? 176 : 208;
  const shouldAnimate = !(disableAnimation || printMode);

  return (
    <div
      className={`bg-white border border-slate-200/80 flex flex-col justify-between min-w-0 break-inside-avoid print:shadow-none print:border-slate-300 ${
        printMode ? 'rounded-xl p-3.5 shadow-2xs' : 'rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow'
      }`}
      style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
    >
      {/* Card Header */}
      <div className={printMode ? 'mb-2 space-y-1.5' : 'mb-3 space-y-2'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-slate-100 text-slate-700 border border-slate-200">
              {ind.kode}
            </span>
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${jenisBadgeClass}`}>
              {jenis}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50/70 text-emerald-700 border border-emerald-100">
              <Target size={10} />
              Target {targetPrefix} {ind.target}{satuan ? ` ${satuan}` : ''}
            </span>
          </div>

          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${statusBadgeClass}`}>
            {latestPoint ? `${latestPoint.name}: ${latestPoint.realisasi}${satuan ? ` ${satuan}` : ''} (${latestPoint.status})` : 'Belum Ada Data'}
          </span>
        </div>

        <h4 className={`font-extrabold text-slate-800 leading-snug line-clamp-2 ${printMode ? 'text-xs' : 'text-xs sm:text-sm'}`} title={ind.nama}>
          {ind.nama}
        </h4>
      </div>

      {/* Chart Area */}
      <div className={`w-full min-w-0 ${printMode ? 'h-44' : 'h-52'}`}>
        {reportedCount === 0 ? (
          <div className="h-full w-full rounded-xl bg-slate-50/70 border border-dashed border-slate-200 flex flex-col items-center justify-center text-center p-4">
            <BarChart3 size={24} className="text-slate-300 mb-1.5" />
            <p className="text-xs font-bold text-slate-400">Belum ada data realisasi submitted tahun {year}</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Target standar: {targetPrefix} {ind.target} {satuan}</p>
          </div>
        ) : jenis === 'Jumlah' ? (
          <ResponsiveContainer width="100%" height={chartHeight} minWidth={0} initialDimension={{ width: 320, height: chartHeight }}>
            <BarChart data={points} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} fontWeight="bold" />
              <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} domain={[0, yMax]} fontWeight="bold" />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const p = payload[0].payload as IndicatorChartPoint;
                  return (
                    <div className="bg-white border border-slate-200 shadow-lg rounded-xl p-2.5 text-[11px] space-y-1">
                      <p className="font-black text-slate-800">{p.fullName} {year}</p>
                      <p className="text-slate-600">
                        Realisasi: <strong className="text-teal-700">{p.realisasi !== null ? `${p.realisasi} ${satuan}` : '-'}</strong>
                      </p>
                      <p className="text-slate-500">
                        Target: <strong>{targetPrefix} {p.target} {satuan}</strong>
                      </p>
                      {p.status && (
                        <p className="font-bold" style={{ color: getStatusColor(p.status) }}>
                          Status: {p.status}
                        </p>
                      )}
                    </div>
                  );
                }}
              />
              <ReferenceLine
                y={Number(ind.target)}
                stroke="#10b981"
                strokeDasharray="4 4"
                strokeWidth={1.5}
              />
              <Bar
                dataKey="realisasi"
                name={`Realisasi (${satuan || 'Jumlah'})`}
                radius={[5, 5, 0, 0]}
                isAnimationActive={shouldAnimate}
              >
                {points.map((entry, idx) => (
                  <Cell key={`bar-${ind.id}-${idx}`} fill={getStatusColor(entry.status, '#0d9488')} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height={chartHeight} minWidth={0} initialDimension={{ width: 320, height: chartHeight }}>
            <LineChart data={points} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} fontWeight="bold" />
              <YAxis
                stroke="#94a3b8"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                domain={[0, yMax]}
                unit={jenis === 'Persentase' ? '%' : ''}
                fontWeight="bold"
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const p = payload[0].payload as IndicatorChartPoint;
                  return (
                    <div className="bg-white border border-slate-200 shadow-lg rounded-xl p-2.5 text-[11px] space-y-1">
                      <p className="font-black text-slate-800">{p.fullName} {year}</p>
                      <p className="text-slate-600">
                        Realisasi: <strong className="text-teal-700">{p.realisasi !== null ? `${p.realisasi}${jenis === 'Persentase' ? '%' : ` ${satuan}`}` : '-'}</strong>
                      </p>
                      {p.numerator !== undefined && p.denominator !== undefined && (
                        <p className="text-[10px] text-slate-400">
                          Num/Denom: {p.numerator} / {p.denominator}
                        </p>
                      )}
                      <p className="text-slate-500">
                        Target: <strong>{targetPrefix} {p.target}{jenis === 'Persentase' ? '%' : ` ${satuan}`}</strong>
                      </p>
                      {p.status && (
                        <p className="font-bold" style={{ color: getStatusColor(p.status) }}>
                          Status: {p.status}
                        </p>
                      )}
                    </div>
                  );
                }}
              />
              <ReferenceLine
                y={Number(ind.target)}
                stroke={jenis === 'Durasi' ? '#f59e0b' : '#10b981'}
                strokeDasharray="4 4"
                strokeWidth={1.5}
              />
              <Line
                type="monotone"
                dataKey="realisasi"
                name={`Capaian (${satuan})`}
                stroke={primaryStroke}
                strokeWidth={2.5}
                connectNulls={true}
                isAnimationActive={shouldAnimate}
                dot={(props: any) => {
                  const { cx, cy, payload } = props;
                  if (cx === undefined || cy === undefined || payload?.realisasi === null) {
                    return <g key={`empty-${props.index}`} />;
                  }
                  return (
                    <circle
                      key={`dot-${ind.id}-${props.index}`}
                      cx={cx}
                      cy={cy}
                      r={4}
                      fill={getStatusColor(payload.status, primaryStroke)}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                  );
                }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Mini Footer Stats */}
      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-slate-500">
        <span className="flex items-center gap-1">
          <Calendar size={11} className="text-teal-600" />
          Terlaporkan: <strong className="text-slate-700">{reportedCount}/{timeline.length}</strong> periode
        </span>
        <span className="flex items-center gap-1">
          <CheckCircle2 size={11} className="text-emerald-600" />
          Tercapai: <strong className="text-emerald-700">{tercapaiCount}</strong> periode
        </span>
        <span>
          {jenis === 'Jumlah' ? 'Total Akumulasi:' : 'Rerata:'}{' '}
          <strong className="text-slate-800">
            {summaryValue !== null ? `${summaryValue}${jenis === 'Persentase' ? '%' : satuan ? ` ${satuan}` : ''}` : '-'}
          </strong>
        </span>
      </div>
    </div>
  );
}
