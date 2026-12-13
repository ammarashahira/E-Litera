import { useEffect, useRef, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Headphones, MessageCircle, Send, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { ChatMessage } from '../types';
import { VALIDATION_LIMITS } from '../types';

interface LiveChatWidgetProps {
  isSignedIn: boolean;
  userId: string | null;
  userName: string;
  onSignIn: () => Promise<void>;
  onSendMessage: (text: string) => Promise<void>;
}

const QUICK_FAQS = [
  {
    label: 'Kode Diskon Mahasiswa',
    answer:
      'Gunakan kode MAHASISWA20 untuk potongan 20% (min. belanja Rp 50.000) atau SKRIPSI50 untuk potongan Rp 50.000 pada halaman keranjang.',
  },
  {
    label: 'Cara Baca Offline',
    answer:
      'Buka tab Pustaka Saya lalu klik tombol "Unduh Offline" pada buku milikmu. Setelah tersimpan, buku tetap bisa dibaca & didengarkan tanpa koneksi internet.',
  },
  {
    label: 'Ekspedisi & Resi Cetak',
    answer:
      'Pesanan buku cetak atau bundel mendukung JNE Reguler/YES, J&T Express, SiCepat BEST, dan AnterAja. Nomor resi otomatis muncul setelah pembayaran terverifikasi.',
  },
];

export function LiveChatWidget({
  isSignedIn,
  userId,
  userName,
  onSignIn,
  onSendMessage,
}: LiveChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [localFaqLogs, setLocalFaqLogs] = useState<
    { id: string; sender: 'student' | 'cs'; text: string }[]
  >([
    {
      id: 'welcome_1',
      sender: 'cs',
      text: 'Halo! Tim Layanan Pelanggan E-Litera siap membantu pertanyaan seputar pesanan, pengiriman ekspedisi, diskon mahasiswa, atau pembaca offline.',
    },
  ]);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !isSignedIn || !userId) return;
    const path = `supportChats/${userId}/messages`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(40));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ChatMessage[] = snap.docs.map((d) => {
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
        setMessages(list);
      },
      (err) => {
        // If parent supportChat doc does not exist yet, ignore silently until first message creates it
        if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
          return;
        }
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [isOpen, isSignedIn, userId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, localFaqLogs, isOpen]);

  const handleFaqClick = (faq: (typeof QUICK_FAQS)[number]) => {
    setLocalFaqLogs((prev) => [
      ...prev,
      { id: `q_${Date.now()}`, sender: 'student', text: faq.label },
      { id: `a_${Date.now() + 1}`, sender: 'cs', text: faq.answer },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    if (trimmed.length > VALIDATION_LIMITS.CHAT_MSG_MAX) return;

    if (!isSignedIn) {
      setLocalFaqLogs((prev) => [
        ...prev,
        { id: `u_${Date.now()}`, sender: 'student', text: trimmed },
        {
          id: `sys_${Date.now() + 1}`,
          sender: 'cs',
          text: 'Silakan masuk dengan akun Google agar pesanmu langsung tersambung ke agen CS E-Litera secara real-time.',
        },
      ]);
      setInput('');
      return;
    }

    setSending(true);
    setInput('');
    try {
      await onSendMessage(trimmed);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Buka Live Chat Layanan Pelanggan"
          className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-blue-900 dark:bg-blue-600 text-white text-xs font-medium shadow-lg hover:bg-blue-800 dark:hover:bg-blue-500 transition-transform hover:-translate-y-0.5"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Live Chat CS</span>
        </button>
      ) : (
        <div
          className="w-[340px] sm:w-[380px] h-[480px] bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          role="dialog"
          aria-label="Live Chat Layanan Pelanggan E-Litera"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-blue-900 dark:bg-blue-700 text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <Headphones className="w-4 h-4" />
              <div>
                <p className="text-sm font-semibold leading-tight">Layanan Pelanggan E-Litera</p>
                <p className="text-[11px] text-blue-100">Terhubung langsung ke tim admin</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Tutup live chat"
              className="p-1.5 rounded-lg hover:bg-white/15"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAFAF8] dark:bg-[#0F1117]">
            {localFaqLogs.map((log) => (
              <div
                key={log.id}
                className={`flex ${log.sender === 'student' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`px-3.5 py-2.5 rounded-xl text-xs leading-relaxed max-w-[85%] ${
                    log.sender === 'student'
                      ? 'bg-blue-900 text-white'
                      : 'bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  {log.text}
                </div>
              </div>
            ))}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.senderRole === 'student' ? 'items-end' : 'items-start'
                }`}
              >
                <span className="text-[10px] text-zinc-500 mb-0.5 px-1">
                  {m.senderRole === 'student' ? userName || 'Anda' : m.senderName}
                </span>
                <div
                  className={`px-3.5 py-2.5 rounded-xl text-xs leading-relaxed max-w-[85%] ${
                    m.senderRole === 'student'
                      ? 'bg-blue-900 text-white'
                      : 'bg-white dark:bg-[#171923] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}

            {/* Quick FAQ chips */}
            <div className="pt-2 flex flex-wrap gap-1.5">
              {QUICK_FAQS.map((faq) => (
                <button
                  key={faq.label}
                  type="button"
                  onClick={() => handleFaqClick(faq)}
                  className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] text-zinc-700 dark:text-zinc-300 hover:border-blue-800 dark:hover:border-blue-500 transition-colors"
                >
                  {faq.label}
                </button>
              ))}
            </div>
            <div ref={endRef} />
          </div>

          {/* Input Footer */}
          <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#171923] shrink-0 space-y-2">
            {!isSignedIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="w-full py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-medium text-blue-900 dark:text-blue-400 hover:opacity-90"
              >
                Masuk Google untuk Live Chat Real-Time
              </button>
            )}
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={VALIDATION_LIMITS.CHAT_MSG_MAX}
                placeholder="Tulis pertanyaan ke CS..."
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Kirim pesan"
                className="p-2.5 rounded-lg bg-blue-900 dark:bg-blue-600 text-white disabled:opacity-45 hover:bg-blue-800"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
