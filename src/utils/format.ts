import type { Book, BookFormat, CourierOption, PromoCode } from '../types';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function getBookFormatPrice(book: Book, format: BookFormat): number {
  const baseDiscounted = Math.round(book.price * (1 - book.discountPercent / 100));
  if (format === 'ebook') {
    return baseDiscounted;
  }
  if (format === 'cetak') {
    return Math.round(baseDiscounted * 1.35);
  }
  // bundel cetak + e-book + audiobook
  return Math.round(baseDiscounted * 1.55);
}

export function getOriginalFormatPrice(book: Book, format: BookFormat): number {
  if (format === 'ebook') return book.price;
  if (format === 'cetak') return Math.round(book.price * 1.35);
  return Math.round(book.price * 1.55);
}

export function calculatePromoDiscount(subtotal: number, promo: PromoCode | null): number {
  if (!promo || !promo.active) return 0;
  if (subtotal < promo.minOrder) return 0;
  if (promo.discountType === 'percent') {
    return Math.round((subtotal * promo.discountValue) / 100);
  }
  return Math.min(subtotal, promo.discountValue);
}

export function calculateShippingCost(
  courier: CourierOption,
  totalWeightGrams: number,
  city: string
): number {
  if (totalWeightGrams <= 0) return 0;
  const weightKg = Math.max(1, Math.ceil(totalWeightGrams / 1000));
  const cityLower = city.toLowerCase();
  let zoneMultiplier = 1.0;
  if (
    cityLower.includes('jakarta') ||
    cityLower.includes('depok') ||
    cityLower.includes('bogor') ||
    cityLower.includes('tangerang') ||
    cityLower.includes('bekasi')
  ) {
    zoneMultiplier = 1.0;
  } else if (
    cityLower.includes('bandung') ||
    cityLower.includes('yogyakarta') ||
    cityLower.includes('semarang') ||
    cityLower.includes('surabaya') ||
    cityLower.includes('malang')
  ) {
    zoneMultiplier = 1.15;
  } else if (
    cityLower.includes('medan') ||
    cityLower.includes('makassar') ||
    cityLower.includes('balikpapan') ||
    cityLower.includes('denpasar')
  ) {
    zoneMultiplier = 1.45;
  } else {
    zoneMultiplier = 1.6;
  }
  return Math.round((courier.baseRatePerKg * weightKg * zoneMultiplier) / 500) * 500;
}

/**
 * Fast, accurate multi-field relevance search for academic books.
 * Scores exact phrase matches, word prefix matches, ISBN matches, and major/course matches.
 */
export function searchBooksWithRelevance(books: Book[], queryText: string): Book[] {
  const q = queryText.trim().toLowerCase();
  if (!q) return books;

  const tokens = q.split(/\s+/).filter(Boolean);

  const scored = books
    .map((book) => {
      const title = book.title.toLowerCase();
      const subtitle = (book.subtitle || '').toLowerCase();
      const author = book.author.toLowerCase();
      const major = book.major.toLowerCase();
      const course = (book.courseRelevance || '').toLowerCase();
      const isbn = (book.isbn || '').toLowerCase();
      const synopsis = book.synopsis.toLowerCase();
      const chapterTitles = book.chapters.map((c) => c.title.toLowerCase()).join(' ');

      let score = 0;

      if (isbn === q || isbn.replace(/-/g, '') === q.replace(/-/g, '')) {
        score += 120;
      }
      if (title === q) score += 100;
      else if (title.startsWith(q)) score += 75;
      else if (title.includes(q)) score += 55;

      if (author.includes(q)) score += 45;
      if (major.includes(q)) score += 40;
      if (course.includes(q)) score += 35;
      if (subtitle.includes(q)) score += 25;
      if (chapterTitles.includes(q)) score += 20;
      if (synopsis.includes(q)) score += 12;

      let matchedTokens = 0;
      for (const token of tokens) {
        let tokenHit = false;
        if (title.includes(token)) {
          score += 18;
          tokenHit = true;
        }
        if (author.includes(token)) {
          score += 14;
          tokenHit = true;
        }
        if (major.includes(token) || course.includes(token)) {
          score += 12;
          tokenHit = true;
        }
        if (subtitle.includes(token) || chapterTitles.includes(token) || synopsis.includes(token)) {
          score += 6;
          tokenHit = true;
        }
        if (tokenHit) matchedTokens++;
      }

      // Require all tokens to match somewhere for multi-word precision
      if (tokens.length > 1 && matchedTokens < tokens.length) {
        score = 0;
      }

      return { book, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || (b.book.ratingAvg || 0) - (a.book.ratingAvg || 0));

  return scored.map((s) => s.book);
}

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
