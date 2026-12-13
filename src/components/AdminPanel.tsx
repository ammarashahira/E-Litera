import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  BarChart3,
  BookPlus,
  Download,
  Lock,
  MessageSquare,
  Package,
  RefreshCw,
  Send,
  Tag,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  Book,
  BookFormat,
  BookMajor,
  ChatMessage,
  OrderRecord,
  PromoCode,
  ShippingStatus,
  SupportChatThread,
} from '../types';
import { BOOK_MAJORS } from '../types';
import { formatRupiah, formatShortDate } from '../utils/format';

interface AdminPanelProps {
  books: Book[];
  orders: OrderRecord[];
  promos: PromoCode[];
  isAdmin: boolean;
  isSignedIn: boolean;
  onSignIn: () => Promise<void>;
  onSeedCatalog: () => Promise<void>;
  onUpdateBookStock: (bookId: string, stock: number, price: number, discountPercent: number) => Promise<void>;
  onAddBook: (book: Omit<Book, 'id' | 'soldCount' | 'chapters'>) => Promise<void>;
  onUpdateOrderStatus: (orderId: string, shippingStatus: ShippingStatus, trackingNumber: string) => Promise<void>;
  onTogglePromo: (promo: PromoCode) => Promise<void>;
  onAddPromo: (promo: PromoCode) => Promise<void>;
  onSendAgentReply: (chatId: string, text: string) => Promise<void>;
}

