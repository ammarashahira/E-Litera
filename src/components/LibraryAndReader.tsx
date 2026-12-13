import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  CloudOff,
  Download,
  FileText,
  Headphones,
  Highlighter,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  Book,
  HighlightColor,
  LibraryEntry,
  OrderRecord,
  StudyAnnotation,
} from '../types';
import { VALIDATION_LIMITS } from '../types';
import { formatRupiah, formatShortDate } from '../utils/format';
import { BookCover } from './BookCover';

interface LibraryAndReaderProps {
  books: Book[];
  libraryEntries: LibraryEntry[];
  offlineBookMap: Record<string, Book>;
  annotations: StudyAnnotation[];
  orders: OrderRecord[];
  isOfflineSimulated: boolean;
  activeReaderBookId: string | null;
  onToggleOfflineSimulated: () => void;
  onToggleSaveOffline: (book: Book) => void;
  onSelectReaderBook: (bookId: string | null) => void;
  onCreateAnnotation: (payload: {
    bookId: string;
    chapterIndex: number;
    paragraphIndex?: number;
    type: StudyAnnotation['type'];
    highlightedText?: string;
    noteContent?: string;
    color: HighlightColor;
  }) => Promise<void>;
  onDeleteAnnotation: (annotationId: string) => Promise<void>;
  onUpdateProgress: (bookId: string, chapterIndex: number) => void;
  onGoToCatalog: () => void;
}

type ReaderTheme = 'paper' | 'sepia' | 'night';

const HIGHLIGHT_STYLES: Record<HighlightColor, string> = {
  yellow: 'bg-yellow-200/85 text-zinc-900 dark:bg-yellow-500/35 dark:text-yellow-100 rounded-xs px-0.5',
  mint: 'bg-emerald-200/80 text-zinc-900 dark:bg-emerald-500/35 dark:text-emerald-100 rounded-xs px-0.5',
  blue: 'bg-sky-200/85 text-zinc-900 dark:bg-sky-500/35 dark:text-sky-100 rounded-xs px-0.5',
  pink: 'bg-rose-200/80 text-zinc-900 dark:bg-rose-500/35 dark:text-rose-100 rounded-xs px-0.5',
  none: '',
};

const HIGHLIGHT_DOTS: { color: HighlightColor; label: string; swatch: string }[] = [
  { color: 'yellow', label: 'Kuning', swatch: 'bg-yellow-300 border-yellow-500' },
  { color: 'mint', label: 'Mint', swatch: 'bg-emerald-300 border-emerald-500' },
  { color: 'blue', label: 'Biru', swatch: 'bg-sky-300 border-sky-500' },
  { color: 'pink', label: 'Pink', swatch: 'bg-rose-300 border-rose-500' },
];

