import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { api, MasterItem } from '../api';

export function NewOwnLeadPage({ onBack, onCreated }: { onBack: () => void; onCreated: () => void }) {
  const [referenceNo, setReferenceNo] = useState('');
  const [clientName, setClientName] = useState('');
  const [customerCategoryId, setCustomerCategoryId] = useState('');
  const [segmentId, setSegmentId] = useState('');
  const [productId, setProductId] = useState('');
  const [leadTypeId, setLeadTypeId] = useState('');
  const [categories, setCategories] = useState<MasterItem[]>([]);
  const [segments, setSegments] = useState<MasterItem[]>([]);
  const [products, setProducts] = useState<MasterItem[]>([]);
  const [amount, setAmount] = useState('');
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .master()
      .then((m) => {
        const ownLead = m.leadTypes?.find(type => type.code === 'OWN_LEAD');
        setLeadTypeId(ownLead?.id || '');
        if (!ownLead) setError('Master Own Lead belum tersedia. Jalankan seed master sebelum membuat lead.');
        const cats = m.customerCategories || [];
        setCategories(cats);
        const defaultCat = cats.find((c) => c.code === 'INDIVIDU') || cats[0];
        if (defaultCat) setCustomerCategoryId(defaultCat.id);
        setSegments(
          m.segmentItems || (m.segments || []).map((s) => ({ id: s, code: s, name: s }))
        );
        setProducts(
          m.productItems || (m.products || []).map((p) => ({ id: p, code: p, name: p }))
        );
      })
      .catch(() => {
        setError('Gagal memuat master data Segment, Product, dan Customer Category dari server.');
      });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!leadTypeId) {
      setError('Master Own Lead belum tersedia. Muat ulang setelah seed master dijalankan.');
      return;
    }
    setSaving(true);
    try {
      await api.createLead({
        referenceNo,
        clientName,
        customerCategoryId,
        segmentId,
        productId,
        leadTypeId,
        currencyCode: 'IDR',
        amount: Number(amount || 0),
        remarks,
      });
      onCreated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan Own Lead.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-[800px] space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="min-h-[44px] lg:min-h-0 lg:h-[34px] px-4 lg:px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] inline-flex items-center gap-1.5 text-[13.5px] lg:text-[12px] font-semibold text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4 lg:w-3.5 lg:h-3.5" /> Kembali ke My Leads
      </button>

      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="h-[52px] px-5 lg:px-6 border-b border-[#F3F4F6] flex items-center text-[14px] font-semibold text-[#111827]">
          Informasi Prospek (Leads Data)
        </div>

        <form onSubmit={handleSubmit} className="p-5 lg:p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700">{error}</div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#6B7280] mb-1">Leads Type</label>
              <input
                disabled
                value="Own Lead"
                className="w-full min-h-[44px] lg:min-h-0 lg:h-[40px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] text-[13px] text-[#6B7280]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#374151] mb-1">Reference No *</label>
              <input
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="CIF (ETB) atau No Referensi Unik Nasabah"
                className="w-full min-h-[44px] lg:min-h-0 lg:h-[40px] px-3 rounded-lg border border-[#D1D5DB] text-[13.5px] lg:text-[13px] focus:border-[#5B2C91] focus:outline-none"
                required
              />
              <p className="text-[11px] text-[#9CA3AF] mt-1">Identitas unik nasabah pada tabel customers.</p>
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1">Client Name *</label>
            <input
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Nama lengkap nasabah atau institusi"
              className="w-full min-h-[44px] lg:min-h-0 lg:h-[40px] px-3 rounded-lg border border-[#D1D5DB] text-[13.5px] lg:text-[13px] focus:border-[#5B2C91] focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1.5">Customer Category *</label>
            <div className="flex flex-wrap gap-2.5">
              {categories.map((cat) => (
                <label
                  key={cat.id}
                  className={`flex items-center gap-2 min-h-[42px] lg:min-h-0 lg:h-[38px] px-3.5 rounded-lg border cursor-pointer text-[13px] ${
                    customerCategoryId === cat.id
                      ? 'bg-[#FAF8FD] border-[#5B2C91] font-semibold text-[#111827]'
                      : 'bg-white border-[#D1D5DB] text-[#374151]'
                  }`}
                >
                  <input
                    type="radio"
                    name="cat"
                    checked={customerCategoryId === cat.id}
                    onChange={() => setCustomerCategoryId(cat.id)}
                    className="accent-[#5B2C91]"
                  />
                  {cat.name}
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#374151] mb-1">Segment *</label>
              <select
                value={segmentId}
                onChange={(e) => setSegmentId(e.target.value)}
                required
                className="w-full min-h-[44px] lg:min-h-0 lg:h-[40px] px-3 rounded-lg border border-[#D1D5DB] bg-white text-[13.5px] lg:text-[13px] focus:border-[#5B2C91] focus:outline-none"
              >
                <option value="">-- Pilih Segment --</option>
                {segments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#374151] mb-1">Product *</label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                required
                className="w-full min-h-[44px] lg:min-h-0 lg:h-[40px] px-3 rounded-lg border border-[#D1D5DB] bg-white text-[13.5px] lg:text-[13px] focus:border-[#5B2C91] focus:outline-none"
              >
                <option value="">-- Pilih Product --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1">Estimasi / Nominal Amount (IDR) *</label>
            <input
              type="number"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full min-h-[44px] lg:min-h-0 lg:h-[40px] px-3 rounded-lg border border-[#D1D5DB] text-[13.5px] lg:text-[13px] focus:border-[#5B2C91] focus:outline-none"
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
              className="w-full p-3 rounded-lg border border-[#D1D5DB] text-[13.5px] lg:text-[13px] focus:border-[#5B2C91] focus:outline-none"
            />
          </div>

          <div className="border-t border-[#F3F4F6] pt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[46px] lg:min-h-0 lg:h-[40px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[14px] lg:text-[13px] font-semibold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Own Lead'}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[46px] lg:min-h-0 lg:h-[40px] px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-[14px] lg:text-[13px] font-semibold text-white transition-colors"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
