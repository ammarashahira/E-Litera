import type { Book, LibraryEntry, OrderRecord, StudyAnnotation } from '../types';

const OFFLINE_BOOKS_KEY = 'elitera_offline_books_v1';
const OFFLINE_ANNOTATIONS_KEY = 'elitera_offline_annotations_v1';
const OFFLINE_LIBRARY_KEY = 'elitera_offline_library_v1';
const LOCAL_ORDERS_KEY = 'elitera_local_orders_v1';
const THEME_KEY = 'elitera_theme_mode';
const SELECTED_MAJOR_KEY = 'elitera_selected_major';

export function loadOfflineBooks(): Record<string, Book> {
  try {
    const raw = localStorage.getItem(OFFLINE_BOOKS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Book>) : {};
  } catch {
    return {};
  }
}

export function saveBookOffline(book: Book): Record<string, Book> {
  const current = loadOfflineBooks();
  const updated = { ...current, [book.id]: book };
  try {
    localStorage.setItem(OFFLINE_BOOKS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore quota overflow silently
  }
  return updated;
}

export function removeBookOffline(bookId: string): Record<string, Book> {
  const current = loadOfflineBooks();
  const updated = { ...current };
  delete updated[bookId];
  try {
    localStorage.setItem(OFFLINE_BOOKS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}

export function loadLocalAnnotations(): StudyAnnotation[] {
  try {
    const raw = localStorage.getItem(OFFLINE_ANNOTATIONS_KEY);
    return raw ? (JSON.parse(raw) as StudyAnnotation[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalAnnotations(list: StudyAnnotation[]): void {
  try {
    localStorage.setItem(OFFLINE_ANNOTATIONS_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
}

export function loadLocalLibrary(): LibraryEntry[] {
  try {
    const raw = localStorage.getItem(OFFLINE_LIBRARY_KEY);
    return raw ? (JSON.parse(raw) as LibraryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalLibrary(entries: LibraryEntry[]): void {
  try {
    localStorage.setItem(OFFLINE_LIBRARY_KEY, JSON.stringify(entries));
  } catch {
    // Ignore
  }
}

export function loadLocalOrders(): OrderRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
    return raw ? (JSON.parse(raw) as OrderRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalOrder(order: OrderRecord): OrderRecord[] {
  const current = loadLocalOrders();
  const next = [order, ...current.filter((o) => o.id !== order.id)];
  try {
    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function getSavedTheme(): 'light' | 'dark' {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function getSavedMajor(): string {
  try {
    return localStorage.getItem(SELECTED_MAJOR_KEY) || 'Teknik Informatika';
  } catch {
    return 'Teknik Informatika';
  }
}

export function saveMajor(major: string): void {
  try {
    localStorage.setItem(SELECTED_MAJOR_KEY, major);
  } catch {
    // Ignore
  }
}
