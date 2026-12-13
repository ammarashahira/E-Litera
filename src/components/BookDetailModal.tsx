import { useState } from 'react';
import {
  BookOpen,
  Check,
  Headphones,
  ShoppingBag,
  Star,
  Truck,
  X,
} from 'lucide-react';
import type { Book, BookFormat, ProductReview } from '../types';
import { VALIDATION_LIMITS } from '../types';
import {
  formatRupiah,
  formatShortDate,
  getBookFormatPrice,
  getOriginalFormatPrice,
} from '../utils/format';
import { BookCover } from './BookCover';

interface BookDetailModalProps {
  book: Book;
  reviews: ProductReview[];
  isOwned: boolean;
  isSignedIn: boolean;
  userMajor: string;
  onClose: () => void;
  onAddToCart: (book: Book, format: BookFormat) => void;
  onOpenReader: (book: Book) => void;
  onSubmitReview: (bookId: string, rating: number, comment: string, major: string) => Promise<void>;
  onSignIn: () => Promise<void>;
}

const FORMAT_LABELS: Record<BookFormat, { title: string; desc: string }> = {
  ebook: {
    title: 'E-Book + Audio',
    desc: 'Akses instan ke Pustaka Saya, mode offline, catatan & audiobook',
  },
  cetak: {
    title: 'Buku Cetak',
    desc: 'Edisi kertas bookpaper dikirim via ekspedisi pilihan',
  },
  bundel: {
    title: 'Bundel Hemat',
    desc: 'Buku Cetak + E-Book Offline + Audiobook lengkap',
  },
};

