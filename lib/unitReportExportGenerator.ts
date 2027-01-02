import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  HeadingLevel,
  BorderStyle,
  PageBreak,
  Header,
  Footer,
  PageNumber,
  ShadingType,
  ImageRun,
  convertInchesToTwip
} from 'docx';
import { saveAs } from 'file-saver';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AnnualReport,
  AnnualSectionProfile,
  AnnualUnitProfile,
  AnnualUnitStaffing,
  AnnualUnitAuthority,
  AnnualUnitProgramTable,
  AnnualUnitObstacle,
  AnnualUnitPlan,
  AnnualKpiSummaryItem
} from './annualReportTypes';
import { MasterUnit } from './units';
import { buildDocxCoverSection, renderCoverImageWithText } from './coverPageHelper';
import { Indikator, Capaian, Pengaturan, getJenisPengukuran } from './store';
import { getSubmittedMonthlyCapaianMap } from './annualKpiCalculator';

export interface UnitReportExportPayload {
  unit: MasterUnit;
  report: AnnualReport;
  profile: AnnualUnitProfile | null;
  staffing: AnnualUnitStaffing[];
  authorities: AnnualUnitAuthority[];
  programTables: AnnualUnitProgramTable[];
  kpiList: AnnualKpiSummaryItem[];
  unitIndikators: Indikator[];
  allCapaian: Capaian[];
  obstacles: AnnualUnitObstacle[];
  plans: AnnualUnitPlan[];
  pengaturan?: Pengaturan | null;
  currentUser?: any;
  sectionProfile?: AnnualSectionProfile | null;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const getStatusHex = (status?: string | null, fallback = '#00A8A8') => {
  if (status === 'Tercapai') return '#10B981';
  if (status === 'Mendekati Target') return '#F59E0B';
  if (status === 'Tidak Tercapai') return '#EF4444';
  return fallback;
};

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
}

function getApprovalMeta(payload: UnitReportExportPayload) {
  const { unit, report, profile, pengaturan, currentUser, sectionProfile } = payload;
  const year = report.report_year;
  const hospitalName = pengaturan?.nama_rs || 'UOBK RSUD AL-MULK KOTA SUKABUMI';
  const hospitalAddress =
    pengaturan?.alamat ||
    'Jl. Pelabuhan II No. Km. 6, Kel. Lembursitu, Kec. Lembursitu, Kota Sukabumi, Jawa Barat 43168';
  const hospitalPhone = pengaturan?.telepon || '(0266) 6243088';
  const hospitalEmail = pengaturan?.email || 'rsudalmulk@sukabumikota.go.id';

  const pejabatJabatan =
    sectionProfile?.pejabat_jabatan || 'Kepala Seksi Penunjang, Mutu, Humas dan Pemasaran';
  const pejabatNama = sectionProfile?.pejabat_nama || 'Dr. Fitri Wulandari';
  const pejabatNip = sectionProfile?.pejabat_nip || '19820415 200801 2 011';

  const kepalaUnitNama =
    profile?.kepala_unit_nama ||
    (currentUser?.role === 'Kepala Unit' && currentUser?.unit === unit.name
      ? currentUser?.nama
      : `Kepala Unit ${unit.name}`);
  const kepalaUnitNip = profile?.kepala_unit_nip
    ? `NIP. ${profile.kepala_unit_nip}`
    : 'NIP. ....................................................';

  return {
    year,
    hospitalName,
    hospitalAddress,
    hospitalPhone,
    hospitalEmail,
    pejabatJabatan,
    pejabatNama,
    pejabatNip,
    kepalaUnitNama,
    kepalaUnitNip
  };
}

/**
 * Renders a crisp high-DPI PNG chart for a single indicator's 12-month KPI trend
 * using offscreen HTML5 Canvas so it embeds reliably in both Word and PDF exports.
 */
