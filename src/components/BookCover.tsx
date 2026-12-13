import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import type { Book } from '../types';

interface BookCoverProps {
  book: Book;
  className?: string;
}

export function BookCover({ book, className = '' }: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (book.coverUrl && !imgFailed) {
    return (
      <div
        className={`relative overflow-hidden bg-zinc-100 dark:bg-zinc-800 ${className}`}
      >
        <img
          src={book.coverUrl}
          alt={`Sampul buku ${book.title}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  // Bespoke Swiss editorial typographic hardcover for slots beyond image batch or fallback
  const accent = book.coverAccent || '#1E3A8A';

  return (
    <div
      className={`relative overflow-hidden flex flex-col justify-between p-5 text-white select-none ${className}`}
      style={{
        background: `linear-gradient(145deg, ${accent} 0%, #0F172A 100%)`,
      }}
    >
      <div
        aria-hidden="true"
        className="absolute right-0 top-0 w-32 h-32 opacity-15 pointer-events-none"
      >
        <svg viewBox="0 0 120 120" className="w-full h-full">
          <circle cx="90" cy="30" r="52" fill="none" stroke="white" strokeWidth="1.5" />
          <circle cx="90" cy="30" r="32" fill="none" stroke="white" strokeWidth="1" />
          <line x1="20" y1="30" x2="120" y2="30" stroke="white" strokeWidth="1" />
        </svg>
      </div>

      <div className="relative z-10 flex items-center justify-between text-[11px] tracking-wide text-white/75">
        <span className="truncate max-w-[75%]">{book.major}</span>
        <BookOpen className="w-3.5 h-3.5 shrink-0 opacity-80" />
      </div>

      <div className="relative z-10 my-auto py-3">
        <div className="w-8 h-0.5 bg-white/40 mb-3" />
        <h4 className="font-display text-base sm:text-lg font-semibold leading-snug line-clamp-4 text-balance">
          {book.title}
        </h4>
      </div>

      <div className="relative z-10 pt-3 border-t border-white/15 flex items-center justify-between text-[11px] text-white/80">
        <span className="truncate pr-2">{book.author}</span>
        <span className="font-mono-num shrink-0 opacity-75">
          {book.pages ? `${book.pages} hlm` : 'Edisi Kampus'}
        </span>
      </div>
    </div>
  );
}
