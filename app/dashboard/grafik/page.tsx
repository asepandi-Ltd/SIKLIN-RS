"use client";

import { useState, useEffect } from "react";
import { useAppStore, getJenisPengukuran } from "@/lib/store";
import IndicatorTrendCard, { FULL_MONTHS_TIMELINE } from "@/components/IndicatorTrendCard";
import { 
  BarChart, 
  Bar, 
  PieChart, 
  Pie, 
  Cell, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer
} from "recharts";
import { 
  TrendingUp, 
  Calendar, 
  Filter, 
  Layers,
  Sparkles,
  Percent,
  Hash,
  Clock,
  BarChart3,
  Building2
} from "lucide-react";

export default function GrafikCapaianPage() {
  const { indikatorList, capaianList } = useAppStore();
  const [mounted, setMounted] = useState(false);

  // Filters
  const [selectedTahun, setSelectedTahun] = useState(2026);
  const [selectedUnit, setSelectedUnit] = useState("Semua Unit");
  const [selectedFrekuensi, setSelectedFrekuensi] = useState<string>("Semua Frekuensi");

  // Tab View for Multi-Metric Breakdown (Default: Semua Metrik agar seluruh indikator tampil)
  const [activeMetricTab, setActiveMetricTab] = useState<'Semua' | 'Persentase' | 'Jumlah' | 'Durasi'>('Semua');

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-teal-600"></div>
      </div>
    );
  }

  // Active units list
  const allUnits = Array.from(new Set(indikatorList.filter(i => i.status).map(ind => ind.unit)));

  // Triwulan List
  const quartersList = [
    { num: 3, name: "Triwulan I (Maret)", short: "TW 1" },
    { num: 6, name: "Triwulan II (Juni)", short: "TW 2" },
    { num: 9, name: "Triwulan III (September)", short: "TW 3" },
    { num: 12, name: "Triwulan IV (Desember)", short: "TW 4" }
  ];

  // Semester List
  const semestersList = [
    { num: 6, name: "Semester I (Juni)", short: "Sem 1" },
    { num: 12, name: "Semester II (Desember)", short: "Sem 2" }
  ];

  // Active Period Timeline based on selected frequency
  const activeTimeline = selectedFrekuensi === "Triwulanan" 
    ? quartersList 
    : selectedFrekuensi === "Semester" 
    ? semestersList 
    : FULL_MONTHS_TIMELINE;

  // Base Indicators filtered by unit and frequency (active only)
  const baseInds = indikatorList.filter(ind => {
    const matchesUnit = selectedUnit === "Semua Unit" || ind.unit === selectedUnit;
    const matchesFrekuensi = selectedFrekuensi === "Semua Frekuensi" || (ind.frekuensi || "Bulanan") === selectedFrekuensi;
    return matchesUnit && matchesFrekuensi && ind.status;
  });

  // Group Indicators by measurement type
  const percentInds = baseInds.filter(i => getJenisPengukuran(i) === 'Persentase');
  const countInds = baseInds.filter(i => getJenisPengukuran(i) === 'Jumlah');
  const durationInds = baseInds.filter(i => getJenisPengukuran(i) === 'Durasi');

  // Filter indicators for active metric tab
  const filteredInds = baseInds.filter(ind => {
    const jenis = getJenisPengukuran(ind);
    return activeMetricTab === 'Semua' || jenis === activeMetricTab;
  });

  const filteredIndIds = filteredInds.map(i => i.id);

  // Filter Capaian (only submitted)
  const filteredCapaians = capaianList.filter(cap => {
    const matchesYear = Number(cap.tahun) === Number(selectedTahun);
    const matchesInd = filteredIndIds.includes(cap.indikator_id);
    const matchesSubmit = cap.status_submit === 'Submitted';
    return matchesYear && matchesInd && matchesSubmit;
  });

  // =========================================================================
  // 1. Perbandingan Antar Unit Berdasarkan Persentase KPI yang Mencapai Target
  // =========================================================================
  const unitPerformanceData = allUnits.map(unit => {
    const unitInds = indikatorList.filter(i => i.unit === unit && i.status);
    const unitIndIds = unitInds.map(i => i.id);
    const unitCaps = capaianList.filter(c => 
      unitIndIds.includes(c.indikator_id) && 
      Number(c.tahun) === Number(selectedTahun) && 
      c.status_submit === 'Submitted'
    );

    const totalSubmitted = unitCaps.length;
    const totalTercapai = unitCaps.filter(c => c.status === 'Tercapai').length;
    const totalMendekati = unitCaps.filter(c => c.status === 'Mendekati Target').length;
    const totalTidakTercapai = unitCaps.filter(c => c.status === 'Tidak Tercapai').length;

    const successRate = totalSubmitted > 0 
      ? Math.round((totalTercapai / totalSubmitted) * 100) 
      : 0;

    const weightedScore = totalSubmitted > 0
      ? Math.round((((totalTercapai * 3) + (totalMendekati * 2) + (totalTidakTercapai * 1)) / (totalSubmitted * 3)) * 100)
      : 0;

    return {
      unit,
      successRate,
      weightedScore,
      totalSubmitted,
      totalTercapai,
      totalTidakTercapai,
      totalIndikator: unitInds.length
    };
  }).sort((a, b) => b.successRate - a.successRate);

  // =========================================================================
  // 2. Status KPI Pie Chart
  // =========================================================================
  const statusCounts = {
    Tercapai: filteredCapaians.filter(c => c.status === 'Tercapai').length,
    Mendekati: filteredCapaians.filter(c => c.status === 'Mendekati Target').length,
    Gagal: filteredCapaians.filter(c => c.status === 'Tidak Tercapai').length,
  };

  const pieChartData = [
    { name: 'Tercapai', value: statusCounts.Tercapai, color: '#10B981' },
    { name: 'Mendekati Target', value: statusCounts.Mendekati, color: '#F59E0B' },
    { name: 'Tidak Tercapai', value: statusCounts.Gagal, color: '#EF4444' }
  ].filter(d => d.value > 0);

  // =========================================================================
  // 3. Executive Summary Metrics
  // =========================================================================
  const topUnits = [...unitPerformanceData].filter(u => u.totalSubmitted > 0).slice(0, 3);
  const bottomUnits = [...unitPerformanceData].filter(u => u.totalSubmitted > 0 && u.successRate < 100).slice(-3).reverse();

  const bestUnit = topUnits[0] || null;
  const worstUnit = bottomUnits[bottomUnits.length - 1] || null;

  // Most frequently failed indicator
  const failedKpisMap: { [key: string]: { count: number; name: string; code: string; unit: string; satuan: string; jenis: string } } = {};
  capaianList.filter(c => c.status === 'Tidak Tercapai' && c.status_submit === 'Submitted' && Number(c.tahun) === Number(selectedTahun)).forEach(c => {
    const ind = indikatorList.find(i => i.id === c.indikator_id);
    if (ind && ind.status) {
      if (!failedKpisMap[ind.id]) {
        failedKpisMap[ind.id] = { 
          count: 0, 
          name: ind.nama, 
          code: ind.kode, 
          unit: ind.unit,
          satuan: ind.satuan,
          jenis: getJenisPengukuran(ind)
        };
      }
      failedKpisMap[ind.id].count += 1;
    }
  });

  const mostFailedKpi = Object.values(failedKpisMap).sort((a, b) => b.count - a.count)[0];

  const overallSubmittedCount = filteredCapaians.length;
  const overallExpectedCount = filteredInds.length * activeTimeline.length;
  const overallComplianceRate = overallExpectedCount > 0 
    ? Math.round((overallSubmittedCount / overallExpectedCount) * 100)
    : 0;

  // Group filtered indicators by unit for display
  const unitsToDisplay = selectedUnit === "Semua Unit"
    ? allUnits.filter(u => filteredInds.some(i => i.unit === u))
    : [selectedUnit];

  const disableAnimation = filteredInds.length > 12;

  return (
    <div className="space-y-6 font-sans">
      
      {/* Title & Real-time Filters */}
      <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="p-2 bg-teal-50 text-teal-600 rounded-xl">
                <BarChart3 size={20} />
              </div>
              <h2 className="text-xl font-extrabold text-slate-800">Grafik Analisis & Performa Kinerja</h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Visualisasi capaian tren kinerja seluruh indikator KPI per unit kerja tahun {selectedTahun}
            </p>
          </div>

          {/* Quick Year Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedTahun}
              onChange={(e) => setSelectedTahun(Number(e.target.value))}
              className="px-3.5 py-2 bg-slate-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#00A8A8]"
            >
              {[2024, 2025, 2026, 2027, 2028].map(y => (
                <option key={y} value={y}>Tahun {y}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Unit Selection Pills */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center gap-1.5 font-extrabold text-slate-400 uppercase tracking-wider text-[10px]">
            <Building2 size={13} className="text-teal-600" />
            <span>Pilih Unit Kerja (Tampilkan Seluruh Indikator Unit):</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedUnit("Semua Unit")}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                selectedUnit === "Semua Unit"
                  ? "bg-teal-600 text-white shadow-sm"
                  : "bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              Semua Unit ({indikatorList.filter(i => i.status).length})
            </button>
            {allUnits.map(unit => {
              const count = indikatorList.filter(i => i.unit === unit && i.status).length;
              const isActive = selectedUnit === unit;
              return (
                <button
                  key={unit}
                  type="button"
                  onClick={() => setSelectedUnit(unit)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                    isActive
                      ? "bg-teal-600 text-white shadow-sm"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200"
                  }`}
                >
                  {unit} <span className={`ml-0.5 text-[10px] ${isActive ? 'text-teal-100' : 'text-slate-400'}`}>({count})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Secondary Filters (Frekuensi) */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 font-extrabold text-slate-400 uppercase tracking-wider text-[10px]">
            <Filter size={13} className="text-teal-600" />
            <span>Filter Tambahan:</span>
          </div>

          {/* Frekuensi Filter */}
          <select
            value={selectedFrekuensi}
            onChange={(e) => setSelectedFrekuensi(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-gray-200 rounded-lg font-bold text-slate-700 outline-none"
          >
            <option value="Semua Frekuensi">Semua Frekuensi</option>
            <option value="Bulanan">Bulanan (12 Bulan)</option>
            <option value="Triwulanan">Triwulanan (TW 1 - 4)</option>
            <option value="Semester">Semester (Sem 1 - 2)</option>
            <option value="Tahunan">Tahunan</option>
          </select>
        </div>
      </div>

      {/* Narrative Executive Analysis Card */}
      <div className="bg-gradient-to-tr from-slate-900 to-teal-950 p-6 rounded-2xl border border-slate-800 text-white relative overflow-hidden shadow-lg">
        <div className="absolute top-0 right-0 w-32 h-32 bg-teal-500/5 rounded-bl-full" />
        
        <div className="flex items-center space-x-2 mb-4">
          <div className="p-1.5 bg-teal-500/20 rounded-lg text-teal-400">
            <Sparkles size={16} />
          </div>
          <h3 className="font-extrabold text-sm uppercase tracking-wider">Hasil Analisis Eksekutif Seksi Penunjang ({selectedTahun})</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 text-xs text-slate-300">
          <div className="space-y-1 bg-slate-950/40 p-4 rounded-xl border border-slate-800">
            <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Kepatuhan Penginputan</p>
            <h4 className="text-xl font-black text-teal-400">{overallComplianceRate}%</h4>
            <p className="text-[10px] text-slate-400 leading-normal mt-1">
              Total <strong>{overallSubmittedCount}</strong> laporan berstatus submitted dari <strong>{overallExpectedCount}</strong> target periode.
            </p>
          </div>

          <div className="space-y-1 bg-slate-950/40 p-4 rounded-xl border border-slate-800">
            <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Unit Berkinerja Terbaik</p>
            <h4 className="text-xl font-black text-emerald-400 truncate" title={bestUnit?.unit || "Belum Ada"}>
              {bestUnit ? bestUnit.unit : 'Tidak Ada Data'}
            </h4>
            <p className="text-[10px] text-slate-400 mt-1">
              Tingkat Ketercapaian Target: <strong className="text-emerald-400">{bestUnit ? `${bestUnit.successRate}%` : '-'}</strong> (Skor: {bestUnit?.weightedScore || 0})
            </p>
          </div>

          <div className="space-y-1 bg-slate-950/40 p-4 rounded-xl border border-slate-800">
            <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Unit Perlu Evaluasi</p>
            <h4 className="text-xl font-black text-amber-400 truncate" title={worstUnit?.unit || "Aman"}>
              {worstUnit ? worstUnit.unit : 'Semua Unit Sesuai Target'}
            </h4>
            <p className="text-[10px] text-slate-400 mt-1">
              Ketercapaian Target: <strong className="text-amber-400">{worstUnit ? `${worstUnit.successRate}%` : '100%'}</strong>
            </p>
          </div>

          <div className="space-y-1 bg-slate-950/40 p-4 rounded-xl border border-slate-800">
            <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Indikator Paling Terkendala</p>
            <h4 className="text-sm font-black text-red-400 truncate" title={mostFailedKpi?.name || "Aman"}>
              {mostFailedKpi ? `${mostFailedKpi.code} - ${mostFailedKpi.name}` : 'Aman (0 Gagal)'}
            </h4>
            <p className="text-[10px] text-slate-400 mt-1">
              {mostFailedKpi ? (
                <>Terjadi <strong className="text-red-400">{mostFailedKpi.count} kali</strong> deviasi ({mostFailedKpi.unit} - {mostFailedKpi.jenis}).</>
              ) : (
                'Seluruh KPI terlaporkan mencapai target'
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs Filter Jenis Pengukuran */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveMetricTab('Semua')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeMetricTab === 'Semua' 
                ? 'bg-teal-600 text-white shadow-xs' 
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Layers size={14} />
            <span>Semua Metrik ({baseInds.length} KPI)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMetricTab('Persentase')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeMetricTab === 'Persentase' 
                ? 'bg-teal-600 text-white shadow-xs' 
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Percent size={14} />
            <span>Persentase ({percentInds.length} KPI)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMetricTab('Jumlah')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeMetricTab === 'Jumlah' 
                ? 'bg-teal-600 text-white shadow-xs' 
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Hash size={14} />
            <span>Jumlah / Absolut ({countInds.length} KPI)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMetricTab('Durasi')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeMetricTab === 'Durasi' 
                ? 'bg-teal-600 text-white shadow-xs' 
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Clock size={14} />
            <span>Durasi / Waktu ({durationInds.length} KPI)</span>
          </button>
        </div>

        {/* Status Color Legend */}
        <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-500">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Tercapai
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Mendekati Target
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" /> Tidak Tercapai
          </span>
          <span className="flex items-center gap-1">
            <span className="w-4 border-t-2 border-dashed border-emerald-500 inline-block" /> Garis Target
          </span>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* GRAFIK TREN KINERJA KPI: SELURUH INDIKATOR PER UNIT                   */}
      {/* ===================================================================== */}
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-extrabold text-slate-800 text-base flex items-center gap-2">
              <TrendingUp size={18} className="text-teal-600" />
              <span>
                Grafik Tren Kinerja KPI — {selectedUnit === "Semua Unit" ? "Seluruh Unit Kerja" : `Unit ${selectedUnit}`}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-teal-50 text-teal-700 border border-teal-100">
                {filteredInds.length} Indikator
              </span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Menampilkan grafik tren capaian masing-masing indikator periode {activeTimeline[0]?.name} – {activeTimeline[activeTimeline.length - 1]?.name} {selectedTahun}
            </p>
          </div>
          <div className="text-[11px] text-slate-500 font-semibold flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-xl border border-slate-200">
            <Calendar size={13} className="text-teal-600" />
            <span>{activeTimeline.length} Titik Evaluasi</span>
          </div>
        </div>

        {filteredInds.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
            <BarChart3 size={36} className="mx-auto text-slate-300" />
            <p className="text-sm font-bold text-slate-600">Tidak ada indikator yang cocok dengan filter terpilih.</p>
            <p className="text-xs text-slate-400">Coba ubah kategori metrik ke &quot;Semua Metrik&quot; atau pilih unit kerja lain.</p>
          </div>
        ) : selectedUnit !== "Semua Unit" ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {filteredInds.map(ind => (
              <IndicatorTrendCard
                key={ind.id}
                indikator={ind}
                capaianList={capaianList}
                year={selectedTahun}
                timeline={activeTimeline}
                disableAnimation={disableAnimation}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-8">
            {unitsToDisplay.map(unitName => {
              const unitInds = filteredInds.filter(i => i.unit === unitName);
              return (
                <div key={unitName} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200/80 px-4 py-2.5 rounded-xl">
                    <div className="flex items-center gap-2">
                      <Building2 size={15} className="text-teal-600" />
                      <h4 className="text-xs sm:text-sm font-black text-slate-800">{unitName}</h4>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-extrabold text-slate-600">
                        {unitInds.length} Indikator
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedUnit(unitName)}
                      className="text-[11px] font-bold text-teal-600 hover:text-teal-800 hover:underline cursor-pointer"
                    >
                      Fokus Unit Ini &rarr;
                    </button>
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                    {unitInds.map(ind => (
                      <IndicatorTrendCard
                        key={ind.id}
                        indikator={ind}
                        capaianList={capaianList}
                        year={selectedTahun}
                        timeline={activeTimeline}
                        disableAnimation={disableAnimation}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* RINGKASAN PERBANDINGAN ANTAR UNIT & DISTRIBUSI STATUS CAPAIAN         */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Perbandingan Kinerja Antar Unit (Berbobot & Bebas Bias Satuan) */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
            <div>
              <h3 className="font-extrabold text-slate-800 text-sm flex items-center gap-2">
                <TrendingUp className="text-teal-600" size={16} />
                <span>Perbandingan Kinerja Antar Unit (Tingkat Ketercapaian Target)</span>
              </h3>
              <p className="text-[10px] text-slate-400 font-bold mt-0.5">
                Dihitung dari persentase KPI yang berhasil mencapai target mutu (% Success Rate), bukan rata-rata nilai mentah satuan.
              </p>
            </div>
            <div className="text-[10px] font-bold px-2.5 py-1 bg-slate-100 text-slate-600 rounded-lg shrink-0">
              Standar Akuntabilitas Penunjang
            </div>
          </div>

          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height={288} minWidth={0}>
              <BarChart data={unitPerformanceData} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis type="number" domain={[0, 100]} unit="%" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} fontWeight="bold" />
                <YAxis dataKey="unit" type="category" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} fontWeight="bold" width={120} />
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', fontSize: '12px' }}
                  formatter={(val: any, _name: any, item: any) => {
                    return [
                      `${val}% (${item.payload.totalTercapai} dari ${item.payload.totalSubmitted} laporan)`,
                      'Tingkat Target Tercapai'
                    ];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                <Bar dataKey="successRate" name="% KPI Mencapai Target" fill="#00A8A8" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Pie Chart: Distribusi Status Capaian */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-gray-100 shadow-sm p-6 flex flex-col justify-between min-w-0">
          <div>
            <h3 className="font-extrabold text-slate-800 text-sm">Distribusi Status Capaian</h3>
            <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">
              Proporsi pencapaian target tahun {selectedTahun} ({selectedUnit})
            </p>
          </div>

          <div className="h-44 w-full min-w-0 relative flex items-center justify-center my-4">
            {pieChartData.length === 0 ? (
              <div className="text-center text-slate-400 font-bold text-xs p-6">
                Belum ada data realisasi terinput untuk filter ini.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={176} minWidth={0}>
                <PieChart>
                  <Pie
                    data={pieChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {pieChartData.map((entry: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => [`${value} Laporan`, 'Jumlah']} />
                </PieChart>
              </ResponsiveContainer>
            )}

            {pieChartData.length > 0 && (
              <div className="absolute text-center pointer-events-none">
                <span className="text-2xl font-black text-slate-800">{filteredCapaians.length}</span>
                <p className="text-[9px] text-slate-400 font-bold uppercase">Laporan Masuk</p>
              </div>
            )}
          </div>

          <div className="space-y-1.5 text-xs font-semibold">
            <div className="flex items-center justify-between text-slate-600">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full inline-block" />
                <span>Tercapai (Hijau)</span>
              </div>
              <span className="font-bold text-slate-800">{statusCounts.Tercapai}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 bg-amber-500 rounded-full inline-block" />
                <span>Mendekati Target (Kuning)</span>
              </div>
              <span className="font-bold text-slate-800">{statusCounts.Mendekati}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 bg-red-500 rounded-full inline-block" />
                <span>Tidak Tercapai (Merah)</span>
              </div>
              <span className="font-bold text-slate-800">{statusCounts.Gagal}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