export function BookDetailModal({
  book,
  reviews,
  isOwned,
  isSignedIn,
  userMajor,
  onClose,
  onAddToCart,
  onOpenReader,
  onSubmitReview,
  onSignIn,
}: BookDetailModalProps) {
  const [selectedFormat, setSelectedFormat] = useState<BookFormat>(
    book.format === 'cetak' ? 'cetak' : 'ebook'
  );
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState('');
  const [reviewerMajor, setReviewerMajor] = useState(userMajor);
  const [submitting, setSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [justAdded, setJustAdded] = useState(false);

  const bookReviews = reviews.filter((r) => r.bookId === book.id);
  const currentPrice = getBookFormatPrice(book, selectedFormat);
  const originalPrice = getOriginalFormatPrice(book, selectedFormat);
  const needsShipping = selectedFormat !== 'ebook';
  const outOfStock = needsShipping && book.stock <= 0;

  const handleAdd = () => {
    if (outOfStock) return;
    onAddToCart(book, selectedFormat);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1800);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError('');
    const trimmed = comment.trim();
    if (trimmed.length < 3) {
      setReviewError('Tulis ulasan minimal 3 karakter.');
      return;
    }
    if (trimmed.length > VALIDATION_LIMITS.COMMENT_MAX) {
      setReviewError(`Ulasan maksimal ${VALIDATION_LIMITS.COMMENT_MAX} karakter.`);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitReview(book.id, rating, trimmed, reviewerMajor.trim() || userMajor);
      setComment('');
      setRating(5);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Gagal mengirim ulasan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail buku ${book.title}`}
    >
      <div className="relative w-full max-w-4xl bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 truncate pr-4">
            <span>{book.major}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">ISBN {book.isbn || 'Akademik'}</span>
            {book.semester && (
              <>
                <span aria-hidden="true">·</span>
                <span>Semester {book.semester}</span>
              </>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup detail buku"
            className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto p-6 space-y-8">
          {/* Contiguous Purchase Module */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-4">
              <BookCover
                book={book}
                className="w-full aspect-[3/4] rounded-lg border border-zinc-200 dark:border-zinc-800"
              />
              <div className="mt-3 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                <span>{book.pages || 360} halaman</span>
                <span aria-hidden="true">·</span>
                <span>{book.weightGrams || 500} gram</span>
                {book.hasAudiobook && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-blue-800 dark:text-blue-400 font-medium">
                      <Headphones className="w-3.5 h-3.5" />
                      Audiobook
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="md:col-span-8 flex flex-col">
              <p className="text-xs font-medium text-blue-800 dark:text-blue-400 mb-1.5">
                {book.courseRelevance || `Rekomendasi Program Studi ${book.major}`}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-900 dark:text-zinc-50 leading-tight text-balance">
                {book.title}
              </h2>
              {book.subtitle && (
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5">
                  {book.subtitle}
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-zinc-600 dark:text-zinc-400">
                <span>Oleh <strong className="font-medium text-zinc-900 dark:text-zinc-200">{book.author}</strong></span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono-num text-amber-600 dark:text-amber-400 font-medium">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  {(book.ratingAvg || 4.8).toFixed(1)} ({bookReviews.length} ulasan)
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{book.soldCount} terjual</span>
              </div>

              {/* Format selector */}
              <div className="mt-5">
                <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Pilih Edisi
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(['ebook', 'cetak', 'bundel'] as BookFormat[]).map((fmt) => {
                    const active = selectedFormat === fmt;
                    const fmtPrice = getBookFormatPrice(book, fmt);
                    return (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setSelectedFormat(fmt)}
                        className={`text-left p-3 rounded-lg border transition-colors ${
                          active
                            ? 'border-blue-900 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                            {FORMAT_LABELS[fmt].title}
                          </span>
                        </div>
                        <p className="font-mono-num text-sm font-semibold text-blue-900 dark:text-blue-400 mt-1">
                          {formatRupiah(fmtPrice)}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-2">
                          {FORMAT_LABELS[fmt].desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Price & Buy CTA */}
              <div className="mt-5 p-4 rounded-lg bg-[#F3F2EE] dark:bg-zinc-900/80 border border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono-num text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
                      {formatRupiah(currentPrice)}
                    </span>
                    {book.discountPercent > 0 && (
                      <>
                        <span className="font-mono-num text-xs line-through text-zinc-400">
                          {formatRupiah(originalPrice)}
                        </span>
                        <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          Hemat {book.discountPercent}%
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 flex items-center gap-1.5">
                    {needsShipping ? (
                      <>
                        <Truck className="w-3.5 h-3.5 shrink-0" />
                        {book.stock > 0
                          ? `Stok cetak tersedia: ${book.stock} eksemplar · Ekspedisi JNE/J&T/SiCepat`
                          : 'Stok cetak sedang habis — pilih E-Book Digital'}
                      </>
                    ) : (
                      <>
                        <BookOpen className="w-3.5 h-3.5 shrink-0" />
                        Tersedia langsung di Pustaka Saya · Bisa dibaca offline
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {(isOwned || book.isStarterFree) && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenReader(book);
                      }}
                      className="px-4 py-2.5 rounded-lg border border-blue-900 dark:border-blue-500 text-blue-900 dark:text-blue-400 text-sm font-medium hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors whitespace-nowrap shrink-0"
                    >
                      {book.isStarterFree && !isOwned ? 'Baca Sampel Gratis' : 'Buka di Pustaka'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={outOfStock}
                    onClick={handleAdd}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-sm font-medium hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                  >
                    {justAdded ? (
                      <>
                        <Check className="w-4 h-4" />
                        Masuk Keranjang
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="w-4 h-4" />
                        Tambah ke Keranjang
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Synopsis */}
              <div className="mt-5">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-1.5">
                  Ringkasan Buku
                </h3>
                <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {book.synopsis}
                </p>
              </div>
            </div>
          </div>

          {/* Table of contents */}
          <div className="pt-6 border-t border-zinc-200 dark:border-zinc-800">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
              Daftar Bab & Pratinjau Audiobook ({book.chapters.length} Bab)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {book.chapters.map((ch) => (
                <div
                  key={ch.index}
                  className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 flex items-start justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {ch.title}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-1">
                      {ch.paragraphs[0]}
                    </p>
                  </div>
                  <span className="font-mono-num text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                    {ch.durationMinutes} mnt
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Product Reviews Section */}
          <div className="pt-6 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-5">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
                Tulis Ulasan Mahasiswa
              </h3>
              {!isSignedIn ? (
                <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50">
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mb-3">
                    Masuk dengan akun Google untuk memberikan rating dan ulasan terverifikasi pada buku ini.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-4 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:opacity-90 transition-opacity"
                  >
                    Masuk untuk Mengulas
                  </button>
                </div>
              ) : (
                <form onSubmit={handleReviewSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1">
                      Penilaian
                    </label>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          aria-label={`Beri rating ${star} bintang`}
                          className="p-1 text-amber-500 hover:scale-110 transition-transform"
                        >
                          <Star
                            className={`w-5 h-5 ${star <= rating ? 'fill-current' : 'text-zinc-300 dark:text-zinc-700'}`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1">
                      Jurusan / Kampus
                    </label>
                    <input
                      type="text"
                      value={reviewerMajor}
                      onChange={(e) => setReviewerMajor(e.target.value)}
                      maxLength={80}
                      placeholder="Contoh: Teknik Informatika · UGM"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1">
                      Komentar Ulasan
                    </label>
                    <textarea
                      rows={3}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      maxLength={VALIDATION_LIMITS.COMMENT_MAX}
                      placeholder="Bagikan manfaat buku ini untuk kuliah atau skripsimu..."
                      className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                  </div>

                  {reviewError && (
                    <p className="text-xs text-red-600 dark:text-red-400">{reviewError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-50 transition-colors"
                  >
                    {submitting ? 'Mengirim...' : 'Kirim Ulasan'}
                  </button>
                </form>
              )}
            </div>

            <div className="md:col-span-7 space-y-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Ulasan Pembaca ({bookReviews.length})
              </h3>
              {bookReviews.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Belum ada ulasan untuk buku ini. Jadilah mahasiswa pertama yang mengulas.
                </p>
              ) : (
                <div className="space-y-3">
                  {bookReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {rev.userName}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {rev.userMajor || 'Mahasiswa'} · {formatShortDate(rev.createdAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-0.5 text-amber-500">
                          {Array.from({ length: 5 }).map((_, idx) => (
                            <Star
                              key={idx}
                              className={`w-3.5 h-3.5 ${idx < rev.rating ? 'fill-current' : 'text-zinc-300 dark:text-zinc-700'}`}
                            />
                          ))}
                        </div>
                      </div>
                      <p className="text-sm text-zinc-700 dark:text-zinc-300 mt-2 leading-relaxed">
                        {rev.comment}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
