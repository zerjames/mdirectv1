import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { api, MasterItem } from '../api';

type FieldErrorKey =
  | 'referenceNo'
  | 'clientName'
  | 'customerCategoryId'
  | 'segmentId'
  | 'productId'
  | 'amount';

function formatThousandsID(digits: string): string {
  if (!digits) return '';
  const num = Number(digits);
  if (!Number.isFinite(num)) return digits;
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num);
}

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
  const [amountDigits, setAmountDigits] = useState('');
  const [remarks, setRemarks] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldErrorKey, string>>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .master()
      .then((m) => {
        const ownLead = m.leadTypes?.find((type) => type.code === 'OWN_LEAD');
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
        setError('Gagal memuat data master Segmen, Produk, dan Kategori nasabah dari server.');
      });
  }, []);

  function clearFieldError(key: FieldErrorKey) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function handleAmountChange(raw: string) {
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 15);
    setAmountDigits(digitsOnly);
    clearFieldError('amount');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const nextErrors: Partial<Record<FieldErrorKey, string>> = {};
    const trimmedRef = referenceNo.trim();
    const trimmedName = clientName.trim();

    if (!trimmedRef) {
      nextErrors.referenceNo = 'Nomor referensi wajib diisi.';
    } else if (trimmedRef.length > 100) {
      nextErrors.referenceNo = 'Nomor referensi maksimal 100 karakter.';
    }
    if (!trimmedName) {
      nextErrors.clientName = 'Nama nasabah wajib diisi.';
    }
    if (!customerCategoryId) {
      nextErrors.customerCategoryId = 'Kategori nasabah wajib dipilih.';
    }
    if (!segmentId) {
      nextErrors.segmentId = 'Segmen wajib dipilih.';
    }
    if (!productId) {
      nextErrors.productId = 'Produk wajib dipilih.';
    }
    if (amountDigits === '') {
      nextErrors.amount = 'Estimasi nominal wajib diisi.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});

    if (!leadTypeId) {
      setError('Master Own Lead belum tersedia. Muat ulang setelah seed master dijalankan.');
      return;
    }

    setSaving(true);
    try {
      await api.createLead({
        referenceNo: trimmedRef,
        clientName: trimmedName,
        customerCategoryId,
        segmentId,
        productId,
        leadTypeId,
        currencyCode: 'IDR',
        amount: Number(amountDigits || 0),
        remarks,
      });
      onCreated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan lead.');
    } finally {
      setSaving(false);
    }
  }

  const formattedAmount = formatThousandsID(amountDigits);

  return (
    <div className="max-w-[800px] space-y-4 min-w-0">
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="h-[52px] px-4 sm:px-5 lg:px-6 border-b border-[#F3F4F6] flex items-center text-[14px] font-semibold text-[#111827]">
          Informasi Prospek
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-4 sm:p-5 lg:p-6 space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="new-lead-ref" className="block text-[12px] font-medium text-[#374151] mb-1">
              Nomor referensi *
            </label>
            <input
              id="new-lead-ref"
              value={referenceNo}
              maxLength={100}
              onChange={(e) => {
                setReferenceNo(e.target.value);
                clearFieldError('referenceNo');
              }}
              aria-invalid={Boolean(fieldErrors.referenceNo)}
              placeholder="Contoh: CIF nasabah lama atau nomor HP nasabah baru"
              className={`w-full min-h-[44px] lg:min-h-0 lg:h-[40px] px-3 rounded-lg border text-[13.5px] lg:text-[13px] focus:outline-none ${
                fieldErrors.referenceNo
                  ? 'border-[#DC2626] focus:border-[#DC2626]'
                  : 'border-[#D1D5DB] focus:border-[#5B2C91]'
              }`}
            />
            <p className="text-[11.5px] text-[#6B7280] mt-1 leading-snug">
              Isi CIF untuk nasabah lama, atau nomor HP / kode unik untuk nasabah baru (maks. 100 karakter).
            </p>
            {fieldErrors.referenceNo && (
              <p role="alert" className="text-[11.5px] font-medium text-[#DC2626] mt-1">
                {fieldErrors.referenceNo}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="new-lead-client" className="block text-[12px] font-medium text-[#374151] mb-1">
              Nama nasabah *
            </label>
            <input
              id="new-lead-client"
              value={clientName}
              onChange={(e) => {
                setClientName(e.target.value);
                clearFieldError('clientName');
              }}
              aria-invalid={Boolean(fieldErrors.clientName)}
              placeholder="Nama lengkap nasabah atau institusi"
              className={`w-full min-h-[44px] lg:min-h-0 lg:h-[40px] px-3 rounded-lg border text-[13.5px] lg:text-[13px] focus:outline-none ${
                fieldErrors.clientName
                  ? 'border-[#DC2626] focus:border-[#DC2626]'
                  : 'border-[#D1D5DB] focus:border-[#5B2C91]'
              }`}
            />
            {fieldErrors.clientName && (
              <p role="alert" className="text-[11.5px] font-medium text-[#DC2626] mt-1">
                {fieldErrors.clientName}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1.5">Kategori nasabah *</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap gap-2">
              {categories.map((cat) => (
                <label
                  key={cat.id}
                  className={`w-full lg:w-auto flex items-center gap-2 min-h-[44px] lg:min-h-0 lg:h-[38px] px-3.5 rounded-lg border cursor-pointer text-[13px] transition-colors ${
                    customerCategoryId === cat.id
                      ? 'bg-[#FAF8FD] border-[#5B2C91] font-semibold text-[#111827]'
                      : fieldErrors.customerCategoryId
                      ? 'bg-white border-[#DC2626] text-[#374151]'
                      : 'bg-white border-[#D1D5DB] text-[#374151]'
                  }`}
                >
                  <input
                    type="radio"
                    name="cat"
                    checked={customerCategoryId === cat.id}
                    onChange={() => {
                      setCustomerCategoryId(cat.id);
                      clearFieldError('customerCategoryId');
                    }}
                    className="accent-[#5B2C91] shrink-0"
                  />
                  <span>{cat.name}</span>
                </label>
              ))}
            </div>
            {fieldErrors.customerCategoryId && (
              <p role="alert" className="text-[11.5px] font-medium text-[#DC2626] mt-1">
                {fieldErrors.customerCategoryId}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="new-lead-segment" className="block text-[12px] font-medium text-[#374151] mb-1">
                Segmen *
              </label>
              <select
                id="new-lead-segment"
                value={segmentId}
                onChange={(e) => {
                  setSegmentId(e.target.value);
                  clearFieldError('segmentId');
                }}
                aria-invalid={Boolean(fieldErrors.segmentId)}
                className={`w-full min-h-[44px] lg:min-h-0 lg:h-[40px] px-3 rounded-lg border bg-white text-[13.5px] lg:text-[13px] focus:outline-none ${
                  fieldErrors.segmentId
                    ? 'border-[#DC2626] focus:border-[#DC2626]'
                    : 'border-[#D1D5DB] focus:border-[#5B2C91]'
                }`}
              >
                <option value="">-- Pilih Segmen --</option>
                {segments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {fieldErrors.segmentId && (
                <p role="alert" className="text-[11.5px] font-medium text-[#DC2626] mt-1">
                  {fieldErrors.segmentId}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="new-lead-product" className="block text-[12px] font-medium text-[#374151] mb-1">
                Produk *
              </label>
              <select
                id="new-lead-product"
                value={productId}
                onChange={(e) => {
                  setProductId(e.target.value);
                  clearFieldError('productId');
                }}
                aria-invalid={Boolean(fieldErrors.productId)}
                className={`w-full min-h-[44px] lg:min-h-0 lg:h-[40px] px-3 rounded-lg border bg-white text-[13.5px] lg:text-[13px] focus:outline-none ${
                  fieldErrors.productId
                    ? 'border-[#DC2626] focus:border-[#DC2626]'
                    : 'border-[#D1D5DB] focus:border-[#5B2C91]'
                }`}
              >
                <option value="">-- Pilih Produk --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              {fieldErrors.productId && (
                <p role="alert" className="text-[11.5px] font-medium text-[#DC2626] mt-1">
                  {fieldErrors.productId}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="new-lead-amount" className="block text-[12px] font-medium text-[#374151] mb-1">
              Estimasi nominal *
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13.5px] lg:text-[13px] font-semibold text-[#6B7280] select-none">
                Rp
              </span>
              <input
                id="new-lead-amount"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={formattedAmount}
                onChange={(e) => handleAmountChange(e.target.value)}
                aria-invalid={Boolean(fieldErrors.amount)}
                placeholder="0"
                className={`w-full min-h-[44px] lg:min-h-0 lg:h-[40px] pl-10 pr-3 rounded-lg border text-[13.5px] lg:text-[13px] tabular-nums focus:outline-none ${
                  fieldErrors.amount
                    ? 'border-[#DC2626] focus:border-[#DC2626]'
                    : 'border-[#D1D5DB] focus:border-[#5B2C91]'
                }`}
              />
            </div>
            {fieldErrors.amount && (
              <p role="alert" className="text-[11.5px] font-medium text-[#DC2626] mt-1">
                {fieldErrors.amount}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="new-lead-remarks" className="block text-[12px] font-medium text-[#374151] mb-1">
              Catatan
            </label>
            <textarea
              id="new-lead-remarks"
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
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{saving ? 'Menyimpan...' : 'Simpan lead'}</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[46px] lg:min-h-0 lg:h-[40px] px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[14px] lg:text-[13px] font-semibold transition-colors"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
