'use client';

import { useState } from 'react';
import {
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Hash,
  Heart,
  HelpCircle,
  ImagePlus,
  LifeBuoy,
  MapPin,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Minimize2,
  QrCode,
  RotateCcw,
  Send,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { sanitizeHref, sanitizeMediaImageUrl } from '@/lib/domainRules';
import { sanitizeWhatsappNumber } from '@/lib/paymentEngine';
import {
  generateSupportTicketNumber,
  gradeInteractiveQuiz,
  normalizeSiteAddonsConfig,
  playFlipbookPageSound,
} from '@/lib/siteAddonsEngine';
import {
  buildMemberCardQrPayload,
  DEFAULT_COMMUNITY_LOCATIONS,
  generateMemberCardSerial,
  validateCdnSafeCommunityImageMime,
} from '@/lib/vzDeskAndJomokertoEngine';
import type {
  CommunityChatMessage,
  CommunityTimelinePost,
  FlipbookSoundEffect,
  FlipbookTransitionStyle,
  MultiCdnProviderId,
  SiteBlock,
  SiteBlockItem,
  SiteProject,
  SiteReaderReviewEntry,
  SiteSupportTicketEntry,
} from '@/lib/types';

interface InteractiveBlockProps {
  block: SiteBlock;
  site: SiteProject;
  sectionPrefix?: string;
  accent: string;
  accentTextColor: string;
  isDark: boolean;
  radiusClass: string;
  cardSurfaceClass: string;
  mutedTextClass: string;
  customSurface?: string;
}

const CDN_PROVIDER_LABELS: Record<MultiCdnProviderId, string> = {
  cloudflare_r2: 'Cloudflare R2 CDN',
  s3_compatible: 'S3 Object Storage',
  gdrive_cdn: 'Google Drive CDN',
  cloudinary: 'Cloudinary Media CDN',
};

// ============================================================================
// 1. INKFRAME 3D FLIPBOOK CATALOG BLOCK (With 4 Transitions & Web Audio FX)
// ============================================================================

function FlipbookCatalogBlockView({
  block,
  site,
  sectionPrefix = '',
  accent,
  accentTextColor,
  isDark,
  radiusClass,
  cardSurfaceClass,
  mutedTextClass,
  customSurface,
}: InteractiveBlockProps) {
  const pages: SiteBlockItem[] =
    block.items && block.items.length > 0
      ? block.items
      : [
          {
            id: 'page_1',
            title: `Sampul Katalog ${site.name}`,
            meta: 'Halaman 01 · Edisi Unggulan',
            description:
              'Selamat datang di katalog interaktif Flipbook 3D. Gunakan tombol Sebelumnya / Berikutnya di bawah untuk membalik halaman lengkap dengan efek suara kertas.',
          },
          {
            id: 'page_2',
            title: 'Koleksi & Spesifikasi Produk Utama',
            meta: 'Halaman 02 · Katalog Utama',
            description:
              'Setiap halaman mendukung gambar visual, catatan spesifikasi, serta tautan langsung menuju pemesanan atau artikel terkait.',
          },
          {
            id: 'page_3',
            title: 'Informasi Pemesanan & Garansi Resmi',
            meta: 'Halaman 03 · Panduan Pesanan',
            description:
              'Hubungi tim kami atau lanjutkan pemesanan langsung melalui keranjang toko dengan dukungan QRIS Dinamis dan konfirmasi instan.',
          },
        ];

  const [currentPageIdx, setCurrentPageIdx] = useState(0);
  const [transitionStyle, setTransitionStyle] = useState<FlipbookTransitionStyle>(
    block.flipbookTransition || 'curl'
  );
  const [soundEffect, setSoundEffect] = useState<FlipbookSoundEffect>(
    block.flipbookSoundEffect || 'paper-crisp'
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isFlipping, setIsFlipping] = useState(false);

  const safeIdx = Math.min(pages.length - 1, Math.max(0, currentPageIdx));
  const activePage = pages[safeIdx];
  const nextRightPage = pages[safeIdx + 1] || null;

  const flipToPage = (targetIdx: number) => {
    const clamped = Math.min(pages.length - 1, Math.max(0, targetIdx));
    if (clamped === safeIdx) return;
    setIsFlipping(true);
    playFlipbookPageSound(soundEffect);
    setCurrentPageIdx(clamped);
    setTimeout(() => setIsFlipping(false), 180);
  };

  const transitionTransformClass = isFlipping
    ? transitionStyle === 'zoom'
      ? 'scale-[0.98] opacity-90'
      : transitionStyle === 'slide'
        ? 'translate-x-1 opacity-90'
        : transitionStyle === 'fade'
          ? 'opacity-80'
          : '-rotate-y-2 scale-[0.99]'
    : 'scale-100 opacity-100';

  return (
    <section
      id={`sec-${block.id}`}
      data-testid={`tenant-block-flipbook-${block.id}`}
      className={`space-y-4 ${
        isFullscreen
          ? 'fixed inset-4 z-50 p-6 overflow-y-auto rounded-2xl shadow-2xl border ' +
            (isDark
              ? 'bg-[#0E1117] border-slate-800 text-slate-100'
              : 'bg-white border-slate-200 text-slate-900')
          : ''
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          {(block.eyebrow || sectionPrefix) && (
            <p className="font-mono text-xs mb-1" style={{ color: accent }}>
              {sectionPrefix}
              {block.eyebrow ?? 'FLIPBOOK 3D CATALOG'}
            </p>
          )}
          <h2 className="font-display text-2xl font-bold">{block.heading}</h2>
          {block.subheading && (
            <p className={`mt-1 text-sm ${mutedTextClass}`}>{block.subheading}</p>
          )}
        </div>

        {/* Interactive Transition & Web Audio Sound Controls */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Gaya Transisi Flipbook"
            value={transitionStyle}
            onChange={(e) =>
              setTransitionStyle(e.target.value as FlipbookTransitionStyle)
            }
            className={`px-2.5 py-1.5 ${radiusClass} border text-xs font-medium ${
              isDark
                ? 'bg-[#161A23] border-slate-700 text-slate-200'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <option value="curl">Transisi: 3D Page Curl</option>
            <option value="slide">Transisi: Slide Spread</option>
            <option value="fade">Transisi: Smooth Fade</option>
            <option value="zoom">Transisi: Depth Zoom</option>
          </select>

          <select
            aria-label="Efek Suara Halaman Flipbook"
            value={soundEffect}
            onChange={(e) => {
              const nextSound = e.target.value as FlipbookSoundEffect;
              setSoundEffect(nextSound);
              playFlipbookPageSound(nextSound);
            }}
            className={`px-2.5 py-1.5 ${radiusClass} border text-xs font-medium ${
              isDark
                ? 'bg-[#161A23] border-slate-700 text-slate-200'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <option value="paper-crisp">Suara: Kertas (Paper Crisp)</option>
            <option value="wood-tap">Suara: Ketukan Buku (Wood Tap)</option>
            <option value="chime-soft">Suara: Lonceng Halus (Chime)</option>
            <option value="silent">Suara: Senyap (Silent)</option>
          </select>

          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            className={`px-2.5 py-1.5 ${radiusClass} border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
              isDark
                ? 'border-slate-700 hover:bg-white/5'
                : 'border-slate-200 hover:bg-slate-50'
            }`}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Tutup Layar Penuh</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Layar Penuh</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 3D Book Spread Stage */}
      <div
        style={customSurface ? { backgroundColor: customSurface } : undefined}
        className={`p-5 sm:p-7 ${radiusClass} ${cardSurfaceClass} transition-all duration-150 ${transitionTransformClass}`}
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
          {/* Left / Main Page */}
          <div className="md:col-span-7 flex flex-col justify-between space-y-4 md:pr-6 md:border-r border-current/10">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 font-mono text-xs opacity-75">
                <span style={{ color: accent }}>
                  {activePage.meta || `HALAMAN ${String(safeIdx + 1).padStart(2, '0')}`}
                </span>
                <span className="tabular-nums">
                  Lembar {safeIdx + 1} / {pages.length}
                </span>
              </div>

              {sanitizeMediaImageUrl(activePage.imageUrl || block.imageUrl) && (
                <div className={`overflow-hidden border border-current/10 ${radiusClass}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sanitizeMediaImageUrl(activePage.imageUrl || block.imageUrl)!}
                    alt={activePage.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-48 sm:h-60 object-cover"
                  />
                </div>
              )}

              <h3 className="font-display text-xl sm:text-2xl font-bold leading-snug">
                {activePage.title}
              </h3>
              <p className={`text-sm leading-relaxed ${mutedTextClass}`}>
                {activePage.description}
              </p>
            </div>

            <div className="pt-3 border-t border-current/10 flex items-center justify-between text-xs font-mono opacity-70">
              <span>{site.name}</span>
              <span className="tabular-nums">PG-{String(safeIdx + 1).padStart(2, '0')}</span>
            </div>
          </div>

          {/* Right Facing Page Preview */}
          <div className="md:col-span-5 flex flex-col justify-between space-y-4 opacity-90">
            {nextRightPage ? (
              <div className="space-y-2.5">
                <div className="font-mono text-xs opacity-65">
                  Halaman Berikutnya ({safeIdx + 2} / {pages.length})
                </div>
                <h4 className="font-display text-base font-bold">
                  {nextRightPage.title}
                </h4>
                <p className={`text-xs leading-relaxed ${mutedTextClass}`}>
                  {nextRightPage.description}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="font-mono text-xs opacity-65">Sampul Belakang</div>
                <h4 className="font-display text-base font-bold">
                  Akhir Katalog {block.heading}
                </h4>
                <p className={`text-xs leading-relaxed ${mutedTextClass}`}>
                  Anda telah mencapai halaman terakhir katalog ini. Klik tombol Halaman Pertama untuk kembali ke sampul depan.
                </p>
              </div>
            )}

            {/* Page Navigation Bar */}
            <div className="pt-3 border-t border-current/10 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                data-testid={`flipbook-prev-btn-${block.id}`}
                disabled={safeIdx === 0}
                onClick={() => flipToPage(safeIdx - 1)}
                className={`px-3 py-1.5 ${radiusClass} border border-current/20 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </button>

              <span
                data-testid={`flipbook-page-indicator-${block.id}`}
                className="font-mono text-xs font-bold tabular-nums"
              >
                {safeIdx + 1} / {pages.length}
              </span>

              <button
                type="button"
                data-testid={`flipbook-next-btn-${block.id}`}
                disabled={safeIdx >= pages.length - 1}
                onClick={() => flipToPage(safeIdx + 1)}
                className={`px-3.5 py-1.5 ${radiusClass} text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer`}
                style={{ backgroundColor: accent, color: accentTextColor }}
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ============================================================================
// 2. INKFRAME INTERACTIVE EDUCATIONAL QUIZ BLOCK
// ============================================================================

function InteractiveQuizBlockView({
  block,
  sectionPrefix = '',
  accent,
  accentTextColor,
  radiusClass,
  cardSurfaceClass,
  mutedTextClass,
  customSurface,
}: InteractiveBlockProps) {
  const questions: SiteBlockItem[] =
    block.items && block.items.length > 0
      ? block.items
      : [
          {
            id: 'q_1',
            title: 'Apa fungsi utama checksum CRC-16 pada kode EMVCo QRIS Dinamis?',
            description: 'Pilih salah satu jawaban yang paling tepat di bawah ini.',
            meta: 'Poin 50',
            options: [
              'Memverifikasi keutuhan nominal & struktur payload QRIS sebelum dipindai M-Banking',
              'Mengganti warna latar belakang gambar QR',
              'Menghapus nama toko dari struk transaksi',
            ],
            correctIndex: 0,
            explanation:
              'Benar! Tag 6304 pada standar EMVCo QRIS menyimpan checksum CRC-16/CCITT-FALSE agar aplikasi pembayaran memvalidasi nominal transaksi secara akurat.',
          },
          {
            id: 'q_2',
            title: 'Berapa mode pencadangan situs yang didukung fitur Backup & Restore?',
            description: 'Uji pemahaman mengenai fitur perlindungan data situs.',
            meta: 'Poin 50',
            options: [
              'Hanya 1 mode manual',
              '5 Mode (Full, Partial, Incremental, Text & Code, Media Manifest) berverifikasi SHA-256',
              'Tidak mendukung verifikasi hash',
            ],
            correctIndex: 1,
            explanation:
              'Tepat! Kelima mode pencadangan dilengkapi hash integritas SHA-256 untuk menjamin keutuhan arsip situs.',
          },
        ];

  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const grade = gradeInteractiveQuiz(questions, selectedAnswers);

  return (
    <section
      id={`sec-${block.id}`}
      data-testid={`tenant-block-quiz-${block.id}`}
      className="space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          {(block.eyebrow || sectionPrefix) && (
            <p className="font-mono text-xs mb-1" style={{ color: accent }}>
              {sectionPrefix}
              {block.eyebrow ?? 'KUIS EDUKATIF INTERAKTIF'}
            </p>
          )}
          <h2 className="font-display text-2xl font-bold">{block.heading}</h2>
          {block.subheading && (
            <p className={`mt-1 text-sm ${mutedTextClass}`}>{block.subheading}</p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div
            data-testid={`quiz-score-summary-${block.id}`}
            className="font-mono text-xs font-bold tabular-nums"
          >
            Skor: {grade.scorePercent}% ({grade.correctCount}/{grade.totalQuestions} Benar)
          </div>
          {grade.answeredCount > 0 && (
            <button
              type="button"
              onClick={() => setSelectedAnswers({})}
              className={`px-2.5 py-1 ${radiusClass} border border-current/20 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer`}
            >
              <RotateCcw className="w-3 h-3" />
              <span>Ulangi</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {questions.map((q, qIdx) => {
          const opts =
            q.options && q.options.length > 0
              ? q.options
              : ['Pilihan A (Jawaban Benar)', 'Pilihan B', 'Pilihan C'];
          const picked = selectedAnswers[q.id];
          const isAnswered = typeof picked === 'number';
          const correctIdx = typeof q.correctIndex === 'number' ? q.correctIndex : 0;

          return (
            <div
              key={q.id}
              style={customSurface ? { backgroundColor: customSurface } : undefined}
              className={`p-5 ${radiusClass} ${cardSurfaceClass} space-y-3`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-mono opacity-75">
                <span>PERTANYAAN {String(qIdx + 1).padStart(2, '0')}</span>
                {q.meta && <span className="tabular-nums">{q.meta}</span>}
              </div>
              <h3 className="font-display text-base font-bold">{q.title}</h3>
              {q.description && (
                <p className={`text-xs ${mutedTextClass}`}>{q.description}</p>
              )}

              <div className="space-y-2 pt-1">
                {opts.map((optText, optIdx) => {
                  const isThisPicked = picked === optIdx;
                  const isCorrectOption = optIdx === correctIdx;
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      data-testid={`quiz-option-${q.id}-${optIdx}`}
                      onClick={() =>
                        setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                      }
                      className={`w-full text-left p-3 ${radiusClass} border text-xs font-medium transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        isAnswered
                          ? isCorrectOption
                            ? 'border-emerald-500 bg-emerald-500/10 font-semibold'
                            : isThisPicked
                              ? 'border-red-500 bg-red-500/10'
                              : 'border-current/15 opacity-70'
                          : 'border-current/15 hover:border-current/35'
                      }`}
                    >
                      <span>
                        <strong className="font-mono mr-2">
                          {String.fromCharCode(65 + optIdx)}.
                        </strong>
                        {optText}
                      </span>
                      {isAnswered && isCorrectOption && (
                        <span className="font-mono text-[11px] font-bold text-emerald-500 shrink-0">
                          BENAR
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {isAnswered && (
                <div className="p-3 rounded-lg bg-current/[0.04] border border-current/10 text-xs leading-relaxed">
                  <strong>Pembahasan:</strong>{' '}
                  {q.explanation ||
                    `Jawaban yang tepat adalah pilihan ${String.fromCharCode(65 + correctIdx)}.`}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ============================================================================
// 3. LENSASTUDIO SERVICE BOOKING SCHEDULE & PORTFOLIO LIGHTBOX BLOCK
// ============================================================================

function ServiceBookingLightboxBlockView({
  block,
  site,
  sectionPrefix = '',
  accent,
  accentTextColor,
  isDark,
  radiusClass,
  cardSurfaceClass,
  mutedTextClass,
  customSurface,
}: InteractiveBlockProps) {
  const packages: SiteBlockItem[] =
    block.items && block.items.length > 0
      ? block.items
      : [
          {
            id: 'pkg_1',
            title: 'Paket Sesi Studio & Konsultasi Eksklusif',
            meta: 'Rp 350.000 · 90 Menit',
            description:
              'Mencakup sesi utama, kurasi hasil, dan dukungan pembayaran DP 50% maupun QRIS Dinamis.',
            explanation: 'ISO 100 · 50mm f/1.4 · Studio Lighting Setup',
          },
          {
            id: 'pkg_2',
            title: 'Paket Komersial & Katalog Produk Lengkap',
            meta: 'Rp 750.000 · 3 Jam',
            description:
              'Cocok untuk katalog produk UMKM, lookbook brand, atau layanan reservasi penuh.',
            explanation: 'ISO 200 · 85mm f/1.8 · Softbox Diffused',
          },
        ];

  const [selectedPkgId, setSelectedPkgId] = useState(packages[0]?.id || 'pkg_1');
  const [bookingDate, setBookingDate] = useState('2026-12-05');
  const [bookingSlot, setBookingSlot] = useState('10:00 WIB');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [bookingConfirmedMsg, setBookingConfirmedMsg] = useState<string | null>(null);
  const [lightboxItem, setLightboxItem] = useState<SiteBlockItem | null>(null);

  const selectedPkg =
    packages.find((p) => p.id === selectedPkgId) || packages[0];

  const waNumber =
    sanitizeWhatsappNumber(
      site.paymentConfig?.channels.whatsapp_checkout.whatsappNumber
    ) || '6281288990011';

  const handleConfirmBooking = () => {
    const summary = `Halo Admin ${site.name} (${site.hostname}), saya *${clientName || 'Pelanggan'}* ingin melakukan Booking Jadwal:\n- Paket: *${selectedPkg?.title}* (${selectedPkg?.meta || 'Standar'})\n- Tanggal: *${bookingDate}*\n- Jam: *${bookingSlot}*\n- Kontak: ${clientPhone || '-'}`;
    setBookingConfirmedMsg(summary);
  };

  return (
    <section
      id={`sec-${block.id}`}
      data-testid={`tenant-block-booking-${block.id}`}
      className="space-y-5"
    >
      <div>
        {(block.eyebrow || sectionPrefix) && (
          <p className="font-mono text-xs mb-1" style={{ color: accent }}>
            {sectionPrefix}
            {block.eyebrow ?? 'BOOKING JADWAL & PORTFOLIO LIGHTBOX'}
          </p>
        )}
        <h2 className="font-display text-2xl font-bold">{block.heading}</h2>
        {block.subheading && (
          <p className={`mt-1 text-sm ${mutedTextClass}`}>{block.subheading}</p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Packages & Portfolio Lightbox Cards */}
        <div className="lg:col-span-7 space-y-3">
          {packages.map((pkg) => {
            const isSelected = pkg.id === selectedPkg?.id;
            const imgUrl = sanitizeMediaImageUrl(pkg.imageUrl || block.imageUrl);
            return (
              <div
                key={pkg.id}
                style={customSurface ? { backgroundColor: customSurface } : undefined}
                className={`p-5 ${radiusClass} ${cardSurfaceClass} space-y-3 transition-colors ${
                  isSelected ? 'ring-2 ring-current/25' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="font-mono text-xs font-bold tabular-nums"
                    style={{ color: accent }}
                  >
                    {pkg.meta || 'Paket Layanan'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid={`open-portfolio-lightbox-${pkg.id}`}
                      onClick={() => setLightboxItem(pkg)}
                      className={`px-2.5 py-1 ${radiusClass} border border-current/20 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer`}
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Inspeksi Lightbox</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPkgId(pkg.id)}
                      className={`px-3 py-1 ${radiusClass} text-xs font-semibold cursor-pointer`}
                      style={
                        isSelected
                          ? { backgroundColor: accent, color: accentTextColor }
                          : undefined
                      }
                    >
                      {isSelected ? 'Paket Dipilih' : 'Pilih Paket'}
                    </button>
                  </div>
                </div>

                {imgUrl && (
                  <div
                    onClick={() => setLightboxItem(pkg)}
                    className={`overflow-hidden border border-current/10 ${radiusClass} cursor-pointer`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgUrl}
                      alt={pkg.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-44 object-cover"
                    />
                  </div>
                )}

                <h3 className="font-display text-base font-bold">{pkg.title}</h3>
                <p className={`text-xs sm:text-sm leading-relaxed ${mutedTextClass}`}>
                  {pkg.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* Right: Appointment Date & Time Slot Picker */}
        <div
          style={customSurface ? { backgroundColor: customSurface } : undefined}
          className={`lg:col-span-5 p-5 ${radiusClass} ${cardSurfaceClass} space-y-3.5`}
        >
          <div className="flex items-center gap-2 font-display text-base font-bold">
            <Calendar className="w-4 h-4" style={{ color: accent }} />
            <span>Formulir Reservasi Jadwal</span>
          </div>

          <div className="text-xs opacity-80">
            Paket aktif: <strong>{selectedPkg?.title}</strong> ({selectedPkg?.meta})
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold mb-1">
                Pilih Tanggal
              </label>
              <input
                type="date"
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-current/20 bg-transparent font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">
                Slot Jam Layanan
              </label>
              <select
                value={bookingSlot}
                onChange={(e) => setBookingSlot(e.target.value)}
                className={`w-full px-3 py-1.5 rounded-lg border text-xs font-mono ${
                  isDark
                    ? 'bg-[#161A23] border-slate-700 text-slate-100'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                <option value="09:00 WIB">09:00 WIB (Pagi)</option>
                <option value="11:00 WIB">11:00 WIB (Siang)</option>
                <option value="14:00 WIB">14:00 WIB (Sore 1)</option>
                <option value="16:00 WIB">16:00 WIB (Sore 2)</option>
                <option value="19:00 WIB">19:00 WIB (Malam)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Nama Lengkap Anda"
              className="w-full px-3 py-1.5 rounded-lg border border-current/20 bg-transparent text-xs"
            />
            <input
              type="tel"
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="No. WhatsApp (0812...)"
              className="w-full px-3 py-1.5 rounded-lg border border-current/20 bg-transparent font-mono text-xs tabular-nums"
            />
          </div>

          <button
            type="button"
            data-testid={`booking-submit-btn-${block.id}`}
            onClick={handleConfirmBooking}
            className={`w-full py-2.5 px-4 ${radiusClass} text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer`}
            style={{ backgroundColor: accent, color: accentTextColor }}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Kunci Jadwal &amp; Buat Ringkasan Booking</span>
          </button>

          {bookingConfirmedMsg && (
            <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 space-y-2 text-xs">
              <div className="font-bold text-emerald-500 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Jadwal {bookingDate} · {bookingSlot} Siap Dikonfirmasi</span>
              </div>
              <a
                href={`https://wa.me/${waNumber}?text=${encodeURIComponent(bookingConfirmedMsg)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Kirim Reservasi ke WhatsApp Studio</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Portfolio Lightbox Modal */}
      {lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Portfolio Lightbox ${lightboxItem.title}`}
          data-testid="portfolio-lightbox-modal"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            className={`w-full max-w-xl p-6 rounded-2xl border space-y-4 ${
              isDark
                ? 'bg-[#13161C] border-slate-800 text-slate-100'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span
                  className="font-mono text-xs font-bold"
                  style={{ color: accent }}
                >
                  PORTFOLIO LIGHTBOX · {lightboxItem.meta || 'STUDIO ARCHIVE'}
                </span>
                <h3 className="font-display text-lg font-bold mt-0.5">
                  {lightboxItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                aria-label="Tutup Lightbox"
                className="p-1.5 rounded-lg border border-current/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sanitizeMediaImageUrl(lightboxItem.imageUrl || block.imageUrl) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={sanitizeMediaImageUrl(lightboxItem.imageUrl || block.imageUrl)!}
                alt={lightboxItem.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-80 object-contain rounded-xl border border-current/10"
              />
            ) : (
              <div className="p-8 rounded-xl border border-current/15 bg-current/[0.03] text-center space-y-1.5">
                <Camera className="w-7 h-7 mx-auto opacity-60" />
                <div className="font-display text-sm font-bold">
                  Pratinjau Karya &amp; Spesifikasi Layanan
                </div>
                <p className="text-xs opacity-75">{lightboxItem.description}</p>
              </div>
            )}

            <div className="p-3 rounded-xl bg-current/[0.04] border border-current/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span>
                Metadata: {lightboxItem.explanation || 'Studio High-Craft Profile · Color Calibrated'}
              </span>
              <span className="tabular-nums">{site.hostname}</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// ============================================================================
// 4. WIYATAXLMS EVENT CALENDAR & MULTI-CDN DOCUMENT DOWNLOADS BLOCK
// ============================================================================

function CalendarDownloadsBlockView({
  block,
  site,
  sectionPrefix = '',
  accent,
  accentTextColor,
  radiusClass,
  cardSurfaceClass,
  mutedTextClass,
  customSurface,
}: InteractiveBlockProps) {
  const addons = normalizeSiteAddonsConfig(site.addonsConfig, site);
  const items: SiteBlockItem[] =
    block.items && block.items.length > 0
      ? block.items
      : [
          {
            id: 'cal_1',
            title: 'Katalog & Brosur Resmi Layanan (PDF)',
            meta: '2026-12-10 · 2.4 MB',
            description:
              'Unduh dokumen spesifikasi layanan dan daftar harga terbaru melalui jaringan Multi-CDN.',
            cdnProvider: addons.multiCdn.preferredProvider,
            fileSizeLabel: '2.4 MB',
            downloadUrl: '#download-katalog',
          },
          {
            id: 'cal_2',
            title: 'Jadwal Rilis & Agenda Bulanan',
            meta: '2026-12-20 · 1.1 MB',
            description:
              'Ringkasan jadwal kegiatan, pembaruan produk, serta panduan teknis bagi pelanggan.',
            cdnProvider: 'cloudflare_r2',
            fileSizeLabel: '1.1 MB',
            downloadUrl: '#download-agenda',
          },
        ];

  return (
    <section
      id={`sec-${block.id}`}
      data-testid={`tenant-block-calendar-downloads-${block.id}`}
      className="space-y-4"
    >
      <div>
        {(block.eyebrow || sectionPrefix) && (
          <p className="font-mono text-xs mb-1" style={{ color: accent }}>
            {sectionPrefix}
            {block.eyebrow ?? 'KALENDER & UNDUHAN MULTI-CDN'}
          </p>
        )}
        <h2 className="font-display text-2xl font-bold">{block.heading}</h2>
        {block.subheading && (
          <p className={`mt-1 text-sm ${mutedTextClass}`}>{block.subheading}</p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item) => {
          const providerId =
            item.cdnProvider || addons.multiCdn.preferredProvider || 'cloudflare_r2';
          const cdnLabel = CDN_PROVIDER_LABELS[providerId] || 'Cloudflare R2 CDN';
          return (
            <div
              key={item.id}
              style={customSurface ? { backgroundColor: customSurface } : undefined}
              className={`p-5 ${radiusClass} ${cardSurfaceClass} flex flex-col justify-between gap-4`}
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono opacity-75">
                  <span style={{ color: accent }} className="font-semibold tabular-nums">
                    {item.meta || 'AGENDA & DOKUMEN'}
                  </span>
                  <span>
                    {cdnLabel}
                    {item.fileSizeLabel ? ` · ${item.fileSizeLabel}` : ''}
                  </span>
                </div>
                <h3 className="font-display text-base font-bold">{item.title}</h3>
                <p className={`text-xs sm:text-sm leading-relaxed ${mutedTextClass}`}>
                  {item.description}
                </p>
              </div>

              <div className="pt-3 border-t border-current/10 flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] opacity-65 truncate">
                  {addons.multiCdn.r2PublicDomain || `https://${site.hostname}/files`}
                </span>
                <a
                  href={sanitizeHref(item.downloadUrl || block.ctaHref || '#')}
                  className={`px-3.5 py-1.5 ${radiusClass} text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0`}
                  style={{ backgroundColor: accent, color: accentTextColor }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Berkas</span>
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ============================================================================
// 5. REPUBLIK JOMOKERTO MEMBER CARD / ID CARD STUDIO (1040×640 PNG + QR BIO)
// ============================================================================

function MemberCardStudioBlockView({
  block,
  site,
  sectionPrefix = '',
  accent,
  accentTextColor,
  isDark,
  radiusClass,
  cardSurfaceClass,
  mutedTextClass,
  customSurface,
}: InteractiveBlockProps) {
  const [fullName, setFullName] = useState('Raden Arya Jomokerto');
  const [username, setUsername] = useState('aryajmk');
  const [factionOrRole, setFactionOrRole] = useState(
    block.memberCardDefaultRole || 'Warga Kehormatan & Kreator'
  );
  const [locationCode, setLocationCode] = useState('NGW');
  const [motto, setMotto] = useState('Tetap Santai di Tengah Badai Produksi');
  const [bloodType, setBloodType] = useState('O');
  const [instagram, setInstagram] = useState('@aryajmk');
  const [twitter, setTwitter] = useState('@aryajmk');
  const [discord, setDiscord] = useState('aryajmk#2026');
  const [github, setGithub] = useState('aryajmk');
  const [website, setWebsite] = useState(`https://${site.hostname}`);
  const [seqNum, setSeqNum] = useState(1);

  const selectedLoc =
    DEFAULT_COMMUNITY_LOCATIONS.find((l) => l.code === locationCode) ||
    DEFAULT_COMMUNITY_LOCATIONS[0];

  const serialNumber = generateMemberCardSerial(
    block.memberCardPrefix || 'JMK-ID',
    selectedLoc.code,
    seqNum
  );

  const qrPayload = buildMemberCardQrPayload({
    siteHostname: site.hostname,
    memberHandle: username,
    serial: serialNumber,
    socialLinks: { instagram, twitter, discord, github, website },
  });

  const handleDownloadMemberCardPng = () => {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = 1040;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background Card
    ctx.fillStyle = isDark ? '#0F131C' : '#FFFFFF';
    ctx.fillRect(0, 0, 1040, 640);

    // Top Accent Header Bar
    ctx.fillStyle = accent || '#2563EB';
    ctx.fillRect(0, 0, 1040, 118);

    // Header Title & Serial
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(
      (block.heading || `KARTU IDENTITAS KOMUNITAS — ${site.name}`).toUpperCase(),
      44,
      56
    );
    ctx.font = '20px monospace';
    ctx.fillText(`NO. SERI: ${serialNumber} · ${site.hostname.toUpperCase()}`, 44, 92);

    // Main Member Fields
    const fg = isDark ? '#F8FAFC' : '#0F172A';
    const sub = isDark ? '#94A3B8' : '#475569';

    ctx.fillStyle = sub;
    ctx.font = 'bold 16px monospace';
    ctx.fillText('NAMA LENGKAP / HANDLE', 44, 174);
    ctx.fillStyle = fg;
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText(fullName || 'Anggota Komunitas', 44, 218);
    ctx.fillStyle = accent || '#2563EB';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(`@${username.replace(/^@/, '')} · Gol. Darah ${bloodType}`, 44, 252);

    ctx.fillStyle = sub;
    ctx.font = 'bold 16px monospace';
    ctx.fillText('JABATAN / FAKSI & DOMISILI', 44, 310);
    ctx.fillStyle = fg;
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`${factionOrRole} — ${selectedLoc.label}`, 44, 346);

    ctx.fillStyle = sub;
    ctx.font = 'bold 16px monospace';
    ctx.fillText('MOTTO & LINK-IN-BIO', 44, 404);
    ctx.fillStyle = fg;
    ctx.font = 'italic 22px serif';
    ctx.fillText(`"${motto}"`, 44, 438);

    ctx.fillStyle = sub;
    ctx.font = '18px monospace';
    ctx.fillText(
      `IG: ${instagram || '-'}  |  X: ${twitter || '-'}  |  DC: ${discord || '-'}  |  GH: ${github || '-'}`,
      44,
      490
    );

    // Right QR Verification Box
    ctx.strokeStyle = accent || '#2563EB';
    ctx.lineWidth = 3;
    ctx.strokeRect(760, 165, 220, 220);

    // Deterministic QR Pattern Cells inside 775..965
    ctx.fillStyle = fg;
    for (let r = 0; r < 11; r++) {
      for (let c = 0; c < 11; c++) {
        const charCode = qrPayload.charCodeAt((r * 11 + c) % qrPayload.length);
        const isCorner =
          (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
        if (isCorner || (charCode + r * c) % 2 === 0) {
          ctx.fillRect(776 + c * 17, 181 + r * 17, 14, 14);
        }
      }
    }

    ctx.fillStyle = sub;
    ctx.font = 'bold 15px monospace';
    ctx.fillText('VERIFIED QR BIO', 804, 412);

    // Footer Strip
    ctx.fillStyle = isDark ? '#181E2C' : '#F1F5F9';
    ctx.fillRect(0, 560, 1040, 80);
    ctx.fillStyle = sub;
    ctx.font = '17px monospace';
    ctx.fillText(
      `Diterbitkan oleh ${site.name} (${site.hostname}) · Resolusi Cetak 1040×640 PNG`,
      44,
      606
    );

    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = `kartu-member-${serialNumber.toLowerCase()}.png`;
    link.click();
  };

  return (
    <section
      id={`sec-${block.id}`}
      data-testid={`tenant-block-member-card-${block.id}`}
      className="space-y-5"
    >
      <div>
        {(block.eyebrow || sectionPrefix) && (
          <p className="font-mono text-xs mb-1" style={{ color: accent }}>
            {sectionPrefix}
            {block.eyebrow ?? 'STUDIO KARTU MEMBER & QR LINK-IN-BIO'}
          </p>
        )}
        <h2 className="font-display text-2xl font-bold">{block.heading}</h2>
        {block.subheading && (
          <p className={`mt-1 text-sm ${mutedTextClass}`}>{block.subheading}</p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Member Card Customizer Form */}
        <div
          style={customSurface ? { backgroundColor: customSurface } : undefined}
          className={`lg:col-span-5 p-5 ${radiusClass} ${cardSurfaceClass} space-y-3`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-sm font-bold flex items-center gap-1.5">
              <CreditCard className="w-4 h-4" style={{ color: accent }} />
              <span>Formulir Identitas &amp; Link-in-Bio</span>
            </span>
            <button
              type="button"
              onClick={() => setSeqNum((n) => n + 1)}
              className="font-mono text-[11px] underline cursor-pointer"
              style={{ color: accent }}
            >
              Acak Seri Baru
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block text-[11px] font-semibold mb-1">
                Nama Lengkap
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-current/20 bg-transparent"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">
                Username (@handle)
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-current/20 bg-transparent font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">
                Jabatan / Faksi Komunitas
              </label>
              <input
                type="text"
                value={factionOrRole}
                onChange={(e) => setFactionOrRole(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-current/20 bg-transparent"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">
                Domisili (Nyata / Dunia Game)
              </label>
              <select
                aria-label="Pilih Domisili Kartu Member"
                value={locationCode}
                onChange={(e) => setLocationCode(e.target.value)}
                className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                  isDark
                    ? 'bg-[#161A23] border-slate-700 text-slate-100'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                {DEFAULT_COMMUNITY_LOCATIONS.map((loc) => (
                  <option key={loc.code} value={loc.code}>
                    {loc.label} {loc.isFictional ? '(Fiksi/Game)' : '(Nyata)'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold mb-1">
                Motto Singkat
              </label>
              <input
                type="text"
                value={motto}
                onChange={(e) => setMotto(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-current/20 bg-transparent"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">
                Gol. Darah
              </label>
              <select
                aria-label="Golongan Darah"
                value={bloodType}
                onChange={(e) => setBloodType(e.target.value)}
                className={`w-full px-2 py-1.5 rounded-lg border text-xs font-mono ${
                  isDark
                    ? 'bg-[#161A23] border-slate-700 text-slate-100'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                <option value="O">O</option>
                <option value="A">A</option>
                <option value="B">B</option>
                <option value="AB">AB</option>
              </select>
            </div>
          </div>

          {/* Link-in-Bio Social Handles */}
          <div className="pt-2 border-t border-current/10 space-y-2 text-xs">
            <div className="text-[11px] font-semibold opacity-80">
              Tautan Sosial Link-in-Bio (Disematkan ke QR Code Kartu):
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="Instagram (@user)"
                className="px-2.5 py-1.5 rounded-lg border border-current/20 bg-transparent font-mono text-[11px]"
              />
              <input
                type="text"
                value={twitter}
                onChange={(e) => setTwitter(e.target.value)}
                placeholder="X / Twitter (@user)"
                className="px-2.5 py-1.5 rounded-lg border border-current/20 bg-transparent font-mono text-[11px]"
              />
              <input
                type="text"
                value={discord}
                onChange={(e) => setDiscord(e.target.value)}
                placeholder="Discord Tag"
                className="px-2.5 py-1.5 rounded-lg border border-current/20 bg-transparent font-mono text-[11px]"
              />
              <input
                type="text"
                value={github}
                onChange={(e) => setGithub(e.target.value)}
                placeholder="GitHub Username"
                className="px-2.5 py-1.5 rounded-lg border border-current/20 bg-transparent font-mono text-[11px]"
              />
            </div>
          </div>

          <button
            type="button"
            data-testid={`download-member-card-png-${block.id}`}
            onClick={handleDownloadMemberCardPng}
            className={`w-full py-2.5 px-4 ${radiusClass} text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer`}
            style={{ backgroundColor: accent, color: accentTextColor }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Kartu Member PNG (1040×640)</span>
          </button>
        </div>

        {/* Right: Live 1040×640 Aspect Civic ID Card Preview */}
        <div className="lg:col-span-7">
          <div
            style={customSurface ? { backgroundColor: customSurface } : undefined}
            className={`rounded-2xl overflow-hidden border-2 shadow-lg ${cardSurfaceClass}`}
          >
            {/* Card Top Banner */}
            <div
              className="px-5 py-4 flex flex-wrap items-center justify-between gap-2"
              style={{ backgroundColor: accent, color: accentTextColor }}
            >
              <div>
                <div className="font-mono text-[10px] uppercase tracking-widest opacity-85">
                  OFFICIAL MEMBER IDENTIFICATION · {site.hostname}
                </div>
                <div className="font-display text-base sm:text-lg font-bold">
                  {site.name} — Kartu Tanda Anggota
                </div>
              </div>
              <div className="px-2.5 py-1 rounded bg-black/20 font-mono text-xs font-bold tabular-nums">
                {serialNumber}
              </div>
            </div>

            {/* Card Body */}
            <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
              <div className="sm:col-span-8 space-y-3">
                <div>
                  <div className="font-mono text-[10px] uppercase opacity-60">
                    Nama Anggota &amp; Handle
                  </div>
                  <div className="font-display text-xl sm:text-2xl font-bold leading-tight">
                    {fullName}
                  </div>
                  <div
                    className="font-mono text-xs font-bold mt-0.5"
                    style={{ color: accent }}
                  >
                    @{username.replace(/^@/, '')} · Gol. Darah {bloodType}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="font-mono text-[10px] uppercase opacity-60">
                      Faksi / Jabatan
                    </div>
                    <div className="text-xs font-semibold">{factionOrRole}</div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase opacity-60">
                      Domisili ({selectedLoc.isFictional ? 'Dunia Game' : 'Kota Nyata'})
                    </div>
                    <div className="text-xs font-semibold">{selectedLoc.label}</div>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-current/[0.04] border border-current/10 text-xs italic">
                  &ldquo;{motto}&rdquo;
                </div>

                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                  {instagram && (
                    <span className="px-2 py-0.5 rounded border border-current/15">
                      IG: {instagram}
                    </span>
                  )}
                  {twitter && (
                    <span className="px-2 py-0.5 rounded border border-current/15">
                      X: {twitter}
                    </span>
                  )}
                  {discord && (
                    <span className="px-2 py-0.5 rounded border border-current/15">
                      DC: {discord}
                    </span>
                  )}
                  {github && (
                    <span className="px-2 py-0.5 rounded border border-current/15">
                      GH: {github}
                    </span>
                  )}
                </div>
              </div>

              {/* QR Link-in-Bio Preview Matrix */}
              <div className="sm:col-span-4 flex flex-col items-center justify-center p-3 rounded-xl border border-current/15 bg-current/[0.02]">
                <QrCode className="w-24 h-24" style={{ color: accent }} />
                <span className="mt-1.5 font-mono text-[10px] font-bold text-center">
                  QR LINK-IN-BIO
                </span>
                <span className="font-mono text-[9px] opacity-65 text-center truncate max-w-full">
                  {website}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ============================================================================
// 6. REPUBLIK JOMOKERTO HYBRID PIN MAP BLOCK (Store Locator + Community Atlas)
// ============================================================================

function HybridPinMapBlockView({
  block,
  site,
  sectionPrefix = '',
  accent,
  accentTextColor,
  radiusClass,
  cardSurfaceClass,
  mutedTextClass,
  customSurface,
}: InteractiveBlockProps) {
  const initialPins: SiteBlockItem[] =
    block.items && block.items.length > 0
      ? block.items
      : [
          {
            id: 'pin_1',
            title: `Markas Utama ${site.name}`,
            meta: 'Store Locator · Cabang Utama',
            description:
              'Lokasi layanan utama yang dapat dikunjungi langsung lengkap dengan petunjuk arah.',
            pinLat: -7.406,
            pinLng: 111.446,
            pinXPercent: 34,
            pinYPercent: 46,
            pinCategory: 'Pusat Layanan',
          },
          {
            id: 'pin_2',
            title: 'Titik Kopdar & Alun-Alun Komunitas',
            meta: 'Denah Komunitas · Zona Kreatif',
            description:
              'Titik kumpul komunitas akhir pekan, diskusi terbuka, dan pameran karya anggota.',
            pinLat: -7.7956,
            pinLng: 110.3695,
            pinXPercent: 68,
            pinYPercent: 58,
            pinCategory: 'Titik Komunitas',
          },
        ];

  const [pins, setPins] = useState<SiteBlockItem[]>(initialPins);
  const [mapMode, setMapMode] = useState<'store_locator' | 'community_atlas'>(
    block.mapMode === 'community_atlas' ? 'community_atlas' : 'store_locator'
  );
  const [activePinId, setActivePinId] = useState<string>(initialPins[0]?.id || 'pin_1');
  const [newPinTitle, setNewPinTitle] = useState('');
  const [newPinDesc, setNewPinDesc] = useState('');
  const [newPinCategory, setNewPinCategory] = useState('Titik Komunitas');

  const activePin = pins.find((p) => p.id === activePinId) || pins[0];

  const handleAddCommunityPin = () => {
    if (!newPinTitle.trim()) return;
    const nextPin: SiteBlockItem = {
      id: `pin_${Date.now()}`,
      title: newPinTitle.trim(),
      meta: `${newPinCategory} · Pin Pengunjung`,
      description:
        newPinDesc.trim() || `Titik lokasi yang ditandai pada peta ${site.name}.`,
      pinLat: -7.25 + (pins.length * 0.12),
      pinLng: 112.75 - (pins.length * 0.15),
      pinXPercent: 20 + ((pins.length * 23) % 65),
      pinYPercent: 25 + ((pins.length * 19) % 55),
      pinCategory: newPinCategory,
    };
    setPins((prev) => [...prev, nextPin]);
    setActivePinId(nextPin.id);
    setNewPinTitle('');
    setNewPinDesc('');
  };

  return (
    <section
      id={`sec-${block.id}`}
      data-testid={`tenant-block-hybrid-map-${block.id}`}
      className="space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          {(block.eyebrow || sectionPrefix) && (
            <p className="font-mono text-xs mb-1" style={{ color: accent }}>
              {sectionPrefix}
              {block.eyebrow ?? 'PETA PIN INTERAKTIF HYBRID'}
            </p>
          )}
          <h2 className="font-display text-2xl font-bold">{block.heading}</h2>
          {block.subheading && (
            <p className={`mt-1 text-sm ${mutedTextClass}`}>{block.subheading}</p>
          )}
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-current/15 bg-current/[0.03] text-xs">
          <button
            type="button"
            onClick={() => setMapMode('store_locator')}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
              mapMode === 'store_locator' ? 'shadow-xs' : 'opacity-70'
            }`}
            style={
              mapMode === 'store_locator'
                ? { backgroundColor: accent, color: accentTextColor }
                : undefined
            }
          >
            Lokasi Toko (Koordinat Nyata)
          </button>
          <button
            type="button"
            onClick={() => setMapMode('community_atlas')}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
              mapMode === 'community_atlas' ? 'shadow-xs' : 'opacity-70'
            }`}
            style={
              mapMode === 'community_atlas'
                ? { backgroundColor: accent, color: accentTextColor }
                : undefined
            }
          >
            Atlas &amp; Denah Komunitas
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Interactive Map / Atlas Board */}
        <div
          style={customSurface ? { backgroundColor: customSurface } : undefined}
          className={`lg:col-span-7 p-4 ${radiusClass} ${cardSurfaceClass} space-y-3`}
        >
          <div className="relative w-full h-72 rounded-xl overflow-hidden border border-current/15 bg-gradient-to-br from-blue-500/10 via-emerald-500/5 to-indigo-500/10">
            {/* Grid Lines Overlay */}
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
                backgroundSize: '36px 36px',
              }}
            />

            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/65 text-white font-mono text-[10px]">
              {mapMode === 'store_locator'
                ? `MODE GPS KOORDINAT NYATA · ${pins.length} TITIK`
                : `ATLAS DENAH INTERAKTIF · ${pins.length} PIN AKTIF`}
            </div>

            {pins.map((pin, idx) => {
              const x = pin.pinXPercent ?? 25 + ((idx * 25) % 60);
              const y = pin.pinYPercent ?? 30 + ((idx * 20) % 50);
              const isSelected = pin.id === activePin?.id;
              return (
                <button
                  key={pin.id}
                  type="button"
                  onClick={() => setActivePinId(pin.id)}
                  style={{ left: `${x}%`, top: `${y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full font-mono text-[11px] font-bold flex items-center gap-1 shadow-md transition-transform cursor-pointer ${
                    isSelected ? 'scale-110 ring-2 ring-white' : 'opacity-85 hover:scale-105'
                  }`}
                >
                  <span
                    className="px-2 py-0.5 rounded-full inline-flex items-center gap-1"
                    style={{ backgroundColor: accent, color: accentTextColor }}
                  >
                    <MapPin className="w-3 h-3" />
                    <span>{pin.title}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Pin Inspector Strip */}
          {activePin && (
            <div className="p-3.5 rounded-xl border border-current/15 bg-current/[0.03] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="font-mono text-[11px] font-bold" style={{ color: accent }}>
                  {activePin.meta || activePin.pinCategory || 'TITIK LOKASI'}
                  {typeof activePin.pinLat === 'number' &&
                    typeof activePin.pinLng === 'number' &&
                    ` · GPS (${activePin.pinLat.toFixed(4)}, ${activePin.pinLng.toFixed(4)})`}
                </div>
                <div className="font-display text-base font-bold">{activePin.title}</div>
                <p className={`text-xs ${mutedTextClass}`}>{activePin.description}</p>
              </div>

              {typeof activePin.pinLat === 'number' &&
                typeof activePin.pinLng === 'number' && (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${activePin.pinLat}&mlon=${activePin.pinLng}#map=15/${activePin.pinLat}/${activePin.pinLng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`px-3 py-2 ${radiusClass} text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0`}
                    style={{ backgroundColor: accent, color: accentTextColor }}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka Peta Rute</span>
                  </a>
                )}
            </div>
          )}
        </div>

        {/* Right: Pin Directory & Add New Community Pin */}
        <div
          style={customSurface ? { backgroundColor: customSurface } : undefined}
          className={`lg:col-span-5 p-5 ${radiusClass} ${cardSurfaceClass} space-y-3.5`}
        >
          <div className="font-display text-sm font-bold">
            Daftar Titik Pin ({pins.length})
          </div>
          <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
            {pins.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePinId(p.id)}
                className={`w-full text-left p-2.5 rounded-xl border text-xs transition-colors cursor-pointer ${
                  p.id === activePin?.id
                    ? 'border-current/40 bg-current/[0.06] font-semibold'
                    : 'border-current/10 hover:border-current/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span>{p.title}</span>
                  <span className="font-mono text-[10px] opacity-70">
                    {p.pinCategory || 'Lokasi'}
                  </span>
                </div>
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-current/10 space-y-2 text-xs">
            <div className="font-semibold">
              + Tandai Titik Pin Baru di Peta Situs
            </div>
            <input
              type="text"
              value={newPinTitle}
              onChange={(e) => setNewPinTitle(e.target.value)}
              placeholder="Nama Tempat / Cabang / Pos Komunitas"
              className="w-full px-3 py-1.5 rounded-lg border border-current/20 bg-transparent"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={newPinCategory}
                onChange={(e) => setNewPinCategory(e.target.value)}
                placeholder="Kategori Pin"
                className="px-2.5 py-1.5 rounded-lg border border-current/20 bg-transparent"
              />
              <input
                type="text"
                value={newPinDesc}
                onChange={(e) => setNewPinDesc(e.target.value)}
                placeholder="Catatan singkat"
                className="px-2.5 py-1.5 rounded-lg border border-current/20 bg-transparent"
              />
            </div>
            <button
              type="button"
              data-testid={`add-hybrid-map-pin-${block.id}`}
              onClick={handleAddCommunityPin}
              className={`w-full py-2 px-3 ${radiusClass} text-xs font-semibold cursor-pointer`}
              style={{ backgroundColor: accent, color: accentTextColor }}
            >
              + Tambah Pin Lokasi
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function renderOptionalInteractiveBlock(props: InteractiveBlockProps) {
  switch (props.block.type) {
    case 'flipbook':
      return <FlipbookCatalogBlockView key={props.block.id} {...props} />;
    case 'quiz':
      return <InteractiveQuizBlockView key={props.block.id} {...props} />;
    case 'booking':
      return <ServiceBookingLightboxBlockView key={props.block.id} {...props} />;
    case 'calendar_downloads':
      return <CalendarDownloadsBlockView key={props.block.id} {...props} />;
    case 'member_card':
      return <MemberCardStudioBlockView key={props.block.id} {...props} />;
    case 'hybrid_map':
      return <HybridPinMapBlockView key={props.block.id} {...props} />;
    default:
      return null;
  }
}

// ============================================================================
// 5. OPT-IN PUBLIC TENANT WIDGETS (Reader Reviews 1-5 Stars & Support Tickets TKT-...)
//    Rendered ONLY when enabled by the site owner in site.addonsConfig!
// ============================================================================

export function SitePublicOptInWidgets({
  site,
  accent,
  accentTextColor,
  radiusClass,
  cardSurfaceClass,
  mutedTextClass,
  customSurface,
}: {
  site: SiteProject;
  accent: string;
  accentTextColor: string;
  radiusClass: string;
  cardSurfaceClass: string;
  mutedTextClass: string;
  customSurface?: string;
}) {
  const addons = normalizeSiteAddonsConfig(site.addonsConfig, site);

  const [localReviews, setLocalReviews] = useState<SiteReaderReviewEntry[]>(
    addons.readerReviews.entries
  );
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [visitorReplyByReview, setVisitorReplyByReview] = useState<
    Record<string, string>
  >({});

  const [localTickets, setLocalTickets] = useState<SiteSupportTicketEntry[]>(
    addons.supportTickets.tickets
  );
  const [ticketName, setTicketName] = useState('');
  const [ticketContact, setTicketContact] = useState('');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [createdTicketCode, setCreatedTicketCode] = useState<string | null>(null);

  // Opt-In Module 3: Republik Jomokerto Image-Only Community Timeline (CDN-Safe MIME Guard)
  const timelineCfg = addons.communityTimeline ?? {
    enabled: false,
    heading: `Dinding Komunitas & Galeri ${site.name}`,
    allowVisitorPosts: true,
    posts: [],
  };
  const [timelinePosts, setTimelinePosts] = useState<CommunityTimelinePost[]>(
    timelineCfg.posts
  );
  const [tlAuthor, setTlAuthor] = useState('');
  const [tlCaption, setTlCaption] = useState('');
  const [tlLocation, setTlLocation] = useState('NGAWI');
  const [tlMimeError, setTlMimeError] = useState<string | null>(null);
  const [tlImageUrl, setTlImageUrl] = useState(
    'https://picsum.photos/seed/jmk-feed/800/500'
  );
  const [tlImageMime, setTlImageMime] = useState('image/webp');

  // Opt-In Module 4: Republik Jomokerto Multi-Channel Community Chat (#channel)
  const chatCfg = addons.communityChat ?? {
    enabled: false,
    heading: `Ruang Obrolan Komunitas ${site.name}`,
    channels: ['alun-alun-umum', 'tanya-layanan', 'mabar-komunitas'],
    messages: [],
  };
  const [activeChannel, setActiveChannel] = useState<string>(
    chatCfg.channels[0] || 'alun-alun-umum'
  );
  const [chatMessages, setChatMessages] = useState<CommunityChatMessage[]>(
    chatCfg.messages
  );
  const [chatSender, setChatSender] = useState('');
  const [chatText, setChatText] = useState('');

  if (
    !addons.readerReviews.enabled &&
    !addons.supportTickets.enabled &&
    !timelineCfg.enabled &&
    !chatCfg.enabled
  ) {
    return null;
  }

  const handleAddVisitorReview = () => {
    if (!reviewComment.trim()) return;
    const nextEntry: SiteReaderReviewEntry = {
      id: `rev_vis_${localReviews.length + 1}`,
      authorName: reviewAuthor.trim() || 'Pengunjung Situs',
      rating: reviewRating,
      comment: reviewComment.trim(),
      createdAt: new Date().toISOString(),
      replies: [],
    };
    setLocalReviews((prev) => [nextEntry, ...prev]);
    setReviewAuthor('');
    setReviewComment('');
  };

  const handleAddVisitorReply = (reviewId: string) => {
    const text = (visitorReplyByReview[reviewId] || '').trim();
    if (!text) return;
    setLocalReviews((prev) =>
      prev.map((r) =>
        r.id === reviewId
          ? {
              ...r,
              replies: [
                ...r.replies,
                {
                  id: `rep_v_${r.replies.length + 1}`,
                  authorName: 'Pembaca',
                  isOwner: false,
                  comment: text,
                  createdAt: new Date().toISOString(),
                },
              ],
            }
          : r
      )
    );
    setVisitorReplyByReview((prev) => ({ ...prev, [reviewId]: '' }));
  };

  const handleCreateSupportTicket = () => {
    if (!ticketSubject.trim() || !ticketMessage.trim()) return;
    const code = generateSupportTicketNumber(site.hostname);
    const nextTicket: SiteSupportTicketEntry = {
      ticketId: code,
      visitorName: ticketName.trim() || 'Pengunjung',
      visitorContact: ticketContact.trim() || '-',
      category: 'general',
      subject: ticketSubject.trim(),
      message: ticketMessage.trim(),
      status: 'open',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setLocalTickets((prev) => [nextTicket, ...prev]);
    setCreatedTicketCode(code);
    setTicketSubject('');
    setTicketMessage('');
  };

  const avgRating =
    localReviews.length > 0
      ? (
          localReviews.reduce((acc, r) => acc + r.rating, 0) / localReviews.length
        ).toFixed(1)
      : '5.0';

  return (
    <div className="space-y-8 pt-6 border-t border-current/10">
      {/* OPT-IN MODULE 1: READER STAR REVIEWS & NESTED COMMENTS */}
      {addons.readerReviews.enabled && (
        <section
          data-testid="public-reader-reviews-section"
          style={customSurface ? { backgroundColor: customSurface } : undefined}
          className={`p-5 sm:p-6 ${radiusClass} ${cardSurfaceClass} space-y-5`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold">
                {addons.readerReviews.heading}
              </h3>
              <p className={`text-xs ${mutedTextClass}`}>
                Bagikan pengalaman atau tanggapan Anda untuk {site.name}.
              </p>
            </div>
            <div className="font-mono text-sm font-bold text-amber-500 tabular-nums">
              ★ {avgRating} / 5.0 ({localReviews.length} Ulasan)
            </div>
          </div>

          {/* Submit New Review Form */}
          <div className="p-4 rounded-xl border border-current/15 bg-current/[0.02] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              <div className="sm:col-span-6">
                <input
                  type="text"
                  value={reviewAuthor}
                  onChange={(e) => setReviewAuthor(e.target.value)}
                  placeholder="Nama Anda"
                  className="w-full px-3 py-1.5 rounded-lg border border-current/20 bg-transparent text-xs"
                />
              </div>
              <div className="sm:col-span-6 flex items-center gap-1.5 text-xs">
                <span className="font-semibold mr-1">Rating:</span>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className={`px-2 py-1 rounded border text-xs font-mono font-bold cursor-pointer tabular-nums ${
                      reviewRating >= star
                        ? 'border-amber-500 text-amber-500 bg-amber-500/10'
                        : 'border-current/20 opacity-50'
                    }`}
                  >
                    {star}★
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Tulis ulasan atau komentar Anda..."
                className="flex-1 px-3 py-2 rounded-lg border border-current/20 bg-transparent text-xs"
              />
              <button
                type="button"
                data-testid="submit-public-review-btn"
                onClick={handleAddVisitorReview}
                className={`px-4 py-2 ${radiusClass} text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer`}
                style={{ backgroundColor: accent, color: accentTextColor }}
              >
                <Send className="w-3.5 h-3.5" />
                <span>Kirim Ulasan</span>
              </button>
            </div>
          </div>

          {/* Review List with Nested Replies */}
          <div className="space-y-3">
            {localReviews.map((rev) => (
              <div
                key={rev.id}
                className="p-4 rounded-xl border border-current/10 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold">{rev.authorName}</span>
                  <span className="font-mono text-amber-500 font-bold tabular-nums">
                    {'★'.repeat(rev.rating)} ({rev.rating}/5)
                  </span>
                </div>
                <p className="text-xs sm:text-sm leading-relaxed">{rev.comment}</p>

                {rev.replies.length > 0 && (
                  <div className="pl-3.5 border-l-2 border-current/20 space-y-1.5 pt-1">
                    {rev.replies.map((rep) => (
                      <div key={rep.id} className="text-xs">
                        <span
                          className="font-semibold"
                          style={rep.isOwner ? { color: accent } : undefined}
                        >
                          {rep.authorName}
                          {rep.isOwner ? ' (Pemilik Situs)' : ''}:
                        </span>{' '}
                        <span className="opacity-85">{rep.comment}</span>
                      </div>
                    ))}
                  </div>
                )}

                {addons.readerReviews.allowReplies && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={visitorReplyByReview[rev.id] || ''}
                      onChange={(e) =>
                        setVisitorReplyByReview((prev) => ({
                          ...prev,
                          [rev.id]: e.target.value,
                        }))
                      }
                      placeholder="Balas komentar ini..."
                      className="flex-1 px-2.5 py-1 rounded-lg border border-current/15 bg-transparent text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddVisitorReply(rev.id)}
                      className="px-2.5 py-1 rounded-lg border border-current/20 text-[11px] font-semibold cursor-pointer"
                    >
                      Balas
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* OPT-IN MODULE 2: CUSTOMER SUPPORT TICKET TRACKER (TKT-...) */}
      {addons.supportTickets.enabled && (
        <section
          data-testid="public-support-tickets-section"
          style={customSurface ? { backgroundColor: customSurface } : undefined}
          className={`p-5 sm:p-6 ${radiusClass} ${cardSurfaceClass} space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <LifeBuoy className="w-4 h-4" style={{ color: accent }} />
                <h3 className="font-display text-lg font-bold">
                  {addons.supportTickets.departmentLabel}
                </h3>
              </div>
              <p className={`text-xs ${mutedTextClass}`}>
                {addons.supportTickets.slaNote}
              </p>
            </div>
            <span className="font-mono text-xs opacity-75 tabular-nums">
              {localTickets.length} Tiket Tercatat
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 space-y-2.5">
              <div className="text-xs font-bold">Buat Tiket Bantuan Baru</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={ticketName}
                  onChange={(e) => setTicketName(e.target.value)}
                  placeholder="Nama Anda"
                  className="w-full px-3 py-1.5 rounded-lg border border-current/20 bg-transparent text-xs"
                />
                <input
                  type="text"
                  value={ticketContact}
                  onChange={(e) => setTicketContact(e.target.value)}
                  placeholder="No. WA / Email"
                  className="w-full px-3 py-1.5 rounded-lg border border-current/20 bg-transparent font-mono text-xs"
                />
              </div>
              <input
                type="text"
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                placeholder="Subjek Pertanyaan / Kendala Pesanan"
                className="w-full px-3 py-1.5 rounded-lg border border-current/20 bg-transparent text-xs"
              />
              <textarea
                rows={2}
                value={ticketMessage}
                onChange={(e) => setTicketMessage(e.target.value)}
                placeholder="Jelaskan detail pertanyaan atau nomor pesanan Anda..."
                className="w-full p-2.5 rounded-lg border border-current/20 bg-transparent text-xs"
              />
              <button
                type="button"
                data-testid="submit-public-ticket-btn"
                onClick={handleCreateSupportTicket}
                className={`px-4 py-2 ${radiusClass} text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer`}
                style={{ backgroundColor: accent, color: accentTextColor }}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Terbitkan Tiket Bantuan</span>
              </button>

              {createdTicketCode && (
                <div className="p-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs font-mono">
                  Tiket berhasil dibuat dengan nomor pelacakan:{' '}
                  <strong className="tabular-nums">{createdTicketCode}</strong>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 space-y-2">
              <div className="text-xs font-bold">Status Tiket &amp; Tanggapan Resmi</div>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {localTickets.map((tkt) => (
                  <div
                    key={tkt.ticketId}
                    className="p-3 rounded-xl border border-current/10 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono">
                      <span className="font-bold tabular-nums" style={{ color: accent }}>
                        {tkt.ticketId}
                      </span>
                      <span className="uppercase text-[10px] font-bold">
                        {tkt.status}
                      </span>
                    </div>
                    <div className="font-semibold">{tkt.subject}</div>
                    {tkt.ownerReply && (
                      <div className="pt-1 text-[11px] opacity-85">
                        <strong>Balasan Admin:</strong> {tkt.ownerReply}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* OPT-IN MODULE 3: REPUBLIK JOMOKERTO IMAGE-ONLY COMMUNITY TIMELINE (CDN-SAFE MIME GUARD) */}
      {timelineCfg.enabled && (
        <section
          data-testid="public-community-timeline-section"
          style={customSurface ? { backgroundColor: customSurface } : undefined}
          className={`p-5 sm:p-6 ${radiusClass} ${cardSurfaceClass} space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold">{timelineCfg.heading}</h3>
              <p className={`text-xs ${mutedTextClass}`}>
                Dinding berbagi foto &amp; kabar komunitas (ramah CDN: hanya menerima format gambar JPEG, PNG, WebP, GIF, AVIF, SVG ≤ 10 MB).
              </p>
            </div>
            <span className="font-mono text-xs opacity-75">
              {timelinePosts.length} Unggahan Gambar
            </span>
          </div>

          {timelineCfg.allowVisitorPosts && (
            <div className="p-4 rounded-xl border border-current/15 bg-current/[0.02] space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={tlAuthor}
                  onChange={(e) => setTlAuthor(e.target.value)}
                  placeholder="Nama / Handle Anda"
                  className="px-3 py-1.5 rounded-lg border border-current/20 bg-transparent"
                />
                <input
                  type="text"
                  value={tlLocation}
                  onChange={(e) => setTlLocation(e.target.value)}
                  placeholder="Lokasi (mis. NGAWI / Sumeru)"
                  className="px-3 py-1.5 rounded-lg border border-current/20 bg-transparent"
                />
                <label className="px-3 py-1.5 rounded-lg border border-current/20 bg-transparent inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                  <ImagePlus className="w-3.5 h-3.5" style={{ color: accent }} />
                  <span className="truncate">Pilih File Gambar (CDN-Safe)</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/svg+xml"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const check = validateCdnSafeCommunityImageMime(f.type, f.size);
                      if (!check.allowed) {
                        setTlMimeError(check.reason ?? 'Format file ditolak.');
                        return;
                      }
                      setTlMimeError(null);
                      setTlImageMime(f.type);
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          setTlImageUrl(reader.result);
                        }
                      };
                      reader.readAsDataURL(f);
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              {tlMimeError && (
                <div className="p-2.5 rounded-lg border border-red-500/40 bg-red-500/10 text-red-500 text-xs">
                  {tlMimeError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={tlCaption}
                  onChange={(e) => setTlCaption(e.target.value)}
                  placeholder="Tulis cerita singkat bersama unggahan gambar ini..."
                  className="flex-1 px-3 py-2 rounded-lg border border-current/20 bg-transparent"
                />
                <button
                  type="button"
                  data-testid="submit-community-timeline-btn"
                  onClick={() => {
                    if (!tlCaption.trim()) return;
                    const nextPost: CommunityTimelinePost = {
                      id: `tl_${Date.now()}`,
                      authorName: tlAuthor.trim() || 'Warga Komunitas',
                      authorBadge: 'Member Terverifikasi',
                      locationLabel: tlLocation.trim() || 'NGAWI',
                      caption: tlCaption.trim(),
                      imageUrl: tlImageUrl,
                      imageMimeType: tlImageMime,
                      likesCount: 1,
                      createdAt: new Date().toISOString(),
                    };
                    setTimelinePosts((prev) => [nextPost, ...prev]);
                    setTlCaption('');
                  }}
                  className={`px-4 py-2 ${radiusClass} text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0`}
                  style={{ backgroundColor: accent, color: accentTextColor }}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Unggah ke Timeline</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {timelinePosts.map((post) => (
              <div
                key={post.id}
                className="rounded-xl border border-current/15 overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.imageUrl}
                    alt={post.caption}
                    referrerPolicy="no-referrer"
                    className="w-full h-44 object-cover"
                  />
                  <div className="p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono opacity-75">
                      <span>
                        <strong>{post.authorName}</strong> · {post.locationLabel}
                      </span>
                      <span>{post.imageMimeType.replace('image/', '').toUpperCase()}</span>
                    </div>
                    <p className="text-xs leading-relaxed">{post.caption}</p>
                  </div>
                </div>
                <div className="px-3.5 py-2 border-t border-current/10 flex items-center justify-between text-xs">
                  <span className="font-mono text-[10px] opacity-65">{post.authorBadge}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setTimelinePosts((prev) =>
                        prev.map((p) =>
                          p.id === post.id ? { ...p, likesCount: p.likesCount + 1 } : p
                        )
                      )
                    }
                    className="inline-flex items-center gap-1 font-mono text-xs font-bold cursor-pointer"
                    style={{ color: accent }}
                  >
                    <Heart className="w-3.5 h-3.5" />
                    <span>{post.likesCount}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* OPT-IN MODULE 4: REPUBLIK JOMOKERTO MULTI-CHANNEL COMMUNITY CHAT (#channel) */}
      {chatCfg.enabled && (
        <section
          data-testid="public-community-chat-section"
          style={customSurface ? { backgroundColor: customSurface } : undefined}
          className={`p-5 sm:p-6 ${radiusClass} ${cardSurfaceClass} space-y-4`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold">{chatCfg.heading}</h3>
              <p className={`text-xs ${mutedTextClass}`}>
                Pilih kanal diskusi komunitas di bawah untuk berbincang langsung.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {chatCfg.channels.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setActiveChannel(ch)}
                  className={`px-2.5 py-1 rounded-lg font-mono text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    activeChannel === ch ? '' : 'border border-current/15 opacity-75'
                  }`}
                  style={
                    activeChannel === ch
                      ? { backgroundColor: accent, color: accentTextColor }
                      : undefined
                  }
                >
                  <Hash className="w-3 h-3" />
                  <span>{ch}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-current/15 bg-current/[0.02] space-y-2 max-h-56 overflow-y-auto">
            {chatMessages
              .filter((m) => m.channel === activeChannel)
              .map((msg) => (
                <div
                  key={msg.id}
                  className="p-2.5 rounded-lg border border-current/10 text-xs flex items-start justify-between gap-2"
                >
                  <div>
                    <span className="font-bold" style={{ color: accent }}>
                      {msg.senderName}
                    </span>{' '}
                    <span className="font-mono text-[10px] opacity-65">
                      [{msg.senderRole}]
                    </span>
                    <p className="mt-0.5 leading-relaxed">{msg.message}</p>
                  </div>
                  <span className="font-mono text-[10px] opacity-50 shrink-0">
                    #{msg.channel}
                  </span>
                </div>
              ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2 text-xs">
            <input
              type="text"
              value={chatSender}
              onChange={(e) => setChatSender(e.target.value)}
              placeholder="Nama Anda"
              className="sm:w-40 px-3 py-2 rounded-lg border border-current/20 bg-transparent"
            />
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={`Kirim pesan ke #${activeChannel}...`}
              className="flex-1 px-3 py-2 rounded-lg border border-current/20 bg-transparent"
            />
            <button
              type="button"
              data-testid="submit-community-chat-btn"
              onClick={() => {
                if (!chatText.trim()) return;
                const nextMsg: CommunityChatMessage = {
                  id: `chat_${Date.now()}`,
                  channel: activeChannel,
                  senderName: chatSender.trim() || 'Pengunjung',
                  senderRole: 'Member',
                  message: chatText.trim(),
                  createdAt: new Date().toISOString(),
                };
                setChatMessages((prev) => [...prev, nextMsg]);
                setChatText('');
              }}
              className={`px-4 py-2 ${radiusClass} text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0`}
              style={{ backgroundColor: accent, color: accentTextColor }}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Kirim ke #{activeChannel}</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
