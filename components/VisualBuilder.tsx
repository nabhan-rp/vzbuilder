'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Monitor,
  Plus,
  Settings,
  ShoppingBag,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import { getAllowedDomainsForService, sanitizeSlug } from '@/lib/domainRules';
import type {
  BlockType,
  BlogPost,
  Language,
  MarketplaceProduct,
  SiteBlock,
  SiteProject,
  WildcardRootDomain,
} from '@/lib/types';
import { TenantSiteRenderer } from './TenantSiteRenderer';

interface VisualBuilderProps {
  lang: Language;
  site: SiteProject;
  onChangeSite: (updated: SiteProject) => void;
  onSaveSite: (updated: SiteProject) => Promise<void>;
  onSchedulePost: (site: SiteProject, title: string, content: string, isProduct: boolean) => void;
}

const BLOCK_TEMPLATES: Array<{ type: BlockType; label: string }> = [
  { type: 'hero', label: 'Hero Banner' },
  { type: 'features', label: 'Features Grid' },
  { type: 'catalog', label: 'Product Catalog' },
  { type: 'blog_feed', label: 'Blog Feed' },
  { type: 'pricing', label: 'Pricing Plans' },
  { type: 'faq', label: 'FAQ Accordion' },
  { type: 'cta', label: 'Call to Action' },
  { type: 'richtext', label: 'Rich Text / MD' },
];

const ACCENT_PRESETS = ['#2563EB', '#0F766E', '#4F46E5', '#B45309', '#BE123C', '#0F172A'];

type StudioTab = 'canvas' | 'posts' | 'products' | 'settings';

function createNewSiteBlock(type: BlockType, hostname: string): SiteBlock {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return {
    id: `blk_${stamp}_${rand}`,
    type,
    visible: true,
    eyebrow: type.toUpperCase(),
    heading:
      type === 'hero'
        ? 'Judul Utama Halaman Anda'
        : type === 'faq'
          ? 'Pertanyaan yang Sering Diajukan'
          : type === 'pricing'
            ? 'Pilihan Paket Transparan'
            : type === 'catalog'
              ? 'Katalog Produk Pilihan'
              : type === 'blog_feed'
                ? 'Artikel & Pembaruan Terbaru'
                : 'Bagian Konten Baru',
    subheading: 'Sesuaikan teks dan tata letak dari panel inspektor di sebelah kanan.',
    ctaLabel: type === 'hero' || type === 'cta' ? 'Mulai Sekarang' : undefined,
    ctaHref: type === 'hero' || type === 'cta' ? '#' : undefined,
    body: type === 'richtext' ? 'Tulis konten paragraf atau catatan Markdown Anda di sini.' : undefined,
    alignment: type === 'cta' ? 'center' : 'left',
    items:
      type === 'features' || type === 'pricing' || type === 'faq'
        ? [
            {
              id: `it_${stamp}_1`,
              title: type === 'faq' ? 'Bagaimana cara kerja subdomain otomatis?' : 'Item Pertama',
              description:
                type === 'faq'
                  ? `Setiap publikasi tersinkron otomatis ke ${hostname} dengan SSL aktif.`
                  : 'Deskripsi ringkas poin utama atau fitur produk Anda.',
              meta: type === 'pricing' ? 'Rp 99.000' : 'Unggulan',
            },
            {
              id: `it_${stamp}_2`,
              title: type === 'faq' ? 'Apakah mendukung auto-posting?' : 'Item Kedua',
              description:
                type === 'faq'
                  ? 'Ya, jadwalkan artikel atau peluncuran produk agar terbit otomatis sesuai jadwal.'
                  : 'Penjelasan tambahan yang ringkas dan jelas.',
              meta: type === 'pricing' ? 'Rp 249.000' : 'Cepat',
            },
          ]
        : undefined,
  };
}

