import { useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Minus,
  Package,
  Plus,
  QrCode,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { COURIER_OPTIONS } from '../data/catalog';
import type {
  CartItem,
  OrderRecord,
  PaymentMethod,
  PromoCode,
} from '../types';
import {
  calculatePromoDiscount,
  calculateShippingCost,
  formatRupiah,
  getBookFormatPrice,
} from '../utils/format';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  promos: PromoCode[];
  isSignedIn: boolean;
  defaultName: string;
  defaultEmail: string;
  recentOrders: OrderRecord[];
  onClose: () => void;
  onUpdateQty: (bookId: string, format: CartItem['selectedFormat'], delta: number) => void;
  onRemoveItem: (bookId: string, format: CartItem['selectedFormat']) => void;
  onSignIn: () => Promise<void>;
  onCompleteOrder: (payload: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    shippingAddress: string;
    shippingCity: string;
    courierCode: string;
    courierService: string;
    shippingCost: number;
    promoCode?: string;
    discountAmount: number;
    subtotal: number;
    totalAmount: number;
    paymentMethod: PaymentMethod;
  }) => Promise<OrderRecord>;
  onOpenLibrary: () => void;
}

const PAYMENT_OPTIONS: { id: PaymentMethod; label: string; desc: string }[] = [
  { id: 'QRIS', label: 'QRIS Otomatis', desc: 'Verifikasi instan semua e-wallet & mobile banking' },
  { id: 'VA_BCA', label: 'BCA Virtual Account', desc: 'Konfirmasi otomatis 24 jam' },
  { id: 'VA_MANDIRI', label: 'Mandiri Virtual Account', desc: 'Konfirmasi otomatis via Livin' },
  { id: 'VA_BNI', label: 'BNI Virtual Account', desc: 'Bebas biaya admin mahasiswa' },
  { id: 'EWALLET_GOPAY', label: 'GoPay Instant', desc: 'Terhubung langsung otomatis' },
  { id: 'EWALLET_OVO', label: 'OVO Cash', desc: 'Potong saldo otomatis' },
];

const CITIES = [
  'Jakarta Selatan',
  'Bandung',
  'Yogyakarta',
  'Depok',
  'Surabaya',
  'Semarang',
  'Malang',
  'Medan',
  'Makassar',
  'Denpasar',
];

