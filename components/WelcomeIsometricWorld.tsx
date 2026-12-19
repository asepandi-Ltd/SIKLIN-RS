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
      const findUser = (list: typeof users) =>
        list.find(
          (u) =>
            u.email.toLowerCase() === identifier ||
            u.email.split("@")[0].toLowerCase() === identifier ||
            u.nama.toLowerCase() === identifier
        );

      let matchedUser = findUser(users);
      if (!matchedUser) {
        await initializeSupabase();
        matchedUser = findUser(useAppStore.getState().users);
      }

      const navigateToDashboard = () => {
        router.push("/dashboard");
        setTimeout(() => {
          if (typeof window !== "undefined" && !window.location.pathname.startsWith("/dashboard")) {
            window.location.assign("/dashboard");
          }
        }, 500);
      };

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
          timer: 1000
        });

        navigateToDashboard();
      } else if (
        (identifier === "admin@sipakar.id" || identifier === "admin") &&
        (password === "admin" || password === "123456")
      ) {
        const currentList = useAppStore.getState().users;
        const defaultAdmin = currentList.find((u) => u.role === "Super Admin") || currentList[0];
        setCurrentUser(defaultAdmin);
        try {
          document.cookie = "sb-mock-auth-token=true; path=/";
          localStorage.setItem("sipakar_auth", "true");
        } catch {}
        navigateToDashboard();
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
        {/* White Rounded Logo Card (Logo Kemenkes) */}
        <div className="w-28 h-24 rounded-2xl bg-white shadow-xl flex flex-col items-center justify-center px-3 py-2.5 mb-5">
          <svg
            viewBox="0 0 120 76"
            className="w-16 h-12"
            role="img"
            aria-label="Logo Kemenkes"
          >
            {/* Top lobe (teal) */}
            <path
              d="M52 10 C52 4.5 56.5 1 61.5 1 C66.5 1 70 5.5 70 11 C70 21 61 29 56 34 C51 28 52 18 52 10 Z"
              fill="#16B3AC"
            />
            {/* Bottom lobe (teal) */}
            <path
              d="M52 66 C52 71.5 56.5 75 61.5 75 C66.5 75 70 70.5 70 65 C70 55 61 47 56 42 C51 48 52 58 52 66 Z"
              fill="#16B3AC"
            />
            {/* Left wing (teal) */}
            <path
              d="M18 32 C12 32 8 36.5 8 41.5 C8 46.5 12.5 50 18 50 C29 50 38 42 46 38 C38 34 29 32 18 32 Z"
              fill="#0FA39C"
            />
            {/* Right heart/leaf accent (lime green) */}
            <path
              d="M66 38 C73 29 84 22 95 25 C103 27 107 34 104 41 C101 49 91 54 81 51 C74 49 69 44 66 38 Z"
              fill="#B4D334"
            />
            {/* Center bridge */}
            <circle cx="57" cy="38" r="10.5" fill="#16B3AC" />
            <circle cx="66" cy="38" r="7.5" fill="#99CA3C" opacity="0.92" />
          </svg>
          <span className="mt-0.5 text-[15px] font-extrabold tracking-tight text-[#0D7C75] leading-none">
            Kemenkes
          </span>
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