export function LibraryAndReader({
  books,
  libraryEntries,
  offlineBookMap,
  annotations,
  orders,
  isOfflineSimulated,
  activeReaderBookId,
  onToggleOfflineSimulated,
  onToggleSaveOffline,
  onSelectReaderBook,
  onCreateAnnotation,
  onDeleteAnnotation,
  onUpdateProgress,
  onGoToCatalog,
}: LibraryAndReaderProps) {
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>('paper');
  const [fontSize, setFontSize] = useState<number>(18);
  const [chapterIndex, setChapterIndex] = useState<number>(0);
  const [sidebarTab, setSidebarTab] = useState<'notes' | 'highlights' | 'bookmarks'>('notes');
  const [noteInput, setNoteInput] = useState('');
  const [selectedSnippet, setSelectedSnippet] = useState<{
    text: string;
    paragraphIndex: number;
  } | null>(null);
  const [activeHighlightColor, setActiveHighlightColor] = useState<HighlightColor>('yellow');

  // Audiobook Web Speech state
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioParagraphIdx, setAudioParagraphIdx] = useState<number>(0);
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const speechActiveRef = useRef(false);

  // Owned + starter free books
  const ownedBookIds = useMemo(() => {
    const ids = new Set(libraryEntries.map((e) => e.bookId));
    books.forEach((b) => {
      if (b.isStarterFree) ids.add(b.id);
    });
    Object.keys(offlineBookMap).forEach((id) => ids.add(id));
    return ids;
  }, [libraryEntries, books, offlineBookMap]);

  const myBooks = useMemo(() => {
    const map = new Map<string, Book>();
    books.forEach((b) => {
      if (ownedBookIds.has(b.id)) map.set(b.id, b);
    });
    Object.values(offlineBookMap).forEach((b) => {
      if (!map.has(b.id)) map.set(b.id, b);
    });
    return Array.from(map.values());
  }, [books, offlineBookMap, ownedBookIds]);

  const activeBook = useMemo(() => {
    if (!activeReaderBookId) return null;
    if (isOfflineSimulated) {
      return offlineBookMap[activeReaderBookId] || null;
    }
    return (
      myBooks.find((b) => b.id === activeReaderBookId) ||
      books.find((b) => b.id === activeReaderBookId) ||
      null
    );
  }, [activeReaderBookId, isOfflineSimulated, offlineBookMap, myBooks, books]);

  const currentChapter = activeBook
    ? activeBook.chapters[chapterIndex] || activeBook.chapters[0]
    : null;

  // Stop speech synthesis on unmount or book switch
  useEffect(() => {
    return () => {
      speechActiveRef.current = false;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [activeReaderBookId]);

  // Sync initial chapter from library progress
  useEffect(() => {
    if (!activeBook) return;
    const entry = libraryEntries.find((e) => e.bookId === activeBook.id);
    setChapterIndex(entry ? Math.min(entry.lastChapterIndex, activeBook.chapters.length - 1) : 0);
    setAudioParagraphIdx(0);
    stopAudiobook();
  }, [activeBook?.id]);

  const stopAudiobook = () => {
    speechActiveRef.current = false;
    setIsPlayingAudio(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const speakParagraph = (paraIdx: number, rateOverride?: number) => {
    if (!currentChapter) return;
    if (paraIdx < 0 || paraIdx >= currentChapter.paragraphs.length) {
      stopAudiobook();
      return;
    }

    setAudioParagraphIdx(paraIdx);
    setIsPlayingAudio(true);
    speechActiveRef.current = true;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const text = currentChapter.paragraphs[paraIdx];
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'id-ID';
      utterance.rate = rateOverride ?? speechRate;

      const voices = window.speechSynthesis.getVoices();
      const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith('id'));
      if (idVoice) utterance.voice = idVoice;

      utterance.onend = () => {
        if (!speechActiveRef.current) return;
        const nextIdx = paraIdx + 1;
        if (nextIdx < currentChapter.paragraphs.length) {
          speakParagraph(nextIdx, rateOverride ?? speechRate);
        } else {
          stopAudiobook();
        }
      };

      utterance.onerror = () => {
        stopAudiobook();
      };

      window.speechSynthesis.speak(utterance);
    }
  };

  const togglePlayAudio = () => {
    if (isPlayingAudio) {
      stopAudiobook();
    } else {
      speakParagraph(audioParagraphIdx);
    }
  };

  const handleTextSelection = (pIndex: number) => {
    const selection = window.getSelection();
    const text = selection?.toString().trim() || '';
    if (text.length >= 4 && text.length <= VALIDATION_LIMITS.HIGHLIGHT_MAX) {
      setSelectedSnippet({ text, paragraphIndex: pIndex });
    }
  };

  const applyHighlightSnippet = async (color: HighlightColor) => {
    if (!activeBook || !selectedSnippet) return;
    await onCreateAnnotation({
      bookId: activeBook.id,
      chapterIndex,
      paragraphIndex: selectedSnippet.paragraphIndex,
      type: 'highlight',
      highlightedText: selectedSnippet.text,
      color,
    });
    setSelectedSnippet(null);
    window.getSelection()?.removeAllRanges();
  };

  const handleQuickHighlightParagraph = async (pIndex: number, text: string) => {
    if (!activeBook) return;
    const snippet = text.slice(0, 180) + (text.length > 180 ? '...' : '');
    await onCreateAnnotation({
      bookId: activeBook.id,
      chapterIndex,
      paragraphIndex: pIndex,
      type: 'highlight',
      highlightedText: snippet,
      color: activeHighlightColor,
    });
  };

  const handleToggleChapterBookmark = async () => {
    if (!activeBook || !currentChapter) return;
    const existing = annotations.find(
      (a) =>
        a.bookId === activeBook.id &&
        a.type === 'bookmark' &&
        a.chapterIndex === chapterIndex
    );
    if (existing) {
      await onDeleteAnnotation(existing.id);
    } else {
      await onCreateAnnotation({
        bookId: activeBook.id,
        chapterIndex,
        type: 'bookmark',
        noteContent: currentChapter.title,
        color: 'none',
      });
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBook || !noteInput.trim()) return;
    await onCreateAnnotation({
      bookId: activeBook.id,
      chapterIndex,
      type: 'note',
      highlightedText: selectedSnippet?.text,
      noteContent: noteInput.trim().slice(0, VALIDATION_LIMITS.NOTE_MAX),
      color: 'none',
    });
    setNoteInput('');
    setSelectedSnippet(null);
  };

  const handleExportNotes = () => {
    if (!activeBook) return;
    const bookAnn = annotations.filter((a) => a.bookId === activeBook.id);
    const lines = [
      `CATATAN STUDI E-LITERA — ${activeBook.title}`,
      `Penulis: ${activeBook.author}`,
      `Diekspor pada: ${new Date().toLocaleString('id-ID')}`,
      '--------------------------------------------------',
      ...bookAnn.map((a) => {
        const ch = activeBook.chapters[a.chapterIndex]?.title || `Bab ${a.chapterIndex + 1}`;
        if (a.type === 'highlight') {
          return `[SOROTAN ${a.color.toUpperCase()}] (${ch})\n"${a.highlightedText}"\n`;
        }
        if (a.type === 'bookmark') {
          return `[BOOKMARK] ${ch}\n`;
        }
        return `[CATATAN] (${ch})\n${a.noteContent}\n`;
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `catatan-${activeBook.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderHighlightedParagraph = (text: string, pIndex: number) => {
    if (!activeBook) return text;
    const paraHighlights = annotations.filter(
      (a) =>
        a.bookId === activeBook.id &&
        a.chapterIndex === chapterIndex &&
        a.type === 'highlight' &&
        a.highlightedText &&
        (a.paragraphIndex === undefined || a.paragraphIndex === pIndex)
    );

    if (paraHighlights.length === 0) return text;

    // Highlight matching substring(s) cleanly without raw HTML injection
    let segments: { str: string; color: HighlightColor | null }[] = [{ str: text, color: null }];
    for (const h of paraHighlights) {
      const target = h.highlightedText!.replace(/\.\.\.$/, '');
      if (!target || target.length < 4) continue;
      const nextSegments: typeof segments = [];
      for (const seg of segments) {
        if (seg.color !== null) {
          nextSegments.push(seg);
          continue;
        }
        const idx = seg.str.indexOf(target);
        if (idx === -1) {
          nextSegments.push(seg);
        } else {
          if (idx > 0) nextSegments.push({ str: seg.str.slice(0, idx), color: null });
          nextSegments.push({ str: seg.str.slice(idx, idx + target.length), color: h.color });
          if (idx + target.length < seg.str.length) {
            nextSegments.push({ str: seg.str.slice(idx + target.length), color: null });
          }
        }
      }
      segments = nextSegments;
    }

    return segments.map((seg, i) =>
      seg.color ? (
        <mark key={i} className={HIGHLIGHT_STYLES[seg.color]}>
          {seg.str}
        </mark>
      ) : (
        <span key={i}>{seg.str}</span>
      )
    );
  };

  // --- READER MODE VIEW ---
  if (activeBook && currentChapter) {
    const bookAnnotations = annotations.filter((a) => a.bookId === activeBook.id);
    const isChapterBookmarked = bookAnnotations.some(
      (a) => a.type === 'bookmark' && a.chapterIndex === chapterIndex
    );
    const isSavedOffline = Boolean(offlineBookMap[activeBook.id]);

    const canvasClasses =
      readerTheme === 'paper'
        ? 'bg-[#FAFAF8] text-zinc-900 border-zinc-200'
        : readerTheme === 'sepia'
        ? 'bg-[#F4ECD8] text-[#3B2F21] border-[#E3D5B8]'
        : 'bg-[#12151E] text-zinc-100 border-zinc-800';

    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Studio Reader Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                stopAudiobook();
                onSelectReaderBook(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali ke Pustaka
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {activeBook.title}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {activeBook.author} · {isSavedOffline ? 'Tersedia Offline' : 'Mode Online'}
              </p>
            </div>
          </div>

          {/* Reader Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
              {(
                [
                  { id: 'paper', label: 'Terang' },
                  { id: 'sepia', label: 'Sepia' },
                  { id: 'night', label: 'Gelap' },
                ] as { id: ReaderTheme; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReaderTheme(t.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    readerTheme === t.id
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1 bg-white dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.max(15, s - 1))}
                className="px-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-300"
                aria-label="Perkecil huruf"
              >
                A-
              </button>
              <span className="font-mono-num text-xs text-zinc-500 px-1">{fontSize}</span>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.min(24, s + 1))}
                className="px-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-300"
                aria-label="Perbesar huruf"
              >
                A+
              </button>
            </div>

            <button
              type="button"
              onClick={handleToggleChapterBookmark}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                isChapterBookmarked
                  ? 'border-blue-900 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                  : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isChapterBookmarked ? 'fill-current' : ''}`} />
              {isChapterBookmarked ? 'Tersimpan di Bookmark' : 'Bookmark Bab'}
            </button>

            <button
              type="button"
              onClick={() => onToggleSaveOffline(activeBook)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                isSavedOffline
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-800 dark:border-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              <Download className="w-4 h-4" />
              {isSavedOffline ? 'Tersimpan Offline' : 'Simpan Offline'}
            </button>
          </div>
        </div>

        {/* Highlighting Color Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-zinc-100/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-3 text-xs text-zinc-600 dark:text-zinc-300">
            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-900 dark:text-zinc-100">
              <Highlighter className="w-4 h-4 text-blue-900 dark:text-blue-400" />
              Mode Sorot Teks:
            </span>
            <span>Blok kalimat dengan kursor atau klik tombol Sorot di sisi paragraf</span>
          </div>
          <div className="flex items-center gap-2">
            {HIGHLIGHT_DOTS.map((d) => (
              <button
                key={d.color}
                type="button"
                onClick={() => setActiveHighlightColor(d.color)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border transition-colors ${
                  activeHighlightColor === d.color
                    ? 'border-zinc-900 dark:border-white bg-white dark:bg-zinc-800 font-medium'
                    : 'border-transparent hover:bg-white/60 dark:hover:bg-zinc-800/60'
                }`}
              >
                <span className={`w-3 h-3 rounded-full border ${d.swatch}`} />
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* Selected text floating action bar */}
        {selectedSnippet && (
          <div className="p-3 rounded-lg bg-blue-950 text-white flex flex-wrap items-center justify-between gap-3 shadow-lg">
            <p className="text-xs truncate max-w-md">
              Teks dipilih: &ldquo;{selectedSnippet.text}&rdquo;
            </p>
            <div className="flex items-center gap-2">
              {HIGHLIGHT_DOTS.map((d) => (
                <button
                  key={d.color}
                  type="button"
                  onClick={() => applyHighlightSnippet(d.color)}
                  className="px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 text-xs font-medium"
                >
                  Sorot {d.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setNoteInput((prev) =>
                    prev ? `${prev}\n"${selectedSnippet.text}"` : `Kutipan: "${selectedSnippet.text}" — `
                  );
                  setSidebarTab('notes');
                }}
                className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-medium"
              >
                Jadikan Catatan
              </button>
              <button
                type="button"
                onClick={() => setSelectedSnippet(null)}
                className="px-2 py-1 text-xs text-white/70 hover:text-white"
              >
                Batal
              </button>
            </div>
          </div>
        )}

        {/* Main 12-col Reader Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Chapter List + Reading Canvas */}
          <div className="lg:col-span-8 space-y-4">
            {/* Chapter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {activeBook.chapters.map((ch) => (
                <button
                  key={ch.index}
                  type="button"
                  onClick={() => {
                    stopAudiobook();
                    setChapterIndex(ch.index);
                    setAudioParagraphIdx(0);
                    onUpdateProgress(activeBook.id, ch.index);
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    chapterIndex === ch.index
                      ? 'bg-blue-900 text-white border-blue-900 dark:bg-blue-600 dark:border-blue-600'
                      : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                  }`}
                >
                  {ch.title}
                </button>
              ))}
            </div>

            {/* Reading Paper */}
            <article className={`p-6 sm:p-10 rounded-xl border transition-colors ${canvasClasses}`}>
              <div className="flex items-center justify-between text-xs opacity-65 mb-4">
                <span>{activeBook.major}</span>
                <span className="font-mono-num">
                  Estimasi dengar {currentChapter.durationMinutes} menit
                </span>
              </div>
              <h3 className="font-display text-2xl sm:text-3xl font-semibold leading-snug mb-8">
                {currentChapter.title}
              </h3>

              <div className="space-y-6 font-reader" style={{ fontSize: `${fontSize}px`, lineHeight: 1.78 }}>
                {currentChapter.paragraphs.map((para, pIdx) => {
                  const isAudioActive = isPlayingAudio && audioParagraphIdx === pIdx;
                  return (
                    <div
                      key={pIdx}
                      onMouseUp={() => handleTextSelection(pIdx)}
                      className={`group relative rounded-lg p-2 -mx-2 transition-colors ${
                        isAudioActive
                          ? 'bg-blue-500/12 ring-1 ring-blue-500/40'
                          : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.02]'
                      }`}
                    >
                      <p className="max-w-[68ch]">{renderHighlightedParagraph(para, pIdx)}</p>
                      <div className="mt-2 flex items-center gap-3 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity font-sans text-xs">
                        <button
                          type="button"
                          onClick={() => handleQuickHighlightParagraph(pIdx, para)}
                          className="inline-flex items-center gap-1 text-blue-800 dark:text-blue-400 hover:underline"
                        >
                          <Highlighter className="w-3.5 h-3.5" />
                          Sorot Paragraf
                        </button>
                        <button
                          type="button"
                          onClick={() => speakParagraph(pIdx)}
                          className="inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-400 hover:underline"
                        >
                          <Headphones className="w-3.5 h-3.5" />
                          Dengar dari sini
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>

            {/* Audiobook Player Studio Bar */}
            <div className="p-4 rounded-xl bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-blue-900 dark:bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <Headphones className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Audiobook Narasi Otomatis
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    Paragraf {audioParagraphIdx + 1} dari {currentChapter.paragraphs.length} ·{' '}
                    {isPlayingAudio ? 'Sedang membacakan...' : 'Siap diputar'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => speakParagraph(Math.max(0, audioParagraphIdx - 1))}
                  aria-label="Paragraf sebelumnya"
                  className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayAudio}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-blue-800 dark:hover:bg-blue-500"
                >
                  {isPlayingAudio ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {isPlayingAudio ? 'Jeda' : 'Putar Audio'}
                </button>
                {isPlayingAudio && (
                  <button
                    type="button"
                    onClick={stopAudiobook}
                    aria-label="Hentikan audio"
                    className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300"
                  >
                    <Square className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    speakParagraph(
                      Math.min(currentChapter.paragraphs.length - 1, audioParagraphIdx + 1)
                    )
                  }
                  aria-label="Paragraf berikutnya"
                  className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <SkipForward className="w-4 h-4" />
                </button>

                <select
                  value={speechRate}
                  onChange={(e) => {
                    const nextRate = Number(e.target.value);
                    setSpeechRate(nextRate);
                    if (isPlayingAudio) speakParagraph(audioParagraphIdx, nextRate);
                  }}
                  aria-label="Kecepatan baca audiobook"
                  className="ml-1 px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-mono-num text-zinc-700 dark:text-zinc-200"
                >
                  <option value={0.8}>0.8x</option>
                  <option value={1.0}>1.0x</option>
                  <option value={1.25}>1.25x</option>
                  <option value={1.5}>1.5x</option>
                </select>
              </div>
            </div>
          </div>

          {/* Right Study Notebook & Bookmarks Sidebar */}
          <aside className="lg:col-span-4 bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4 lg:sticky lg:top-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Meja Studi Digital
              </h3>
              <button
                type="button"
                onClick={handleExportNotes}
                className="text-xs text-blue-900 dark:text-blue-400 hover:underline font-medium"
              >
                Ekspor .TXT
              </button>
            </div>

            {/* Segmented Tab */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900">
              {(
                [
                  { id: 'notes', label: 'Catatan' },
                  { id: 'highlights', label: 'Sorotan' },
                  { id: 'bookmarks', label: 'Bookmark' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSidebarTab(tab.id)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                    sidebarTab === tab.id
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {sidebarTab === 'notes' && (
              <div className="space-y-4">
                <form onSubmit={handleSaveNote} className="space-y-2.5">
                  <textarea
                    rows={3}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    maxLength={VALIDATION_LIMITS.NOTE_MAX}
                    placeholder={`Tulis catatan kuliah untuk ${currentChapter.title}...`}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-800"
                  />
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-blue-800 dark:hover:bg-blue-500"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Simpan Catatan Digital
                  </button>
                </form>

                <div className="space-y-2.5 max-h-80 overflow-y-auto">
                  {bookAnnotations.filter((a) => a.type === 'note').length === 0 ? (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-6">
                      Belum ada catatan untuk buku ini.
                    </p>
                  ) : (
                    bookAnnotations
                      .filter((a) => a.type === 'note')
                      .map((note) => (
                        <div
                          key={note.id}
                          className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span>Bab {note.chapterIndex + 1}</span>
                            <button
                              type="button"
                              onClick={() => onDeleteAnnotation(note.id)}
                              aria-label="Hapus catatan"
                              className="text-zinc-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-xs text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                            {note.noteContent}
                          </p>
                        </div>
                      ))
                  )}
                </div>
              </div>
            )}

            {sidebarTab === 'highlights' && (
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {bookAnnotations.filter((a) => a.type === 'highlight').length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-6">
                    Sorot teks di buku untuk menyimpan kutipan penting.
                  </p>
                ) : (
                  bookAnnotations
                    .filter((a) => a.type === 'highlight')
                    .map((h) => (
                      <div
                        key={h.id}
                        className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                          <button
                            type="button"
                            onClick={() => setChapterIndex(h.chapterIndex)}
                            className="hover:underline text-blue-900 dark:text-blue-400 font-medium"
                          >
                            Bab {h.chapterIndex + 1}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAnnotation(h.id)}
                            aria-label="Hapus sorotan"
                            className="text-zinc-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className={`text-xs leading-relaxed p-1.5 rounded ${HIGHLIGHT_STYLES[h.color]}`}>
                          &ldquo;{h.highlightedText}&rdquo;
                        </p>
                      </div>
                    ))
                )}
              </div>
            )}

            {sidebarTab === 'bookmarks' && (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {bookAnnotations.filter((a) => a.type === 'bookmark').length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-6">
                    Klik tombol Bookmark Bab di atas untuk menandai halaman penting.
                  </p>
                ) : (
                  bookAnnotations
                    .filter((a) => a.type === 'bookmark')
                    .map((bm) => (
                      <div
                        key={bm.id}
                        className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => setChapterIndex(bm.chapterIndex)}
                          className="text-left text-xs font-medium text-blue-900 dark:text-blue-400 hover:underline"
                        >
                          {bm.noteContent || `Bab ${bm.chapterIndex + 1}`}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAnnotation(bm.id)}
                          aria-label="Hapus bookmark"
                          className="text-zinc-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                )}
              </div>
            )}
          </aside>
        </div>
      </section>
    );
  }

  // --- PUSTAKA SAYA OVERVIEW ---
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-900 dark:text-zinc-50">
            Pustaka Saya & Pembaca Offline
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Akses e-book kuliahmu, aktifkan mode offline tanpa kuota, dengarkan audiobook, dan kelola catatan digital.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleOfflineSimulated}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            isOfflineSimulated
              ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-amber-500 dark:text-zinc-950 dark:border-amber-500'
              : 'bg-white dark:bg-[#171923] border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200'
          }`}
        >
          {isOfflineSimulated ? <WifiOff className="w-4 h-4" /> : <Wifi className="w-4 h-4" />}
          {isOfflineSimulated ? 'Mode Offline Aktif (Tanpa Koneksi)' : 'Simulasi Mode Offline'}
        </button>
      </div>

      {isOfflineSimulated && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex items-center gap-3 text-xs text-amber-900 dark:text-amber-200">
          <CloudOff className="w-5 h-5 shrink-0" />
          <span>
            Anda sedang berada dalam <strong>Mode Baca Offline</strong>. Hanya buku yang sudah diunduh ke penyimpanan lokal perangkat yang dapat dibuka tanpa koneksi internet.
          </span>
        </div>
      )}

      {/* Library Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {myBooks.map((book) => {
          const isSaved = Boolean(offlineBookMap[book.id]);
          const disabledOffline = isOfflineSimulated && !isSaved;
          const noteCount = annotations.filter((a) => a.bookId === book.id).length;

          return (
            <div
              key={book.id}
              className="bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 flex gap-4"
            >
              <BookCover
                book={book}
                className="w-24 h-32 rounded-lg shrink-0 border border-zinc-200 dark:border-zinc-800"
              />
              <div className="flex flex-col justify-between min-w-0 flex-1">
                <div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    {book.major} · {book.isStarterFree ? 'Sampel Gratis' : 'Dimiliki'}
                  </p>
                  <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2 mt-0.5">
                    {book.title}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="w-3 h-3" /> {noteCount} anotasi
                    </span>
                    <span>·</span>
                    <span>{isSaved ? 'Offline Siap' : 'Online'}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3">
                  <button
                    type="button"
                    disabled={disabledOffline}
                    onClick={() => onSelectReaderBook(book.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-blue-800 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    {disabledOffline ? 'Perlu Koneksi' : 'Baca & Audio'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleSaveOffline(book)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      isSaved
                        ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {isSaved ? 'Offline Tersimpan' : 'Unduh Offline'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        <div className="border border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl p-6 flex flex-col items-center justify-center text-center gap-3">
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Ingin menambah referensi kuliah lainnya?
          </p>
          <button
            type="button"
            onClick={onGoToCatalog}
            className="px-4 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Jelajahi Katalog Jurusan
          </button>
        </div>
      </div>

      {/* Order & Shipment Tracking History */}
      {orders.length > 0 && (
        <div className="pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-4">
          <h3 className="font-display text-xl font-semibold text-zinc-900 dark:text-zinc-100">
            Riwayat Pesanan & Lacak Ekspedisi
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="p-4 rounded-xl bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-num font-semibold text-zinc-900 dark:text-zinc-100">
                    {ord.orderNumber}
                  </span>
                  <span className="text-zinc-500 dark:text-zinc-400">
                    {formatShortDate(ord.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300">
                  {ord.items.map((i) => `${i.title} (${i.format} ×${i.quantity})`).join(', ')}
                </p>
                <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs">
                  <span className="font-mono-num text-blue-900 dark:text-blue-400">
                    Resi: {ord.trackingNumber} · {ord.courierService}
                  </span>
                  <span className="font-mono-num font-semibold text-zinc-900 dark:text-zinc-100">
                    {formatRupiah(ord.totalAmount)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