export function CartCheckoutDrawer({
  isOpen,
  items,
  promos,
  isSignedIn,
  defaultName,
  defaultEmail,
  recentOrders,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onSignIn,
  onCompleteOrder,
  onOpenLibrary,
}: CartCheckoutDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'receipt'>('cart');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<PromoCode | null>(null);
  const [promoFeedback, setPromoFeedback] = useState('');

  const [customerName, setCustomerName] = useState(defaultName || '');
  const [customerEmail, setCustomerEmail] = useState(defaultEmail || '');
  const [customerPhone, setCustomerPhone] = useState('081234567890');
  const [shippingCity, setShippingCity] = useState('Depok');
  const [shippingAddress, setShippingAddress] = useState(
    'Jl. Margonda Raya No. 45, Gedung Asrama Mahasiswa'
  );
  const [selectedCourierCode, setSelectedCourierCode] = useState(COURIER_OPTIONS[0].code);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('QRIS');
  const [isProcessing, setIsProcessing] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [completedOrder, setCompletedOrder] = useState<OrderRecord | null>(null);

  if (!isOpen) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + getBookFormatPrice(item.book, item.selectedFormat) * item.quantity,
    0
  );

  const physicalWeightGrams = items.reduce((sum, item) => {
    if (item.selectedFormat === 'ebook') return sum;
    return sum + (item.book.weightGrams || 500) * item.quantity;
  }, 0);

  const needsShipping = physicalWeightGrams > 0;
  const selectedCourier =
    COURIER_OPTIONS.find((c) => c.code === selectedCourierCode) || COURIER_OPTIONS[0];

  const shippingCost = needsShipping
    ? calculateShippingCost(selectedCourier, physicalWeightGrams, shippingCity)
    : 0;

  const discountAmount = calculatePromoDiscount(subtotal, appliedPromo);
  const grandTotal = Math.max(0, subtotal - discountAmount + shippingCost);

  const handleApplyPromo = (codeOverride?: string) => {
    const code = (codeOverride ?? promoInput).trim().toUpperCase();
    if (!code) return;
    const found = promos.find((p) => p.code.toUpperCase() === code && p.active);
    if (!found) {
      setPromoFeedback('Kode diskon tidak ditemukan atau sudah tidak aktif.');
      setAppliedPromo(null);
      return;
    }
    if (subtotal < found.minOrder) {
      setPromoFeedback(`Minimal belanja ${formatRupiah(found.minOrder)} untuk kode ${found.code}.`);
      setAppliedPromo(null);
      return;
    }
    setAppliedPromo(found);
    setPromoInput(found.code);
    setPromoFeedback(`Kode ${found.code} diterapkan (${found.title}).`);
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError('');

    const finalName = (customerName || defaultName).trim();
    const finalEmail = (customerEmail || defaultEmail).trim();

    if (!isSignedIn) {
      setCheckoutError('Silakan masuk dengan akun Google terlebih dahulu agar e-book & resi tersimpan ke akunmu.');
      return;
    }
    if (finalName.length < 2) {
      setCheckoutError('Masukkan nama penerima minimal 2 karakter.');
      return;
    }
    if (needsShipping && shippingAddress.trim().length < 8) {
      setCheckoutError('Lengkapi alamat pengiriman buku cetak.');
      return;
    }

    setIsProcessing(true);
    try {
      // Simulate brief automatic gateway verification (QRIS / Virtual Account)
      await new Promise((res) => setTimeout(res, 750));
      const order = await onCompleteOrder({
        customerName: finalName,
        customerEmail: finalEmail,
        customerPhone: customerPhone.trim(),
        shippingAddress: needsShipping ? shippingAddress.trim() : 'Pengiriman Digital Instan',
        shippingCity: needsShipping ? shippingCity : 'Digital',
        courierCode: needsShipping ? selectedCourier.code : 'DIGITAL_INSTANT',
        courierService: needsShipping ? selectedCourier.service : 'Pustaka E-Litera Instan',
        shippingCost,
        promoCode: appliedPromo?.code,
        discountAmount,
        subtotal,
        totalAmount: grandTotal,
        paymentMethod,
      });
      setCompletedOrder(order);
      setStep('receipt');
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Gagal memproses pembayaran otomatis.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Keranjang Belanja dan Pembayaran"
    >
      <div className="w-full max-w-xl bg-white dark:bg-[#171923] h-full flex flex-col border-l border-zinc-200 dark:border-zinc-800 shadow-2xl">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-blue-900 dark:text-blue-400" />
            <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              {step === 'cart' && `Keranjang Belanja (${items.reduce((a, b) => a + b.quantity, 0)})`}
              {step === 'checkout' && 'Pengiriman & Pembayaran Otomatis'}
              {step === 'receipt' && 'Bukti Pembayaran & Resi'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              if (step === 'receipt') setStep('cart');
              onClose();
            }}
            aria-label="Tutup keranjang"
            className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {step === 'cart' && (
            <>
              {items.length === 0 ? (
                <div className="text-center py-12 space-y-4">
                  <div className="w-14 h-14 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center mx-auto text-zinc-400">
                    <ShoppingBag className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="font-medium text-zinc-900 dark:text-zinc-100">
                      Keranjang belanjamu masih kosong
                    </p>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                      Pilih e-book atau bundel cetak sesuai jurusan kuliahmu.
                    </p>
                  </div>

                  {recentOrders.length > 0 && (
                    <div className="mt-8 text-left border-t border-zinc-200 dark:border-zinc-800 pt-6">
                      <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-3">
                        Riwayat Transaksi & Resi Terakhir
                      </h3>
                      <div className="space-y-2.5">
                        {recentOrders.slice(0, 3).map((ord) => (
                          <div
                            key={ord.id}
                            className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs flex items-center justify-between gap-3"
                          >
                            <div>
                              <p className="font-mono-num font-semibold text-zinc-900 dark:text-zinc-100">
                                {ord.orderNumber} · {ord.trackingNumber}
                              </p>
                              <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                                {ord.courierService} · Status: {ord.shippingStatus.replace('_', ' ')}
                              </p>
                            </div>
                            <span className="font-mono-num font-semibold text-blue-900 dark:text-blue-400">
                              {formatRupiah(ord.totalAmount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    {items.map((item) => {
                      const unitPrice = getBookFormatPrice(item.book, item.selectedFormat);
                      return (
                        <div
                          key={`${item.book.id}-${item.selectedFormat}`}
                          className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 flex items-start justify-between gap-4"
                        >
                          <div className="min-w-0">
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {item.book.major} ·{' '}
                              {item.selectedFormat === 'ebook'
                                ? 'E-Book Digital'
                                : item.selectedFormat === 'cetak'
                                ? 'Buku Cetak'
                                : 'Bundel Hemat'}
                            </p>
                            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                              {item.book.title}
                            </h3>
                            <p className="font-mono-num text-sm font-semibold text-blue-900 dark:text-blue-400 mt-1">
                              {formatRupiah(unitPrice)}
                            </p>
                          </div>

                          <div className="flex flex-col items-end gap-2 shrink-0">
                            <div className="flex items-center border border-zinc-200 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-900">
                              <button
                                type="button"
                                aria-label="Kurangi jumlah"
                                onClick={() => onUpdateQty(item.book.id, item.selectedFormat, -1)}
                                className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-2.5 font-mono-num text-xs font-medium text-zinc-900 dark:text-zinc-100">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label="Tambah jumlah"
                                onClick={() => onUpdateQty(item.book.id, item.selectedFormat, 1)}
                                className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.book.id, item.selectedFormat)}
                              className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400 hover:underline"
                            >
                              <Trash2 className="w-3 h-3" />
                              Hapus
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Promo Voucher Section */}
                  <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <Tag className="w-4 h-4 text-blue-900 dark:text-blue-400" />
                      <span>Kode Diskon & Voucher Mahasiswa</span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                        placeholder="Masukkan kode (mis. MAHASISWA20)"
                        className="flex-1 px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 font-mono-num uppercase focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                      <button
                        type="button"
                        onClick={() => handleApplyPromo()}
                        className="px-4 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:opacity-90 whitespace-nowrap shrink-0"
                      >
                        Terapkan
                      </button>
                    </div>
                    {promoFeedback && (
                      <p
                        className={`text-xs ${
                          appliedPromo
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {promoFeedback}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {promos
                        .filter((p) => p.active)
                        .map((p) => (
                          <button
                            key={p.code}
                            type="button"
                            onClick={() => handleApplyPromo(p.code)}
                            className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono-num text-zinc-700 dark:text-zinc-300 hover:border-blue-800 dark:hover:border-blue-500 transition-colors"
                          >
                            {p.code}
                          </button>
                        ))}
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {step === 'checkout' && (
            <form id="checkout-form" onSubmit={handleConfirmPayment} className="space-y-6">
              {!isSignedIn && (
                <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-3">
                  <p className="text-xs text-amber-900 dark:text-amber-200">
                    Masuk dengan Google agar e-book langsung masuk ke Pustaka Saya dan resi tercatat.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-3.5 py-2 rounded-lg bg-blue-900 text-white text-xs font-medium shrink-0"
                  >
                    Masuk Google
                  </button>
                </div>
              )}

              {/* Customer & Shipping Section */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-blue-900 dark:text-blue-400" />
                  <span>{needsShipping ? 'Alamat & Ekspedisi Pengiriman' : 'Data Penerima E-Book'}</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1">
                      Nama Lengkap
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName || defaultName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1">
                      Nomor WhatsApp
                    </label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 font-mono-num"
                    />
                  </div>
                </div>

                {needsShipping ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1">
                          Kota Tujuan
                        </label>
                        <select
                          value={shippingCity}
                          onChange={(e) => setShippingCity(e.target.value)}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                        >
                          {CITIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col justify-end">
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 pb-2 font-mono-num">
                          Total berat paket: {(physicalWeightGrams / 1000).toFixed(2)} kg
                        </p>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1">
                        Alamat Lengkap Kampus / Kos
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                      />
                    </div>

                    <div className="space-y-2 pt-1">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Pilih Layanan Ekspedisi
                      </label>
                      <div className="space-y-2">
                        {COURIER_OPTIONS.map((c) => {
                          const rate = calculateShippingCost(c, physicalWeightGrams, shippingCity);
                          const active = selectedCourierCode === c.code;
                          return (
                            <button
                              key={c.code}
                              type="button"
                              onClick={() => setSelectedCourierCode(c.code)}
                              className={`w-full p-3 rounded-lg border text-left flex items-center justify-between gap-3 transition-colors ${
                                active
                                  ? 'border-blue-900 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                                  : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                              }`}
                            >
                              <div>
                                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                                  {c.service}
                                </p>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                  Estimasi tiba {c.etaDays}
                                </p>
                              </div>
                              <span className="font-mono-num text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                {formatRupiah(rate)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="p-3.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-300">
                    Semua item di keranjang berupa E-Book Digital. Tidak ada ongkos kirim—buku otomatis terbuka di Pustaka Saya begitu pembayaran terverifikasi.
                  </div>
                )}
              </div>

              {/* Automatic Payment Method */}
              <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-blue-900 dark:text-blue-400" />
                  <span>Metode Pembayaran Otomatis</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PAYMENT_OPTIONS.map((opt) => {
                    const active = paymentMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaymentMethod(opt.id)}
                        className={`p-3 rounded-lg border text-left transition-colors ${
                          active
                            ? 'border-blue-900 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                        }`}
                      >
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {opt.label}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Live Automatic Payment Instruction Box */}
                <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center shrink-0 text-blue-900 dark:text-blue-400">
                    <QrCode className="w-7 h-7" />
                  </div>
                  <div className="text-xs space-y-0.5">
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {paymentMethod === 'QRIS'
                        ? 'QRIS Siap Dipindai · Merchant E-Litera Akademik'
                        : `Kode Bayar Otomatis: 8809${customerPhone.slice(-6) || '123456'}`}
                    </p>
                    <p className="text-zinc-500 dark:text-zinc-400">
                      Klik tombol konfirmasi di bawah untuk memverifikasi pembayaran otomatis sebesar{' '}
                      <strong className="font-mono-num text-zinc-900 dark:text-zinc-100">
                        {formatRupiah(grandTotal)}
                      </strong>.
                    </p>
                  </div>
                </div>
              </div>

              {checkoutError && (
                <p className="text-xs text-red-600 dark:text-red-400">{checkoutError}</p>
              )}
            </form>
          )}

          {step === 'receipt' && completedOrder && (
            <div className="space-y-6">
              <div className="p-5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex items-start gap-3.5">
                <CheckCircle2 className="w-6 h-6 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                    Pembayaran Berhasil Dikonfirmasi
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
                    Pesanan <span className="font-mono-num font-semibold">{completedOrder.orderNumber}</span> telah lunas via {completedOrder.paymentMethod}. E-Book telah ditambahkan ke Pustaka Saya.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <Package className="w-4 h-4" />
                    Nomor Resi Ekspedisi
                  </span>
                  <span className="font-mono-num font-semibold text-zinc-900 dark:text-zinc-100">
                    {completedOrder.trackingNumber}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">Layanan Pengiriman</span>
                  <span className="text-zinc-900 dark:text-zinc-100 font-medium">
                    {completedOrder.courierService}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">Status Pengiriman</span>
                  <span className="font-medium text-blue-900 dark:text-blue-400 capitalize">
                    {completedOrder.shippingStatus.replace('_', ' ')}
                  </span>
                </div>
                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between font-semibold">
                  <span>Total Dibayar</span>
                  <span className="font-mono-num text-base text-zinc-900 dark:text-zinc-100">
                    {formatRupiah(completedOrder.totalAmount)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setStep('cart');
                    onClose();
                    onOpenLibrary();
                  }}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-sm font-medium hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors"
                >
                  Buka Pustaka Saya Sekarang
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('cart');
                    onClose();
                  }}
                  className="px-4 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-700 dark:text-zinc-200"
                >
                  Kembali ke Katalog
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {items.length > 0 && step !== 'receipt' && (
          <div className="p-6 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 space-y-4 shrink-0">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                <span>Subtotal Produk</span>
                <span className="font-mono-num">{formatRupiah(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Diskon ({appliedPromo?.code})</span>
                  <span className="font-mono-num">-{formatRupiah(discountAmount)}</span>
                </div>
              )}
              {step === 'checkout' && (
                <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                  <span>Ongkos Kirim ({selectedCourier.name})</span>
                  <span className="font-mono-num">{formatRupiah(shippingCost)}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-base text-zinc-900 dark:text-zinc-100 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <span>Total Tagihan</span>
                <span className="font-mono-num">
                  {formatRupiah(step === 'cart' ? Math.max(0, subtotal - discountAmount) : grandTotal)}
                </span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full py-3 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-sm font-medium hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors"
              >
                Lanjut ke Pengiriman & Pembayaran
              </button>
            ) : (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="px-4 py-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={isProcessing}
                  className="flex-1 py-3 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-sm font-medium hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-50 transition-colors"
                >
                  {isProcessing ? 'Memverifikasi Pembayaran...' : 'Konfirmasi Pembayaran Otomatis'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
