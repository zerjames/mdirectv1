import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { api } from '../api';

export function NewOwnLeadPage({ onBack, onCreated }: { onBack: () => void; onCreated: () => void }) {
  const [referenceNo, setReferenceNo] = useState('');
  const [clientName, setClientName] = useState('');
  const [customerCategory, setCustomerCategory] = useState('Individu');
  const [segment, setSegment] = useState('PENDIDIKAN');
  const [product, setProduct] = useState('FUNDING');
  const [segments, setSegments] = useState<string[]>([]);
  const [products, setProducts] = useState<string[]>([]);
  const [amount, setAmount] = useState('');
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.master().then((m) => {
      setSegments(m.segments);
      setProducts(m.products);
      if (m.segments.length && !m.segments.includes(segment)) setSegment(m.segments[0]);
      if (m.products.length && !m.products.includes(product)) setProduct(m.products[0]);
    });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.createLead({
        referenceNo,
        clientName,
        customerCategory,
        segment,
        product,
        amount: Number(amount || 0),
        remarks,
      });
      onCreated();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-[800px] space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4B5563] hover:text-[#111827]"
      >
        <ArrowLeft className="w-4 h-4" /> Kembali ke My Leads
      </button>

      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="h-[52px] px-6 border-b border-[#F3F4F6] flex items-center text-[14px] font-semibold text-[#111827]">
          Informasi Prospek (Leads Data)
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700">{error}</div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#6B7280] mb-1">Leads Type</label>
              <input
                disabled
                value="Own Lead"
                className="w-full h-[40px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] text-[13px] text-[#6B7280]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#374151] mb-1">Reference No *</label>
              <input
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="CIF (ETB) atau No HP (NTB)"
                className="w-full h-[40px] px-3 rounded-lg border border-[#D1D5DB] text-[13px] focus:border-[#5B2C91] focus:outline-none"
                required
              />
              <p className="text-[11px] text-[#9CA3AF] mt-1">Hanya angka, minimal 9 digit tanpa spasi/simbol.</p>
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1">Client Name *</label>
            <input
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Nama lengkap nasabah atau institusi"
              className="w-full h-[40px] px-3 rounded-lg border border-[#D1D5DB] text-[13px] focus:border-[#5B2C91] focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1.5">Customer Category</label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              {['Individu', 'Non Individu', 'Muamalat Prioritas'].map((cat) => (
                <label
                  key={cat}
                  className={`flex items-center gap-2 h-[38px] px-3.5 rounded-lg border cursor-pointer text-[13px] ${
                    customerCategory === cat
                      ? 'bg-[#FAF8FD] border-[#5B2C91] font-semibold text-[#111827]'
                      : 'bg-white border-[#D1D5DB] text-[#374151]'
                  }`}
                >
                  <input
                    type="radio"
                    name="cat"
                    checked={customerCategory === cat}
                    onChange={() => setCustomerCategory(cat)}
                    className="accent-[#5B2C91]"
                  />
                  {cat}
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#374151] mb-1">Segment *</label>
              <select
                value={segment}
                onChange={(e) => setSegment(e.target.value)}
                className="w-full h-[40px] px-3 rounded-lg border border-[#D1D5DB] bg-white text-[13px]"
              >
                {segments.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#374151] mb-1">Product *</label>
              <select
                value={product}
                onChange={(e) => setProduct(e.target.value)}
                className="w-full h-[40px] px-3 rounded-lg border border-[#D1D5DB] bg-white text-[13px]"
              >
                {products.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1">Estimasi / Nominal Amount (Rp) *</label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="50000000"
              className="w-full h-[40px] px-3 rounded-lg border border-[#D1D5DB] text-[13px]"
              required
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1">
              Remarks (Detail Nama Produk &amp; Catatan)
            </label>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Contoh: RINDU HAJI; prospek nasabah baru"
              className="w-full p-3 rounded-lg border border-[#D1D5DB] text-[13px]"
            />
          </div>

          <div className="border-t border-[#F3F4F6] pt-4 flex items-center gap-2.5">
            <button
              type="submit"
              disabled={saving}
              className="h-[40px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] font-semibold flex items-center gap-2 disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Own Lead'}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="h-[40px] px-4 rounded-lg bg-white border border-[#D1D5DB] text-[13px] font-medium text-[#374151] hover:bg-gray-50"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

