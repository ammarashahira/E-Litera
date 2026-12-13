export type BookMajor =
  | 'Teknik Informatika'
  | 'Ekonomi & Bisnis'
  | 'Kedokteran & Kesehatan'
  | 'Hukum & Ilmu Sosial'
  | 'Desain & Arsitektur'
  | 'Psikologi'
  | 'Teknik Sipil & Mesin';

export const BOOK_MAJORS: BookMajor[] = [
  'Teknik Informatika',
  'Ekonomi & Bisnis',
  'Kedokteran & Kesehatan',
  'Hukum & Ilmu Sosial',
  'Desain & Arsitektur',
  'Psikologi',
  'Teknik Sipil & Mesin',
];

export type BookFormat = 'ebook' | 'cetak' | 'bundel';
export type HighlightColor = 'yellow' | 'mint' | 'blue' | 'pink' | 'none';
export type AnnotationType = 'bookmark' | 'highlight' | 'note';
export type PaymentMethod =
  | 'QRIS'
  | 'VA_BCA'
  | 'VA_MANDIRI'
  | 'VA_BNI'
  | 'EWALLET_GOPAY'
  | 'EWALLET_OVO';
export type ShippingStatus = 'digital_terkirim' | 'diproses' | 'dikirim' | 'selesai';

// Validation constraints synchronized with firebase-blueprint.json
export const VALIDATION_LIMITS = {
  TITLE_MAX: 160,
  SUBTITLE_MAX: 240,
  AUTHOR_MAX: 120,
  SYNOPSIS_MAX: 1500,
  COMMENT_MAX: 600,
  NOTE_MAX: 1000,
  HIGHLIGHT_MAX: 500,
  CHAT_MSG_MAX: 1000,
  ADDRESS_MAX: 300,
} as const;

export interface BookChapter {
  index: number;
  title: string;
  durationMinutes: number;
  paragraphs: string[];
}

export interface Book {
  id: string;
  title: string;
  subtitle?: string;
  author: string;
  isbn?: string;
  major: BookMajor;
  courseRelevance?: string;
  semester?: number;
  price: number;
  discountPercent: number;
  stock: number;
  soldCount: number;
  weightGrams?: number;
  pages?: number;
  hasAudiobook?: boolean;
  format: BookFormat;
  coverUrl?: string;
  coverAccent?: string;
  synopsis: string;
  ratingAvg?: number;
  reviewCount?: number;
  isStarterFree?: boolean;
  chapters: BookChapter[];
}

export interface PromoCode {
  code: string;
  title: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrder: number;
  active: boolean;
}

export interface ProductReview {
  id: string;
  bookId: string;
  userId: string;
  userName: string;
  userMajor?: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface CartItem {
  book: Book;
  selectedFormat: BookFormat;
  quantity: number;
}

export interface CourierOption {
  code: string;
  name: string;
  service: string;
  etaDays: string;
  baseRatePerKg: number;
}

export interface OrderItemSummary {
  bookId: string;
  title: string;
  format: BookFormat;
  quantity: number;
  unitPrice: number;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  shippingAddress?: string;
  shippingCity?: string;
  courierCode: string;
  courierService: string;
  shippingCost: number;
  trackingNumber: string;
  items: OrderItemSummary[];
  promoCode?: string;
  discountAmount: number;
  subtotal: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: 'paid';
  shippingStatus: ShippingStatus;
  createdAt: string;
}

export interface LibraryEntry {
  bookId: string;
  userId: string;
  title: string;
  lastChapterIndex: number;
  isOfflineCached: boolean;
  purchasedAt: string;
}

export interface StudyAnnotation {
  id: string;
  userId: string;
  bookId: string;
  chapterIndex: number;
  paragraphIndex?: number;
  type: AnnotationType;
  highlightedText?: string;
  noteContent?: string;
  color: HighlightColor;
  createdAt: string;
  updatedAt: string;
}

export interface SupportChatThread {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  lastMessage: string;
  status: 'open' | 'resolved';
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderRole: 'student' | 'agent';
  senderName: string;
  text: string;
  createdAt: string;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  major?: BookMajor;
  phone?: string;
  address?: string;
  city?: string;
  postalCode?: string;
}