export function VisualBuilder({
  lang,
  site,
  onChangeSite,
  onSaveSite,
  onSchedulePost,
}: VisualBuilderProps) {
  const [studioTab, setStudioTab] = useState<StudioTab>(
    site.service === 'blog' ? 'posts' : site.service === 'business' ? 'products' : 'canvas'
  );
  const [selectedBlockId, setSelectedBlockId] = useState<string>(site.blocks[0]?.id ?? '');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  // Blog Post Composer state
  const [postTitle, setPostTitle] = useState('');
  const [postExcerpt, setPostExcerpt] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postTags, setPostTags] = useState('go-blog, artikel');

  // Marketplace Product Composer state
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodCategory, setProdCategory] = useState('Produk Baru');
  const [prodPrice, setProdPrice] = useState('75000');
  const [prodStock, setProdStock] = useState('25');
  const [prodSummary, setProdSummary] = useState('');

  const selectedBlock =
    site.blocks.find((b) => b.id === selectedBlockId) ?? site.blocks[0] ?? null;

  const domainRules = getAllowedDomainsForService(site.service, site.accountMode);

  const updateBlocks = (nextBlocks: SiteBlock[]) => {
    onChangeSite({ ...site, blocks: nextBlocks });
  };

  const addBlock = (type: BlockType) => {
    const newBlock = createNewSiteBlock(type, site.hostname);
    const nextBlocks = [...site.blocks, newBlock];
    updateBlocks(nextBlocks);
    setSelectedBlockId(newBlock.id);
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= site.blocks.length) return;
    const copy = [...site.blocks];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    updateBlocks(copy);
  };

  const updateSelectedBlock = (patch: Partial<SiteBlock>) => {
    if (!selectedBlock) return;
    updateBlocks(
      site.blocks.map((b) => (b.id === selectedBlock.id ? { ...b, ...patch } : b))
    );
  };

  const handleAddBlogPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (postTitle.trim().length < 3 || postContent.trim().length < 5) return;
    const nowIso = new Date().toISOString();
    const newPost: BlogPost = {
      id: `post_${Date.now()}`,
      slug: sanitizeSlug(postTitle) || `post-${Date.now()}`,
      title: postTitle.trim(),
      excerpt: postExcerpt.trim() || postContent.trim().slice(0, 150),
      content: postContent.trim(),
      authorName: site.ownerEmail.split('@')[0] || 'author',
      tags: postTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      status: 'published',
      publishedAt: nowIso,
      scheduledAt: null,
      source: 'manual',
      updatedAt: nowIso,
    };
    const updated: SiteProject = { ...site, posts: [newPost, ...site.posts] };
    onChangeSite(updated);
    await onSaveSite(updated);
    setPostTitle('');
    setPostExcerpt('');
    setPostContent('');
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (prodName.trim().length < 2) return;
    const nowIso = new Date().toISOString();
    const newProduct: MarketplaceProduct = {
      id: `prod_${Date.now()}`,
      sku: prodSku.trim().toUpperCase() || `SKU-${Math.floor(100 + Math.random() * 899)}`,
      name: prodName.trim(),
      category: prodCategory.trim() || 'Umum',
      priceIdr: Math.max(0, Number(prodPrice) || 0),
      stock: Math.max(0, Number(prodStock) || 0),
      summary: prodSummary.trim() || `Tersedia di ${site.hostname}.`,
      checkoutUrl: `https://${site.hostname}/#checkout`,
      qrisNote: 'QRIS Dinamis · VZ Business SaaS',
      status: 'active',
      featured: true,
      publishedAt: nowIso,
    };
    const updated: SiteProject = { ...site, products: [newProduct, ...site.products] };
    onChangeSite(updated);
    await onSaveSite(updated);
    setProdName('');
    setProdSku('');
    setProdSummary('');
  };

  const frameWidthClass =
    viewport === 'mobile'
      ? 'max-w-[390px]'
      : viewport === 'tablet'
        ? 'max-w-[768px]'
        : 'max-w-full';

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden">
      {/* Secondary Studio Mode Strip */}
      <div className="border-b border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] px-4 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#181C26]">
          <button
            type="button"
            onClick={() => setStudioTab('canvas')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              studioTab === 'canvas'
                ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{lang === 'id' ? 'Kanvas Visual' : 'Visual Canvas'}</span>
          </button>

          <button
            type="button"
            onClick={() => setStudioTab('posts')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              studioTab === 'posts'
                ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>
              {lang === 'id' ? 'Artikel Blog' : 'Blog Posts'} ({site.posts.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStudioTab('products')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              studioTab === 'products'
                ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>
              {lang === 'id' ? 'Katalog Produk' : 'Products'} ({site.products.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStudioTab('settings')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              studioTab === 'settings'
                ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{lang === 'id' ? 'Subdomain & SEO' : 'Subdomain & SEO'}</span>
          </button>
        </div>

        {studioTab === 'canvas' && (
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#181C26]">
            {(
              [
                ['desktop', Monitor, 'Desktop'],
                ['tablet', Tablet, 'Tablet'],
                ['mobile', Smartphone, 'Mobile'],
              ] as const
            ).map(([mode, Icon, label]) => (
              <button
                key={mode}
                type="button"
                aria-label={`Pratinjau ${label}`}
                onClick={() => setViewport(mode)}
                className={`p-1.5 rounded-md cursor-pointer ${
                  viewport === mode
                    ? 'bg-white dark:bg-[#232938] text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* STUDIO TAB 1: VISUAL CANVAS */}
      {studioTab === 'canvas' && (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          {/* Left Rail: Block List & Add Block */}
          <div className="lg:w-[240px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] overflow-y-auto p-4 space-y-5">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Struktur Blok ({site.blocks.length})
              </h3>
              <div className="space-y-1.5">
                {site.blocks.map((block, index) => {
                  const selected = selectedBlock?.id === block.id;
                  return (
                    <div
                      key={block.id}
                      className={`p-2.5 rounded-lg border transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                          : 'border-slate-200 dark:border-[#232732]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedBlockId(block.id)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="font-mono text-[10px] text-blue-600 dark:text-blue-400">
                            {block.type}
                          </div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {block.heading}
                          </div>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveBlock(index, -1)}
                            disabled={index === 0}
                            aria-label="Naikkan blok"
                            className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveBlock(index, 1)}
                            disabled={index === site.blocks.length - 1}
                            aria-label="Turunkan blok"
                            className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateBlocks(
                                site.blocks.map((b) =>
                                  b.id === block.id ? { ...b, visible: !b.visible } : b
                                )
                              )
                            }
                            aria-label={block.visible ? 'Sembunyikan blok' : 'Tampilkan blok'}
                            className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            {block.visible ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateBlocks(site.blocks.filter((b) => b.id !== block.id))
                            }
                            aria-label={`Hapus blok ${block.heading}`}
                            className="p-1 text-red-500 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-[#232732] space-y-2">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Tambah Blok Bagian
              </h3>
              <div className="grid grid-cols-2 gap-1.5">
                {BLOCK_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.type}
                    type="button"
                    onClick={() => addBlock(tpl.type)}
                    className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3 shrink-0" />
                    <span className="truncate">{tpl.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Center Live Preview Frame */}
          <div className="flex-1 min-w-0 bg-slate-100 dark:bg-[#080A0E] overflow-y-auto p-4 sm:p-6">
            <div
              className={`mx-auto transition-all duration-150 ${frameWidthClass} rounded-xl border border-slate-200 dark:border-[#232732] overflow-hidden shadow-xs`}
            >
              <TenantSiteRenderer site={site} compactFrame />
            </div>
          </div>

          {/* Right Inspector Panel */}
          <div className="lg:w-[270px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] overflow-y-auto p-4 space-y-5">
            {selectedBlock ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Inspektor Blok
                  </h3>
                  <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                    {selectedBlock.type}
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Eyebrow / Label Atas
                  </label>
                  <input
                    type="text"
                    value={selectedBlock.eyebrow ?? ''}
                    onChange={(e) => updateSelectedBlock({ eyebrow: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Judul Bagian
                  </label>
                  <input
                    type="text"
                    aria-label="Judul Bagian"
                    value={selectedBlock.heading}
                    onChange={(e) => updateSelectedBlock({ heading: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Subjudul / Deskripsi
                  </label>
                  <textarea
                    rows={3}
                    value={selectedBlock.subheading ?? ''}
                    onChange={(e) => updateSelectedBlock({ subheading: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                  />
                </div>

                {(selectedBlock.type === 'hero' || selectedBlock.type === 'cta') && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Label Tombol CTA
                      </label>
                      <input
                        type="text"
                        value={selectedBlock.ctaLabel ?? ''}
                        onChange={(e) => updateSelectedBlock({ ctaLabel: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        URL CTA
                      </label>
                      <input
                        type="text"
                        value={selectedBlock.ctaHref ?? ''}
                        onChange={(e) => updateSelectedBlock({ ctaHref: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {selectedBlock.type === 'richtext' && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Isi Markdown
                    </label>
                    <textarea
                      rows={5}
                      value={selectedBlock.body ?? ''}
                      onChange={(e) => updateSelectedBlock({ body: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Pilih blok di sisi kiri untuk menyunting.</p>
            )}

            {/* Theme Controls */}
            <div className="pt-4 border-t border-slate-200 dark:border-[#232732] space-y-3">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Tema &amp; Tampilan Situs
              </h3>

              <div>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                  Warna Aksen
                </span>
                <div className="flex items-center gap-2">
                  {ACCENT_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Pilih aksen ${hex}`}
                      onClick={() =>
                        onChangeSite({ ...site, theme: { ...site.theme, accentHex: hex } })
                      }
                      className={`w-6 h-6 rounded-full cursor-pointer border-2 ${
                        site.theme.accentHex === hex
                          ? 'border-slate-900 dark:border-white scale-110'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onChangeSite({
                      ...site,
                      theme: { ...site.theme, surfaceMode: 'light' },
                    })
                  }
                  className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    site.theme.surfaceMode === 'light'
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Terang
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSite({
                      ...site,
                      theme: { ...site.theme, surfaceMode: 'dark' },
                    })
                  }
                  className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    site.theme.surfaceMode === 'dark'
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Gelap
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STUDIO TAB 2: GO-BLOG ARTICLE STUDIO */}
      {studioTab === 'posts' && (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddBlogPost}
              className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3 self-start"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Tulis Artikel Baru ({site.hostname})
              </h3>
              <input
                type="text"
                required
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder="Judul artikel..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={postExcerpt}
                onChange={(e) => setPostExcerpt(e.target.value)}
                placeholder="Ringkasan singkat (SEO meta description)..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              />
              <textarea
                rows={6}
                required
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder="Isi artikel (mendukung ## Heading dan daftar - item)..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={postTags}
                onChange={(e) => setPostTags(e.target.value)}
                placeholder="Tag dipisah koma (misal: cloudflare, tutorial)"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              />
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Terbitkan Langsung
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (postTitle.trim().length >= 3 && postContent.trim().length >= 5) {
                      onSchedulePost(site, postTitle.trim(), postContent.trim(), false);
                      setPostTitle('');
                      setPostExcerpt('');
                      setPostContent('');
                    }
                  }}
                  className="py-2 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1E2330] cursor-pointer"
                >
                  Kirim ke Auto-Post
                </button>
              </div>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Daftar Artikel ({site.posts.length})
                </h3>
                <a
                  href={`/api/tenant/${encodeURIComponent(site.hostname)}?format=rss`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-xs text-blue-600 dark:text-blue-400 hover:underline"
                >
                  /rss.xml
                </a>
              </div>
              {site.posts.length === 0 ? (
                <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-xs text-slate-500">
                  Belum ada artikel. Gunakan formulir di samping atau jalankan Auto-Post Cron.
                </div>
              ) : (
                site.posts.map((post) => (
                  <div
                    key={post.id}
                    className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        /{post.slug} · {post.source} · {(post.publishedAt ?? post.updatedAt).slice(0, 10)}
                      </div>
                      <h4 className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {post.title}
                      </h4>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        {post.excerpt}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const updated = {
                          ...site,
                          posts: site.posts.filter((p) => p.id !== post.id),
                        };
                        onChangeSite(updated);
                        await onSaveSite(updated);
                      }}
                      aria-label={`Hapus artikel ${post.title}`}
                      className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* STUDIO TAB 3: VZ BUSINESS MARKETPLACE PRODUCTS */}
      {studioTab === 'products' && (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddProduct}
              className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3 self-start"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Tambah Produk Etalase ({site.hostname})
              </h3>
              <input
                type="text"
                required
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="Nama produk..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={prodSku}
                  onChange={(e) => setProdSku(e.target.value)}
                  placeholder="SKU (opsional)"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={prodCategory}
                  onChange={(e) => setProdCategory(e.target.value)}
                  placeholder="Kategori"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  placeholder="Harga (IDR)"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  min={0}
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                  placeholder="Stok"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                />
              </div>
              <textarea
                rows={3}
                value={prodSummary}
                onChange={(e) => setProdSummary(e.target.value)}
                placeholder="Deskripsi singkat produk & info pengiriman..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="w-full py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                Tambahkan ke Etalase
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Katalog Aktif ({site.products.length})
              </h3>
              {site.products.length === 0 ? (
                <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-xs text-slate-500">
                  Belum ada produk di etalase ini.
                </div>
              ) : (
                site.products.map((prod) => (
                  <div
                    key={prod.id}
                    className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {prod.sku} · {prod.category} · Stok {prod.stock}
                      </div>
                      <h4 className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {prod.name}
                      </h4>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {prod.summary}
                      </p>
                      <p className="mt-2 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        Rp {prod.priceIdr.toLocaleString('id-ID')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const updated = {
                          ...site,
                          products: site.products.filter((p) => p.id !== prod.id),
                        };
                        onChangeSite(updated);
                        await onSaveSite(updated);
                      }}
                      aria-label={`Hapus produk ${prod.name}`}
                      className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* STUDIO TAB 4: SUBDOMAIN & SEO */}
      {studioTab === 'settings' && (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-2xl mx-auto p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Pengaturan Subdomain Wildcard &amp; SEO
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Situs
              </label>
              <input
                type="text"
                value={site.name}
                onChange={(e) => onChangeSite({ ...site, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Slug Subdomain
                </label>
                <input
                  type="text"
                  value={site.slug}
                  onChange={(e) => {
                    const nextSlug = sanitizeSlug(e.target.value);
                    onChangeSite({
                      ...site,
                      slug: nextSlug,
                      hostname: `${nextSlug}.${site.rootDomain}`,
                    });
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Domain Wildcard
                </label>
                <select
                  value={site.rootDomain}
                  disabled={domainRules.locked}
                  onChange={(e) => {
                    const nextRoot = e.target.value as WildcardRootDomain;
                    onChangeSite({
                      ...site,
                      rootDomain: nextRoot,
                      hostname: `${site.slug}.${nextRoot}`,
                    });
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-sm text-slate-900 dark:text-white disabled:opacity-70"
                >
                  {domainRules.allowedDomains.map((d) => (
                    <option key={d} value={d}>
                      .{d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {lang === 'id' ? domainRules.reasonId : domainRules.reasonEn}
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                SEO Title (&lt;title&gt; &amp; og:title)
              </label>
              <input
                type="text"
                value={site.seoTitle}
                onChange={(e) => onChangeSite({ ...site, seoTitle: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                SEO Description
              </label>
              <textarea
                rows={3}
                value={site.seoDescription}
                onChange={(e) => onChangeSite({ ...site, seoDescription: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={site.webhookEnabled}
                  onChange={(e) =>
                    onChangeSite({ ...site, webhookEnabled: e.target.checked })
                  }
                />
                <span>Aktifkan Webhook Auto-Posting</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={site.rssEnabled}
                  onChange={(e) => onChangeSite({ ...site, rssEnabled: e.target.checked })}
                />
                <span>Aktifkan Umpan RSS 2.0</span>
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
