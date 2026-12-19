"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Swal from "sweetalert2";
import { useAppStore } from "@/lib/store";
import { Lock, User as UserIcon, Eye, EyeOff } from "lucide-react";

export default function WelcomeIsometricWorld() {
  const router = useRouter();
  const { users, setCurrentUser, initializeSupabase, pengaturan } = useAppStore();

  const [mounted, setMounted] = useState(false);

  // Login Form States
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMounted(true);
    initializeSupabase();
  }, [initializeSupabase]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      Swal.fire({
        icon: "warning",
        title: "Lengkapi Kredensial",
        text: "Silakan masukkan Username / Email dan Password Anda!",
        confirmButtonColor: "#0e7490"
      });
      return;
    }

    setLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 450));

      const identifier = email.trim().toLowerCase();
      const matchedUser = users.find(
        (u) =>
          u.email.toLowerCase() === identifier ||
          u.nama.toLowerCase() === identifier
      );

      if (matchedUser && password === "123456") {
        setCurrentUser(matchedUser);
        try {
          document.cookie = "sb-mock-auth-token=true; path=/";
          localStorage.setItem("sipakar_auth", "true");
        } catch {}

        await Swal.fire({
          icon: "success",
          title: "Selamat Datang di SIPAKAR!",
          text: `Halo ${matchedUser.nama} (${matchedUser.role})`,
          showConfirmButton: false,
          timer: 1100
        });

        router.push("/dashboard");
      } else if (identifier === "admin@sipakar.id" && password === "admin") {
        const defaultAdmin = users.find((u) => u.role === "Super Admin") || users[0];
        setCurrentUser(defaultAdmin);
        try {
          document.cookie = "sb-mock-auth-token=true; path=/";
          localStorage.setItem("sipakar_auth", "true");
        } catch {}
        router.push("/dashboard");
      } else {
        Swal.fire({
          icon: "error",
          title: "Akses Ditolak",
          text: "Username/Email atau Password tidak sesuai. Silakan periksa kembali kredensial Anda.",
          confirmButtonColor: "#0e7490"
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = () => {
    Swal.fire({
      icon: "info",
      title: "Bantuan Akses Akun",
      text: "Silakan hubungi Administrator / Unit ITRS RSUD Al-Mulk untuk melakukan reset password akun Anda.",
      confirmButtonColor: "#0e7490"
    });
  };

  if (!mounted) {
    return (
      <div
        className="min-h-screen w-full flex flex-col items-center justify-center text-white"
        style={{
          background: "linear-gradient(135deg, #0b4db8 0%, #0a78b0 48%, #0d9488 100%)"
        }}
      >
        <div className="w-10 h-10 rounded-full border-4 border-white/30 border-t-white animate-spin" />
        <p className="mt-4 text-xs font-semibold tracking-wider text-white/90">
          Memuat SIPAKAR RSUD Al-Mulk...
        </p>
      </div>
    );
  }

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden flex flex-col items-center justify-between px-4 py-8 font-sans select-none"
      style={{
        background: "linear-gradient(135deg, #0b4db8 0%, #0b7bb0 48%, #0d9488 100%)"
      }}
    >
      {/* Decorative Background Shapes */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {/* Bottom-left concentric rings */}
        <div className="absolute -bottom-32 -left-32 w-[420px] h-[420px] rounded-full bg-white/[0.05]" />
        <div className="absolute -bottom-24 -left-24 w-[310px] h-[310px] rounded-full bg-white/[0.06]" />
        <div className="absolute -bottom-16 -left-16 w-[200px] h-[200px] rounded-full bg-white/[0.07]" />

        {/* Large right sweeping organic curve */}
        <div className="absolute -right-40 top-1/2 -translate-y-1/2 w-[680px] h-[920px] rounded-full bg-white/[0.05]" />
      </div>

      {/* Top Spacer */}
      <div className="h-4" />

      {/* Center Login Stack */}
      <div className="relative z-10 w-full max-w-[360px] flex flex-col items-center">
        {/* White Rounded Logo Card */}
        <div className="w-24 h-24 rounded-2xl bg-white shadow-xl flex flex-col items-center justify-center p-3 mb-5">
          {pengaturan?.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={pengaturan.logo}
              alt="Logo RSUD Al-Mulk"
              className="w-16 h-16 object-contain"
            />
          ) : (
            <>
              <svg viewBox="0 0 64 56" className="w-12 h-11" aria-hidden="true">
                {/* Bakti Husada / Kemenkes-inspired healthcare cross & leaf emblem */}
                <path
                  d="M32 6 C25 6 20 11 20 18 L20 22 L12 22 C8 22 5 25 5 29 C5 33 8 36 12 36 L20 36 L20 44 C20 48 23 51 27 51 L37 51 C41 51 44 48 44 44 L44 36 L52 36 C56 36 59 33 59 29 C59 25 56 22 52 22 L44 22 L44 18 C44 11 39 6 32 6 Z"
                  fill="#10B981"
                />
                <path
                  d="M32 11 C28 11 25 14 25 18 L25 26 L16 26 C13 26 11 28 11 30.5 C11 33 13 35 16 35 L25 35 L25 43 C25 45.5 27 47 29.5 47 L34.5 47 C37 47 39 45.5 39 43 L39 35 L48 35 C51 35 53 33 53 30.5 C53 28 51 26 48 26 L39 26 L39 18 C39 14 36 11 32 11 Z"
                  fill="#84CC16"
                />
                <circle cx="32" cy="29" r="6" fill="#0EA5E9" />
              </svg>
              <span className="mt-1 text-[11px] font-extrabold tracking-tight text-[#0d7c75]">
                SIPAKAR
              </span>
            </>
          )}
        </div>

        {/* Period / Institution Pill Badge */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/15 backdrop-blur-xs border border-white/25 text-white/95 text-[11px] font-semibold tracking-wide mb-3.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
          <span>TA 2026 &bull; UOBK RSUD Al-Mulk Kota Sukabumi</span>
        </div>

        {/* Main Welcome Heading */}
        <h1 className="text-2xl sm:text-[28px] font-extrabold text-white tracking-tight text-center leading-tight">
          Selamat Datang di SIPAKAR
        </h1>
        <p className="mt-1.5 text-xs sm:text-[13px] text-white/85 font-medium text-center">
          Sistem Pelaporan Kinerja Penunjang RSUD Al-Mulk
        </p>

        {/* Login Form */}
        <form onSubmit={handleLogin} className="w-full mt-7 space-y-3">
          {/* Username / Email Field */}
          <div className="relative">
            <UserIcon className="w-4 h-4 text-white/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="USERNAME / EMAIL"
              autoComplete="username"
              className="w-full pl-10 pr-4 py-2.5 bg-white/10 hover:bg-white/15 focus:bg-white/15 border border-white/45 focus:border-white rounded-lg text-xs font-semibold text-white placeholder-white/75 focus:outline-none transition-colors"
            />
          </div>

          {/* Password Field */}
          <div className="relative">
            <Lock className="w-4 h-4 text-white/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="PASSWORD"
              autoComplete="current-password"
              className="w-full pl-10 pr-10 py-2.5 bg-white/10 hover:bg-white/15 focus:bg-white/15 border border-white/45 focus:border-white rounded-lg text-xs font-semibold text-white placeholder-white/75 focus:outline-none transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-white/75 hover:text-white cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 mt-1 bg-white hover:bg-slate-50 active:scale-[0.99] text-[#0c66a8] font-extrabold text-xs uppercase tracking-widest rounded-lg shadow-lg transition-all cursor-pointer disabled:opacity-70"
          >
            {loading ? "MEMVERIFIKASI..." : "LOGIN"}
          </button>

          {/* Footer helper link (no demo quick-login) */}
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={handleForgotPassword}
              className="text-[11px] font-semibold text-white/85 hover:text-white hover:underline cursor-pointer"
            >
              Lupa password?
            </button>
          </div>
        </form>
      </div>

      {/* Bottom Footer */}
      <footer className="relative z-10 text-center text-[11px] font-medium text-white/80">
        {pengaturan?.nama_rs
          ? `SIPAKAR - ${pengaturan.nama_rs}`
          : "SIPAKAR - Sistem Pelaporan Kinerja Penunjang RSUD Al-Mulk"}
      </footer>
    </div>
  );
}
