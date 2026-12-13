import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowRight,
  BookOpen,
  GraduationCap,
  Headphones,
  LogIn,
  LogOut,
  Moon,
  Search,
  ShoppingBag,
  Star,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { BookCover } from './components/BookCover';
import { BookDetailModal } from './components/BookDetailModal';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LibraryAndReader } from './components/LibraryAndReader';
import { LiveChatWidget } from './components/LiveChatWidget';
import {
  HERO_IMAGE_PATH,
  INITIAL_BOOKS,
  INITIAL_PROMOS,
  INITIAL_REVIEWS,
} from './data/catalog';
import {
  auth,
  db,
  handleFirestoreError,
  isUserAdmin,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './lib/firebase';
import type {
  Book,
  BookFormat,
  BookMajor,
  CartItem,
  HighlightColor,
  LibraryEntry,
  OrderRecord,
  PaymentMethod,
  ProductReview,
  PromoCode,
  ShippingStatus,
  StudyAnnotation,
} from './types';
import { BOOK_MAJORS, VALIDATION_LIMITS } from './types';
import {
  formatRupiah,
  getBookFormatPrice,
  getOriginalFormatPrice,
  searchBooksWithRelevance,
} from './utils/format';
import {
  getSavedMajor,
  getSavedTheme,
  loadLocalAnnotations,
  loadLocalLibrary,
  loadLocalOrders,
  loadOfflineBooks,
  removeBookOffline,
  saveBookOffline,
  saveLocalAnnotations,
  saveLocalLibrary,
  saveLocalOrder,
  saveMajor,
  saveTheme,
} from './utils/offlineStorage';

type ActiveView = 'store' | 'library' | 'admin';

function ECommerceStoreApp() {
  const [activeView, setActiveView] = useState<ActiveView>('store');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getSavedTheme());

  // Auth State
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const isAdmin = useMemo(() => isUserAdmin(user), [user]);

  // Catalog, Promos, Reviews
  const [books, setBooks] = useState<Book[]>(INITIAL_BOOKS);
  const [promos, setPromos] = useState<PromoCode[]>(INITIAL_PROMOS);
  const [reviews, setReviews] = useState<ProductReview[]>(INITIAL_REVIEWS);

  // Search & Filtering
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMajor, setSelectedMajor] = useState<string>(() => getSavedMajor());
  const [catalogMajorFilter, setCatalogMajorFilter] = useState<string>('Semua');
  const [formatFilter, setFormatFilter] = useState<'all' | BookFormat>('all');
  const [sortBy, setSortBy] = useState<'relevance' | 'price_asc' | 'rating'>('relevance');
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Modals & Drawers
  const [detailBookId, setDetailBookId] = useState<string | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);

  // Cart State
  const [cart, setCart] = useState<CartItem[]>([]);

  // Student Library, Offline Mode, Notes, Orders
  const [libraryEntries, setLibraryEntries] = useState<LibraryEntry[]>(() => loadLocalLibrary());
  const [offlineBookMap, setOfflineBookMap] = useState<Record<string, Book>>(() =>
    loadOfflineBooks()
  );
  const [annotations, setAnnotations] = useState<StudyAnnotation[]>(() =>
    loadLocalAnnotations()
  );
  const [orders, setOrders] = useState<OrderRecord[]>(() => loadLocalOrders());
  const [isOfflineSimulated, setIsOfflineSimulated] = useState(false);
  const [activeReaderBookId, setActiveReaderBookId] = useState<string | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  // Keyboard shortcut '/' to focus search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Boot: testConnection & Auth listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load public catalog overrides, promos, and reviews from Firestore once on mount
  useEffect(() => {
    let active = true;
    async function loadPublicCatalog() {
      try {
        const [booksSnap, promosSnap, reviewsSnap] = await Promise.all([
          getDocs(query(collection(db, 'books'), limit(50))),
          getDocs(query(collection(db, 'promos'), limit(20))),
          getDocs(query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(40))),
        ]);

        if (!active) return;

        if (!booksSnap.empty) {
          const map = new Map<string, Book>();
          INITIAL_BOOKS.forEach((b) => map.set(b.id, b));
          booksSnap.docs.forEach((d) => {
            const data = d.data();
            const base = map.get(d.id);
            map.set(d.id, {
              id: d.id,
              title: data.title,
              subtitle: data.subtitle,
              author: data.author,
              isbn: data.isbn,
              major: data.major,
              courseRelevance: data.courseRelevance,
              semester: data.semester,
              price: Number(data.price),
              discountPercent: Number(data.discountPercent || 0),
              stock: Number(data.stock || 0),
              soldCount: Number(data.soldCount || 0),
              weightGrams: Number(data.weightGrams ?? 500),
              pages: Number(data.pages ?? 320),
              hasAudiobook: Boolean(data.hasAudiobook ?? true),
              format: data.format,
              coverUrl: data.coverUrl || base?.coverUrl,
              coverAccent: data.coverAccent || base?.coverAccent || '#1E3A8A',
              synopsis: data.synopsis,
              ratingAvg: Number(data.ratingAvg ?? base?.ratingAvg ?? 4.8),
              reviewCount: Number(data.reviewCount ?? base?.reviewCount ?? 0),
              isStarterFree: Boolean(data.isStarterFree ?? base?.isStarterFree ?? false),
              chapters: base?.chapters || [
                {
                  index: 0,
                  title: 'Bab 1: Pengantar Materi Kuliah',
                  durationMinutes: 12,
                  paragraphs: [
                    data.synopsis ||
                      'Materi pengantar akademik tersedia untuk dipelajari dan didengarkan melalui fitur audiobook E-Litera.',
                  ],
                },
              ],
            });
          });
          setBooks(Array.from(map.values()));
        }

        if (!promosSnap.empty) {
          const mergedPromos = new Map<string, PromoCode>();
          INITIAL_PROMOS.forEach((p) => mergedPromos.set(p.code, p));
          promosSnap.docs.forEach((d) => {
            const data = d.data();
            mergedPromos.set(data.code, {
              code: data.code,
              title: data.title,
              discountType: data.discountType,
              discountValue: Number(data.discountValue),
              minOrder: Number(data.minOrder || 0),
              active: Boolean(data.active),
            });
          });
          setPromos(Array.from(mergedPromos.values()));
        }

        if (!reviewsSnap.empty) {
          const remoteReviews: ProductReview[] = reviewsSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              bookId: data.bookId,
              userId: data.userId,
              userName: data.userName,
              userMajor: data.userMajor,
              rating: Number(data.rating),
              comment: data.comment,
              createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
            };
          });
          setReviews([...remoteReviews, ...INITIAL_REVIEWS]);
        }
      } catch (err) {
        // Offline or network error fallback keeps initial catalog intact
        console.warn('Public catalog sync skipped:', err);
      }
    }
    loadPublicCatalog();
    return () => {
      active = false;
    };
  }, []);

  // Load authenticated user's library, notes, and orders
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;

    async function loadUserWorkspace() {
      try {
        const [libSnap, notesSnap, ordersSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'users', uid, 'library'),
              where('userId', '==', uid),
              limit(50)
            )
          ),
          getDocs(
            query(
              collection(db, 'users', uid, 'notes'),
              where('userId', '==', uid),
              limit(100)
            )
          ),
          getDocs(
            isAdmin
              ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(40))
              : query(
                  collection(db, 'orders'),
                  where('userId', '==', uid),
                  orderBy('createdAt', 'desc'),
                  limit(25)
                )
          ),
        ]);

        if (!libSnap.empty) {
          const entries: LibraryEntry[] = libSnap.docs.map((d) => {
            const data = d.data();
            return {
              bookId: data.bookId,
              userId: data.userId,
              title: data.title,
              lastChapterIndex: Number(data.lastChapterIndex || 0),
              isOfflineCached: Boolean(data.isOfflineCached),
              purchasedAt:
                data.purchasedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
            };
          });
          setLibraryEntries(entries);
          saveLocalLibrary(entries);
        }

        if (!notesSnap.empty) {
          const list: StudyAnnotation[] = notesSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: data.userId,
              bookId: data.bookId,
              chapterIndex: Number(data.chapterIndex || 0),
              paragraphIndex:
                typeof data.paragraphIndex === 'number' ? data.paragraphIndex : undefined,
              type: data.type,
              highlightedText: data.highlightedText,
              noteContent: data.noteContent,
              color: data.color,
              createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
              updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
            };
          });
          setAnnotations(list);
          saveLocalAnnotations(list);
        }

        if (!ordersSnap.empty) {
          const remoteOrders: OrderRecord[] = ordersSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              orderNumber: data.orderNumber,
              userId: data.userId,
              customerName: data.customerName,
              customerEmail: data.customerEmail,
              customerPhone: data.customerPhone,
              shippingAddress: data.shippingAddress,
              shippingCity: data.shippingCity,
              courierCode: data.courierCode,
              courierService: data.courierService,
              shippingCost: Number(data.shippingCost || 0),
              trackingNumber: data.trackingNumber,
              items: data.items || [],
              promoCode: data.promoCode,
              discountAmount: Number(data.discountAmount || 0),
              subtotal: Number(data.subtotal || 0),
              totalAmount: Number(data.totalAmount || 0),
              paymentMethod: data.paymentMethod,
              paymentStatus: data.paymentStatus,
              shippingStatus: data.shippingStatus,
              createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
            };
          });
          setOrders(remoteOrders);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}`);
      }
    }

    loadUserWorkspace();
  }, [authReady, user, isAdmin]);

  // Fast search suggestions & filtered catalog
  const searchResults = useMemo(() => {
    return searchBooksWithRelevance(books, searchQuery);
  }, [books, searchQuery]);

  const majorRecommendations = useMemo(() => {
    return books
      .filter((b) => b.major === selectedMajor)
      .sort((a, b) => (b.ratingAvg || 0) - (a.ratingAvg || 0));
  }, [books, selectedMajor]);

  const filteredCatalogBooks = useMemo(() => {
    let list = searchQuery.trim() ? searchResults : [...books];
    if (catalogMajorFilter !== 'Semua') {
      list = list.filter((b) => b.major === catalogMajorFilter);
    }
    if (formatFilter !== 'all') {
      list = list.filter((b) => b.format === formatFilter || (formatFilter === 'ebook' && b.format === 'bundel'));
    }
    if (sortBy === 'price_asc') {
      list = [...list].sort(
        (a, b) => getBookFormatPrice(a, 'ebook') - getBookFormatPrice(b, 'ebook')
      );
    } else if (sortBy === 'rating') {
      list = [...list].sort((a, b) => (b.ratingAvg || 0) - (a.ratingAvg || 0));
    }
    return list;
  }, [books, searchResults, searchQuery, catalogMajorFilter, formatFilter, sortBy]);

  const detailBook = useMemo(
    () => books.find((b) => b.id === detailBookId) || null,
    [books, detailBookId]
  );

  // Actions
  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Sign-in failed:', err);
    }
  };

  const handleSelectMajor = (major: string) => {
    setSelectedMajor(major);
    saveMajor(major);
  };

  const handleAddToCart = useCallback((book: Book, format: BookFormat) => {
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.book.id === book.id && item.selectedFormat === format
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [...prev, { book, selectedFormat: format, quantity: 1 }];
    });
  }, []);

  const handleUpdateCartQty = (bookId: string, format: BookFormat, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.book.id === bookId && item.selectedFormat === format
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (bookId: string, format: BookFormat) => {
    setCart((prev) =>
      prev.filter((item) => !(item.book.id === bookId && item.selectedFormat === format))
    );
  };

  const handleCompleteOrder = async (payload: {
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
  }): Promise<OrderRecord> => {
    if (!user) {
      throw new Error('Pengguna belum masuk.');
    }

    const orderId = `ord_${Date.now()}`;
    const orderNumber = `EL-${Math.floor(100000 + Math.random() * 900000)}`;
    const hasPhysical = cart.some((item) => item.selectedFormat !== 'ebook');
    const trackingNumber = hasPhysical
      ? `${payload.courierCode.split('_')[0]}-${Math.floor(10000000 + Math.random() * 89999999)}`
      : `DIGI-${orderNumber}`;
    const shippingStatus: ShippingStatus = hasPhysical ? 'diproses' : 'digital_terkirim';

    const itemsSummary = cart.map((c) => ({
      bookId: c.book.id,
      title: c.book.title,
      format: c.selectedFormat,
      quantity: c.quantity,
      unitPrice: getBookFormatPrice(c.book, c.selectedFormat),
    }));

    const firestoreOrder: Record<string, unknown> = {
      orderNumber,
      userId: user.uid,
      customerName: payload.customerName.slice(0, 100),
      customerEmail: payload.customerEmail.slice(0, 160),
      customerPhone: payload.customerPhone.slice(0, 32),
      shippingAddress: payload.shippingAddress.slice(0, VALIDATION_LIMITS.ADDRESS_MAX),
      shippingCity: payload.shippingCity.slice(0, 80),
      courierCode: payload.courierCode,
      courierService: payload.courierService,
      shippingCost: payload.shippingCost,
      trackingNumber,
      items: itemsSummary,
      discountAmount: payload.discountAmount,
      subtotal: payload.subtotal,
      totalAmount: payload.totalAmount,
      paymentMethod: payload.paymentMethod,
      paymentStatus: 'paid',
      shippingStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.promoCode) {
      firestoreOrder.promoCode = payload.promoCode;
    }

    try {
      await setDoc(doc(db, 'orders', orderId), firestoreOrder);

      // Unlock E-Book / Bundel items in user's library and decrement stock if book exists in Firestore
      const newLibraryEntries: LibraryEntry[] = [];
      for (const item of cart) {
        if (item.selectedFormat === 'ebook' || item.selectedFormat === 'bundel') {
          const libRef = doc(db, 'users', user.uid, 'library', item.book.id);
          await setDoc(
            libRef,
            {
              bookId: item.book.id,
              userId: user.uid,
              title: item.book.title.slice(0, VALIDATION_LIMITS.TITLE_MAX),
              lastChapterIndex: 0,
              isOfflineCached: Boolean(offlineBookMap[item.book.id]),
              purchasedAt: serverTimestamp(),
            },
            { merge: false }
          ).catch(() => {
            // If already owned, ignore overwrite
          });

          newLibraryEntries.push({
            bookId: item.book.id,
            userId: user.uid,
            title: item.book.title,
            lastChapterIndex: 0,
            isOfflineCached: Boolean(offlineBookMap[item.book.id]),
            purchasedAt: new Date().toISOString(),
          });
        }

        // Update stock in Firestore if document exists
        const bookRef = doc(db, 'books', item.book.id);
        const snap = await getDoc(bookRef);
        if (snap.exists()) {
          const currentData = snap.data();
          const currentStock = Number(currentData.stock || 0);
          const currentSold = Number(currentData.soldCount || 0);
          const deduct = item.selectedFormat === 'ebook' ? 0 : Math.min(currentStock, item.quantity);
          await updateDoc(bookRef, {
            stock: Math.max(0, currentStock - deduct),
            soldCount: currentSold + item.quantity,
            updatedAt: serverTimestamp(),
          });
        }
      }

      // Update local state immediately
      setBooks((prev) =>
        prev.map((b) => {
          const bought = cart.filter((c) => c.book.id === b.id);
          if (bought.length === 0) return b;
          const totalQty = bought.reduce((s, c) => s + c.quantity, 0);
          const physicalDeduct = bought
            .filter((c) => c.selectedFormat !== 'ebook')
            .reduce((s, c) => s + c.quantity, 0);
          return {
            ...b,
            stock: Math.max(0, b.stock - physicalDeduct),
            soldCount: b.soldCount + totalQty,
          };
        })
      );

      if (newLibraryEntries.length > 0) {
        setLibraryEntries((prev) => {
          const merged = [...prev];
          newLibraryEntries.forEach((n) => {
            if (!merged.some((m) => m.bookId === n.bookId)) merged.push(n);
          });
          saveLocalLibrary(merged);
          return merged;
        });
      }

      const localOrder: OrderRecord = {
        id: orderId,
        orderNumber,
        userId: user.uid,
        customerName: payload.customerName,
        customerEmail: payload.customerEmail,
        customerPhone: payload.customerPhone,
        shippingAddress: payload.shippingAddress,
        shippingCity: payload.shippingCity,
        courierCode: payload.courierCode,
        courierService: payload.courierService,
        shippingCost: payload.shippingCost,
        trackingNumber,
        items: itemsSummary,
        promoCode: payload.promoCode,
        discountAmount: payload.discountAmount,
        subtotal: payload.subtotal,
        totalAmount: payload.totalAmount,
        paymentMethod: payload.paymentMethod,
        paymentStatus: 'paid',
        shippingStatus,
        createdAt: new Date().toISOString(),
      };

      const nextOrders = saveLocalOrder(localOrder);
      setOrders((prev) => [localOrder, ...prev.filter((o) => o.id !== localOrder.id)]);
      if (nextOrders.length === 0) {
        // Keep lint happy
      }
      setCart([]);
      return localOrder;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
    }
  };

  const handleSubmitReview = async (
    bookId: string,
    rating: number,
    comment: string,
    major: string
  ) => {
    if (!user) return;
    const reviewId = `rev_${Date.now()}`;
    try {
      await setDoc(doc(db, 'reviews', reviewId), {
        bookId,
        userId: user.uid,
        userName: (user.displayName || 'Mahasiswa E-Litera').slice(0, 80),
        userMajor: major.slice(0, 80),
        rating,
        comment: comment.slice(0, VALIDATION_LIMITS.COMMENT_MAX),
        createdAt: serverTimestamp(),
      });

      const newRev: ProductReview = {
        id: reviewId,
        bookId,
        userId: user.uid,
        userName: user.displayName || 'Mahasiswa E-Litera',
        userMajor: major,
        rating,
        comment,
        createdAt: new Date().toISOString(),
      };
      setReviews((prev) => [newRev, ...prev]);

      // Update book ratingAvg if stored in Firestore
      const bookRef = doc(db, 'books', bookId);
      const bookSnap = await getDoc(bookRef);
      if (bookSnap.exists()) {
        const d = bookSnap.data();
        const prevCount = Number(d.reviewCount || 0);
        const prevAvg = Number(d.ratingAvg || 4.8);
        const nextCount = prevCount + 1;
        const nextAvg = Number(((prevAvg * prevCount + rating) / nextCount).toFixed(2));
        await updateDoc(bookRef, {
          ratingAvg: nextAvg,
          reviewCount: nextCount,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reviews/${reviewId}`);
    }
  };

  const handleToggleSaveOffline = (book: Book) => {
    if (offlineBookMap[book.id]) {
      setOfflineBookMap(removeBookOffline(book.id));
    } else {
      setOfflineBookMap(saveBookOffline(book));
    }
  };

  const handleCreateAnnotation = async (payload: {
    bookId: string;
    chapterIndex: number;
    paragraphIndex?: number;
    type: StudyAnnotation['type'];
    highlightedText?: string;
    noteContent?: string;
    color: HighlightColor;
  }) => {
    const noteId = `ann_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const nowIso = new Date().toISOString();
    const newAnn: StudyAnnotation = {
      id: noteId,
      userId: user?.uid || 'local_student',
      bookId: payload.bookId,
      chapterIndex: payload.chapterIndex,
      paragraphIndex: payload.paragraphIndex,
      type: payload.type,
      highlightedText: payload.highlightedText,
      noteContent: payload.noteContent,
      color: payload.color,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const next = [newAnn, ...annotations];
    setAnnotations(next);
    saveLocalAnnotations(next);

    if (user && !isOfflineSimulated) {
      try {
        const docPayload: Record<string, unknown> = {
          userId: user.uid,
          bookId: payload.bookId,
          chapterIndex: payload.chapterIndex,
          type: payload.type,
          color: payload.color,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (typeof payload.paragraphIndex === 'number') {
          docPayload.paragraphIndex = payload.paragraphIndex;
        }
        if (payload.highlightedText) {
          docPayload.highlightedText = payload.highlightedText.slice(0, VALIDATION_LIMITS.HIGHLIGHT_MAX);
        }
        if (payload.noteContent) {
          docPayload.noteContent = payload.noteContent.slice(0, VALIDATION_LIMITS.NOTE_MAX);
        }
        await setDoc(doc(db, 'users', user.uid, 'notes', noteId), docPayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/notes/${noteId}`);
      }
    }
  };

  const handleDeleteAnnotation = async (annotationId: string) => {
    const next = annotations.filter((a) => a.id !== annotationId);
    setAnnotations(next);
    saveLocalAnnotations(next);

    if (user && !isOfflineSimulated) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'notes', annotationId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/notes/${annotationId}`);
      }
    }
  };

  const handleUpdateProgress = async (bookId: string, chapterIndex: number) => {
    if (!user || isOfflineSimulated) return;
    const libRef = doc(db, 'users', user.uid, 'library', bookId);
    try {
      const snap = await getDoc(libRef);
      if (snap.exists()) {
        await updateDoc(libRef, {
          lastChapterIndex: chapterIndex,
        });
      }
    } catch {
      // Non-blocking progress update
    }
  };

  // Admin Handlers
  const handleSeedCatalog = async () => {
    if (!isAdmin) return;
    const batch = writeBatch(db);
    for (const b of books.slice(0, 10)) {
      const bookRef = doc(db, 'books', b.id);
      batch.set(bookRef, {
        id: b.id,
        title: b.title,
        subtitle: b.subtitle || '',
        author: b.author,
        isbn: b.isbn || '978-623-401-000-0',
        major: b.major,
        courseRelevance: b.courseRelevance || '',
        semester: b.semester || 1,
        price: b.price,
        discountPercent: b.discountPercent,
        stock: b.stock,
        soldCount: b.soldCount,
        weightGrams: b.weightGrams || 500,
        pages: b.pages || 320,
        hasAudiobook: Boolean(b.hasAudiobook ?? true),
        format: b.format,
        coverUrl: b.coverUrl || '',
        coverAccent: b.coverAccent || '#1E3A8A',
        synopsis: b.synopsis.slice(0, VALIDATION_LIMITS.SYNOPSIS_MAX),
        ratingAvg: b.ratingAvg || 4.8,
        reviewCount: b.reviewCount || 0,
        isStarterFree: Boolean(b.isStarterFree),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const p of promos) {
      batch.set(doc(db, 'promos', p.code), {
        ...p,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'books');
    }
  };

  const handleUpdateBookStock = async (
    bookId: string,
    stock: number,
    price: number,
    discountPercent: number
  ) => {
    setBooks((prev) =>
      prev.map((b) => (b.id === bookId ? { ...b, stock, price, discountPercent } : b))
    );
    const target = books.find((b) => b.id === bookId);
    if (!target || !isAdmin) return;
    try {
      const ref = doc(db, 'books', bookId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          stock,
          price,
          discountPercent,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id: target.id,
          title: target.title,
          subtitle: target.subtitle || '',
          author: target.author,
          isbn: target.isbn || '978-623-401-000-0',
          major: target.major,
          courseRelevance: target.courseRelevance || '',
          semester: target.semester || 1,
          price,
          discountPercent,
          stock,
          soldCount: target.soldCount,
          weightGrams: target.weightGrams || 500,
          pages: target.pages || 320,
          hasAudiobook: Boolean(target.hasAudiobook ?? true),
          format: target.format,
          coverUrl: target.coverUrl || '',
          coverAccent: target.coverAccent || '#1E3A8A',
          synopsis: target.synopsis,
          ratingAvg: target.ratingAvg || 4.8,
          reviewCount: target.reviewCount || 0,
          isStarterFree: Boolean(target.isStarterFree),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `books/${bookId}`);
    }
  };

  const handleAddBook = async (input: Omit<Book, 'id' | 'soldCount' | 'chapters'>) => {
    const id = `book_custom_${Date.now()}`;
    const newBook: Book = {
      ...input,
      id,
      soldCount: 0,
      chapters: [
        {
          index: 0,
          title: 'Bab 1: Pengantar Materi Akademik',
          durationMinutes: 12,
          paragraphs: [input.synopsis],
        },
      ],
    };
    setBooks((prev) => [newBook, ...prev]);

    if (isAdmin) {
      try {
        await setDoc(doc(db, 'books', id), {
          id,
          title: newBook.title,
          author: newBook.author,
          major: newBook.major,
          price: newBook.price,
          discountPercent: newBook.discountPercent,
          stock: newBook.stock,
          soldCount: 0,
          weightGrams: newBook.weightGrams || 500,
          pages: newBook.pages || 320,
          hasAudiobook: true,
          format: newBook.format,
          coverAccent: '#1E3A8A',
          synopsis: newBook.synopsis,
          ratingAvg: 5.0,
          reviewCount: 0,
          isStarterFree: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `books/${id}`);
      }
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    shippingStatus: ShippingStatus,
    trackingNumber: string
  ) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, shippingStatus, trackingNumber } : o))
    );
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        shippingStatus,
        trackingNumber,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleTogglePromo = async (promo: PromoCode) => {
    const updated = { ...promo, active: !promo.active };
    setPromos((prev) => prev.map((p) => (p.code === promo.code ? updated : p)));
    if (!isAdmin) return;
    try {
      await setDoc(doc(db, 'promos', promo.code), {
        ...updated,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `promos/${promo.code}`);
    }
  };

  const handleAddPromo = async (promo: PromoCode) => {
    setPromos((prev) => [promo, ...prev.filter((p) => p.code !== promo.code)]);
    if (!isAdmin) return;
    try {
      await setDoc(doc(db, 'promos', promo.code), {
        ...promo,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `promos/${promo.code}`);
    }
  };

  // Live Chat Handlers
  const handleSendStudentMessage = async (text: string) => {
    if (!user) return;
    const chatId = user.uid;
    const chatRef = doc(db, 'supportChats', chatId);
    try {
      const snap = await getDoc(chatRef);
      if (!snap.exists()) {
        await setDoc(chatRef, {
          userId: user.uid,
          userName: user.displayName || 'Mahasiswa E-Litera',
          userEmail: user.email || 'student@elitera.id',
          lastMessage: text.slice(0, 400),
          status: 'open',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(chatRef, {
          lastMessage: text.slice(0, 400),
          status: 'open',
          updatedAt: serverTimestamp(),
        });
      }

      await addDoc(collection(db, 'supportChats', chatId, 'messages'), {
        senderId: user.uid,
        senderRole: 'student',
        senderName: user.displayName || 'Mahasiswa',
        text: text.slice(0, VALIDATION_LIMITS.CHAT_MSG_MAX),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `supportChats/${chatId}`);
    }
  };

  const handleSendAgentReply = async (chatId: string, text: string) => {
    if (!user || !isAdmin) return;
    try {
      await updateDoc(doc(db, 'supportChats', chatId), {
        lastMessage: text.slice(0, 400),
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'supportChats', chatId, 'messages'), {
        senderId: user.uid,
        senderRole: 'agent',
        senderName: 'Admin CS E-Litera',
        text: text.slice(0, VALIDATION_LIMITS.CHAT_MSG_MAX),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `supportChats/${chatId}/messages`);
    }
  };

  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF8] text-zinc-900 dark:bg-[#0F1117] dark:text-zinc-100 transition-colors">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#FAFAF8]/95 dark:bg-[#0F1117]/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setActiveView('store');
              setActiveReaderBookId(null);
            }}
            className="font-display text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 whitespace-nowrap shrink-0"
          >
            E-Litera
          </button>

          {/* Zone 2: 4 Single-line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600 dark:text-zinc-300">
            <button
              type="button"
              onClick={() => {
                setActiveView('store');
                setActiveReaderBookId(null);
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-zinc-900 dark:hover:text-white ${
                activeView === 'store'
                  ? 'text-blue-900 dark:text-blue-400 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              Katalog
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('store');
                setActiveReaderBookId(null);
                setTimeout(() => {
                  document.getElementById('rekomendasi-jurusan')?.scrollIntoView({ behavior: 'smooth' });
                }, 50);
              }}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-zinc-900 dark:hover:text-white"
            >
              Rekomendasi
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('library');
                setActiveReaderBookId(null);
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-zinc-900 dark:hover:text-white ${
                activeView === 'library'
                  ? 'text-blue-900 dark:text-blue-400 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              Pustaka Saya
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('admin');
                setActiveReaderBookId(null);
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-zinc-900 dark:hover:text-white ${
                activeView === 'admin'
                  ? 'text-blue-900 dark:text-blue-400 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              Panel Admin
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Keranjang</span>
              <span className="font-mono-num">({totalCartItems})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Nav Strip (below header on small screens) */}
      <div className="md:hidden border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#171923] px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto text-xs font-medium">
        <button
          type="button"
          onClick={() => {
            setActiveView('store');
            setActiveReaderBookId(null);
          }}
          className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 ${
            activeView === 'store'
              ? 'bg-blue-900 text-white'
              : 'text-zinc-600 dark:text-zinc-300'
          }`}
        >
          Katalog
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveView('library');
            setActiveReaderBookId(null);
          }}
          className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 ${
            activeView === 'library'
              ? 'bg-blue-900 text-white'
              : 'text-zinc-600 dark:text-zinc-300'
          }`}
        >
          Pustaka Saya
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveView('admin');
            setActiveReaderBookId(null);
          }}
          className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 ${
            activeView === 'admin'
              ? 'bg-blue-900 text-white'
              : 'text-zinc-600 dark:text-zinc-300'
          }`}
        >
          Panel Admin
        </button>
      </div>

      {/* Workspace Utility Strip (Search, Major Selector, Dark Mode, Offline & Account) */}
      <div className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/75 dark:bg-[#141720]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Fast & Accurate Search */}
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setShowSearchDropdown(true)}
              onBlur={() => setTimeout(() => setShowSearchDropdown(false), 180)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowSearchDropdown(true);
                if (activeView !== 'store') setActiveView('store');
              }}
              placeholder="Cari buku, penulis, ISBN, atau mata kuliah... (tekan /)"
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Bersihkan pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Instant Search Suggestions Dropdown */}
            {showSearchDropdown && searchQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-xl z-40 overflow-hidden max-h-80 overflow-y-auto">
                {searchResults.length === 0 ? (
                  <p className="p-4 text-xs text-zinc-500">
                    Tidak ditemukan buku untuk &ldquo;{searchQuery}&rdquo;.
                  </p>
                ) : (
                  searchResults.slice(0, 5).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onMouseDown={() => {
                        setDetailBookId(b.id);
                        setShowSearchDropdown(false);
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/70 flex items-center justify-between gap-3 border-b last:border-b-0 border-zinc-100 dark:border-zinc-800"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {b.title}
                        </p>
                        <p className="text-[11px] text-zinc-500 truncate">
                          {b.author} · {b.major}
                        </p>
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-blue-900 dark:text-blue-400 shrink-0">
                        {formatRupiah(getBookFormatPrice(b, 'ebook'))}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Right Controls: Major Picker, Dark Mode, Offline Indicator, Account */}
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
              <GraduationCap className="w-4 h-4 text-blue-900 dark:text-blue-400 shrink-0" />
              <select
                aria-label="Pilih jurusan mahasiswa"
                value={selectedMajor}
                onChange={(e) => handleSelectMajor(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-900 dark:text-zinc-100"
              >
                {BOOK_MAJORS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Ubah mode tema terang atau gelap"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Terang' : 'Gelap'}</span>
            </button>

            {isOfflineSimulated && (
              <button
                type="button"
                onClick={() => setActiveView('library')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 text-xs font-medium"
              >
                <WifiOff className="w-3.5 h-3.5" />
                Offline
              </button>
            )}

            {user ? (
              <div className="flex items-center gap-2 pl-2 border-l border-zinc-200 dark:border-zinc-800">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200 max-w-[140px] truncate">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={signOutUser}
                  aria-label="Keluar akun"
                  className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                Masuk Google
              </button>
            )}
          </div>
        </div>
      </div>

      {/* MAIN CONTENT */}
      <main className="flex-1">
        {activeView === 'store' && (
          <>
            {/* Editorial Storefront Hero (2-column balanced split) */}
            {!searchQuery.trim() && (
              <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-12">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                  <div className="lg:col-span-6 flex flex-col justify-center py-4 lg:py-8">
                    <p className="text-xs font-medium text-blue-900 dark:text-blue-400 mb-3">
                      Pustaka Akademik Mahasiswa · Kode Promo: MAHASISWA20
                    </p>
                    <h1 className="font-display text-3xl sm:text-4xl lg:text-[3rem] font-semibold text-zinc-900 dark:text-zinc-50 leading-[1.12] tracking-tight text-balance">
                      Referensi kuliah terkurasi dalam satu meja studi digital.
                    </h1>
                    <p className="mt-4 text-base text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-xl">
                      Belanja buku cetak via ekspedisi atau akses instan e-book dan audiobook mahasiswa. Dilengkapi pembaca offline, stabilo sorot teks, bookmark bab, dan catatan kuliah digital.
                    </p>

                    <div className="mt-7 flex flex-wrap items-center gap-4">
                      <button
                        type="button"
                        onClick={() =>
                          document.getElementById('katalog-utama')?.scrollIntoView({ behavior: 'smooth' })
                        }
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-sm font-medium hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
                      >
                        Jelajahi Katalog
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveView('library');
                          setActiveReaderBookId('book_algo_01');
                        }}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                      >
                        <BookOpen className="w-4 h-4" />
                        Coba Pembaca & Audio Gratis
                      </button>
                    </div>

                    <div className="mt-8 pt-6 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-3 gap-4 text-xs">
                      <div>
                        <p className="font-mono-num text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                          7 Jurusan
                        </p>
                        <p className="text-zinc-500 dark:text-zinc-400">Sesuai silabus kampus</p>
                      </div>
                      <div>
                        <p className="font-mono-num text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                          100% Offline
                        </p>
                        <p className="text-zinc-500 dark:text-zinc-400">Baca & audio tanpa kuota</p>
                      </div>
                      <div>
                        <p className="font-mono-num text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                          Instan QRIS
                        </p>
                        <p className="text-zinc-500 dark:text-zinc-400">Ekspedisi JNE, J&T, SiCepat</p>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <div className="w-full h-72 sm:h-96 lg:h-full min-h-[360px] rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900">
                      <img
                        src={HERO_IMAGE_PATH}
                        alt="Meja studi modern mahasiswa dengan tablet e-book dan buku akademik"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Section 1: Rekomendasi Berdasarkan Jurusan */}
            {!searchQuery.trim() && (
              <section
                id="rekomendasi-jurusan"
                className="border-t border-zinc-200 dark:border-zinc-800 bg-[#F3F2EE]/70 dark:bg-[#13161F] py-12"
              >
                <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-blue-900 dark:text-blue-400">
                        Kurasi Kurikulum Program Studi
                      </p>
                      <h2 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-900 dark:text-zinc-50 mt-1">
                        Rekomendasi untuk Jurusan {selectedMajor}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogMajorFilter(selectedMajor);
                        document.getElementById('katalog-utama')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="text-xs font-medium text-blue-900 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                    >
                      Lihat semua buku {selectedMajor} →
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {majorRecommendations.map((book) => {
                      const price = getBookFormatPrice(book, 'ebook');
                      return (
                        <div
                          key={book.id}
                          className="group bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 flex gap-4 hover:-translate-y-0.5 transition-transform duration-200"
                        >
                          <button
                            type="button"
                            onClick={() => setDetailBookId(book.id)}
                            className="w-28 h-36 rounded-lg overflow-hidden shrink-0 border border-zinc-200 dark:border-zinc-800 text-left"
                          >
                            <BookCover book={book} className="w-full h-full" />
                          </button>
                          <div className="flex flex-col justify-between min-w-0 flex-1">
                            <div>
                              <p className="text-[11px] font-medium text-blue-900 dark:text-blue-400 truncate">
                                {book.courseRelevance || `Semester ${book.semester || 1}`}
                              </p>
                              <button
                                type="button"
                                onClick={() => setDetailBookId(book.id)}
                                className="text-left mt-1"
                              >
                                <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2 group-hover:text-blue-900 dark:group-hover:text-blue-400 transition-colors">
                                  {book.title}
                                </h3>
                              </button>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                                {book.author}
                              </p>
                            </div>

                            <div className="pt-3 flex items-center justify-between gap-2">
                              <div>
                                <p className="font-mono-num text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                  {formatRupiah(price)}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleAddToCart(book, 'ebook')}
                                className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:opacity-90 whitespace-nowrap shrink-0"
                              >
                                + Keranjang
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

            {/* Section 2: Main Catalog Grid */}
            <section id="katalog-utama" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-900 dark:text-zinc-50">
                    {searchQuery.trim()
                      ? `Hasil Pencarian: "${searchQuery}" (${filteredCatalogBooks.length})`
                      : 'Katalog Buku & E-Book Kampus'}
                  </h2>
                </div>

                {/* Format & Sort Controls */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                    {(
                      [
                        { id: 'all', label: 'Semua' },
                        { id: 'ebook', label: 'E-Book' },
                        { id: 'cetak', label: 'Cetak' },
                        { id: 'bundel', label: 'Bundel' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFormatFilter(f.id)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          formatFilter === f.id
                            ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <select
                    aria-label="Urutkan buku"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200"
                  >
                    <option value="relevance">Paling Relevan</option>
                    <option value="rating">Rating Tertinggi</option>
                    <option value="price_asc">Harga Terendah</option>
                  </select>
                </div>
              </div>

              {/* Major Filter Bar */}
              <div className="flex items-center gap-2 overflow-x-auto pb-2">
                {['Semua', ...BOOK_MAJORS].map((maj) => (
                  <button
                    key={maj}
                    type="button"
                    onClick={() => setCatalogMajorFilter(maj)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      catalogMajorFilter === maj
                        ? 'bg-blue-900 text-white border-blue-900 dark:bg-blue-600 dark:border-blue-600'
                        : 'bg-white dark:bg-[#171923] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                    }`}
                  >
                    {maj}
                  </button>
                ))}
              </div>

              {/* Product Grid (3 cols desktop / 2 cols tablet) */}
              {filteredCatalogBooks.length === 0 ? (
                <div className="p-12 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#171923] text-center space-y-3">
                  <p className="text-base font-medium text-zinc-900 dark:text-zinc-100">
                    Tidak ada buku yang cocok dengan filter saat ini.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCatalogMajorFilter('Semua');
                      setFormatFilter('all');
                    }}
                    className="px-4 py-2 rounded-lg bg-blue-900 text-white text-xs font-medium"
                  >
                    Reset Filter Katalog
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
                  {filteredCatalogBooks.map((book) => {
                    const price = getBookFormatPrice(book, 'ebook');
                    const original = getOriginalFormatPrice(book, 'ebook');
                    const isOwned =
                      Boolean(book.isStarterFree) ||
                      libraryEntries.some((l) => l.bookId === book.id);

                    return (
                      <article
                        key={book.id}
                        className="group bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden flex flex-col hover:-translate-y-0.5 transition-transform duration-200"
                      >
                        <button
                          type="button"
                          onClick={() => setDetailBookId(book.id)}
                          className="w-full aspect-[4/4.6] bg-[#F3F2EE] dark:bg-zinc-900 overflow-hidden text-left"
                        >
                          <BookCover book={book} className="w-full h-full" />
                        </button>

                        <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                          <div>
                            {/* Clean unboxed metadata */}
                            <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                              <span className="truncate">{book.major}</span>
                              <span className="inline-flex items-center gap-1 font-mono-num text-amber-600 dark:text-amber-400 shrink-0">
                                <Star className="w-3 h-3 fill-current" />
                                {(book.ratingAvg || 4.8).toFixed(1)}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setDetailBookId(book.id)}
                              className="text-left mt-1.5 block w-full"
                            >
                              <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100 leading-snug line-clamp-2 group-hover:text-blue-900 dark:group-hover:text-blue-400 transition-colors">
                                {book.title}
                              </h3>
                            </button>

                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 truncate">
                              {book.author}
                            </p>

                            <div className="mt-2 flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                              <span className="inline-flex items-center gap-1">
                                <Headphones className="w-3 h-3" /> Audio
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num">Stok cetak {book.stock}</span>
                              {book.isStarterFree && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                    Sampel Gratis
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                            <div>
                              <div className="flex items-baseline gap-2">
                                <span className="font-mono-num text-base font-semibold text-zinc-900 dark:text-zinc-100">
                                  {formatRupiah(price)}
                                </span>
                                {book.discountPercent > 0 && (
                                  <span className="font-mono-num text-xs line-through text-zinc-400">
                                    {formatRupiah(original)}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {isOwned && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveView('library');
                                    setActiveReaderBookId(book.id);
                                  }}
                                  className="px-3 py-2 rounded-lg border border-blue-900 dark:border-blue-500 text-blue-900 dark:text-blue-400 text-xs font-medium hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap"
                                >
                                  Baca
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleAddToCart(book, book.format)}
                                className="px-3.5 py-2 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap"
                              >
                                + Keranjang
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {activeView === 'library' && (
          <LibraryAndReader
            books={books}
            libraryEntries={libraryEntries}
            offlineBookMap={offlineBookMap}
            annotations={annotations}
            orders={orders}
            isOfflineSimulated={isOfflineSimulated}
            activeReaderBookId={activeReaderBookId}
            onToggleOfflineSimulated={() => setIsOfflineSimulated((v) => !v)}
            onToggleSaveOffline={handleToggleSaveOffline}
            onSelectReaderBook={setActiveReaderBookId}
            onCreateAnnotation={handleCreateAnnotation}
            onDeleteAnnotation={handleDeleteAnnotation}
            onUpdateProgress={handleUpdateProgress}
            onGoToCatalog={() => {
              setActiveView('store');
              setActiveReaderBookId(null);
            }}
          />
        )}

        {activeView === 'admin' && (
          <AdminPanel
            books={books}
            orders={orders}
            promos={promos}
            isAdmin={isAdmin}
            isSignedIn={Boolean(user)}
            onSignIn={handleSignIn}
            onSeedCatalog={handleSeedCatalog}
            onUpdateBookStock={handleUpdateBookStock}
            onAddBook={handleAddBook}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onTogglePromo={handleTogglePromo}
            onAddPromo={handleAddPromo}
            onSendAgentReply={handleSendAgentReply}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141720] py-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div>
            <span className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
              E-Litera
            </span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Pustaka & Toko Buku Akademik Mahasiswa Indonesia</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveView('store')}
              className="hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              Katalog Jurusan
            </button>
            <button
              type="button"
              onClick={() => setActiveView('library')}
              className="hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              Pembaca Offline & Audio
            </button>
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              Lacak Pesanan
            </button>
          </div>
        </div>
      </footer>

      {/* Product Detail & Reviews Modal */}
      {detailBook && (
        <BookDetailModal
          book={detailBook}
          reviews={reviews}
          isOwned={
            Boolean(detailBook.isStarterFree) ||
            libraryEntries.some((e) => e.bookId === detailBook.id)
          }
          isSignedIn={Boolean(user)}
          userMajor={selectedMajor}
          onClose={() => setDetailBookId(null)}
          onAddToCart={handleAddToCart}
          onOpenReader={(b) => {
            setActiveView('library');
            setActiveReaderBookId(b.id);
          }}
          onSubmitReview={handleSubmitReview}
          onSignIn={handleSignIn}
        />
      )}

      {/* Shopping Cart & Automatic Checkout Drawer */}
      <CartCheckoutDrawer
        isOpen={isCartOpen}
        items={cart}
        promos={promos}
        isSignedIn={Boolean(user)}
        defaultName={user?.displayName || ''}
        defaultEmail={user?.email || ''}
        recentOrders={orders}
        onClose={() => setIsCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onSignIn={handleSignIn}
        onCompleteOrder={handleCompleteOrder}
        onOpenLibrary={() => {
          setActiveView('library');
          setActiveReaderBookId(null);
        }}
      />

      {/* Live Chat Customer Service Widget */}
      <LiveChatWidget
        isSignedIn={Boolean(user)}
        userId={user?.uid || null}
        userName={user?.displayName || 'Mahasiswa'}
        onSignIn={handleSignIn}
        onSendMessage={handleSendStudentMessage}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ECommerceStoreApp />
    </ErrorBoundary>
  );
}
