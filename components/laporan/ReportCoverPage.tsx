"use client";

import React from 'react';
import { COVER_IMAGE_PATH, getCoverTitleLines } from '@/lib/coverPageHelper';

interface ReportCoverPageProps {
  isSection: boolean;
  unitName?: string;
  year: number | string;
}

export default function ReportCoverPage({ isSection, unitName, year }: ReportCoverPageProps) {
  const lines = getCoverTitleLines({ isSection, unitName, year });

  return (
    <div className="relative w-full aspect-[1473/2250] overflow-hidden rounded-xl border border-slate-200 shadow-sm bg-white print:rounded-none print:border-none print:shadow-none print:w-full print:h-[296mm] print:aspect-auto print:break-after-page">
      <img
        src={COVER_IMAGE_PATH}
        alt="Cover Laporan Kinerja RSUD Al-Mulk"
        className="w-full h-full object-cover block"
      />
      <div className="absolute left-0 right-0 top-[66.7%] h-[20.4%] flex flex-col items-center justify-center px-6 sm:px-10 text-center text-white">
        <div className="space-y-1 sm:space-y-1.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]">
          {lines.map((line, idx) => (
            <p
              key={idx}
              className={
                idx === 0
                  ? 'text-sm sm:text-xl md:text-2xl print:text-[18pt] font-black tracking-wide uppercase leading-tight'
                  : 'text-xs sm:text-base md:text-lg print:text-[14pt] font-extrabold tracking-wide uppercase leading-snug'
              }
            >
              {line}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}
