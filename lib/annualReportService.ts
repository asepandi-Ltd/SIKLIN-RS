import { supabase } from './supabaseClient';
import { isSupabaseConfigured, isSupabaseReachableCached, logDbError } from './supabaseService';
import {
  AnnualReport,
  AnnualSectionProfile,
  AnnualUnitProfile,
  AnnualUnitStaffing,
  AnnualUnitAuthority,
  AnnualUnitProgramTable,
  DynamicTableColumn,
  AnnualUnitObstacle,
  AnnualUnitPlan,
  AnnualSectionPlan,
  AnnualReportSnapshot,
  AnnualReportFullData,
  AnnualKpiSummaryItem
} from './annualReportTypes';
import { ACTIVE_MASTER_UNITS, normalizeUnit, MasterUnit } from './units';
import { Indikator, Capaian } from './store';
import { calculateAnnualKpiForUnit } from './annualKpiCalculator';

// Local storage helper
const getStored = <T>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const setStored = <T>(key: string, val: T): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (e) {
    console.warn(`Failed writing to storage: ${key}`, e);
  }
};

// Reachability flag for annual report tables in Supabase
let hasAnnualTablesInDb: boolean | null = null;

export async function checkAnnualTablesExist(force = false): Promise<boolean> {
  if (!force && hasAnnualTablesInDb === true) return true;
  if (!isSupabaseConfigured()) {
    hasAnnualTablesInDb = false;
    return false;
  }
  try {
    const { error } = await supabase.from('annual_reports').select('id').limit(1);
    if (error && (error.code === 'PGRST205' || String(error.message).includes('schema cache'))) {
      hasAnnualTablesInDb = false;
      return false;
    }
    hasAnnualTablesInDb = !error;
    return hasAnnualTablesInDb;
  } catch {
    hasAnnualTablesInDb = false;
    return false;
  }
}

// ==========================================
// 1. Annual Reports
// ==========================================
export async function getAnnualReports(): Promise<AnnualReport[]> {
  const canUseDb = await checkAnnualTablesExist();
  if (canUseDb) {
    try {
      const { data, error } = await supabase
        .from('annual_reports')
        .select('*')
        .order('report_year', { ascending: false });
      if (!error && data) {
        setStored('sipakar_annual_reports', data);
        return data as AnnualReport[];
      }
      logDbError('getAnnualReports', error);
    } catch (err) {
      logDbError('getAnnualReports catch', err);
    }
  }
  return getStored<AnnualReport[]>('sipakar_annual_reports', [
    {
      id: 'rep-2026',
      report_year: 2026,
      report_title: 'Laporan Tahunan Seksi Penunjang, Mutu, Humas dan Pemasaran UOBK RSUD Al-Mulk Tahun 2026',
      created_by: 'Dr. Fitri Wulandari',
      created_at: new Date('2026-01-01').toISOString(),
      updated_at: new Date().toISOString()
    },
    {
      id: 'rep-2025',
      report_year: 2025,
      report_title: 'Laporan Tahunan Seksi Penunjang, Mutu, Humas dan Pemasaran UOBK RSUD Al-Mulk Tahun 2025',
      created_by: 'Dr. Fitri Wulandari',
      created_at: new Date('2025-01-01').toISOString(),
      updated_at: new Date('2025-12-31').toISOString()
    }
  ]);
}