function renderIndicatorChartPng(
  ind: Indikator,
  capaianList: Capaian[],
  year: number
): { dataUrl: string; bytes: Uint8Array } | null {
  if (typeof document === 'undefined') return null;

  const width = 1000;
  const height = 380;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const monthMap = getSubmittedMonthlyCapaianMap(ind.id, capaianList, year);
  const jenis = getJenisPengukuran(ind);
  const satuan = ind.satuan || (jenis === 'Persentase' ? '%' : jenis === 'Durasi' ? 'Menit' : '');
  const targetPrefix = ind.arah_target === 'Semakin Rendah' ? '≤' : '≥';
  const primaryStroke = jenis === 'Durasi' ? '#0284c7' : '#00A8A8';

  const points = MONTHS_SHORT.map((short, idx) => {
    const cap = monthMap.get(idx + 1);
    return {
      name: short,
      realisasi: cap ? Number(cap.capaian) : null,
      status: cap ? cap.status : null
    };
  });

  const reportedPoints = points.filter(p => p.realisasi !== null);
  const reportedCount = reportedPoints.length;
  const tercapaiCount = reportedPoints.filter(p => p.status === 'Tercapai').length;
  const latestPoint = reportedCount > 0 ? reportedPoints[reportedCount - 1] : null;

  const summaryValue =
    reportedCount > 0
      ? jenis === 'Jumlah'
        ? Math.round(reportedPoints.reduce((acc, p) => acc + (p.realisasi || 0), 0) * 10) / 10
        : Math.round((reportedPoints.reduce((acc, p) => acc + (p.realisasi || 0), 0) / reportedCount) * 10) / 10
      : null;

  const maxDataVal = reportedPoints.reduce((max, p) => Math.max(max, p.realisasi || 0), 0);
  const yMax =
    jenis === 'Persentase'
      ? Math.max(100, Math.ceil(maxDataVal))
      : Math.max(Math.ceil(Math.max(maxDataVal, Number(ind.target) || 0) * 1.2), 10);

  // Card background & border
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  // Header badges
  const drawPill = (x: number, y: number, text: string, bg: string, fg: string, border?: string) => {
    ctx.font = 'bold 16px Arial, sans-serif';
    const textW = ctx.measureText(text).width;
    const pillW = textW + 20;
    const pillH = 26;
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, pillW, pillH);
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, pillW, pillH);
    }
    ctx.fillStyle = fg;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 10, y + pillH / 2 + 1);
    return x + pillW + 8;
  };

  let curX = 22;
  curX = drawPill(curX, 16, ind.kode, '#F1F5F9', '#334155', '#CBD5E1');
  const jenisColors =
    jenis === 'Persentase'
      ? ['#F0FDFA', '#0F766E']
      : jenis === 'Jumlah'
      ? ['#EEF2FF', '#4338CA']
      : ['#F0F9FF', '#0369A1'];
  curX = drawPill(curX, 16, jenis, jenisColors[0], jenisColors[1]);
  drawPill(
    curX,
    16,
    `Target ${targetPrefix} ${ind.target}${satuan ? ` ${satuan}` : ''}`,
    '#ECFDF5',
    '#047857',
    '#A7F3D0'
  );

  // Latest status badge (top right)
  const latestText = latestPoint
    ? `${latestPoint.name}: ${latestPoint.realisasi}${satuan ? ` ${satuan}` : ''} (${latestPoint.status})`
    : 'Belum Ada Data';
  const latestStyle = !latestPoint
    ? ['#F1F5F9', '#64748B', '#CBD5E1']
    : latestPoint.status === 'Tercapai'
    ? ['#ECFDF5', '#047857', '#A7F3D0']
    : latestPoint.status === 'Mendekati Target'
    ? ['#FFFBEB', '#B45309', '#FDE68A']
    : ['#FEF2F2', '#B91C1C', '#FECACA'];
  ctx.font = 'bold 15px Arial, sans-serif';
  const latestW = ctx.measureText(latestText).width + 20;
  drawPill(width - 22 - latestW, 16, latestText, latestStyle[0], latestStyle[1], latestStyle[2]);

  // Indicator title
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.fillStyle = '#1E293B';
  ctx.textBaseline = 'top';
  let titleText = ind.nama || '-';
  const maxTitleW = width - 44;
  while (titleText.length > 10 && ctx.measureText(titleText).width > maxTitleW) {
    titleText = `${titleText.slice(0, -4)}...`;
  }
  ctx.fillText(titleText, 22, 52);

  // Plot geometry
  const plotLeft = 74;
  const plotRight = width - 28;
  const plotTop = 94;
  const plotBottom = 312;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  if (reportedCount === 0) {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(plotLeft, plotTop, plotW, plotH);
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(plotLeft, plotTop, plotW, plotH);
    ctx.setLineDash([]);
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 17px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Belum ada data realisasi submitted tahun ${year}`, plotLeft + plotW / 2, plotTop + plotH / 2 - 12);
    ctx.font = '14px Arial, sans-serif';
    ctx.fillText(
      `Target standar: ${targetPrefix} ${ind.target}${satuan ? ` ${satuan}` : ''}`,
      plotLeft + plotW / 2,
      plotTop + plotH / 2 + 14
    );
    ctx.textAlign = 'left';
  } else {
    // Y-axis gridlines (5 ticks)
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const ratio = i / 4;
      const val = Math.round(yMax * (1 - ratio) * 10) / 10;
      const y = plotTop + plotH * ratio;
      ctx.strokeStyle = '#F1F5F9';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(plotLeft, y);
      ctx.lineTo(plotRight, y);
      ctx.stroke();

      ctx.fillStyle = '#64748B';
      const label = jenis === 'Persentase' ? `${val}%` : `${val}`;
      ctx.fillText(label, plotLeft - 10, y);
    }

    // Target dashed line
    const targetVal = Number(ind.target) || 0;
    const clampedTarget = Math.min(Math.max(targetVal, 0), yMax);
    const targetY = plotBottom - (clampedTarget / yMax) * plotH;
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = jenis === 'Durasi' ? '#F59E0B' : '#10B981';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(plotLeft, targetY);
    ctx.lineTo(plotRight, targetY);
    ctx.stroke();
    ctx.restore();

    // X-axis month labels
    const stepX = plotW / points.length;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 14px Arial, sans-serif';
    points.forEach((pt, idx) => {
      const cx = plotLeft + stepX * (idx + 0.5);
      ctx.fillStyle = '#64748B';
      ctx.fillText(pt.name, cx, plotBottom + 8);
    });

    if (jenis === 'Jumlah') {
      const barW = Math.min(stepX * 0.56, 38);
      points.forEach((pt, idx) => {
        if (pt.realisasi === null) return;
        const cx = plotLeft + stepX * (idx + 0.5);
        const h = (Math.min(Math.max(pt.realisasi, 0), yMax) / yMax) * plotH;
        const y = plotBottom - h;
        ctx.fillStyle = getStatusHex(pt.status, '#0D9488');
        ctx.fillRect(cx - barW / 2, y, barW, h);
      });
    } else {
      // Polyline connecting non-null points
      const coords = points
        .map((pt, idx) => {
          if (pt.realisasi === null) return null;
          const cx = plotLeft + stepX * (idx + 0.5);
          const cy = plotBottom - (Math.min(Math.max(pt.realisasi, 0), yMax) / yMax) * plotH;
          return { cx, cy, status: pt.status };
        })
        .filter((c): c is { cx: number; cy: number; status: any } => c !== null);

      if (coords.length > 1) {
        ctx.strokeStyle = primaryStroke;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        coords.forEach((c, idx) => {
          if (idx === 0) ctx.moveTo(c.cx, c.cy);
          else ctx.lineTo(c.cx, c.cy);
        });
        ctx.stroke();
      }

      // Status-colored dots
      coords.forEach(c => {
        ctx.fillStyle = getStatusHex(c.status, primaryStroke);
        ctx.beginPath();
        ctx.arc(c.cx, c.cy, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    }
  }

  // Footer divider + stats
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(22, 342);
  ctx.lineTo(width - 22, 342);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText(`Terlaporkan: ${reportedCount}/12 periode`, 24, 361);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#047857';
  ctx.fillText(`Tercapai Target: ${tercapaiCount} periode`, width / 2, 361);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#1E293B';
  const summaryLabel = jenis === 'Jumlah' ? 'Total Akumulasi' : 'Rerata';
  const summaryDisplay =
    summaryValue !== null ? `${summaryValue}${jenis === 'Persentase' ? '%' : satuan ? ` ${satuan}` : ''}` : '-';
  ctx.fillText(`${summaryLabel}: ${summaryDisplay}`, width - 24, 361);

  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { dataUrl, bytes };
}

/**
 * Generates and downloads an official Word (.docx) Annual Report for a single unit.
 */
export async function generateUnitReportDocx(payload: UnitReportExportPayload) {
  const {
    unit,
    profile,
    staffing,
    authorities,
    programTables,
    kpiList,
    unitIndikators,
    allCapaian,
    obstacles,
    plans
  } = payload;
  const meta = getApprovalMeta(payload);
  const { year } = meta;

  const titleFont = 'Arial';
  const bodyFont = 'Arial';

  const p = (
    text: string,
    bold = false,
    size = 21,
    align: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT,
    spaceAfter = 100
  ) =>
    new Paragraph({
      alignment: align,
      spacing: { after: spaceAfter, line: 276 },
      children: [new TextRun({ text: text || '-', bold, size, font: bodyFont })]
    });

  const h1 = (text: string) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 240, after: 120 },
      children: [new TextRun({ text, bold: true, size: 26, color: '0D5C75', font: titleFont })]
    });

  const h2 = (text: string) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 160, after: 80 },
      children: [new TextRun({ text, bold: true, size: 22, color: '047857', font: titleFont })]
    });

  const tableCell = (
    text: string,
    isHeader = false,
    widthPercent?: number,
    align: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT,
    headerFill = '0D5C75',
    headerTextColor = 'FFFFFF'
  ) =>
    new TableCell({
      width: widthPercent ? { size: widthPercent, type: WidthType.PERCENTAGE } : undefined,
      shading: isHeader ? { fill: headerFill, type: ShadingType.CLEAR } : undefined,
      margins: { top: 80, bottom: 80, left: 100, right: 100 },
      children: [
        new Paragraph({
          alignment: align,
          children: [
            new TextRun({
              text: text || '-',
              bold: isHeader,
              color: isHeader ? headerTextColor : '000000',
              size: isHeader ? 18 : 17,
              font: bodyFont
            })
          ]
        })
      ]
    });

  const children: any[] = [];

  // KOP & JUDUL
  children.push(
    p('PEMERINTAH KOTA SUKABUMI', true, 24, AlignmentType.CENTER, 40),
    p('DINAS KESEHATAN', true, 22, AlignmentType.CENTER, 40),
    p(meta.hospitalName.toUpperCase(), true, 30, AlignmentType.CENTER, 60),
    p(meta.hospitalAddress, false, 18, AlignmentType.CENTER, 40),
    p(`Telp: ${meta.hospitalPhone} | Email: ${meta.hospitalEmail}`, false, 17, AlignmentType.CENTER, 120),
    p('================================================================================', false, 18, AlignmentType.CENTER, 200),
    p('LAPORAN AKUNTABILITAS KINERJA TAHUNAN', true, 28, AlignmentType.CENTER, 80),
    p(`UNIT ${unit.name.toUpperCase()} (${unit.kategori.toUpperCase()})`, true, 24, AlignmentType.CENTER, 60),
    p(`TAHUN ANGGARAN ${year}`, true, 22, AlignmentType.CENTER, 280)
  );

  // BAB I
  children.push(
    h1('BAB I. PROFIL DAN GAMBARAN UMUM UNIT'),
    h2('1.1 Identitas dan Jam Operasional'),
    p(`Nama Unit: ${unit.name} | Kategori: ${unit.kategori} | Jam Operasional: ${profile?.operating_hours || '24 Jam / Sesuai Jadwal Pelayanan'}`),
    h2('1.2 Gambaran Umum Unit'),
    p(
      profile?.unit_overview ||
        `Unit ${unit.name} merupakan salah satu unit kerja pelayanan di lingkungan ${meta.hospitalName} yang menyelenggarakan kegiatan operasional pelayanan mutu penunjang kesehatan.`,
      false,
      21,
      AlignmentType.JUSTIFIED
    ),
    h2('1.3 Tugas Pokok dan Fungsi (Tupoksi)'),
    p(profile?.main_duties || 'Melaksanakan kegiatan pelayanan teknis operasional sesuai standar profesi dan SPO rumah sakit.'),
    h2('1.4 Ruang Lingkup dan Jenis Pelayanan'),
    p(`Ruang Lingkup: ${profile?.service_scope || '-'}`),
    p(`Jenis Layanan: ${profile?.service_types || '-'}`),
    h2('1.5 Sarana, Prasarana dan Fasilitas Pelayanan'),
    p(profile?.facilities || '-')
  );

  // BAB II
  const totalStaff = staffing.length;
  const totalPns = staffing.filter(s => s.employment_status === 'PNS').length;
  const totalPppk = staffing.filter(s => s.employment_status === 'PPPK').length;
  const totalThl = staffing.filter(s => s.employment_status === 'THL' || s.employment_status === 'Kontrak').length;
  const totalAda = staffing.reduce((sum, s) => sum + (Number(s.available_count) || 1), 0);
  const totalButuh = staffing.reduce((sum, s) => sum + (Number(s.required_count) || 1), 0);
  const selisihStaff = totalButuh - totalAda;

  children.push(
    h1('BAB II. SUMBER DAYA MANUSIA (SDM) DAN PEMBAGIAN TUGAS'),
    h2('2.1 Komposisi dan Analisis Ketenagaan'),
    p(
      `Unit ${unit.name} memiliki total ketenagaan sebanyak ${totalStaff} orang (PNS: ${totalPns} orang, PPPK: ${totalPppk} orang, THL/Kontrak: ${totalThl} orang). Total kebutuhan riil adalah ${totalButuh} orang dengan ketersediaan eksisting ${totalAda} orang (${
        selisihStaff > 0 ? `kekurangan ${selisihStaff} orang` : selisihStaff < 0 ? `kelebihan ${Math.abs(selisihStaff)} orang` : 'sesuai kebutuhan riil'
      }).`
    )
  );

  if (staffing.length > 0) {
    const sRows = [
      new TableRow({
        children: [
          tableCell('No', true, 6, AlignmentType.CENTER),
          tableCell('Nama Pegawai', true, 24),
          tableCell('Pendidikan', true, 16),
          tableCell('Profesi', true, 16),
          tableCell('Jabatan', true, 18),
          tableCell('Status', true, 10, AlignmentType.CENTER),
          tableCell('Ada/Butuh', true, 10, AlignmentType.CENTER)
        ]
      })
    ];
    staffing.forEach((s, idx) => {
      sRows.push(
        new TableRow({
          children: [
            tableCell(String(idx + 1), false, 6, AlignmentType.CENTER),
            tableCell(s.employee_name),
            tableCell(s.education || '-'),
            tableCell(s.profession || '-'),
            tableCell(s.position || '-'),
            tableCell(s.employment_status || '-', false, 10, AlignmentType.CENTER),
            tableCell(`${s.available_count || 1} / ${s.required_count || 1}`, false, 10, AlignmentType.CENTER)
          ]
        })
      );
    });
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: sRows }));
  } else {
    children.push(p('Belum ada data ketenagaan yang dicatat.'));
  }

  children.push(h2('2.2 Uraian Tugas Pokok dan Kewenangan Staf'));
  if (authorities.length > 0) {
    const aRows = [
      new TableRow({
        children: [
          tableCell('No', true, 6, AlignmentType.CENTER),
          tableCell('Nama Pegawai', true, 20),
          tableCell('Jabatan', true, 16),
          tableCell('Tugas Pokok', true, 22),
          tableCell('Tanggung Jawab', true, 18),
          tableCell('Kewenangan', true, 18)
        ]
      })
    ];
    authorities.forEach((a, idx) => {
      aRows.push(
        new TableRow({
          children: [
            tableCell(String(idx + 1), false, 6, AlignmentType.CENTER),
            tableCell(a.employee_name),
            tableCell(a.position || '-'),
            tableCell(a.main_duties || '-'),
            tableCell(a.responsibilities || '-'),
            tableCell(a.authorities || '-')
          ]
        })
      );
    });
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: aRows }));
  } else {
    children.push(p('Belum ada rincian uraian tugas staf yang dicatat.'));
  }

  // BAB III
  children.push(h1('BAB III. PROGRAM DAN KEGIATAN OPERASIONAL UNIT'));
  if (programTables.length > 0) {
    programTables.forEach((tbl, tIdx) => {
      children.push(h2(`3.${tIdx + 1} ${tbl.table_title}`));
      const cols = tbl.columns_definition || [];
      const rows = tbl.rows_data || [];
      const hasNoCol = cols.some(c => /^(no|nomor)\.?$/i.test((c.label || '').trim()));
      if (cols.length > 0) {
        const tRows = [
          new TableRow({
            children: [
              ...(!hasNoCol ? [tableCell('No', true, 6, AlignmentType.CENTER)] : []),
              ...cols.map(c => tableCell(c.label, true))
            ]
          })
        ];
        rows.forEach((r, rIdx) => {
          tRows.push(
            new TableRow({
              children: [
                ...(!hasNoCol ? [tableCell(String(rIdx + 1), false, 6, AlignmentType.CENTER)] : []),
                ...cols.map(c => tableCell(r[c.key] !== undefined && r[c.key] !== null ? String(r[c.key]) : '-'))
              ]
            })
          );
        });
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: tRows }));
      }
      if (tbl.analisa) {
        children.push(p(`Analisa Capaian Program & Kegiatan: ${tbl.analisa}`, false, 19));
      }
      if (tbl.rekomendasi) {
        children.push(p(`Rekomendasi & Tindak Lanjut: ${tbl.rekomendasi}`, false, 19));
      }
    });
  } else {
    children.push(
      p(
        'Kegiatan operasional pelayanan unit berjalan secara teratur sesuai Standar Prosedur Operasional (SPO) dan pedoman teknis yang berlaku.'
      )
    );
  }

  // BAB IV
  const totalKpi = kpiList.length;
  const tercapaiKpi = kpiList.filter(k => k.status === 'Tercapai').length;
  const persenKpi = totalKpi > 0 ? Math.round((tercapaiKpi / totalKpi) * 100) : 0;

  children.push(
    new Paragraph({ children: [new PageBreak()] }),
    h1(`BAB IV. CAPAIAN INDIKATOR KINERJA (KPI) MUTU TAHUN ${year}`),
    p(
      `Berdasarkan hasil pengukuran indikator mutu pelayanan secara berkala pada tahun ${year}, unit ${unit.name} mencatat ${tercapaiKpi} dari ${totalKpi} indikator (${persenKpi}%) berhasil mencapai target kinerja mutu yang ditetapkan.`
    )
  );

  if (kpiList.length > 0) {
    const kRows = [
      new TableRow({
        children: [
          tableCell('No', true, 6, AlignmentType.CENTER),
          tableCell('Kode', true, 12),
          tableCell('Indikator Kinerja Mutu', true, 36),
          tableCell('Target', true, 12, AlignmentType.CENTER),
          tableCell('Realisasi', true, 12, AlignmentType.CENTER),
          tableCell('Bulan Lapor', true, 10, AlignmentType.CENTER),
          tableCell('Status', true, 12, AlignmentType.CENTER)
        ]
      })
    ];
    kpiList.forEach((kpi, idx) => {
      kRows.push(
        new TableRow({
          children: [
            tableCell(String(idx + 1), false, 6, AlignmentType.CENTER),
            tableCell(kpi.kode),
            tableCell(kpi.nama),
            tableCell(`${kpi.target} ${kpi.satuan}`, false, 12, AlignmentType.CENTER),
            tableCell(kpi.months_reported > 0 ? `${kpi.capaian_annual} ${kpi.satuan}` : '-', false, 12, AlignmentType.CENTER),
            tableCell(`${kpi.months_reported} bln`, false, 10, AlignmentType.CENTER),
            tableCell(kpi.status, false, 12, AlignmentType.CENTER)
          ]
        })
      );
    });
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: kRows }));
  } else {
    children.push(p('Belum ada indikator KPI terdaftar untuk unit ini.'));
  }

  // 4.2 Grafik Tren Kinerja Per Indikator (1 grafik per lebar halaman)
  if (unitIndikators.length > 0) {
    children.push(h2(`4.2 Grafik Tren Kinerja Per Indikator (Januari – Desember ${year})`));
    unitIndikators.forEach(ind => {
      const rendered = renderIndicatorChartPng(ind, allCapaian, year);
      if (rendered) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 100, after: 120 },
            children: [
              new ImageRun({
                type: 'png',
                data: rendered.bytes,
                transformation: {
                  width: 600,
                  height: 228
                }
              })
            ]
          })
        );
      }
    });
  }

  // BAB V
  children.push(h1('BAB V. HAMBATAN DAN UPAYA PEMECAHAN MASALAH'));
  if (obstacles.length > 0) {
    const oRows = [
      new TableRow({
        children: [
          tableCell('No', true, 6, AlignmentType.CENTER),
          tableCell('Masalah / Hambatan', true, 22),
          tableCell('Kategori', true, 12),
          tableCell('Akar Masalah', true, 20),
          tableCell('Dampak Pelayanan', true, 18),
          tableCell('Dukungan Diharapkan', true, 14),
          tableCell('Prioritas', true, 8, AlignmentType.CENTER)
        ]
      })
    ];
    obstacles.forEach((o, idx) => {
      oRows.push(
        new TableRow({
          children: [
            tableCell(String(idx + 1), false, 6, AlignmentType.CENTER),
            tableCell(o.problem_title),
            tableCell(o.category || '-'),
            tableCell(o.root_cause || '-'),
            tableCell(o.service_impact || '-'),
            tableCell(o.management_support || '-'),
            tableCell(o.priority || 'Sedang', false, 8, AlignmentType.CENTER)
          ]
        })
      );
    });
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: oRows }));
  } else {
    children.push(p('Tidak terdapat hambatan kritis operasional selama tahun pelaporan.'));
  }

  // BAB VI
  children.push(h1(`BAB VI. RENCANA KERJA DAN USULAN KEBUTUHAN BARANG/KEGIATAN TAHUN ${year + 1}`));
  if (plans.length > 0) {
    const pRows = [
      new TableRow({
        children: [
          tableCell('No', true, 4, AlignmentType.CENTER, '96C141', '0F172A'),
          tableCell('Nama Kegiatan/Barang', true, 24, AlignmentType.LEFT, '96C141', '0F172A'),
          tableCell('Masalah/Latar Belakang', true, 23, AlignmentType.LEFT, '96C141', '0F172A'),
          tableCell('Vol', true, 5, AlignmentType.CENTER, '96C141', '0F172A'),
          tableCell('Satuan', true, 7, AlignmentType.CENTER, '96C141', '0F172A'),
          tableCell('Harga (Rp)', true, 12, AlignmentType.RIGHT, '96C141', '0F172A'),
          tableCell('Jumlah (Rp)', true, 12, AlignmentType.RIGHT, '96C141', '0F172A'),
          tableCell('Waktu', true, 6, AlignmentType.CENTER, '96C141', '0F172A'),
          tableCell('Urgensi', true, 7, AlignmentType.CENTER, '96C141', '0F172A')
        ]
      })
    ];
    let grandTotal = 0;
    plans.forEach((plan, idx) => {
      const vol = Number(plan.volume) > 0 ? Number(plan.volume) : 1;
      const harga = Number(plan.harga_satuan) || 0;
      const jumlah =
        plan.total_biaya !== undefined && plan.total_biaya !== null && Number(plan.total_biaya) > 0
          ? Number(plan.total_biaya)
          : vol * harga;
      grandTotal += jumlah;
      pRows.push(
        new TableRow({
          children: [
            tableCell(String(idx + 1), false, 4, AlignmentType.CENTER),
            tableCell(plan.action_plan),
            tableCell(plan.problem || '-'),
            tableCell(String(vol), false, 5, AlignmentType.CENTER),
            tableCell(plan.satuan || 'Paket', false, 7, AlignmentType.CENTER),
            tableCell(harga > 0 ? `Rp ${harga.toLocaleString('id-ID')}` : '-', false, 12, AlignmentType.RIGHT),
            tableCell(jumlah > 0 ? `Rp ${jumlah.toLocaleString('id-ID')}` : '-', false, 12, AlignmentType.RIGHT),
            tableCell(plan.waktu || plan.target_completion || 'Januari', false, 6, AlignmentType.CENTER),
            tableCell(plan.urgensi || plan.priority || 'Sedang', false, 7, AlignmentType.CENTER)
          ]
        })
      );
    });
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: pRows }));
    children.push(
      p(`Total Estimasi Anggaran: Rp ${grandTotal.toLocaleString('id-ID')}`, true, 21, AlignmentType.RIGHT, 180)
    );
  } else {
    children.push(p(`Rencana kerja tindak lanjut terintegrasi dengan RKA tahun ${year + 1}.`));
  }

  // LEMBAR PENGESAHAN DUA PIHAK
  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const signBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };
  children.push(
    new Paragraph({ spacing: { before: 300 } }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: noBorder,
        bottom: noBorder,
        left: noBorder,
        right: noBorder,
        insideHorizontal: noBorder,
        insideVertical: noBorder
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: signBorders,
              children: [
                p('Mengetahui,', false, 20, AlignmentType.CENTER, 40),
                p(meta.pejabatJabatan, true, 20, AlignmentType.CENTER, 40),
                p(meta.hospitalName, false, 20, AlignmentType.CENTER, 600),
                p(meta.pejabatNama, true, 20, AlignmentType.CENTER, 40),
                p(`NIP. ${meta.pejabatNip}`, false, 19, AlignmentType.CENTER, 40)
              ]
            }),
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: signBorders,
              children: [
                p(`Sukabumi, 31 Desember ${year}`, false, 20, AlignmentType.CENTER, 40),
                p(`Kepala Unit ${unit.name}`, true, 20, AlignmentType.CENTER, 40),
                p(meta.hospitalName, false, 20, AlignmentType.CENTER, 600),
                p(meta.kepalaUnitNama, true, 20, AlignmentType.CENTER, 40),
                p(meta.kepalaUnitNip, false, 19, AlignmentType.CENTER, 40)
              ]
            })
          ]
        })
      ]
    })
  );

  const coverRendered = await renderCoverImageWithText({
    isSection: false,
    unitName: unit.name,
    year
  });

  const mainSection = {
    properties: {
      page: {
        margin: {
          top: convertInchesToTwip(0.75),
          right: convertInchesToTwip(0.75),
          bottom: convertInchesToTwip(0.75),
          left: convertInchesToTwip(0.75)
        }
      }
    },
    headers: {
      default: new Header({
        children: [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({
                text: `Laporan Tahunan Unit ${unit.name} - RSUD Al-Mulk ${year}`,
                size: 16,
                color: '888888',
                font: bodyFont
              })
            ]
          })
        ]
      })
    },
    footers: {
      default: new Footer({
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ text: 'Halaman ', size: 16, color: '888888' }),
              new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '888888' }),
              new TextRun({ text: ' dari ', size: 16, color: '888888' }),
              new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: '888888' })
            ]
          })
        ]
      })
    },
    children
  };

  const doc = new Document({
    sections: coverRendered
      ? [buildDocxCoverSection(coverRendered.arrayBuffer), mainSection]
      : [mainSection]
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `Laporan_Tahunan_Unit_${sanitizeFilename(unit.name)}_RSUD_Al-Mulk_${year}.docx`);
}

/**
 * Generates and downloads an official PDF Annual Report for a single unit,
 * including single-column 12-month KPI trend charts for every indicator.
 */
export async function generateUnitReportPdf(payload: UnitReportExportPayload) {
  const {
    unit,
    profile,
    staffing,
    authorities,
    programTables,
    kpiList,
    unitIndikators,
    allCapaian,
    obstacles,
    plans
  } = payload;
  const meta = getApprovalMeta(payload);
  const { year } = meta;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  let currentY = 18;

  const addPageHeaderFooter = () => {
    const pageNum = doc.getNumberOfPages();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(130, 130, 130);
    doc.text(`Laporan Tahunan Unit ${unit.name} RSUD Al-Mulk - Tahun ${year}`, pageWidth - 15, 10, {
      align: 'right'
    });
    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(0.3);
    doc.line(15, pageHeight - 12, pageWidth - 15, pageHeight - 12);
    doc.text(meta.hospitalName, 15, pageHeight - 8);
    doc.text(`Halaman ${pageNum}`, pageWidth - 15, pageHeight - 8, { align: 'right' });
  };

  const checkPageBreak = (neededHeight: number) => {
    if (currentY + neededHeight > pageHeight - 18) {
      doc.addPage();
      currentY = 18;
      addPageHeaderFooter();
    }
  };

  const renderSectionTitle = (title: string) => {
    checkPageBreak(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(13, 92, 117);
    doc.text(title, 15, currentY);
    doc.setDrawColor(13, 92, 117);
    doc.setLineWidth(0.4);
    doc.line(15, currentY + 1.5, pageWidth - 15, currentY + 1.5);
    currentY += 7;
  };

  const renderSubSection = (subtitle: string, bodyText: string) => {
    checkPageBreak(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(subtitle, 15, currentY);
    currentY += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(bodyText || '-', pageWidth - 30);
    lines.forEach((line: string) => {
      checkPageBreak(5);
      doc.text(line, 15, currentY);
      currentY += 4.2;
    });
    currentY += 3;
  };

  // COVER DEPAN RESMI LAPORAN UNIT
  const coverRendered = await renderCoverImageWithText({
    isSection: false,
    unitName: unit.name,
    year
  });
  if (coverRendered) {
    doc.addImage(coverRendered.dataUrl, 'PNG', 0, 0, pageWidth, pageHeight);
    doc.addPage();
    currentY = 18;
    addPageHeaderFooter();
  }

  // KOP SURAT
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text('PEMERINTAH KOTA SUKABUMI', pageWidth / 2, currentY, { align: 'center' });
  currentY += 4.5;
  doc.setFontSize(9.5);
  doc.text('DINAS KESEHATAN', pageWidth / 2, currentY, { align: 'center' });
  currentY += 5.5;
  doc.setFontSize(13);
  doc.setTextColor(13, 92, 117);
  doc.text(meta.hospitalName.toUpperCase(), pageWidth / 2, currentY, { align: 'center' });
  currentY += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(meta.hospitalAddress, pageWidth / 2, currentY, { align: 'center' });
  currentY += 4;
  doc.text(`Telp: ${meta.hospitalPhone} | Email: ${meta.hospitalEmail}`, pageWidth / 2, currentY, {
    align: 'center'
  });
  currentY += 3;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.9);
  doc.line(15, currentY, pageWidth - 15, currentY);
  doc.setLineWidth(0.3);
  doc.line(15, currentY + 1.2, pageWidth - 15, currentY + 1.2);
  currentY += 9;

  // JUDUL
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('LAPORAN AKUNTABILITAS KINERJA TAHUNAN', pageWidth / 2, currentY, { align: 'center' });
  currentY += 5.5;
  doc.setFontSize(11);
  doc.setTextColor(13, 92, 117);
  doc.text(`UNIT ${unit.name.toUpperCase()} (${unit.kategori.toUpperCase()})`, pageWidth / 2, currentY, {
    align: 'center'
  });
  currentY += 5;
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(`TAHUN ANGGARAN ${year}`, pageWidth / 2, currentY, { align: 'center' });
  currentY += 10;
  addPageHeaderFooter();

  // BAB I
  renderSectionTitle('BAB I. PROFIL DAN GAMBARAN UMUM UNIT');
  renderSubSection(
    '1.1 Identitas dan Jam Operasional',
    `Nama Unit: ${unit.name} | Kategori: ${unit.kategori} | Jam Operasional: ${profile?.operating_hours || '24 Jam / Sesuai Jadwal Pelayanan'}`
  );
  renderSubSection(
    '1.2 Gambaran Umum Unit',
    profile?.unit_overview ||
      `Unit ${unit.name} merupakan salah satu unit kerja pelayanan di lingkungan ${meta.hospitalName} yang menyelenggarakan kegiatan operasional pelayanan mutu penunjang kesehatan.`
  );
  renderSubSection(
    '1.3 Tugas Pokok dan Fungsi (Tupoksi)',
    profile?.main_duties || 'Melaksanakan kegiatan pelayanan teknis operasional sesuai standar profesi dan SPO rumah sakit.'
  );
  renderSubSection(
    '1.4 Ruang Lingkup dan Jenis Pelayanan',
    `Ruang Lingkup: ${profile?.service_scope || '-'}\nJenis Layanan: ${profile?.service_types || '-'}`
  );
  renderSubSection('1.5 Sarana, Prasarana dan Fasilitas Pelayanan', profile?.facilities || '-');

  // BAB II
  const totalStaff = staffing.length;
  const totalPns = staffing.filter(s => s.employment_status === 'PNS').length;
  const totalPppk = staffing.filter(s => s.employment_status === 'PPPK').length;
  const totalThl = staffing.filter(s => s.employment_status === 'THL' || s.employment_status === 'Kontrak').length;
  const totalAda = staffing.reduce((sum, s) => sum + (Number(s.available_count) || 1), 0);
  const totalButuh = staffing.reduce((sum, s) => sum + (Number(s.required_count) || 1), 0);
  const selisihStaff = totalButuh - totalAda;

  renderSectionTitle('BAB II. SUMBER DAYA MANUSIA (SDM) DAN PEMBAGIAN TUGAS');
  renderSubSection(
    '2.1 Komposisi dan Analisis Ketenagaan',
    `Unit ${unit.name} memiliki total ketenagaan sebanyak ${totalStaff} orang (PNS: ${totalPns} orang, PPPK: ${totalPppk} orang, THL/Kontrak: ${totalThl} orang). Total kebutuhan riil adalah ${totalButuh} orang dengan ketersediaan eksisting ${totalAda} orang (${
      selisihStaff > 0 ? `kekurangan ${selisihStaff} orang` : selisihStaff < 0 ? `kelebihan ${Math.abs(selisihStaff)} orang` : 'sesuai kebutuhan riil'
    }).`
  );

  if (staffing.length > 0) {
    autoTable(doc, {
      startY: currentY,
      head: [['No', 'Nama Pegawai', 'Pendidikan', 'Profesi', 'Jabatan', 'Status', 'Ada/Butuh']],
      body: staffing.map((s, idx) => [
        idx + 1,
        s.employee_name,
        s.education || '-',
        s.profession || '-',
        s.position || '-',
        s.employment_status || '-',
        `${s.available_count || 1} / ${s.required_count || 1}`
      ]),
      headStyles: { fillColor: [13, 92, 117], fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      margin: { left: 15, right: 15 },
      didDrawPage: () => addPageHeaderFooter()
    });
    currentY = (doc as any).lastAutoTable.finalY + 6;
  }

  checkPageBreak(18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2.2 Uraian Tugas Pokok dan Kewenangan Staf', 15, currentY);
  currentY += 4;

  if (authorities.length > 0) {
    autoTable(doc, {
      startY: currentY,
      head: [['No', 'Nama Pegawai', 'Jabatan', 'Tugas Pokok', 'Tanggung Jawab', 'Kewenangan']],
      body: authorities.map((a, idx) => [
        idx + 1,
        a.employee_name,
        a.position || '-',
        a.main_duties || '-',
        a.responsibilities || '-',
        a.authorities || '-'
      ]),
      headStyles: { fillColor: [13, 92, 117], fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      margin: { left: 15, right: 15 },
      didDrawPage: () => addPageHeaderFooter()
    });
    currentY = (doc as any).lastAutoTable.finalY + 6;
  } else {
    renderSubSection('', 'Belum ada rincian uraian tugas staf yang dicatat.');
  }

  // BAB III
  renderSectionTitle('BAB III. PROGRAM DAN KEGIATAN OPERASIONAL UNIT');
  if (programTables.length > 0) {
    programTables.forEach((tbl, tIdx) => {
      checkPageBreak(18);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`3.${tIdx + 1} ${tbl.table_title}`, 15, currentY);
      currentY += 4;

      const cols = tbl.columns_definition || [];
      const rows = tbl.rows_data || [];
      const hasNoCol = cols.some(c => /^(no|nomor)\.?$/i.test((c.label || '').trim()));
      if (cols.length > 0) {
        autoTable(doc, {
          startY: currentY,
          head: [[...(!hasNoCol ? ['No'] : []), ...cols.map(c => c.label)]],
          body: rows.map((r, rIdx) => [
            ...(!hasNoCol ? [rIdx + 1] : []),
            ...cols.map(c => (r[c.key] !== undefined && r[c.key] !== null ? String(r[c.key]) : '-'))
          ]),
          headStyles: { fillColor: [4, 120, 87], fontSize: 7.5 },
          bodyStyles: { fontSize: 7 },
          margin: { left: 15, right: 15 },
          didDrawPage: () => addPageHeaderFooter()
        });
        currentY = (doc as any).lastAutoTable.finalY + 4;
      }
      if (tbl.analisa) {
        renderSubSection('Analisa Capaian Program & Kegiatan', tbl.analisa);
      }
      if (tbl.rekomendasi) {
        renderSubSection('Rekomendasi & Tindak Lanjut', tbl.rekomendasi);
      }
    });
  } else {
    renderSubSection(
      '',
      'Kegiatan operasional pelayanan unit berjalan secara teratur sesuai Standar Prosedur Operasional (SPO) dan pedoman teknis yang berlaku.'
    );
  }

  // BAB IV
  const totalKpi = kpiList.length;
  const tercapaiKpi = kpiList.filter(k => k.status === 'Tercapai').length;
  const persenKpi = totalKpi > 0 ? Math.round((tercapaiKpi / totalKpi) * 100) : 0;

  renderSectionTitle(`BAB IV. CAPAIAN INDIKATOR KINERJA (KPI) MUTU TAHUN ${year}`);
  renderSubSection(
    '4.1 Rekapitulasi Capaian Indikator KPI',
    `Berdasarkan hasil pengukuran indikator mutu pelayanan secara berkala pada tahun ${year}, unit ${unit.name} mencatat ${tercapaiKpi} dari ${totalKpi} indikator (${persenKpi}%) berhasil mencapai target kinerja mutu yang ditetapkan.`
  );

  if (kpiList.length > 0) {
    autoTable(doc, {
      startY: currentY,
      head: [['No', 'Kode', 'Indikator Kinerja Mutu', 'Target', 'Realisasi', 'Bulan Lapor', 'Status']],
      body: kpiList.map((k, idx) => [
        idx + 1,
        k.kode,
        k.nama,
        `${k.target} ${k.satuan}`,
        k.months_reported > 0 ? `${k.capaian_annual} ${k.satuan}` : '-',
        `${k.months_reported} bln`,
        k.status
      ]),
      headStyles: { fillColor: [13, 92, 117], fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      margin: { left: 15, right: 15 },
      didDrawPage: () => addPageHeaderFooter()
    });
    currentY = (doc as any).lastAutoTable.finalY + 7;
  }

  // 4.2 Grafik Tren Kinerja Per Indikator (1 grafik penuh per baris lebar A4)
  if (unitIndikators.length > 0) {
    checkPageBreak(78);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`4.2 Grafik Tren Kinerja Per Indikator (Januari – Desember ${year})`, 15, currentY);
    currentY += 5;

    unitIndikators.forEach(ind => {
      const rendered = renderIndicatorChartPng(ind, allCapaian, year);
      if (rendered) {
        const chartW = pageWidth - 30; // 180mm full printable width
        const chartH = 68.4; // maintains 1000:380 ratio
        checkPageBreak(chartH + 5);
        doc.addImage(rendered.dataUrl, 'PNG', 15, currentY, chartW, chartH);
        currentY += chartH + 4;
      }
    });
  }

  // BAB V
  renderSectionTitle('BAB V. HAMBATAN DAN UPAYA PEMECAHAN MASALAH');
  if (obstacles.length > 0) {
    autoTable(doc, {
      startY: currentY,
      head: [['No', 'Masalah / Hambatan', 'Kategori', 'Akar Masalah', 'Dampak Pelayanan', 'Dukungan Diharapkan', 'Prioritas']],
      body: obstacles.map((o, idx) => [
        idx + 1,
        o.problem_title,
        o.category || '-',
        o.root_cause || '-',
        o.service_impact || '-',
        o.management_support || '-',
        o.priority || 'Sedang'
      ]),
      headStyles: { fillColor: [13, 92, 117], fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      margin: { left: 15, right: 15 },
      didDrawPage: () => addPageHeaderFooter()
    });
    currentY = (doc as any).lastAutoTable.finalY + 7;
  } else {
    renderSubSection('', 'Tidak terdapat hambatan kritis operasional selama tahun pelaporan.');
  }

  // BAB VI
  renderSectionTitle(`BAB VI. RENCANA KERJA DAN USULAN KEBUTUHAN BARANG/KEGIATAN TAHUN ${year + 1}`);
  if (plans.length > 0) {
    let grandTotal = 0;
    const planBody = plans.map((p, idx) => {
      const vol = Number(p.volume) > 0 ? Number(p.volume) : 1;
      const harga = Number(p.harga_satuan) || 0;
      const jumlah =
        p.total_biaya !== undefined && p.total_biaya !== null && Number(p.total_biaya) > 0
          ? Number(p.total_biaya)
          : vol * harga;
      grandTotal += jumlah;
      return [
        idx + 1,
        p.action_plan,
        p.problem || '-',
        vol,
        p.satuan || 'Paket',
        harga > 0 ? `Rp ${harga.toLocaleString('id-ID')}` : '-',
        jumlah > 0 ? `Rp ${jumlah.toLocaleString('id-ID')}` : '-',
        p.waktu || p.target_completion || 'Januari',
        p.urgensi || p.priority || 'Sedang'
      ];
    });

    autoTable(doc, {
      startY: currentY,
      head: [['No', 'Nama Kegiatan/Barang', 'Masalah/Latar Belakang', 'Vol', 'Satuan', 'Harga (Rp)', 'Jumlah (Rp)', 'Waktu', 'Urgensi']],
      body: planBody,
      foot: [[
        { content: 'Total Estimasi Anggaran:', colSpan: 6, styles: { halign: 'right', fontStyle: 'bold' } },
        { content: `Rp ${grandTotal.toLocaleString('id-ID')}`, styles: { halign: 'right', fontStyle: 'bold' } },
        { content: '', colSpan: 2 }
      ]],
      headStyles: { fillColor: [150, 193, 65], textColor: [20, 20, 20], fontSize: 7.5 },
      bodyStyles: { fontSize: 7 },
      columnStyles: { 7: { cellWidth: 16, halign: 'center' } },
      footStyles: { fillColor: [248, 250, 252], textColor: [15, 23, 42], fontSize: 7.5 },
      margin: { left: 15, right: 15 },
      didDrawPage: () => addPageHeaderFooter()
    });
    currentY = (doc as any).lastAutoTable.finalY + 10;
  } else {
    renderSubSection('', `Rencana kerja tindak lanjut terintegrasi dengan RKA tahun ${year + 1}.`);
  }

  // LEMBAR PENGESAHAN DUA PIHAK
  checkPageBreak(48);
  const leftX = pageWidth * 0.27;
  const rightX = pageWidth * 0.73;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Mengetahui,', leftX, currentY, { align: 'center' });
  doc.text(`Sukabumi, 31 Desember ${year}`, rightX, currentY, { align: 'center' });
  currentY += 4.5;

  doc.setFont('helvetica', 'bold');
  const leftJabatanLines = doc.splitTextToSize(meta.pejabatJabatan, 75);
  doc.text(leftJabatanLines, leftX, currentY, { align: 'center' });
  doc.text(`Kepala Unit ${unit.name}`, rightX, currentY, { align: 'center' });
  currentY += Math.max(leftJabatanLines.length, 1) * 4 + 1;

  doc.setFont('helvetica', 'normal');
  doc.text(meta.hospitalName, leftX, currentY, { align: 'center' });
  doc.text(meta.hospitalName, rightX, currentY, { align: 'center' });
  currentY += 20;

  doc.setFont('helvetica', 'bold');
  doc.text(meta.pejabatNama, leftX, currentY, { align: 'center' });
  doc.text(meta.kepalaUnitNama, rightX, currentY, { align: 'center' });
  currentY += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`NIP. ${meta.pejabatNip}`, leftX, currentY, { align: 'center' });
  doc.text(meta.kepalaUnitNip, rightX, currentY, { align: 'center' });

  doc.save(`Laporan_Tahunan_Unit_${sanitizeFilename(unit.name)}_RSUD_Al-Mulk_${year}.pdf`);
}