export function AdminPanel({
  books,
  orders,
  promos,
  isAdmin,
  isSignedIn,
  onSignIn,
  onSeedCatalog,
  onUpdateBookStock,
  onAddBook,
  onUpdateOrderStatus,
  onTogglePromo,
  onAddPromo,
  onSendAgentReply,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<'inventory' | 'sales' | 'promos' | 'chat'>('inventory');
  const [seeding, setSeeding] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  // Add Book Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newMajor, setNewMajor] = useState<BookMajor>('Teknik Informatika');
  const [newPrice, setNewPrice] = useState('120000');
  const [newDiscount, setNewDiscount] = useState('10');
  const [newStock, setNewStock] = useState('30');
  const [newFormat, setNewFormat] = useState<BookFormat>('bundel');
  const [newSynopsis, setNewSynopsis] = useState('');

  // Add Promo Form
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoTitleInput, setPromoTitleInput] = useState('');
  const [promoType, setPromoType] = useState<'percent' | 'fixed'>('percent');
  const [promoValue, setPromoValue] = useState('15');
  const [promoMin, setPromoMin] = useState('50000');

  // Admin Live Chat Inbox
  const [threads, setThreads] = useState<SupportChatThread[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [agentReply, setAgentReply] = useState('');

  useEffect(() => {
    if (!isAdmin) return;
    const q = query(collection(db, 'supportChats'), orderBy('updatedAt', 'desc'), limit(25));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: SupportChatThread[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            userName: data.userName,
            userEmail: data.userEmail,
            lastMessage: data.lastMessage,
            status: data.status,
            createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
          };
        });
        setThreads(list);
        if (!selectedChatId && list.length > 0) {
          setSelectedChatId(list[0].id);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'supportChats');
      }
    );
    return unsub;
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin || !selectedChatId) {
      setChatMessages([]);
      return;
    }
    const q = query(
      collection(db, 'supportChats', selectedChatId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const msgs: ChatMessage[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            senderId: data.senderId,
            senderRole: data.senderRole,
            senderName: data.senderName,
            text: data.text,
            createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
          };
        });
        setChatMessages(msgs);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `supportChats/${selectedChatId}/messages`);
      }
    );
    return unsub;
  }, [isAdmin, selectedChatId]);

  const salesMetrics = useMemo(() => {
    const totalRevenue = orders.reduce((s, o) => s + o.totalAmount, 0);
    const totalSoldBooks = books.reduce((s, b) => s + b.soldCount, 0);
    const avgOrder = orders.length > 0 ? totalRevenue / orders.length : 0;

    // Revenue estimate by major from catalog soldCount + orders
    const majorSales = BOOK_MAJORS.map((major) => {
      const majorBooks = books.filter((b) => b.major === major);
      const units = majorBooks.reduce((s, b) => s + b.soldCount, 0);
      const rev = majorBooks.reduce(
        (s, b) => s + b.soldCount * Math.round(b.price * (1 - b.discountPercent / 100)),
        0
      );
      return { major, units, rev };
    }).sort((a, b) => b.rev - a.rev);

    const maxRev = Math.max(1, ...majorSales.map((m) => m.rev));

    return {
      totalRevenue,
      orderCount: orders.length,
      totalSoldBooks,
      avgOrder,
      majorSales,
      maxRev,
    };
  }, [orders, books]);

  const handleSeedClick = async () => {
    setSeeding(true);
    setStatusMessage('');
    try {
      await onSeedCatalog();
      setStatusMessage('Katalog dan kode promo berhasil disinkronkan ke Firestore.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal menyinkronkan data.');
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newAuthor.trim() || !newSynopsis.trim()) return;
    await onAddBook({
      title: newTitle.trim(),
      author: newAuthor.trim(),
      major: newMajor,
      price: Math.max(0, Number(newPrice) || 100000),
      discountPercent: Math.min(90, Math.max(0, Number(newDiscount) || 0)),
      stock: Math.max(0, parseInt(newStock, 10) || 10),
      format: newFormat,
      synopsis: newSynopsis.trim(),
      weightGrams: newFormat === 'ebook' ? 0 : 500,
      pages: 320,
      hasAudiobook: true,
      ratingAvg: 5.0,
      reviewCount: 0,
    });
    setNewTitle('');
    setNewAuthor('');
    setNewSynopsis('');
    setShowAddForm(false);
    setStatusMessage('Buku baru berhasil ditambahkan ke katalog.');
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = promoCodeInput.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleanCode.length < 3 || !promoTitleInput.trim()) return;
    await onAddPromo({
      code: cleanCode,
      title: promoTitleInput.trim(),
      discountType: promoType,
      discountValue: Math.max(1, Number(promoValue) || 10),
      minOrder: Math.max(0, Number(promoMin) || 0),
      active: true,
    });
    setPromoCodeInput('');
    setPromoTitleInput('');
  };

  const handleDownloadCsv = () => {
    const header = ['No Pesanan', 'Pelanggan', 'Email', 'Ekspedisi', 'Resi', 'Status', 'Total'];
    const rows = orders.map((o) => [
      o.orderNumber,
      o.customerName,
      o.customerEmail,
      o.courierService,
      o.trackingNumber,
      o.shippingStatus,
      String(o.totalAmount),
    ]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'laporan-penjualan-elitera.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isAdmin) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 rounded-xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
            Panel Admin E-Litera
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
            Akses pengelolaan stok buku, laporan penjualan, manajemen promo, dan kotak masuk live chat khusus untuk akun administrator terverifikasi.
          </p>
          {!isSignedIn ? (
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-2.5 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-sm font-medium hover:bg-blue-800"
            >
              Masuk dengan Akun Admin Google
            </button>
          ) : (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Akun saat ini tidak memiliki hak akses Admin. Silakan masuk menggunakan akun admin terotorisasi.
            </p>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-900 dark:text-zinc-50">
            Panel Admin & Laporan Penjualan
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Kelola stok buku akademik, pantau omzet dan resi ekspedisi, atur promo, serta balas live chat mahasiswa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSeedClick}
            disabled={seeding}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
            Sinkronkan Katalog ke Database
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('inventory');
              setShowAddForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-blue-800"
          >
            <BookPlus className="w-4 h-4" />
            Tambah Buku
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          {statusMessage}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 w-fit border border-zinc-200 dark:border-zinc-800">
        {(
          [
            { id: 'inventory', label: 'Stok & Katalog', icon: Package },
            { id: 'sales', label: 'Laporan Penjualan', icon: BarChart3 },
            { id: 'promos', label: 'Diskon & Promo', icon: Tag },
            { id: 'chat', label: `Live Chat (${threads.length})`, icon: MessageSquare },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === t.id
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: INVENTORY & STOCK */}
      {activeTab === 'inventory' && (
        <div className="space-y-6">
          {showAddForm && (
            <form
              onSubmit={handleCreateBook}
              className="p-6 rounded-xl bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 space-y-4"
            >
              <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Tambah Buku Akademik Baru
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <input
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Judul Buku"
                  className="px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
                <input
                  required
                  value={newAuthor}
                  onChange={(e) => setNewAuthor(e.target.value)}
                  placeholder="Penulis / Dosen"
                  className="px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
                <select
                  value={newMajor}
                  onChange={(e) => setNewMajor(e.target.value as BookMajor)}
                  className="px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                >
                  {BOOK_MAJORS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  placeholder="Harga (Rp)"
                  className="px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono-num"
                />
                <input
                  type="number"
                  value={newDiscount}
                  onChange={(e) => setNewDiscount(e.target.value)}
                  placeholder="Diskon (%)"
                  className="px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono-num"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    value={newStock}
                    onChange={(e) => setNewStock(e.target.value)}
                    placeholder="Stok"
                    className="w-24 px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono-num"
                  />
                  <select
                    value={newFormat}
                    onChange={(e) => setNewFormat(e.target.value as BookFormat)}
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  >
                    <option value="bundel">Bundel</option>
                    <option value="ebook">E-Book</option>
                    <option value="cetak">Cetak</option>
                  </select>
                </div>
              </div>
              <textarea
                rows={2}
                required
                value={newSynopsis}
                onChange={(e) => setNewSynopsis(e.target.value)}
                placeholder="Sinopsis buku dan relevansi mata kuliah..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-xs font-medium"
                >
                  Simpan Buku Baru
                </button>
              </div>
            </form>
          )}

          <div className="bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-900/50">
                    <th className="py-3 px-4 font-medium">Judul Buku</th>
                    <th className="py-3 px-4 font-medium">Jurusan</th>
                    <th className="py-3 px-4 font-medium text-right">Harga Dasar</th>
                    <th className="py-3 px-4 font-medium text-right">Diskon</th>
                    <th className="py-3 px-4 font-medium text-right">Terjual</th>
                    <th className="py-3 px-4 font-medium text-center">Kelola Stok</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {books.map((b) => (
                    <tr key={b.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30">
                      <td className="py-3 px-4">
                        <p className="font-medium text-zinc-900 dark:text-zinc-100">{b.title}</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">{b.author}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-600 dark:text-zinc-300">
                        {b.major}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-zinc-900 dark:text-zinc-100">
                        {formatRupiah(b.price)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-emerald-700 dark:text-emerald-400">
                        {b.discountPercent}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-zinc-600 dark:text-zinc-300">
                        {b.soldCount}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateBookStock(b.id, Math.max(0, b.stock - 1), b.price, b.discountPercent)
                            }
                            className="w-7 h-7 rounded border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          >
                            -
                          </button>
                          <span
                            className={`w-10 text-center font-mono-num text-xs font-semibold ${
                              b.stock <= 10
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-zinc-900 dark:text-zinc-100'
                            }`}
                          >
                            {b.stock}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateBookStock(b.id, b.stock + 5, b.price, b.discountPercent)
                            }
                            className="w-7 h-7 rounded border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          >
                            +5
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SALES REPORT */}
      {activeTab === 'sales' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Omzet Pesanan Tercatat</p>
              <p className="font-mono-num text-2xl font-semibold text-zinc-900 dark:text-zinc-50 mt-1">
                {formatRupiah(salesMetrics.totalRevenue)}
              </p>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Total Transaksi</p>
              <p className="font-mono-num text-2xl font-semibold text-zinc-900 dark:text-zinc-50 mt-1">
                {salesMetrics.orderCount} pesanan
              </p>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Total Eksemplar Terjual</p>
              <p className="font-mono-num text-2xl font-semibold text-zinc-900 dark:text-zinc-50 mt-1">
                {salesMetrics.totalSoldBooks.toLocaleString('id-ID')}
              </p>
            </div>
            <div className="p-5 rounded-xl bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Rata-rata Nilai Keranjang</p>
              <p className="font-mono-num text-2xl font-semibold text-zinc-900 dark:text-zinc-50 mt-1">
                {formatRupiah(salesMetrics.avgOrder)}
              </p>
            </div>
          </div>

          {/* Major Sales Breakdown Chart */}
          <div className="p-6 rounded-xl bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Performa Penjualan Berdasarkan Jurusan
              </h3>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh CSV Laporan
              </button>
            </div>

            <div className="space-y-3">
              {salesMetrics.majorSales.map((m) => {
                const widthPct = Math.max(6, Math.round((m.rev / salesMetrics.maxRev) * 100));
                return (
                  <div key={m.major} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">
                        {m.major}
                      </span>
                      <span className="font-mono-num text-zinc-600 dark:text-zinc-400">
                        {m.units} terjual · {formatRupiah(m.rev)}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-900 dark:bg-blue-500 transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Orders & Shipment Management Table */}
          <div className="bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Daftar Pesanan & Manajemen Resi Ekspedisi
              </h3>
            </div>
            {orders.length === 0 ? (
              <p className="p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Belum ada pesanan baru pada sesi ini. Pesanan yang selesai dibayar akan langsung muncul di sini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-900/50">
                      <th className="py-3 px-4 font-medium">No. Pesanan</th>
                      <th className="py-3 px-4 font-medium">Mahasiswa</th>
                      <th className="py-3 px-4 font-medium">Ekspedisi & Resi</th>
                      <th className="py-3 px-4 font-medium text-right">Total</th>
                      <th className="py-3 px-4 font-medium">Status Kirim</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {orders.map((ord) => (
                      <tr key={ord.id}>
                        <td className="py-3 px-4 font-mono-num text-xs">
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {ord.orderNumber}
                          </p>
                          <p className="text-zinc-500">{formatShortDate(ord.createdAt)}</p>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <p className="font-medium text-zinc-900 dark:text-zinc-100">
                            {ord.customerName}
                          </p>
                          <p className="text-zinc-500">{ord.shippingCity || 'Digital'}</p>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <p className="text-zinc-800 dark:text-zinc-200">{ord.courierService}</p>
                          <p className="font-mono-num text-blue-900 dark:text-blue-400">
                            {ord.trackingNumber}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold">
                          {formatRupiah(ord.totalAmount)}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={ord.shippingStatus}
                            onChange={(e) =>
                              onUpdateOrderStatus(
                                ord.id,
                                e.target.value as ShippingStatus,
                                ord.trackingNumber
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                          >
                            <option value="digital_terkirim">Digital Terkirim</option>
                            <option value="diproses">Diproses Gudang</option>
                            <option value="dikirim">Sedang Dikirim</option>
                            <option value="selesai">Selesai Diterima</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PROMO MANAGEMENT */}
      {activeTab === 'promos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreatePromo}
            className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 space-y-4 h-fit"
          >
            <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Buat Kode Diskon Mahasiswa
            </h3>
            <input
              required
              value={promoCodeInput}
              onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
              placeholder="Kode Voucher (mis. UTSHEBAT25)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono-num uppercase"
            />
            <input
              required
              value={promoTitleInput}
              onChange={(e) => setPromoTitleInput(e.target.value)}
              placeholder="Nama Kampanye Promo"
              className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={promoType}
                onChange={(e) => setPromoType(e.target.value as 'percent' | 'fixed')}
                className="px-2.5 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
              >
                <option value="percent">Persen (%)</option>
                <option value="fixed">Nominal (Rp)</option>
              </select>
              <input
                type="number"
                value={promoValue}
                onChange={(e) => setPromoValue(e.target.value)}
                placeholder="Nilai"
                className="px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono-num"
              />
              <input
                type="number"
                value={promoMin}
                onChange={(e) => setPromoMin(e.target.value)}
                placeholder="Min Order"
                className="px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono-num"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-blue-800"
            >
              Terbitkan Kode Promo
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {promos.map((p) => (
              <div
                key={p.code}
                className="p-4 rounded-xl bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4"
              >
                <div>
                  <p className="font-mono-num text-sm font-semibold text-blue-900 dark:text-blue-400">
                    {p.code}
                  </p>
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                    {p.title}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Potongan{' '}
                    {p.discountType === 'percent'
                      ? `${p.discountValue}%`
                      : formatRupiah(p.discountValue)}{' '}
                    · Min. belanja {formatRupiah(p.minOrder)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTogglePromo(p)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border ${
                    p.active
                      ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30'
                      : 'border-zinc-300 text-zinc-500'
                  }`}
                >
                  {p.active ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: ADMIN LIVE CHAT INBOX */}
      {activeTab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden min-h-[420px]">
          <div className="lg:col-span-4 border-r border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
            {threads.length === 0 ? (
              <p className="p-6 text-xs text-zinc-500 dark:text-zinc-400">
                Belum ada percakapan live chat dari mahasiswa.
              </p>
            ) : (
              threads.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedChatId(t.id)}
                  className={`w-full p-4 text-left transition-colors ${
                    selectedChatId === t.id
                      ? 'bg-blue-50/70 dark:bg-blue-950/30'
                      : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/40'
                  }`}
                >
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {t.userName}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                    {t.lastMessage}
                  </p>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-8 flex flex-col justify-between p-5">
            {!selectedChatId ? (
              <div className="m-auto text-center text-sm text-zinc-500">
                Pilih percakapan mahasiswa di sebelah kiri untuk membalas.
              </div>
            ) : (
              <>
                <div className="space-y-3 overflow-y-auto max-h-72 pr-2">
                  {chatMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col ${
                        m.senderRole === 'agent' ? 'items-end' : 'items-start'
                      }`}
                    >
                      <span className="text-[11px] text-zinc-500 mb-1">{m.senderName}</span>
                      <div
                        className={`px-3.5 py-2 rounded-lg text-xs max-w-md ${
                          m.senderRole === 'agent'
                            ? 'bg-blue-900 text-white'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {m.text}
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!agentReply.trim() || !selectedChatId) return;
                    const msg = agentReply.trim();
                    setAgentReply('');
                    await onSendAgentReply(selectedChatId, msg);
                  }}
                  className="pt-4 mt-4 border-t border-zinc-200 dark:border-zinc-800 flex gap-2"
                >
                  <input
                    value={agentReply}
                    onChange={(e) => setAgentReply(e.target.value)}
                    placeholder="Tulis balasan layanan pelanggan..."
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-900 text-white text-xs font-medium"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Kirim
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