export async function getOrCreateAnnualReport(year: number, userNama = 'Kepala Seksi'): Promise<AnnualReport> {
  const existingList = await getAnnualReports();
  const found = existingList.find(r => Number(r.report_year) === Number(year));
  if (found) return found;

  const newReport: AnnualReport = {
    id: `rep-${year}`,
    report_year: year,
    report_title: `Laporan Tahunan Seksi Penunjang, Mutu, Humas dan Pemasaran UOBK RSUD Al-Mulk Tahun ${year}`,
    created_by: userNama,
    updated_by: userNama,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  const updatedList = [newReport, ...existingList];
  setStored('sipakar_annual_reports', updatedList);

  if (await checkAnnualTablesExist()) {
    try {
      await supabase.from('annual_reports').upsert(newReport, { onConflict: 'report_year' });
    } catch (err) {
      logDbError('getOrCreateAnnualReport upsert', err);
    }
  }

  return newReport;
}

// ==========================================
// 2. Section Profile (Bab I, II, V)
// ==========================================
export async function getSectionProfile(reportId: string, year = 2026): Promise<AnnualSectionProfile> {
  if (await checkAnnualTablesExist()) {
    try {
      const { data, error } = await supabase
        .from('annual_section_profile')
        .select('*')
        .eq('report_id', reportId)
        .maybeSingle();
      if (!error && data) {
        setStored(`sipakar_sec_prof_${reportId}`, data);
        return data as AnnualSectionProfile;
      }
    } catch (err) {
      logDbError('getSectionProfile catch', err);
    }
  }

  const defaultProfile: AnnualSectionProfile = {
    id: `sec-prof-${reportId}`,
    report_id: reportId,
    background: `Rumah Sakit Umum Daerah (RSUD) Al-Mulk Kota Sukabumi berkomitmen memberikan pelayanan kesehatan berkualitas prima, merata, dan terjangkau bagi seluruh lapisan masyarakat. Seksi Penunjang, Mutu, Humas dan Pemasaran memegang peranan krusial sebagai pilar operasional klinis dan non-klinis dalam mendukung keselamatan pasien (patient safety) serta kepuasan pelanggan secara berkesinambungan pada Tahun Anggaran ${year}.`,
    objectives: `1. Menyajikan pertanggungjawaban akuntabilitas kinerja Seksi Penunjang, Mutu, Humas dan Pemasaran selama Tahun ${year}.\n2. Mengevaluasi pencapaian target Indikator Kinerja Utama (KPI) seluruh unit penunjang.\n3. Mengidentifikasi kendala, hambatan, serta kebutuhan sumber daya manusia, sarana prasarana, dan pembiayaan.\n4. Merumuskan rencana kerja operasional dan strategis seksi untuk peningkatan mutu pelayanan tahun berikutnya.`,
    section_overview: `Seksi Penunjang, Mutu, Humas dan Pemasaran RSUD Al-Mulk membawahi 11 unit kerja aktif yang terbagi atas Penunjang Medis (Laboratorium, Radiologi, Farmasi, Gizi, Mutu) dan Penunjang Non Medis (Rekam Medis, IT Rumah Sakit / ITRS, IPSRS, CSSD & Laundry, Humas dan Pemasaran, Kesehatan Lingkungan).`,
    organizational_structure: `Seksi Penunjang dipimpin oleh Kepala Seksi Penunjang, Mutu, Humas dan Pemasaran yang bertanggung jawab langsung kepada Direktur UOBK RSUD Al-Mulk. Di bawah Kepala Seksi terdapat 11 Kepala Unit / Penanggung Jawab Unit fungsional beserta staf pelaksana teknis.`,
    main_duties: `Melaksanakan perencanaan, pengorganisasian, koordinasi, pembinaan, pemantauan, evaluasi, dan pelaporan penyelenggaraan pelayanan penunjang medis, penunjang non medis, manajemen mutu rumah sakit, serta kehumasan dan pemasaran layanan RSUD Al-Mulk.`,
    general_conditions: `Sepanjang Tahun ${year}, pelayanan penunjang berjalan secara konsisten dengan peningkatan volume utilisasi layanan laboratorium, farmasi, digitalisasi SIMRS melalui ITRS, perbaikan sarana sanitasi IPAL, serta optimalisasi pemeliharaan alat elektromedik oleh IPSRS.`,
    swot_strength: `• Komitmen manajemen tinggi dalam peningkatan mutu & keselamatan pasien.\n• Sistem pelaporan kinerja digital SIPAKAR terintegrasi secara real-time.\n• Tenaga teknis profesional pada setiap unit berdedikasi tinggi.\n• Ketersediaan sarana laboratorium dan radiologi yang telah terkalibrasi.`,
    swot_weakness: `• Masih terdapat kesenjangan jumlah kebutuhan tenaga teknis (SDM) pada beberapa unit seperti CSSD, Farmasi, dan IT.\n• Ruang penyimpanan logistik dan rekam medis yang mendekati kapasitas maksimal.\n• Ketergantungan terhadap vendor eksternal untuk suku cadang alat berteknologi tinggi.`,
    swot_opportunity: `• Dukungan penuh Pemerintah Kota Sukabumi dalam penguatan layanan rujukan daerah.\n• Peluang pengembangan layanan penunjang unggulan (laboratorium terpadu & tele-radiologi).\n• Integrasi SATUSEHAT Kemenkes RI dan BPJS Kesehatan secara menyeluruh.`,
    swot_threat: `• Dinamika regulasi perizinan dan standar akreditasi rumah sakit yang semakin ketat.\n• Kenaikan harga reagen laboratorium dan bahan medis habis pakai impor.\n• Risiko fluktuasi pasokan obat dari distributor nasional.`,
    strategic_issues: `1. Pemenuhan rasio kecukupan tenaga kesehatan dan tenaga penunjang sesuai analisis beban kerja.\n2. Optimalisasi waktu tunggu layanan farmasi dan laboratorium darurat (cito).\n3. Percepatan digitalisasi rekam medis elektronik (RME) dan infrastruktur jaringan rumah sakit.\n4. Pemeliharaan preventif sarana prasarana dan IPAL secara berkelanjutan.`,
    conclusion: `Secara umum, kinerja Seksi Penunjang, Mutu, Humas dan Pemasaran RSUD Al-Mulk Tahun ${year} telah berjalan dengan sangat baik dan memenuhi standar akuntabilitas pelayanan publik. Sinergi lintas unit terbukti mampu menjaga mutu pelayanan dan keselamatan pasien.`,
    recommendation: `1. Melakukan rekrutmen atau penambahan tenaga formasi PPPK/kontrak untuk unit-unit yang mengalami defisit SDM.\n2. Mengalokasikan anggaran pemeliharaan preventif berkala untuk alat elektromedik dan sistem informasi.\n3. Memperkuat program pelatihan kompetensi berkelanjutan bagi staf penunjang.`,
    improvement_plan: `Menyusun SOP terpadu pemeliharaan alat kerja sama IPSRS-ITRS, menerapkan sistem antrean farmasi terintegrasi display, serta memperluas kapasitas pengarsipan digital rekam medis pada awal triwulan pertama tahun depan.`,
    pejabat_nama: 'Dr. Fitri Wulandari',
    pejabat_nip: '19820415 200801 2 011',
    pejabat_jabatan: 'Kepala Seksi Penunjang, Mutu, Humas dan Pemasaran'
  };

  return getStored<AnnualSectionProfile>(`sipakar_sec_prof_${reportId}`, defaultProfile);
}

export async function upsertSectionProfile(profile: AnnualSectionProfile): Promise<boolean> {
  const profileToSave: AnnualSectionProfile = {
    ...profile,
    id: profile.id || `sec-prof-${profile.report_id}`,
    updated_at: new Date().toISOString()
  };
  setStored(`sipakar_sec_prof_${profile.report_id}`, profileToSave);
  if (await checkAnnualTablesExist()) {
    try {
      const { error } = await supabase
        .from('annual_section_profile')
        .upsert(profileToSave, { onConflict: 'id' });
      if (error) {
        logDbError('upsertSectionProfile', error);
        return false;
      }
      return true;
    } catch (err) {
      logDbError('upsertSectionProfile catch', err);
      return false;
    }
  }
  return true;
}

// ==========================================
// 3. Unit Profiles (Modul 6.1)
// ==========================================
export function encodeProfileMeta(otherInfo?: string, kepalaNama?: string, kepalaNip?: string): string {
  const cleanInfo = (otherInfo || '').replace(/\s*<!--META:\{[\s\S]*?\}-->/g, '').trim();
  const meta: Record<string, string> = {};
  if (kepalaNama) meta.kepala_unit_nama = kepalaNama;
  if (kepalaNip) meta.kepala_unit_nip = kepalaNip;
  if (Object.keys(meta).length === 0) return cleanInfo;
  return `${cleanInfo} <!--META:${JSON.stringify(meta)}-->`.trim();
}

export function decodeProfileMeta(raw?: string): { other_information: string; kepala_unit_nama?: string; kepala_unit_nip?: string } {
  if (!raw) return { other_information: '' };
  const match = raw.match(/<!--META:([\s\S]*?)-->/);
  if (match) {
    try {
      const meta = JSON.parse(match[1]);
      const cleanInfo = raw.replace(/\s*<!--META:\{[\s\S]*?\}-->/g, '').trim();
      return {
        other_information: cleanInfo,
        kepala_unit_nama: meta.kepala_unit_nama,
        kepala_unit_nip: meta.kepala_unit_nip
      };
    } catch {
      // fallback
    }
  }
  return { other_information: raw };
}

export async function getUnitProfiles(reportId: string): Promise<Record<string, AnnualUnitProfile>> {
  const result: Record<string, AnnualUnitProfile> = {};

  if (await checkAnnualTablesExist()) {
    try {
      const { data, error } = await supabase
        .from('annual_unit_profiles')
        .select('*')
        .eq('report_id', reportId);
      if (!error && data) {
        data.forEach(p => {
          const decoded = decodeProfileMeta(p.other_information);
          result[p.unit_id] = {
            ...p,
            other_information: decoded.other_information,
            kepala_unit_nama: p.kepala_unit_nama || decoded.kepala_unit_nama || '',
            kepala_unit_nip: p.kepala_unit_nip || decoded.kepala_unit_nip || ''
          };
        });
        setStored(`sipakar_unit_profs_${reportId}`, result);
        return result;
      }
    } catch (err) {
      logDbError('getUnitProfiles catch', err);
    }
  }

  const stored = getStored<Record<string, AnnualUnitProfile>>(`sipakar_unit_profs_${reportId}`, {});
  return stored;
}

export async function getOrCreateUnitProfile(reportId: string, unit: MasterUnit): Promise<AnnualUnitProfile> {
  const all = await getUnitProfiles(reportId);
  if (all[unit.id]) return all[unit.id];

  const initial: AnnualUnitProfile = {
    ...getDefaultUnitProfile(reportId, unit.id),
    id: `uprof-${reportId}-${unit.id}`
  };

  await upsertUnitProfile(initial);
  return initial;
}

export async function upsertUnitProfile(profile: AnnualUnitProfile): Promise<boolean> {
  const profileToSave: AnnualUnitProfile = {
    ...profile,
    id: profile.id || `uprof-${profile.report_id}-${profile.unit_id}`,
    updated_at: new Date().toISOString()
  };
  const all = getStored<Record<string, AnnualUnitProfile>>(`sipakar_unit_profs_${profile.report_id}`, {});
  all[profile.unit_id] = profileToSave;
  setStored(`sipakar_unit_profs_${profile.report_id}`, all);

  if (await checkAnnualTablesExist()) {
    try {
      // 1. Attempt upsert directly with all fields
      const { error } = await supabase
        .from('annual_unit_profiles')
        .upsert(profileToSave, { onConflict: 'id' });

      if (error) {
        // If error is about missing columns (PGRST204 or column not found in schema cache)
        if (
          error.code === 'PGRST204' ||
          error.message?.includes('kepala_unit_nama') ||
          error.message?.includes('kepala_unit_nip')
        ) {
          const fallbackPayload: any = { ...profileToSave };
          fallbackPayload.other_information = encodeProfileMeta(
            profileToSave.other_information,
            profileToSave.kepala_unit_nama,
            profileToSave.kepala_unit_nip
          );
          delete fallbackPayload.kepala_unit_nama;
          delete fallbackPayload.kepala_unit_nip;

          const { error: fallbackErr } = await supabase
            .from('annual_unit_profiles')
            .upsert(fallbackPayload, { onConflict: 'id' });

          if (fallbackErr) {
            logDbError('upsertUnitProfile fallback', fallbackErr);
            return false;
          }
          return true;
        }

        logDbError('upsertUnitProfile', error);
        return false;
      }
      return true;
    } catch (err) {
      logDbError('upsertUnitProfile catch', err);
      return false;
    }
  }
  return true;
}

// ==========================================
// 4. Unit Staffing & Authorities (Modul 6.2)
// ==========================================
export async function getUnitStaffing(reportId: string, unitId?: string): Promise<AnnualUnitStaffing[]> {
  if (await checkAnnualTablesExist()) {
    try {
      let query = supabase.from('annual_unit_staffing').select('*').eq('report_id', reportId);
      if (unitId) query = query.eq('unit_id', unitId);
      const { data, error } = await query.order('created_at', { ascending: true });
      if (!error && data && data.length > 0) {
        const stored = getStored<AnnualUnitStaffing[]>(`sipakar_staffing_${reportId}`, []);
        const otherUnits = unitId ? stored.filter(s => s.unit_id !== unitId) : [];
        setStored(`sipakar_staffing_${reportId}`, [...otherUnits, ...data]);
        return data as AnnualUnitStaffing[];
      }
    } catch (err) {
      logDbError('getUnitStaffing catch', err);
    }
  }

  const all = getStored<AnnualUnitStaffing[]>(`sipakar_staffing_${reportId}`, []);
  const filtered = unitId ? all.filter(s => s.unit_id === unitId) : all;
  
  if (unitId && filtered.length === 0) {
    const defaults = getDefaultStaffingForUnit(reportId, unitId);
    if (defaults.length > 0) {
      const merged = [...all, ...defaults];
      setStored(`sipakar_staffing_${reportId}`, merged);
      if (await checkAnnualTablesExist()) {
        try {
          await supabase.from('annual_unit_staffing').upsert(defaults);
        } catch (e) {
          logDbError('autoSeedStaffing', e);
        }
      }
      return defaults;
    }
  }

  return filtered;
}

export async function upsertUnitStaffing(staff: AnnualUnitStaffing): Promise<boolean> {
  const all = getStored<AnnualUnitStaffing[]>(`sipakar_staffing_${staff.report_id}`, []);
  const idx = all.findIndex(s => s.id === staff.id);
  if (idx >= 0) {
    all[idx] = staff;
  } else {
    all.push(staff);
  }
  setStored(`sipakar_staffing_${staff.report_id}`, all);

  if (await checkAnnualTablesExist()) {
    try {
      await supabase.from('annual_unit_staffing').upsert(staff);
    } catch (err) {
      logDbError('upsertUnitStaffing catch', err);
    }
  }
  return true;
}

export async function deleteUnitStaffing(reportId: string, id: string): Promise<boolean> {
  const all = getStored<AnnualUnitStaffing[]>(`sipakar_staffing_${reportId}`, []);
  const filtered = all.filter(s => s.id !== id);
  setStored(`sipakar_staffing_${reportId}`, filtered);

  if (await checkAnnualTablesExist()) {
    try {
      await supabase.from('annual_unit_staffing').delete().eq('id', id);
    } catch (err) {
      logDbError('deleteUnitStaffing catch', err);
    }
  }
  return true;
}

export async function getUnitAuthorities(reportId: string, unitId?: string): Promise<AnnualUnitAuthority[]> {
  if (await checkAnnualTablesExist()) {
    try {
      let query = supabase.from('annual_unit_authorities').select('*').eq('report_id', reportId);
      if (unitId) query = query.eq('unit_id', unitId);
      const { data, error } = await query.order('created_at', { ascending: true });
      if (!error && data && data.length > 0) {
        const stored = getStored<AnnualUnitAuthority[]>(`sipakar_authorities_${reportId}`, []);
        const otherUnits = unitId ? stored.filter(a => a.unit_id !== unitId) : [];
        setStored(`sipakar_authorities_${reportId}`, [...otherUnits, ...data]);
        return data as AnnualUnitAuthority[];
      }
    } catch (err) {
      logDbError('getUnitAuthorities catch', err);
    }
  }

  const all = getStored<AnnualUnitAuthority[]>(`sipakar_authorities_${reportId}`, []);
  const filtered = unitId ? all.filter(a => a.unit_id === unitId) : all;

  if (unitId && filtered.length === 0) {
    const defaults = getDefaultAuthoritiesForUnit(reportId, unitId);
    if (defaults.length > 0) {
      const merged = [...all, ...defaults];
      setStored(`sipakar_authorities_${reportId}`, merged);
      if (await checkAnnualTablesExist()) {
        try {
          await supabase.from('annual_unit_authorities').upsert(defaults);
        } catch (e) {
          logDbError('autoSeedAuthorities', e);
        }
      }
      return defaults;
    }
  }

  return filtered;
}

export async function upsertUnitAuthority(auth: AnnualUnitAuthority): Promise<boolean> {
  const all = getStored<AnnualUnitAuthority[]>(`sipakar_authorities_${auth.report_id}`, []);
  const idx = all.findIndex(a => a.id === auth.id);
  if (idx >= 0) {
    all[idx] = auth;
  } else {
    all.push(auth);
  }
  setStored(`sipakar_authorities_${auth.report_id}`, all);

  if (await checkAnnualTablesExist()) {
    try {
      await supabase.from('annual_unit_authorities').upsert(auth);
    } catch (err) {
      logDbError('upsertUnitAuthority catch', err);
    }
  }
  return true;
}

export async function deleteUnitAuthority(reportId: string, id: string): Promise<boolean> {
  const all = getStored<AnnualUnitAuthority[]>(`sipakar_authorities_${reportId}`, []);
  const filtered = all.filter(a => a.id !== id);
  setStored(`sipakar_authorities_${reportId}`, filtered);

  if (await checkAnnualTablesExist()) {
    try {
      await supabase.from('annual_unit_authorities').delete().eq('id', id);
    } catch (err) {
      logDbError('deleteUnitAuthority catch', err);
    }
  }
  return true;
}

import { getDefaultProgramTableForUnit } from './defaultUnitPrograms';
import {
  getDefaultUnitProfile,
  getDefaultStaffingForUnit,
  getDefaultAuthoritiesForUnit,
  getDefaultObstaclesForUnit,
  getDefaultPlansForUnit
} from './defaultUnitProfiles';

// ==========================================
// 5. Dynamic Table Builder (Modul 6.3)
// ==========================================
export function normalizeProgramTable(table: AnnualUnitProgramTable): AnnualUnitProgramTable {
  const seenKeys = new Set<string>();
  const rawCols = Array.isArray(table.columns_definition) ? table.columns_definition : [];
  const normalizedCols: DynamicTableColumn[] = rawCols.map((col: any, idx: number) => {
    let key = String(col?.key || col?.id || `c${idx + 1}`).trim();
    if (!key || key === 'undefined' || key === 'null') {
      key = `c${idx + 1}`;
    }
    while (seenKeys.has(key)) {
      key = `${key}_${idx + 1}`;
    }
    seenKeys.add(key);

    return {
      key,
      label: col?.label || `Kolom ${idx + 1}`,
      type: (col?.type as DynamicTableColumn['type']) || 'text',
      width: col?.width,
      align: col?.align || 'left'
    };
  });

  const rawRows = Array.isArray(table.rows_data) ? table.rows_data : [];
  const normalizedRows: Record<string, any>[] = rawRows.map((row: any) => {
    const source = row && typeof row === 'object' ? row : {};
    const nested = source.col_values && typeof source.col_values === 'object' ? source.col_values : {};
    const flatRow: Record<string, any> = {};

    normalizedCols.forEach((col, idx) => {
      const legacyColId = (rawCols[idx] as any)?.id;
      const val =
        source[col.key] !== undefined
          ? source[col.key]
          : legacyColId && source[legacyColId] !== undefined
          ? source[legacyColId]
          : nested[col.key] !== undefined
          ? nested[col.key]
          : legacyColId && nested[legacyColId] !== undefined
          ? nested[legacyColId]
          : '';
      flatRow[col.key] = val;
    });

    return flatRow;
  });

  return {
    ...table,
    columns_definition: normalizedCols,
    rows_data: normalizedRows
  };
}

export async function getUnitProgramTables(reportId: string, unitId?: string): Promise<AnnualUnitProgramTable[]> {
  let list: AnnualUnitProgramTable[] = [];

  if (await checkAnnualTablesExist()) {
    try {
      let query = supabase.from('annual_unit_program_tables').select('*').eq('report_id', reportId);
      if (unitId) query = query.eq('unit_id', unitId);
      const { data, error } = await query.order('sort_order', { ascending: true });
      if (!error && data && data.length > 0) {
        const stored = getStored<AnnualUnitProgramTable[]>(`sipakar_progtables_${reportId}`, []);
        const localById = new Map(stored.map(t => [t.id, t]));
        list = (data as any[]).map(raw => {
          const local = localById.get(raw.id);
          const merged: AnnualUnitProgramTable = {
            ...raw,
            // Jika kolom analisa/rekomendasi belum ada di schema Supabase, pertahankan nilai lokal
            analisa: Object.prototype.hasOwnProperty.call(raw, 'analisa')
              ? (raw.analisa ?? local?.analisa ?? '')
              : (local?.analisa ?? ''),
            rekomendasi: Object.prototype.hasOwnProperty.call(raw, 'rekomendasi')
              ? (raw.rekomendasi ?? local?.rekomendasi ?? '')
              : (local?.rekomendasi ?? '')
          };
          return normalizeProgramTable(merged);
        });
        const otherUnits = unitId ? stored.filter(t => t.unit_id !== unitId) : [];
        setStored(`sipakar_progtables_${reportId}`, [...otherUnits, ...list]);
        return list;
      }
    } catch (err) {
      logDbError('getUnitProgramTables catch', err);
    }
  }

  if (list.length === 0) {
    const all = getStored<AnnualUnitProgramTable[]>(`sipakar_progtables_${reportId}`, []).map(normalizeProgramTable);
    list = unitId ? all.filter(t => t.unit_id === unitId) : all;
  }

  // If specific unit has no tables yet, provide default authentic template
  if (unitId && list.length === 0) {
    const defaultTable = normalizeProgramTable(getDefaultProgramTableForUnit(reportId, unitId));
    await upsertUnitProgramTable(defaultTable);
    return [defaultTable];
  }

  return list;
}

export async function upsertUnitProgramTable(table: AnnualUnitProgramTable): Promise<boolean> {
  const cleanTable = normalizeProgramTable(table);
  const all = getStored<AnnualUnitProgramTable[]>(`sipakar_progtables_${cleanTable.report_id}`, []);
  const idx = all.findIndex(t => t.id === cleanTable.id);
  if (idx >= 0) {
    all[idx] = cleanTable;
  } else {
    all.push(cleanTable);
  }
  setStored(`sipakar_progtables_${cleanTable.report_id}`, all);

  if (await checkAnnualTablesExist()) {
    try {
      const { error } = await supabase.from('annual_unit_program_tables').upsert(cleanTable);
      if (error) {
        const msg = String(error.message || '').toLowerCase();
        const isMissingCol =
          error.code === 'PGRST204' ||
          error.code === '42703' ||
          msg.includes('analisa') ||
          msg.includes('rekomendasi');
        if (isMissingCol) {
          // Fallback: simpan tanpa kolom analisa/rekomendasi jika schema Supabase belum di-ALTER
          const { analisa: _a, rekomendasi: _r, ...fallbackTable } = cleanTable;
          const { error: retryErr } = await supabase
            .from('annual_unit_program_tables')
            .upsert(fallbackTable);
          if (retryErr) {
            logDbError('upsertUnitProgramTable retry error', retryErr);
          }
        } else {
          logDbError('upsertUnitProgramTable error', error);
        }
      }
    } catch (err) {
      logDbError('upsertUnitProgramTable catch', err);
    }
  }
  return true;
}

export async function deleteUnitProgramTable(reportId: string, id: string): Promise<boolean> {
  const all = getStored<AnnualUnitProgramTable[]>(`sipakar_progtables_${reportId}`, []);
  const filtered = all.filter(t => t.id !== id);
  setStored(`sipakar_progtables_${reportId}`, filtered);

  if (await checkAnnualTablesExist()) {
    try {
      await supabase.from('annual_unit_program_tables').delete().eq('id', id);
    } catch (err) {
      logDbError('deleteUnitProgramTable catch', err);
    }
  }
  return true;
}

// ==========================================
// 6. Obstacles & Work Plans (Modul 8 & 9)
// ==========================================
export async function getUnitObstacles(reportId: string, unitId?: string): Promise<AnnualUnitObstacle[]> {
  if (await checkAnnualTablesExist()) {
    try {
      let query = supabase.from('annual_unit_obstacles').select('*').eq('report_id', reportId);
      if (unitId) query = query.eq('unit_id', unitId);
      const { data, error } = await query.order('created_at', { ascending: true });
      if (!error && data && data.length > 0) {
        const stored = getStored<AnnualUnitObstacle[]>(`sipakar_obstacles_${reportId}`, []);
        const otherUnits = unitId ? stored.filter(o => o.unit_id !== unitId) : [];
        setStored(`sipakar_obstacles_${reportId}`, [...otherUnits, ...data]);
        return data as AnnualUnitObstacle[];
      }
    } catch (err) {
      logDbError('getUnitObstacles catch', err);
    }
  }

  const all = getStored<AnnualUnitObstacle[]>(`sipakar_obstacles_${reportId}`, []);
  const filtered = unitId ? all.filter(o => o.unit_id === unitId) : all;

  if (unitId && filtered.length === 0) {
    const defaults = getDefaultObstaclesForUnit(reportId, unitId);
    if (defaults.length > 0) {
      const merged = [...all, ...defaults];
      setStored(`sipakar_obstacles_${reportId}`, merged);
      if (await checkAnnualTablesExist()) {
        try {
          await supabase.from('annual_unit_obstacles').upsert(defaults);
        } catch (e) {
          logDbError('autoSeedObstacles', e);
        }
      }
      return defaults;
    }
  }

  return filtered;
}

export async function upsertUnitObstacle(obs: AnnualUnitObstacle): Promise<boolean> {
  const all = getStored<AnnualUnitObstacle[]>(`sipakar_obstacles_${obs.report_id}`, []);
  const idx = all.findIndex(o => o.id === obs.id);
  if (idx >= 0) {
    all[idx] = obs;
  } else {
    all.push(obs);
  }
  setStored(`sipakar_obstacles_${obs.report_id}`, all);

  if (await checkAnnualTablesExist()) {
    try {
      await supabase.from('annual_unit_obstacles').upsert(obs);
    } catch (err) {
      logDbError('upsertUnitObstacle catch', err);
    }
  }
  return true;
}

export async function deleteUnitObstacle(reportId: string, id: string): Promise<boolean> {
  const all = getStored<AnnualUnitObstacle[]>(`sipakar_obstacles_${reportId}`, []);
  const filtered = all.filter(o => o.id !== id);
  setStored(`sipakar_obstacles_${reportId}`, filtered);

  if (await checkAnnualTablesExist()) {
    try {
      await supabase.from('annual_unit_obstacles').delete().eq('id', id);
    } catch (err) {
      logDbError('deleteUnitObstacle catch', err);
    }
  }
  return true;
}

export async function getUnitPlans(reportId: string, unitId?: string): Promise<AnnualUnitPlan[]> {
  if (await checkAnnualTablesExist()) {
    try {
      let query = supabase.from('annual_unit_plans').select('*').eq('report_id', reportId);
      if (unitId) query = query.eq('unit_id', unitId);
      const { data, error } = await query.order('created_at', { ascending: true });
      if (!error && data && data.length > 0) {
        // Sync to local cache
        const stored = getStored<AnnualUnitPlan[]>(`sipakar_plans_${reportId}`, []);
        const otherUnits = unitId ? stored.filter(p => p.unit_id !== unitId) : [];
        setStored(`sipakar_plans_${reportId}`, [...otherUnits, ...data]);
        return data as AnnualUnitPlan[];
      } else if (!error && (!data || data.length === 0)) {
        // If Supabase table is empty but localStorage has existing plans, auto-sync local to Supabase
        const stored = getStored<AnnualUnitPlan[]>(`sipakar_plans_${reportId}`, []);
        const localPlans = unitId ? stored.filter(p => p.unit_id === unitId) : stored;
        if (localPlans.length > 0) {
          try {
            await supabase.from('annual_unit_plans').upsert(localPlans);
            return localPlans;
          } catch (upsertErr) {
            logDbError('autoMigrateUnitPlans', upsertErr);
          }
        }
      }
    } catch (err) {
      logDbError('getUnitPlans catch', err);
    }
  }

  const all = getStored<AnnualUnitPlan[]>(`sipakar_plans_${reportId}`, []);
  const filtered = unitId ? all.filter(p => p.unit_id === unitId) : all;

  if (unitId && filtered.length === 0) {
    const defaults = getDefaultPlansForUnit(reportId, unitId);
    if (defaults.length > 0) {
      const merged = [...all, ...defaults];
      setStored(`sipakar_plans_${reportId}`, merged);
      return defaults;
    }
  }

  return filtered;
}

export async function upsertUnitPlan(plan: AnnualUnitPlan): Promise<boolean> {
  const all = getStored<AnnualUnitPlan[]>(`sipakar_plans_${plan.report_id}`, []);
  const idx = all.findIndex(p => p.id === plan.id);
  if (idx >= 0) {
    all[idx] = plan;
  } else {
    all.push(plan);
  }
  setStored(`sipakar_plans_${plan.report_id}`, all);

  if (await checkAnnualTablesExist()) {
    try {
      await supabase.from('annual_unit_plans').upsert(plan);
    } catch (err) {
      logDbError('upsertUnitPlan catch', err);
    }
  }
  return true;
}

export async function deleteUnitPlan(reportId: string, id: string): Promise<boolean> {
  const all = getStored<AnnualUnitPlan[]>(`sipakar_plans_${reportId}`, []);
  const filtered = all.filter(p => p.id !== id);
  setStored(`sipakar_plans_${reportId}`, filtered);

  if (await checkAnnualTablesExist()) {
    try {
      await supabase.from('annual_unit_plans').delete().eq('id', id);
    } catch (err) {
      logDbError('deleteUnitPlan catch', err);
    }
  }
  return true;
}

// ==========================================
// 7. Section Plans (Modul 10.6)
// ==========================================
export async function getSectionPlans(reportId: string): Promise<AnnualSectionPlan[]> {
  if (await checkAnnualTablesExist()) {
    try {
      const { data, error } = await supabase
        .from('annual_section_plans')
        .select('*')
        .eq('report_id', reportId)
        .order('created_at', { ascending: true });
      if (!error && data && data.length > 0) {
        setStored(`sipakar_sec_plans_${reportId}`, data);
        return data as AnnualSectionPlan[];
      } else if (!error && (!data || data.length === 0)) {
        const stored = getStored<AnnualSectionPlan[]>(`sipakar_sec_plans_${reportId}`, []);
        if (stored.length > 0) {
          try {
            await supabase.from('annual_section_plans').upsert(stored);
            return stored;
          } catch (upsertErr) {
            logDbError('autoMigrateSectionPlans', upsertErr);
          }
        }
      }
    } catch (err) {
      logDbError('getSectionPlans catch', err);
    }
  }

  return getStored<AnnualSectionPlan[]>(`sipakar_sec_plans_${reportId}`, []);
}

export async function upsertSectionPlan(plan: AnnualSectionPlan): Promise<boolean> {
  const all = getStored<AnnualSectionPlan[]>(`sipakar_sec_plans_${plan.report_id}`, []);
  const idx = all.findIndex(p => p.id === plan.id);
  if (idx >= 0) {
    all[idx] = plan;
  } else {
    all.push(plan);
  }
  setStored(`sipakar_sec_plans_${plan.report_id}`, all);

  if (await checkAnnualTablesExist()) {
    try {
      await supabase.from('annual_section_plans').upsert(plan);
    } catch (err) {
      logDbError('upsertSectionPlan catch', err);
    }
  }
  return true;
}

export async function deleteSectionPlan(reportId: string, id: string): Promise<boolean> {
  const all = getStored<AnnualSectionPlan[]>(`sipakar_sec_plans_${reportId}`, []);
  const filtered = all.filter(p => p.id !== id);
  setStored(`sipakar_sec_plans_${reportId}`, filtered);

  if (await checkAnnualTablesExist()) {
    try {
      await supabase.from('annual_section_plans').delete().eq('id', id);
    } catch (err) {
      logDbError('deleteSectionPlan catch', err);
    }
  }
  return true;
}

// ==========================================
// 8. Snapshots (Final Data Laporan Tahunan)
// ==========================================
export async function getReportSnapshot(reportId: string): Promise<AnnualReportSnapshot | null> {
  if (await checkAnnualTablesExist()) {
    try {
      const { data, error } = await supabase
        .from('annual_report_snapshots')
        .select('*')
        .eq('report_id', reportId)
        .maybeSingle();
      if (!error && data) {
        setStored(`sipakar_snap_${reportId}`, data);
        return data as AnnualReportSnapshot;
      }
    } catch (err) {
      logDbError('getReportSnapshot catch', err);
    }
  }

  return getStored<AnnualReportSnapshot | null>(`sipakar_snap_${reportId}`, null);
}

export async function upsertReportSnapshot(snapshot: AnnualReportSnapshot): Promise<boolean> {
  const snapToSave: AnnualReportSnapshot = {
    ...snapshot,
    id: snapshot.id || `snap-${snapshot.report_id}`,
    updated_at: new Date().toISOString()
  };
  setStored(`sipakar_snap_${snapshot.report_id}`, snapToSave);

  if (await checkAnnualTablesExist()) {
    try {
      const { error } = await supabase
        .from('annual_report_snapshots')
        .upsert(snapToSave, { onConflict: 'id' });
      if (error) {
        logDbError('upsertReportSnapshot error', error);
        return false;
      }
      return true;
    } catch (err) {
      logDbError('upsertReportSnapshot catch', err);
      return false;
    }
  }
  return true;
}

// ==========================================
// 9. Full Data Consolidation Engine
// ==========================================
export async function consolidateAnnualReportData(
  report: AnnualReport,
  allIndikators: Indikator[],
  allCapaian: Capaian[]
): Promise<AnnualReportFullData> {
  const reportId = report.id;
  const year = report.report_year;

  // 1. Fetch section profile
  const sectionProfile = await getSectionProfile(reportId, year);

  // 2. Fetch all operational unit profiles
  const rawUnitProfiles = await getUnitProfiles(reportId);
  const unitProfiles: Record<string, AnnualUnitProfile> = {};
  for (const u of ACTIVE_MASTER_UNITS) {
    if (rawUnitProfiles[u.id]) {
      unitProfiles[u.id] = rawUnitProfiles[u.id];
    } else {
      unitProfiles[u.id] = await getOrCreateUnitProfile(reportId, u);
    }
  }

  // 3. Fetch staffing and authorities
  const rawStaffing = await getUnitStaffing(reportId);
  const unitStaffing: Record<string, AnnualUnitStaffing[]> = {};
  for (const u of ACTIVE_MASTER_UNITS) {
    let sList = rawStaffing.filter(s => s.unit_id === u.id);
    if (sList.length === 0) {
      sList = await getUnitStaffing(reportId, u.id);
    }
    unitStaffing[u.id] = sList;
  }

  const rawAuthorities = await getUnitAuthorities(reportId);
  const unitAuthorities: Record<string, AnnualUnitAuthority[]> = {};
  for (const u of ACTIVE_MASTER_UNITS) {
    let aList = rawAuthorities.filter(a => a.unit_id === u.id);
    if (aList.length === 0) {
      aList = await getUnitAuthorities(reportId, u.id);
    }
    unitAuthorities[u.id] = aList;
  }

  // 4. Fetch dynamic tables
  const rawTables = await getUnitProgramTables(reportId);
  const unitProgramTables: Record<string, AnnualUnitProgramTable[]> = {};
  for (const u of ACTIVE_MASTER_UNITS) {
    let tList = rawTables.filter(t => t.unit_id === u.id);
    if (tList.length === 0) {
      tList = await getUnitProgramTables(reportId, u.id);
    }
    unitProgramTables[u.id] = tList;
  }

  // 5. Fetch obstacles and plans
  const rawObstacles = await getUnitObstacles(reportId);
  const unitObstacles: Record<string, AnnualUnitObstacle[]> = {};
  for (const u of ACTIVE_MASTER_UNITS) {
    let oList = rawObstacles.filter(o => o.unit_id === u.id);
    if (oList.length === 0) {
      oList = await getUnitObstacles(reportId, u.id);
    }
    unitObstacles[u.id] = oList;
  }

  const rawUnitPlans = await getUnitPlans(reportId);
  const unitPlans: Record<string, AnnualUnitPlan[]> = {};
  for (const u of ACTIVE_MASTER_UNITS) {
    let pList = rawUnitPlans.filter(p => p.unit_id === u.id);
    if (pList.length === 0) {
      pList = await getUnitPlans(reportId, u.id);
    }
    unitPlans[u.id] = pList;
  }

  // 6. Section Plans
  let sectionPlans = await getSectionPlans(reportId);
  if (!sectionPlans || sectionPlans.length === 0) {
    const allPlansFromUnits: AnnualUnitPlan[] = Object.values(unitPlans).flat();
    sectionPlans = allPlansFromUnits.map(p => {
      const uObj = ACTIVE_MASTER_UNITS.find(u => u.id === p.unit_id);
      const uName = uObj?.name || p.unit_id;
      return {
        id: `sec-${p.id}`,
        report_id: reportId,
        section_plan_title: `[${uName}] ${p.action_plan}`,
        strategic_action: p.action_plan,
        problem: p.problem || '',
        volume: p.volume,
        satuan: p.satuan,
        harga_satuan: p.harga_satuan,
        total_biaya: p.total_biaya,
        target_completion: p.target_completion,
        waktu: p.waktu,
        priority: p.priority,
        urgensi: p.urgensi,
        success_indicator: p.success_indicator,
        source_unit_ids: [p.unit_id],
        unit_id: p.unit_id,
        created_at: p.created_at,
        updated_at: p.updated_at
      } as AnnualSectionPlan;
    });
  }

  // 7. Calculate KPI performance for each unit
  const kpiSummaries: Record<string, AnnualKpiSummaryItem[]> = {};
  let totalIndikator = 0;
  let totalTercapai = 0;
  let totalMendekati = 0;
  let totalTidakTercapai = 0;
  let totalBelumMelapor = 0;

  ACTIVE_MASTER_UNITS.forEach(u => {
    const list = calculateAnnualKpiForUnit(u, allIndikators, allCapaian, year);
    kpiSummaries[u.id] = list;
    list.forEach(k => {
      totalIndikator++;
      if (k.status === 'Tercapai') totalTercapai++;
      else if (k.status === 'Mendekati Target') totalMendekati++;
      else if (k.status === 'Tidak Tercapai') totalTidakTercapai++;
      else totalBelumMelapor++;
    });
  });

  const persenTercapai = totalIndikator > 0 
    ? Math.round((totalTercapai / totalIndikator) * 1000) / 10 
    : 0;

  // 8. Staffing summary
  let totalPegawai = 0;
  let totalPns = 0;
  let totalPppk = 0;
  let totalThl = 0;
  let totalKontrak = 0;
  let totalKebutuhan = 0;

  rawStaffing.forEach(s => {
    const avail = Number(s.available_count) || 1;
    const req = Number(s.required_count) || 1;
    totalPegawai += avail;
    totalKebutuhan += req;
    const st = (s.employment_status || '').toUpperCase();
    if (st === 'PNS') totalPns += avail;
    else if (st === 'PPPK') totalPppk += avail;
    else if (st === 'THL') totalThl += avail;
    else totalKontrak += avail;
  });

  const totalKekurangan = Math.max(0, totalKebutuhan - totalPegawai);

  return {
    report,
    sectionProfile,
    unitProfiles,
    unitStaffing,
    unitAuthorities,
    unitProgramTables,
    unitObstacles,
    unitPlans,
    sectionPlans,
    kpiSummaries,
    overallKpiStats: {
      totalIndikator,
      totalTercapai,
      totalMendekati,
      totalTidakTercapai,
      totalBelumMelapor,
      persenTercapai
    },
    staffingSummary: {
      totalPegawai,
      totalPns,
      totalPppk,
      totalThl,
      totalKontrak,
      totalKebutuhan,
      totalKekurangan
    },
    generated_at: new Date().toISOString()
  };
}

// ==========================================
// 10. Supabase Synchronization & Diagnostics
// ==========================================
export interface SupabaseSyncReport {
  connected: boolean;
  timestamp: string;
  tables: Record<string, { exists: boolean; count: number; error?: string }>;
  latencyMs: number;
}

export async function getSupabaseSyncDiagnostics(): Promise<SupabaseSyncReport> {
  const start = Date.now();
  const tables = [
    'annual_reports',
    'annual_section_profile',
    'annual_unit_profiles',
    'annual_unit_staffing',
    'annual_unit_authorities',
    'annual_unit_program_tables',
    'annual_unit_obstacles',
    'annual_unit_plans',
    'annual_section_plans',
    'annual_report_snapshots',
    'indikator',
    'capaian_indikator',
    'users',
    'supervisi',
    'pengaturan'
  ];

  const rep: SupabaseSyncReport = {
    connected: false,
    timestamp: new Date().toISOString(),
    tables: {},
    latencyMs: 0
  };

  if (!isSupabaseConfigured()) {
    return rep;
  }

  try {
    for (const t of tables) {
      try {
        const { count, error } = await supabase.from(t).select('*', { count: 'exact', head: true });
        if (error) {
          rep.tables[t] = { exists: false, count: 0, error: error.message };
        } else {
          rep.tables[t] = { exists: true, count: count !== null ? count : 0 };
        }
      } catch (e: any) {
        rep.tables[t] = { exists: false, count: 0, error: e?.message || 'Error' };
      }
    }
    rep.connected = Object.values(rep.tables).some(tbl => tbl.exists);
  } catch {
    rep.connected = false;
  }
  rep.latencyMs = Date.now() - start;
  return rep;
}

export async function pullAllCloudDataToLocal(reportId = 'rep-2026'): Promise<{ success: boolean; message: string; pulledCount?: number; details?: any; error?: string }> {
  try {
    await checkAnnualTablesExist(true);
    // 1. Reports
    const { data: reps } = await supabase.from('annual_reports').select('*');
    if (reps && reps.length > 0) setStored('sipakar_annual_reports', reps);

    // 2. Section profile
    const { data: secProf } = await supabase.from('annual_section_profile').select('*').eq('report_id', reportId).maybeSingle();
    if (secProf) setStored(`sipakar_sec_prof_${reportId}`, secProf);

    // 3. Unit profiles
    const { data: uProfs } = await supabase.from('annual_unit_profiles').select('*').eq('report_id', reportId);
    if (uProfs && uProfs.length > 0) {
      const rec: Record<string, AnnualUnitProfile> = {};
      uProfs.forEach(p => {
        const decoded = decodeProfileMeta(p.other_information);
        rec[p.unit_id] = {
          ...p,
          other_information: decoded.other_information,
          kepala_unit_nama: p.kepala_unit_nama || decoded.kepala_unit_nama || '',
          kepala_unit_nip: p.kepala_unit_nip || decoded.kepala_unit_nip || ''
        };
      });
      setStored(`sipakar_unit_profs_${reportId}`, rec);
    }

    // 4. Staffing
    const { data: stf } = await supabase.from('annual_unit_staffing').select('*').eq('report_id', reportId);
    if (stf && stf.length > 0) setStored(`sipakar_staffing_${reportId}`, stf);

    // 5. Authorities
    const { data: auth } = await supabase.from('annual_unit_authorities').select('*').eq('report_id', reportId);
    if (auth && auth.length > 0) setStored(`sipakar_authorities_${reportId}`, auth);

    // 6. Dynamic tables
    const { data: prog } = await supabase.from('annual_unit_program_tables').select('*').eq('report_id', reportId);
    if (prog && prog.length > 0) {
      setStored(`sipakar_progtables_${reportId}`, (prog as AnnualUnitProgramTable[]).map(normalizeProgramTable));
    }

    // 7. Obstacles
    const { data: obs } = await supabase.from('annual_unit_obstacles').select('*').eq('report_id', reportId);
    if (obs && obs.length > 0) setStored(`sipakar_obstacles_${reportId}`, obs);

    // 8. Unit plans (including the input from other devices!)
    const { data: plans } = await supabase.from('annual_unit_plans').select('*').eq('report_id', reportId);
    if (plans && plans.length > 0) setStored(`sipakar_plans_${reportId}`, plans);

    // 9. Section plans
    const { data: secPlans } = await supabase.from('annual_section_plans').select('*').eq('report_id', reportId);
    if (secPlans && secPlans.length > 0) setStored(`sipakar_sec_plans_${reportId}`, secPlans);

    const totalPulled = (plans?.length || 0) + (secPlans?.length || 0) + (stf?.length || 0) + (obs?.length || 0) + (uProfs?.length || 0) + (prog?.length || 0) + (auth?.length || 0);
    return {
      success: true,
      message: `Berhasil menarik data cloud: ${plans?.length || 0} rencana kerja, ${stf?.length || 0} staf, ${auth?.length || 0} uraian tugas, ${prog?.length || 0} program kegiatan, ${obs?.length || 0} hambatan. Cache lokal telah diperbarui!`,
      pulledCount: totalPulled,
      details: { plans: plans?.length || 0, staffing: stf?.length || 0, authorities: auth?.length || 0, programs: prog?.length || 0, obstacles: obs?.length || 0 }
    };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Gagal sinkronisasi dari cloud', error: err?.message };
  }
}

export async function pushAllLocalDataToCloud(reportId = 'rep-2026'): Promise<{ success: boolean; message: string; pushedCount?: number; error?: string }> {
  try {
    await checkAnnualTablesExist(true);
    let totalPushed = 0;

    // Push section profile (including pejabat penandatangan, swot, etc.)
    const localSecProf = getStored<AnnualSectionProfile | null>(`sipakar_sec_prof_${reportId}`, null);
    if (localSecProf) {
      await supabase.from('annual_section_profile').upsert(localSecProf);
      totalPushed += 1;
    }

    // Push unit profiles
    const localUnitProfs = getStored<Record<string, AnnualUnitProfile>>(`sipakar_unit_profs_${reportId}`, {});
    const unitProfValues = Object.values(localUnitProfs);
    if (unitProfValues.length > 0) {
      for (const p of unitProfValues) {
        await upsertUnitProfile(p);
      }
      totalPushed += unitProfValues.length;
    }

    // Push unit plans
    const localPlans = getStored<AnnualUnitPlan[]>(`sipakar_plans_${reportId}`, []);
    if (localPlans.length > 0) {
      await supabase.from('annual_unit_plans').upsert(localPlans);
      totalPushed += localPlans.length;
    }
    // Push section plans
    const localSecPlans = getStored<AnnualSectionPlan[]>(`sipakar_sec_plans_${reportId}`, []);
    if (localSecPlans.length > 0) {
      await supabase.from('annual_section_plans').upsert(localSecPlans);
      totalPushed += localSecPlans.length;
    }
    // Push staffing
    const localStaffing = getStored<AnnualUnitStaffing[]>(`sipakar_staffing_${reportId}`, []);
    if (localStaffing.length > 0) {
      await supabase.from('annual_unit_staffing').upsert(localStaffing);
      totalPushed += localStaffing.length;
    }
    // Push authorities
    const localAuthorities = getStored<AnnualUnitAuthority[]>(`sipakar_authorities_${reportId}`, []);
    if (localAuthorities.length > 0) {
      await supabase.from('annual_unit_authorities').upsert(localAuthorities);
      totalPushed += localAuthorities.length;
    }
    // Push dynamic tables
    const localTables = getStored<AnnualUnitProgramTable[]>(`sipakar_progtables_${reportId}`, []);
    if (localTables.length > 0) {
      await supabase.from('annual_unit_program_tables').upsert(localTables);
      totalPushed += localTables.length;
    }
    // Push obstacles
    const localObstacles = getStored<AnnualUnitObstacle[]>(`sipakar_obstacles_${reportId}`, []);
    if (localObstacles.length > 0) {
      await supabase.from('annual_unit_obstacles').upsert(localObstacles);
      totalPushed += localObstacles.length;
    }
    return { 
      success: true, 
      message: 'Seluruh data lokal berhasil disinkronkan dan diunggah ke database Supabase!',
      pushedCount: totalPushed
    };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Gagal mengunggah data ke Supabase', error: err?.message };
  }
}
