import React, { useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { api, setToken, User } from '../api';

export function LoginPage({ onSuccess }: { onSuccess: (u: User) => void }) {
  const [nik, setNik] = useState('008');
  const [password, setPassword] = useState('010101');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showSandbox, setShowSandbox] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(nik, password);
      setToken(res.token);
      onSuccess(res.user);
    } catch (err: any) {
      setError(err.message || 'Gagal login');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-white">
      {/* Left Corporate Brand Panel (Desktop) */}
      <div className="hidden lg:flex w-[42%] max-w-[600px] bg-[#2D124D] text-white p-14 flex-col justify-between">
        <div className="flex items-center gap-3.5">
          <div className="w-[42px] h-[42px] rounded-lg bg-white flex items-center justify-center font-extrabold text-[22px] text-[#2D124D]">
            M
          </div>
          <div>
            <div className="text-[19px] font-bold leading-tight">M|Direct</div>
            <div className="text-[10px] font-semibold tracking-wider text-[#C59B48]">BANK MUAMALAT INDONESIA</div>
          </div>
        </div>

        <div className="space-y-5 max-w-[460px]">
          <div className="w-10 h-[3px] rounded bg-[#C59B48]" />
          <div className="text-[11px] font-semibold tracking-wider text-[#C59B48]">
            RETAIL PORTFOLIO MANAGEMENT · DIVISI DDNM
          </div>
          <h1 className="text-[34px] font-bold leading-[1.24] tracking-tight">
            Branch Leads Management &amp; Activity Reporting Portal
          </h1>
          <p className="text-[14px] leading-relaxed text-[#D8CCF0]">
            Platform terpadu bagi RM, CS, dan Branch Manager untuk tindak lanjut campaign leads, pemantauan pipeline
            cabang, dan pelaporan terstandar ke Kantor Pusat.
          </p>
          <div className="h-px bg-white/15" />
          <div className="grid grid-cols-3 gap-4 pt-1">
            <div>
              <div className="text-[14px] font-semibold">Real-Time</div>
              <div className="text-[12px] text-[#B8A8D8]">Pipeline &amp; KPI</div>
            </div>
            <div>
              <div className="text-[14px] font-semibold">17-Column</div>
              <div className="text-[12px] text-[#B8A8D8]">Native XLSX</div>
            </div>
            <div>
              <div className="text-[14px] font-semibold">Geotagged</div>
              <div className="text-[12px] text-[#B8A8D8]">Visit Proof</div>
            </div>
          </div>
        </div>

        <div className="text-[12px] text-[#A799C4]">
          © 2026 PT Bank Muamalat Indonesia Tbk. Internal Portal.
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-[400px] space-y-6">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden items-center gap-3">
            <div className="w-[38px] h-[38px] rounded-lg bg-[#5B2C91] flex items-center justify-center font-extrabold text-[19px] text-white">
              M
            </div>
            <div>
              <div className="text-[16px] font-bold text-[#111827]">M|Direct DDNM</div>
              <div className="text-[10px] font-semibold tracking-wider text-[#C59B48]">BANK MUAMALAT INDONESIA</div>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-[24px] lg:text-[26px] font-bold text-[#111827]">Sign in to your account</h2>
            <p className="text-[13px] lg:text-[14px] text-[#6B7280]">
              Gunakan NIK pegawai yang terdaftar aktif pada RM Profile.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700">{error}</div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-[12px] font-medium text-[#374151]">Username / NIK</label>
              <input
                value={nik}
                onChange={(e) => setNik(e.target.value)}
                placeholder="Masukkan NIK pegawai"
                className="w-full h-[44px] px-3.5 rounded-lg border border-[#D1D5DB] focus:border-[#5B2C91] focus:outline-none text-[13px]"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-medium text-[#374151]">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full h-[44px] px-3.5 rounded-lg border border-[#D1D5DB] focus:border-[#5B2C91] focus:outline-none text-[13px]"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-medium text-[#374151]">Language</label>
              <select className="w-full h-[44px] px-3.5 rounded-lg border border-[#D1D5DB] bg-white text-[13px] text-[#111827]">
                <option>Bahasa Indonesia</option>
                <option>English</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-[44px] rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white font-semibold text-[14px] flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <span>{loading ? 'Memproses...' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="border-t border-[#E5E7EB] pt-4">
            <button
              type="button"
              onClick={() => setShowSandbox(!showSandbox)}
              className="w-full flex items-center justify-between text-[12px] font-medium text-[#6B7280] hover:text-[#111827]"
            >
              <span>Akun Uji Coba Lokal (Sandbox)</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${showSandbox ? 'rotate-180' : ''}`} />
            </button>
            {showSandbox && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setNik('008');
                    setPassword('010101');
                  }}
                  className="p-2.5 rounded-lg border border-[#E5E7EB] hover:border-[#5B2C91] text-left text-[12px]"
                >
                  <div className="font-semibold text-[#111827]">RM (008)</div>
                  <div className="text-[#6B7280]">Pass: 010101</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNik('007');
                    setPassword('010101');
                  }}
                  className="p-2.5 rounded-lg border border-[#E5E7EB] hover:border-[#5B2C91] text-left text-[12px]"
                >
                  <div className="font-semibold text-[#111827]">Spv / BM (007)</div>
                  <div className="text-[#6B7280]">Pass: 010101</div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

