'use client';

import { useRef, useState, type MouseEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  CloudUpload,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Globe,
  Home,
  Layers,
  LayoutGrid,
  Lock,
  Mail,
  Menu,
  Monitor,
  Moon,
  MoreVertical,
  Phone,
  Rss,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Sun,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { sanitizeHref } from '@/lib/domainRules';
import {
  convertCsvToJson,
  convertHtmlToPlainText,
  convertJsonToCsv,
  convertMarkdownToSimpleHtml,
  decodeBase64Utf8,
  encodeBase64Utf8,
  getNextCycledVisitorTheme,
  resolveEffectiveHeaderNavLinks,
  resolveEffectiveMobileDeckItems,
  searchSiteSubdomainContent,
  type SiteSearchCategory,
  type SiteSearchResultItem,
} from '@/lib/sitePagesEngine';
import type {
  CustomNavLink,
  FloatingThemeSwitcherPosition,
  HeaderCtaConfig,
  HeaderNavStyle,
  MobileBottomDeckConfig,
  MobileNavTriggerStyle,
  NavMenuIconName,
  SiteBlock,
  SiteFooterColumn,
  SiteProject,
  SiteSubPage,
  ThemeSwitcherUiStyle,
  VisitorThemePreference,
} from '@/lib/types';

export function NavMenuIcon({
  name,
  className = 'w-4 h-4',
}: {
  name?: NavMenuIconName;
  className?: string;
}) {
  switch (name) {
    case 'home':
      return <Home className={className} />;
    case 'grid':
      return <LayoutGrid className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'wand':
      return <Wand2 className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'mail':
      return <Mail className={className} />;
    case 'phone':
      return <Phone className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'book':
      return <BookOpen className={className} />;
    case 'bag':
      return <ShoppingBag className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'file':
    default:
      return <FileText className={className} />;
  }
}

function isLinkActive(href: string, activePageSlug: string | null): boolean {
  const clean = href.trim().replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!activePageSlug) {
    return href.trim() === '/' || href.trim() === '/index.html';
  }
  return clean === activePageSlug.toLowerCase();
}

function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ============================================================================
// 1. UNIFIED CUSTOM HEADER & NAVIGATION (Hamburger / Kebab 3-Dots / Dropdown)
// ============================================================================

export interface SiteNavigationHeaderProps {
  site: SiteProject;
  activePageSlug: string | null;
  links: CustomNavLink[];
  navStyle: HeaderNavStyle;
  mobileTriggerStyle: MobileNavTriggerStyle;
  headerCta?: HeaderCtaConfig;
  brandTitle?: string;
  brandSubtitle?: string;
  primaryDisplayHost: string;
  accent: string;
  accentTextColor: string;
  isDark: boolean;
  radiusClass: string;
  containerWidthClass: string;
  headerClassName: string;
  customHeaderBg?: string;
  showHeaderRss?: boolean;
  showHeaderSearch?: boolean;
  showHeaderThemeSwitcher?: boolean;
  headerThemeSwitcherStyle?: ThemeSwitcherUiStyle;
  visitorThemePreference?: VisitorThemePreference;
  onChangeVisitorTheme?: (next: VisitorThemePreference) => void;
  cartCount?: number;
  onOpenCart?: () => void;
  onExitPreview?: () => void;
  onNavigateHref: (href: string, e: MouseEvent<HTMLAnchorElement>) => void;
  onNavigatePost?: (postSlug: string) => void;
  forcedViewport?: 'desktop' | 'tablet' | 'mobile';
  isInlineBlock?: boolean;
}

export function SiteNavigationHeader({
  site,
  activePageSlug,
  links,
  navStyle,
  mobileTriggerStyle,
  headerCta,
  brandTitle,
  brandSubtitle,
  primaryDisplayHost,
  accent,
  accentTextColor,
  isDark,
  radiusClass,
  containerWidthClass,
  headerClassName,
  customHeaderBg,
  showHeaderRss = false,
  showHeaderSearch = false,
  showHeaderThemeSwitcher = false,
  headerThemeSwitcherStyle = 'cycle',
  visitorThemePreference = 'light',
  onChangeVisitorTheme,
  cartCount = 0,
  onOpenCart,
  onExitPreview,
  onNavigateHref,
  onNavigatePost,
  forcedViewport,
  isInlineBlock = false,
}: SiteNavigationHeaderProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [kebabOpen, setKebabOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [headerSearchQuery, setHeaderSearchQuery] = useState('');
  const [headerSearchCat, setHeaderSearchCat] = useState<'all' | SiteSearchCategory>('all');
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [expandedDrawerIds, setExpandedDrawerIds] = useState<Record<string, boolean>>({});

  const isMobileForced = forcedViewport === 'mobile';
  const isDesktopForced = forcedViewport === 'desktop';

  const showInlineDesktopNav =
    links.length > 0 &&
    !isMobileForced &&
    (navStyle === 'inline_dropdown' || navStyle === 'hybrid_responsive');

  const alwaysShowHamburger = navStyle === 'hamburger';
  const alwaysShowKebab = navStyle === 'kebab_dots';

  const showHamburgerButton =
    alwaysShowHamburger ||
    (links.length > 0 &&
      (navStyle === 'hybrid_responsive' || navStyle === 'inline_dropdown') &&
      (mobileTriggerStyle === 'hamburger' || mobileTriggerStyle === 'both') &&
      !isDesktopForced);

  const showKebabButton =
    alwaysShowKebab ||
    (links.length > 0 &&
      (navStyle === 'hybrid_responsive' || navStyle === 'inline_dropdown') &&
      (mobileTriggerStyle === 'kebab_dots' || mobileTriggerStyle === 'both') &&
      !isDesktopForced);

  const responsiveTriggerVisibilityClass =
    alwaysShowHamburger || alwaysShowKebab || isMobileForced
      ? 'inline-flex'
      : 'inline-flex md:hidden';

  const inlineBarVisibilityClass = isDesktopForced
    ? 'flex'
    : navStyle === 'inline_dropdown'
      ? 'hidden sm:flex'
      : 'hidden md:flex';

  const surfacePanelClass = isDark
    ? 'bg-[#121620] border-[#252B3B] text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  const handleLinkClick = (
    link: CustomNavLink,
    e: MouseEvent<HTMLAnchorElement>
  ) => {
    setDrawerOpen(false);
    setKebabOpen(false);
    setOpenDropdownId(null);
    if (!link.openInNewTab) {
      onNavigateHref(link.href, e);
    }
  };

  const toggleDrawerSubmenu = (id: string) => {
    setExpandedDrawerIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className={isInlineBlock ? 'relative' : 'relative z-30'}>
      <header
        style={customHeaderBg ? { backgroundColor: customHeaderBg } : undefined}
        className={headerClassName}
      >
        <div
          className={`${containerWidthClass} mx-auto px-4 sm:px-5 py-3 flex items-center justify-between gap-3`}
        >
          {/* Left: Brand & Back-to-Studio */}
          <div className="flex items-center gap-2.5 min-w-0">
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border ${radiusClass} transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isDark
                    ? 'border-white/15 text-slate-200 hover:bg-white/10'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Studio</span>
              </button>
            )}
            <a
              href="/"
              onClick={(e) => onNavigateHref('/', e)}
              className="min-w-0 flex flex-col hover:opacity-85 transition-opacity"
            >
              <span className="font-display font-bold text-base truncate leading-tight">
                {brandTitle || site.name}
              </span>
              {brandSubtitle && (
                <span className="text-[11px] opacity-65 truncate">
                  {brandSubtitle}
                </span>
              )}
            </a>
          </div>

          {/* Center/Right: Desktop Inline Bar with Nested Dropdowns */}
          {showInlineDesktopNav && (
            <nav
              aria-label="Navigasi utama situs"
              className={`${inlineBarVisibilityClass} items-center gap-1 text-xs font-medium`}
            >
              {links.map((lnk) => {
                const hasChildren = Boolean(lnk.children && lnk.children.length > 0);
                const active = isLinkActive(lnk.href, activePageSlug);
                const isDropOpen = openDropdownId === lnk.id;

                if (hasChildren) {
                  return (
                    <div key={lnk.id} className="relative">
                      <button
                        type="button"
                        onClick={() => setOpenDropdownId(isDropOpen ? null : lnk.id)}
                        aria-expanded={isDropOpen}
                        className={`min-h-[36px] px-2.5 py-1.5 ${radiusClass} inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          active
                            ? 'font-semibold bg-current/10'
                            : 'opacity-85 hover:opacity-100 hover:bg-current/5'
                        }`}
                      >
                        <span>{lnk.label}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            isDropOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isDropOpen && (
                        <div
                          className={`absolute right-0 mt-1.5 min-w-[210px] p-1.5 border shadow-lg z-40 ${radiusClass} ${surfacePanelClass}`}
                        >
                          <a
                            href={sanitizeHref(lnk.href)}
                            target={lnk.openInNewTab ? '_blank' : undefined}
                            rel={lnk.openInNewTab ? 'noopener noreferrer' : undefined}
                            onClick={(e) => handleLinkClick(lnk, e)}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold rounded-lg hover:bg-current/5"
                          >
                            <span>{lnk.label}</span>
                            {lnk.openInNewTab && <ExternalLink className="w-3 h-3 opacity-60" />}
                          </a>
                          <div className="my-1 border-t border-current/10" />
                          {lnk.children!.map((child) => {
                            const childActive = isLinkActive(child.href, activePageSlug);
                            return (
                              <a
                                key={child.id}
                                href={sanitizeHref(child.href)}
                                target={child.openInNewTab ? '_blank' : undefined}
                                rel={child.openInNewTab ? 'noopener noreferrer' : undefined}
                                onClick={(e) => handleLinkClick(child, e)}
                                className={`flex items-center justify-between gap-2 px-3 py-2 text-xs rounded-lg transition-colors ${
                                  childActive
                                    ? 'font-semibold bg-current/10'
                                    : 'opacity-85 hover:opacity-100 hover:bg-current/5'
                                }`}
                              >
                                <span className="inline-flex items-center gap-2 truncate">
                                  <NavMenuIcon name={child.iconName} className="w-3.5 h-3.5 opacity-70 shrink-0" />
                                  <span className="truncate">{child.label}</span>
                                </span>
                                {child.openInNewTab && (
                                  <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                                )}
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <a
                    key={lnk.id}
                    href={sanitizeHref(lnk.href)}
                    target={lnk.openInNewTab ? '_blank' : undefined}
                    rel={lnk.openInNewTab ? 'noopener noreferrer' : undefined}
                    onClick={(e) => handleLinkClick(lnk, e)}
                    className={`min-h-[36px] px-2.5 py-1.5 ${radiusClass} inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      active
                        ? 'font-semibold bg-current/10'
                        : 'opacity-85 hover:opacity-100 hover:bg-current/5'
                    }`}
                    style={active ? { color: accent } : undefined}
                  >
                    <span>{lnk.label}</span>
                    {lnk.badge && (
                      <span
                        className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded"
                        style={{ backgroundColor: `${accent}22`, color: accent }}
                      >
                        {lnk.badge}
                      </span>
                    )}
                    {lnk.openInNewTab && <ExternalLink className="w-3 h-3 opacity-60" />}
                  </a>
                );
              })}
            </nav>
          )}

          {/* Right Actions: Host, CTA, RSS, Cart, Hamburger (3 bars), Kebab (3 dots) */}
          <div className="flex items-center gap-2 shrink-0">
            {!isMobileForced && !isInlineBlock && links.length === 0 && (
              <span
                className="hidden sm:inline font-mono text-xs truncate max-w-[200px]"
                style={{ color: accent }}
              >
                https://{primaryDisplayHost}
              </span>
            )}

            {headerCta?.enabled && headerCta.label.trim() && (
              <a
                href={sanitizeHref(headerCta.href, '#cta')}
                target={headerCta.openInNewTab ? '_blank' : undefined}
                rel={headerCta.openInNewTab ? 'noopener noreferrer' : undefined}
                onClick={(e) => {
                  if (!headerCta.openInNewTab) onNavigateHref(headerCta.href, e);
                }}
                className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold ${radiusClass} whitespace-nowrap transition-transform active:scale-[0.97]`}
                style={{ backgroundColor: accent, color: accentTextColor }}
              >
                <span>{headerCta.label}</span>
              </a>
            )}

            {showHeaderRss && !isMobileForced && (
              <a
                href={`/api/tenant/${encodeURIComponent(site.hostname)}?format=rss`}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap opacity-80 hover:opacity-100"
              >
                <Rss className="w-3.5 h-3.5" />
                <span>RSS</span>
              </a>
            )}

            {showHeaderSearch && (
              <button
                type="button"
                data-testid="site-header-search-btn"
                aria-label={`Cari konten di ${primaryDisplayHost}`}
                onClick={() => {
                  setDrawerOpen(false);
                  setKebabOpen(false);
                  setSearchModalOpen((v) => !v);
                }}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-1.5 ${radiusClass} border border-current/15 hover:bg-current/5 active:scale-[0.97] transition-all text-xs font-medium cursor-pointer shrink-0`}
              >
                <Search className="w-4 h-4 shrink-0" />
                {!isMobileForced && <span className="hidden sm:inline">Cari</span>}
              </button>
            )}

            {showHeaderThemeSwitcher && onChangeVisitorTheme && (
              <SiteThemeSwitcherControl
                testIdPrefix="site-header-theme-switcher"
                styleVariant={headerThemeSwitcherStyle}
                preference={visitorThemePreference}
                onChangePreference={onChangeVisitorTheme}
                isDark={isDark}
                accent={accent}
                accentTextColor={accentTextColor}
                radiusClass={radiusClass}
                showLabels={!isMobileForced && headerThemeSwitcherStyle !== 'segmented'}
                compact
              />
            )}

            {site.service === 'business' && onOpenCart && (
              <button
                type="button"
                onClick={onOpenCart}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold ${radiusClass} whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97]`}
                style={{ backgroundColor: accent, color: accentTextColor }}
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span className="tabular-nums">
                  {isMobileForced ? cartCount : `Keranjang (${cartCount})`}
                </span>
              </button>
            )}

            {/* Hamburger Trigger (Garis 3) — minimum 44x44px touch target */}
            {showHamburgerButton && (
              <button
                type="button"
                data-testid="site-nav-hamburger-btn"
                aria-label="Buka menu navigasi (garis 3)"
                aria-expanded={drawerOpen}
                onClick={() => {
                  setKebabOpen(false);
                  setDrawerOpen((v) => !v);
                }}
                className={`${responsiveTriggerVisibilityClass} items-center justify-center w-11 h-11 ${radiusClass} border border-current/15 hover:bg-current/5 active:scale-[0.96] transition-transform cursor-pointer`}
              >
                {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}

            {/* Kebab Trigger (Titik 3) — minimum 44x44px touch target */}
            {showKebabButton && (
              <div className="relative">
                <button
                  type="button"
                  data-testid="site-nav-kebab-btn"
                  aria-label="Buka menu cepat (titik 3)"
                  aria-expanded={kebabOpen}
                  onClick={() => {
                    setDrawerOpen(false);
                    setKebabOpen((v) => !v);
                  }}
                  className={`${responsiveTriggerVisibilityClass} items-center justify-center w-11 h-11 ${radiusClass} border border-current/15 hover:bg-current/5 active:scale-[0.96] transition-transform cursor-pointer`}
                >
                  <MoreVertical className="w-5 h-5" />
                </button>

                {kebabOpen && (
                  <div
                    data-testid="site-nav-kebab-menu"
                    className={`absolute right-0 mt-2 w-64 max-w-[85vw] p-2 border shadow-xl z-50 ${radiusClass} ${surfacePanelClass}`}
                  >
                    <div className="px-2.5 py-1.5 border-b border-current/10 flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-wider opacity-65">
                        Menu Navigasi
                      </span>
                      <button
                        type="button"
                        aria-label="Tutup menu titik 3"
                        onClick={() => setKebabOpen(false)}
                        className="p-1 rounded hover:bg-current/10 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="mt-1 space-y-0.5 max-h-[60vh] overflow-y-auto">
                      {links.length === 0 ? (
                        <p className="px-2.5 py-2 text-xs opacity-65">
                          Belum ada tautan menu. Tambahkan di Manajer Halaman atau Pengaturan Navigasi.
                        </p>
                      ) : (
                        links.map((lnk) => {
                          const active = isLinkActive(lnk.href, activePageSlug);
                          return (
                            <div key={lnk.id} className="space-y-0.5">
                              <a
                                href={sanitizeHref(lnk.href)}
                                target={lnk.openInNewTab ? '_blank' : undefined}
                                rel={lnk.openInNewTab ? 'noopener noreferrer' : undefined}
                                onClick={(e) => handleLinkClick(lnk, e)}
                                className={`min-h-[42px] px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors ${
                                  active
                                    ? 'font-bold bg-current/10'
                                    : 'font-medium hover:bg-current/5'
                                }`}
                                style={active ? { color: accent } : undefined}
                              >
                                <span className="inline-flex items-center gap-2 truncate">
                                  <NavMenuIcon name={lnk.iconName} className="w-4 h-4 shrink-0 opacity-75" />
                                  <span className="truncate">{lnk.label}</span>
                                </span>
                                {lnk.openInNewTab ? (
                                  <ExternalLink className="w-3.5 h-3.5 opacity-60 shrink-0" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5 opacity-45 shrink-0" />
                                )}
                              </a>
                              {lnk.children && lnk.children.length > 0 && (
                                <div className="pl-6 space-y-0.5 border-l border-current/10 ml-3.5">
                                  {lnk.children.map((child) => (
                                    <a
                                      key={child.id}
                                      href={sanitizeHref(child.href)}
                                      target={child.openInNewTab ? '_blank' : undefined}
                                      rel={child.openInNewTab ? 'noopener noreferrer' : undefined}
                                      onClick={(e) => handleLinkClick(child, e)}
                                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs opacity-85 hover:opacity-100 hover:bg-current/5"
                                    >
                                      <span className="truncate">{child.label}</span>
                                      {child.openInNewTab && (
                                        <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                                      )}
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Hamburger Slide-Out Drawer Panel */}
      {drawerOpen && (
        <div
          data-testid="site-nav-hamburger-drawer"
          className={`border-b shadow-xl z-40 ${surfacePanelClass}`}
        >
          <div className={`${containerWidthClass} mx-auto px-4 py-4 space-y-2`}>
            <div className="flex items-center justify-between pb-2 border-b border-current/10">
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{brandTitle || site.name}</p>
                <p className="font-mono text-[11px] opacity-65 truncate">
                  https://{primaryDisplayHost}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup laci navigasi"
                onClick={() => setDrawerOpen(false)}
                className="w-11 h-11 inline-flex items-center justify-center rounded-lg hover:bg-current/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav aria-label="Menu laci mobile" className="space-y-1">
              {links.length === 0 ? (
                <p className="py-2 text-xs opacity-65">
                  Tambahkan halaman `/$page` atau tautan menu di Pengaturan Navigasi.
                </p>
              ) : (
                links.map((lnk) => {
                  const hasChildren = Boolean(lnk.children && lnk.children.length > 0);
                  const active = isLinkActive(lnk.href, activePageSlug);
                  const isExpanded = Boolean(expandedDrawerIds[lnk.id]);

                  return (
                    <div key={lnk.id} className="space-y-1">
                      <div className="flex items-center gap-1">
                        <a
                          href={sanitizeHref(lnk.href)}
                          target={lnk.openInNewTab ? '_blank' : undefined}
                          rel={lnk.openInNewTab ? 'noopener noreferrer' : undefined}
                          onClick={(e) => handleLinkClick(lnk, e)}
                          className={`flex-1 min-h-[44px] px-3 py-2.5 ${radiusClass} flex items-center justify-between gap-2 text-sm transition-colors ${
                            active
                              ? 'font-bold bg-current/10'
                              : 'font-medium hover:bg-current/5'
                          }`}
                          style={active ? { color: accent } : undefined}
                        >
                          <span className="inline-flex items-center gap-2.5 truncate">
                            <NavMenuIcon name={lnk.iconName} className="w-4 h-4 opacity-75 shrink-0" />
                            <span className="truncate">{lnk.label}</span>
                          </span>
                          {lnk.openInNewTab && <ExternalLink className="w-3.5 h-3.5 opacity-60 shrink-0" />}
                        </a>
                        {hasChildren && (
                          <button
                            type="button"
                            aria-label={`Buka sub-menu ${lnk.label}`}
                            onClick={() => toggleDrawerSubmenu(lnk.id)}
                            className="w-11 h-11 inline-flex items-center justify-center rounded-lg border border-current/10 hover:bg-current/5 cursor-pointer"
                          >
                            <ChevronDown
                              className={`w-4 h-4 transition-transform ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        )}
                      </div>

                      {hasChildren && isExpanded && (
                        <div className="pl-5 ml-4 border-l border-current/15 space-y-1">
                          {lnk.children!.map((child) => (
                            <a
                              key={child.id}
                              href={sanitizeHref(child.href)}
                              target={child.openInNewTab ? '_blank' : undefined}
                              rel={child.openInNewTab ? 'noopener noreferrer' : undefined}
                              onClick={(e) => handleLinkClick(child, e)}
                              className="min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-xs font-medium opacity-85 hover:opacity-100 hover:bg-current/5"
                            >
                              <span className="truncate">{child.label}</span>
                              {child.openInNewTab && <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </nav>

            {headerCta?.enabled && headerCta.label.trim() && (
              <div className="pt-2 border-t border-current/10">
                <a
                  href={sanitizeHref(headerCta.href, '#cta')}
                  target={headerCta.openInNewTab ? '_blank' : undefined}
                  rel={headerCta.openInNewTab ? 'noopener noreferrer' : undefined}
                  onClick={(e) => {
                    setDrawerOpen(false);
                    if (!headerCta.openInNewTab) onNavigateHref(headerCta.href, e);
                  }}
                  className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold ${radiusClass}`}
                  style={{ backgroundColor: accent, color: accentTextColor }}
                >
                  <span>{headerCta.label}</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Header Internal Subdomain Search Overlay */}
      {showHeaderSearch && searchModalOpen && (() => {
        const searchResults = searchSiteSubdomainContent(site, headerSearchQuery, {
          category: headerSearchCat,
          limit: 12,
        });
        return (
          <div
            data-testid="site-header-search-modal"
            className={`border-b shadow-xl z-40 ${surfacePanelClass}`}
          >
            <div className={`${containerWidthClass} mx-auto px-4 py-4 space-y-3`}>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 opacity-55 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    autoFocus
                    value={headerSearchQuery}
                    onChange={(e) => setHeaderSearchQuery(e.target.value)}
                    placeholder={`Cari halaman, artikel, atau produk di ${primaryDisplayHost}...`}
                    className={`w-full pl-9 pr-9 py-2.5 text-sm border border-current/20 bg-transparent ${radiusClass} focus:outline-none focus:ring-2`}
                    style={{ outlineColor: accent }}
                  />
                  {headerSearchQuery && (
                    <button
                      type="button"
                      aria-label="Bersihkan kata kunci"
                      onClick={() => setHeaderSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-current/10 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Tutup pencarian situs"
                  onClick={() => setSearchModalOpen(false)}
                  className={`w-10 h-10 inline-flex items-center justify-center border border-current/15 ${radiusClass} hover:bg-current/10 cursor-pointer shrink-0`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', 'Semua'],
                      ['page', 'Halaman'],
                      ['post', 'Artikel'],
                      ['product', 'Produk'],
                    ] as Array<['all' | SiteSearchCategory, string]>
                  ).map(([catKey, catLabel]) => (
                    <button
                      key={catKey}
                      type="button"
                      onClick={() => setHeaderSearchCat(catKey)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                        headerSearchCat === catKey
                          ? 'border-transparent'
                          : 'border-current/15 opacity-75 hover:opacity-100'
                      }`}
                      style={
                        headerSearchCat === catKey
                          ? { backgroundColor: accent, color: accentTextColor }
                          : undefined
                      }
                    >
                      {catLabel}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[11px] opacity-65">
                  Indeks khusus: https://{primaryDisplayHost}
                </span>
              </div>

              <div className="max-h-[45vh] overflow-y-auto space-y-1.5 pt-1">
                {searchResults.length === 0 ? (
                  <p className="py-4 text-center text-xs opacity-70">
                    Tidak ditemukan konten yang cocok dengan &ldquo;{headerSearchQuery}&rdquo; di{' '}
                    <span className="font-mono">{primaryDisplayHost}</span>.
                  </p>
                ) : (
                  searchResults.map((item) => (
                    <a
                      key={item.id}
                      href={sanitizeHref(item.urlPath)}
                      onClick={(e) => {
                        setSearchModalOpen(false);
                        if (item.kind === 'post' && item.targetPostSlug && onNavigatePost) {
                          e.preventDefault();
                          onNavigatePost(item.targetPostSlug);
                          return;
                        }
                        onNavigateHref(item.urlPath, e);
                      }}
                      className={`block p-3 border border-current/10 hover:border-current/30 ${radiusClass} transition-colors bg-current/[0.02] hover:bg-current/[0.05]`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate">{item.title}</span>
                        <span
                          className="font-mono text-[10px] font-semibold uppercase shrink-0"
                          style={{ color: accent }}
                        >
                          {item.badgeLabel}
                        </span>
                      </div>
                      {item.snippet && (
                        <p className="mt-1 text-[11px] opacity-75 line-clamp-2">{item.snippet}</p>
                      )}
                      <div className="mt-1 font-mono text-[10px] opacity-55 truncate">
                        {item.hostname}
                        {item.urlPath}
                        {item.priceLabel ? ` · ${item.priceLabel}` : ''}
                      </div>
                    </a>
                  ))
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ============================================================================
// 2. MOBILE BOTTOM BAR / DECK NAVIGATION (PWA-Style Thumb Bar)
// ============================================================================

export function SiteMobileBottomDeck({
  site,
  config,
  activePageSlug,
  accent,
  accentTextColor,
  isDark,
  forcedViewport,
  compactFrame,
  onNavigateHref,
}: {
  site: SiteProject;
  config: MobileBottomDeckConfig;
  activePageSlug: string | null;
  accent: string;
  accentTextColor: string;
  isDark: boolean;
  forcedViewport?: 'desktop' | 'tablet' | 'mobile';
  compactFrame?: boolean;
  onNavigateHref: (href: string, e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  if (!config.enabled) return null;
  if (forcedViewport === 'desktop') return null;

  const items = resolveEffectiveMobileDeckItems(site);
  if (items.length === 0) return null;

  const isFloating = config.style === 'floating_pill';
  const visibilityClass =
    forcedViewport === 'mobile' || forcedViewport === 'tablet'
      ? 'block'
      : 'block md:hidden';

  const positionClass = compactFrame ? 'sticky bottom-0 z-30' : 'fixed bottom-0 inset-x-0 z-40';

  return (
    <nav
      aria-label="Navigasi deck bawah mobile"
      data-testid="site-mobile-bottom-deck"
      className={`${visibilityClass} ${positionClass} ${
        isFloating ? 'px-3 pb-3 pt-1 pointer-events-none' : ''
      }`}
    >
      <div
        className={`pointer-events-auto mx-auto ${
          isFloating
            ? `max-w-md rounded-2xl border shadow-xl backdrop-blur-md px-2 py-1.5 ${
                isDark
                  ? 'bg-[#121620]/92 border-white/15 text-slate-200'
                  : 'bg-white/95 border-slate-200 text-slate-800'
              }`
            : `w-full border-t backdrop-blur-md px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] ${
                isDark
                  ? 'bg-[#0F131C]/95 border-white/10 text-slate-200'
                  : 'bg-white/95 border-slate-200 text-slate-800'
              }`
        }`}
      >
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
        >
          {items.map((item) => {
            const active = isLinkActive(item.href, activePageSlug);
            return (
              <a
                key={item.id}
                href={sanitizeHref(item.href)}
                target={item.openInNewTab ? '_blank' : undefined}
                rel={item.openInNewTab ? 'noopener noreferrer' : undefined}
                onClick={(e) => {
                  if (!item.openInNewTab) onNavigateHref(item.href, e);
                }}
                className={`min-h-[46px] rounded-xl px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 transition-all active:scale-[0.95] ${
                  active ? 'font-bold' : 'opacity-70 hover:opacity-100'
                }`}
                style={
                  active
                    ? {
                        backgroundColor: `${accent}1A`,
                        color: accent,
                      }
                    : undefined
                }
              >
                <span
                  className="w-6 h-6 rounded-lg inline-flex items-center justify-center"
                  style={
                    active
                      ? { backgroundColor: accent, color: accentTextColor }
                      : undefined
                  }
                >
                  <NavMenuIcon name={item.iconName} className="w-3.5 h-3.5" />
                </span>
                {config.showLabels && (
                  <span className="text-[10px] leading-tight truncate max-w-full">
                    {item.label}
                  </span>
                )}
              </a>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

// ============================================================================
// 3. CUSTOM FOOTER MULTI-KOLOM (Global & Block)
// ============================================================================

export function SiteCustomFooterView({
  site,
  columns,
  customFooterText,
  heading,
  subheading,
  accent,
  isDark,
  isEditorialPaper,
  containerWidthClass,
  customSurface,
  onNavigateHref,
  hasMobileDeckPadding = false,
  isInlineBlock = false,
}: {
  site: SiteProject;
  columns: SiteFooterColumn[];
  customFooterText?: string;
  heading?: string;
  subheading?: string;
  accent: string;
  isDark: boolean;
  isEditorialPaper?: boolean;
  containerWidthClass: string;
  customSurface?: string;
  onNavigateHref: (href: string, e: MouseEvent<HTMLAnchorElement>) => void;
  hasMobileDeckPadding?: boolean;
  isInlineBlock?: boolean;
}) {
  const footerPages = (site.pages ?? []).filter(
    (p) => p.status === 'published' && p.showInFooter !== false
  );

  const effectiveColumns: SiteFooterColumn[] =
    columns.length > 0
      ? columns
      : footerPages.length > 0
        ? [
            {
              id: 'auto_pages_col',
              title: 'Halaman Situs',
              links: [
                { id: 'f_home', label: 'Beranda', href: '/' },
                ...footerPages.map((p) => ({
                  id: `f_p_${p.id}`,
                  label: p.title,
                  href: `/${p.slug}`,
                })),
              ],
            },
          ]
        : [];

  return (
    <footer
      style={customSurface ? { backgroundColor: customSurface } : undefined}
      className={`${isInlineBlock ? 'rounded-2xl border' : 'border-t mt-8'} ${
        hasMobileDeckPadding ? 'pb-20 md:pb-0' : ''
      } ${
        isDark
          ? 'border-white/10 bg-[#0D1017] text-slate-300'
          : isEditorialPaper
            ? 'border-stone-300 bg-[#F4F0E8] text-stone-700'
            : 'border-slate-200 bg-white text-slate-600'
      }`}
    >
      <div className={`${containerWidthClass} mx-auto px-5 py-8 space-y-6`}>
        {effectiveColumns.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 pb-6 border-b border-current/10">
            <div className="space-y-2 sm:col-span-2 md:col-span-1">
              <div className="font-display font-bold text-base text-current">
                {heading || site.name}
              </div>
              <p className="text-xs opacity-75 leading-relaxed">
                {subheading || site.seoDescription || `Situs resmi ${site.hostname}.`}
              </p>
              <p className="font-mono text-[11px]" style={{ color: accent }}>
                https://{site.hostname}
              </p>
            </div>

            {effectiveColumns.slice(0, 3).map((col) => (
              <div key={col.id} className="space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-current">
                  {col.title}
                </div>
                <ul className="space-y-1.5 text-xs">
                  {col.links.map((lnk) => (
                    <li key={lnk.id}>
                      <a
                        href={sanitizeHref(lnk.href)}
                        target={lnk.openInNewTab ? '_blank' : undefined}
                        rel={lnk.openInNewTab ? 'noopener noreferrer' : undefined}
                        onClick={(e) => {
                          if (!lnk.openInNewTab) onNavigateHref(lnk.href, e);
                        }}
                        className="inline-flex items-center gap-1.5 opacity-80 hover:opacity-100 hover:underline"
                      >
                        <span>{lnk.label}</span>
                        {lnk.openInNewTab && <ExternalLink className="w-3 h-3 opacity-60" />}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div>
            <span className="font-semibold text-current">
              {customFooterText || site.name}
            </span>
            <span className="mx-2" aria-hidden="true">
              ·
            </span>
            <span className="font-mono opacity-80">{site.hostname}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="opacity-75">Ditenagai oleh VZ Builder (vz.gay)</span>
            <span aria-hidden="true">·</span>
            <a
              href={`/api/tenant/${encodeURIComponent(site.hostname)}?format=sitemap`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              Sitemap XML
            </a>
            {site.rssEnabled && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={`/api/tenant/${encodeURIComponent(site.hostname)}?format=rss`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline"
                >
                  RSS 2.0
                </a>
              </>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}

// ============================================================================
// 4. PAGE DIRECTORY BLOCK (`page_directory`)
// ============================================================================

export function PageDirectoryBlockView({
  block,
  site,
  accent,
  radiusClass,
  cardSurfaceClass,
  mutedTextClass,
  customSurface,
  onNavigateHref,
}: {
  block: SiteBlock;
  site: SiteProject;
  accent: string;
  radiusClass: string;
  cardSurfaceClass: string;
  mutedTextClass: string;
  customSurface?: string;
  onNavigateHref: (href: string, e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const publishedPages: SiteSubPage[] = (site.pages ?? []).filter(
    (p) => p.status === 'published'
  );
  const customItems = block.items ?? [];

  return (
    <section
      id={`sec-${block.id}`}
      className={`p-5 sm:p-6 ${cardSurfaceClass} ${radiusClass} space-y-5`}
      style={customSurface ? { backgroundColor: customSurface } : undefined}
    >
      <div className="space-y-1.5">
        {block.eyebrow && (
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: accent }}>
            {block.eyebrow}
          </p>
        )}
        <h2 className="font-display text-xl sm:text-2xl font-bold">{block.heading}</h2>
        {block.subheading && (
          <p className={`text-sm leading-relaxed ${mutedTextClass}`}>{block.subheading}</p>
        )}
      </div>

      {publishedPages.length === 0 && customItems.length === 0 ? (
        <div className="p-4 rounded-xl border border-dashed border-current/20 text-xs opacity-75">
          Belum ada halaman `/$page` terbit. Buat halaman baru (mis. `/tentang`, `/layanan`, atau `/png-ke-webp`) lewat Manajer Halaman di Visual Builder.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {publishedPages.map((page) => (
            <a
              key={page.id}
              href={`/${page.slug}`}
              onClick={(e) => onNavigateHref(`/${page.slug}`, e)}
              className={`group p-4 border border-current/15 hover:border-current/35 ${radiusClass} transition-all flex flex-col justify-between gap-3 bg-current/[0.02] hover:bg-current/[0.04]`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="w-8 h-8 rounded-lg inline-flex items-center justify-center"
                    style={{ backgroundColor: `${accent}18`, color: accent }}
                  >
                    <NavMenuIcon name={page.iconName} className="w-4 h-4" />
                  </span>
                  <span className="font-mono text-[11px] opacity-65 truncate">
                    /{page.slug}
                  </span>
                </div>
                <h3 className="font-display text-base font-bold group-hover:underline">
                  {page.title}
                </h3>
                {page.description && (
                  <p className={`text-xs leading-relaxed line-clamp-2 ${mutedTextClass}`}>
                    {page.description}
                  </p>
                )}
              </div>
              <div
                className="inline-flex items-center gap-1 text-xs font-semibold"
                style={{ color: accent }}
              >
                <span>Buka Halaman</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </a>
          ))}

          {customItems.map((item) => {
            const href = sanitizeHref(item.meta || item.downloadUrl || '#');
            return (
              <a
                key={item.id}
                href={href}
                onClick={(e) => onNavigateHref(href, e)}
                className={`group p-4 border border-current/15 hover:border-current/35 ${radiusClass} transition-all flex flex-col justify-between gap-2 bg-current/[0.02]`}
              >
                <div className="space-y-1.5">
                  <span className="font-mono text-[11px]" style={{ color: accent }}>
                    {item.meta || 'Tautan'}
                  </span>
                  <h3 className="font-display text-base font-bold group-hover:underline">
                    {item.title}
                  </h3>
                  <p className={`text-xs leading-relaxed ${mutedTextClass}`}>
                    {item.description}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: accent }}>
                  <span>Jelajahi</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </a>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ============================================================================
// 5. VZ CONVERTER & FILE UTILITY BLOCK (`file_converter`)
// ============================================================================

const IMAGE_FORMATS = ['PNG', 'JPG', 'WEBP'] as const;
const TEXT_DATA_FORMATS = ['CSV', 'JSON', 'MARKDOWN', 'HTML', 'TXT', 'BASE64', 'SHA-256'] as const;
const CLOUD_DOC_FORMATS = ['DOCX', 'PDF', 'XLSX', 'PPTX', 'MP4', 'MP3'] as const;

const ALL_CONVERTER_FORMATS = [
  ...IMAGE_FORMATS,
  ...TEXT_DATA_FORMATS,
  ...CLOUD_DOC_FORMATS,
] as const;

async function sha256HexBrowser(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function convertImageFileInBrowser(
  file: File,
  targetFormat: string,
  quality: number
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number; ext: string }> {
  const mimeMap: Record<string, { mime: string; ext: string }> = {
    PNG: { mime: 'image/png', ext: 'png' },
    JPG: { mime: 'image/jpeg', ext: 'jpg' },
    JPEG: { mime: 'image/jpeg', ext: 'jpg' },
    WEBP: { mime: 'image/webp', ext: 'webp' },
  };
  const spec = mimeMap[targetFormat.toUpperCase()] ?? mimeMap.WEBP;

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca gambar di browser.'));
      el.src = bitmapUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas browser tidak tersedia.');

    if (spec.mime === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Gagal mengekspor gambar hasil konversi.'))),
        spec.mime,
        spec.mime === 'image/png' ? undefined : Math.max(0.4, Math.min(1, quality / 100))
      );
    });

    const dataUrl = URL.createObjectURL(blob);
    return {
      blob,
      dataUrl,
      width: canvas.width,
      height: canvas.height,
      ext: spec.ext,
    };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function FileConverterBlockView({
  block,
  accent,
  accentTextColor,
  isDark,
  radiusClass,
  cardSurfaceClass,
  mutedTextClass,
  customSurface,
}: {
  block: SiteBlock;
  accent: string;
  accentTextColor: string;
  isDark: boolean;
  radiusClass: string;
  cardSurfaceClass: string;
  mutedTextClass: string;
  customSurface?: string;
}) {
  const locked = Boolean(block.converterLockPreset);
  const initialSource = (block.converterSourceFormat || 'PNG').toUpperCase();
  const initialTarget = (block.converterTargetFormat || 'WEBP').toUpperCase();

  const [sourceFormat, setSourceFormat] = useState<string>(initialSource);
  const [targetFormat, setTargetFormat] = useState<string>(initialTarget);
  const [inputMode, setInputMode] = useState<'file' | 'text'>(
    (TEXT_DATA_FORMATS as readonly string[]).includes(initialSource) ? 'text' : 'file'
  );
  const [quality, setQuality] = useState<number>(86);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [textInput, setTextInput] = useState<string>(
    initialSource === 'CSV'
      ? 'nama,peran,kota\nRina,Desainer,Surabaya\nBudi,Developer,Bandung'
      : initialSource === 'JSON'
        ? '[{"nama":"Rina","peran":"Desainer"},{"nama":"Budi","peran":"Developer"}]'
        : '# Halo dari VZ Converter\nTulis teks atau **Markdown** di sini untuk konversi instan.'
  );
  const [status, setStatus] = useState<'idle' | 'processing' | 'done' | 'error'>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [textOutput, setTextOutput] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [fileResult, setFileResult] = useState<{
    downloadUrl: string;
    filename: string;
    originalBytes: number;
    outputBytes: number;
    meta: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const effectiveSource = locked ? initialSource : sourceFormat;
  const effectiveTarget = locked ? initialTarget : targetFormat;
  const maxFileMb = block.converterMaxFileMb && block.converterMaxFileMb > 0 ? block.converterMaxFileMb : 25;

  const isBrowserImage =
    (IMAGE_FORMATS as readonly string[]).includes(effectiveSource) &&
    (IMAGE_FORMATS as readonly string[]).includes(effectiveTarget);
  const isBrowserText =
    (TEXT_DATA_FORMATS as readonly string[]).includes(effectiveSource) ||
    (TEXT_DATA_FORMATS as readonly string[]).includes(effectiveTarget);
  const engineBadgeLabel = isBrowserImage
    ? 'Add-on convert.vz.gay · Gambar Instan'
    : isBrowserText
      ? 'Add-on convert.vz.gay · Data & Teks'
      : 'convert.vz.gay · Cloud Docs (Coming Soon)';

  const handleSwapFormats = () => {
    if (locked) return;
    setSourceFormat(effectiveTarget);
    setTargetFormat(effectiveSource);
    setErrorMsg(null);
    setStatus('idle');
  };

  const handlePickFile = (file: File | null) => {
    if (!file) return;
    if (file.size > maxFileMb * 1024 * 1024) {
      setErrorMsg(`Ukuran file melebihi batas ${maxFileMb} MB.`);
      return;
    }
    setSelectedFile(file);
    setErrorMsg(null);
    setStatus('idle');
    setFileResult(null);
  };

  const runConversion = async () => {
    setErrorMsg(null);
    setStatus('processing');
    setProgress(22);

    try {
      // 1. Instant Browser Image Conversion (PNG/JPG/WEBP)
      if (isBrowserImage) {
        if (!selectedFile) {
          throw new Error('Pilih atau seret file gambar terlebih dahulu.');
        }
        setProgress(55);
        const converted = await convertImageFileInBrowser(selectedFile, effectiveTarget, quality);
        const baseName = selectedFile.name.replace(/\.[^.]+$/, '') || 'converted';
        setProgress(100);
        setFileResult({
          downloadUrl: converted.dataUrl,
          filename: `${baseName}.${converted.ext}`,
          originalBytes: selectedFile.size,
          outputBytes: converted.blob.size,
          meta: `${converted.width}×${converted.height}px · ${effectiveSource} → ${effectiveTarget}`,
        });
        setTextOutput('');
        setStatus('done');
        return;
      }

      // 2. Instant Browser Data / Text Conversion
      if (isBrowserText) {
        const rawText =
          inputMode === 'file' && selectedFile ? await selectedFile.text() : textInput;
        if (!rawText.trim()) {
          throw new Error('Masukkan teks/data atau unggah file teks terlebih dahulu.');
        }
        setProgress(65);

        let resultStr = '';
        let outExt = 'txt';
        let mime = 'text/plain;charset=utf-8';

        if (effectiveSource === 'CSV' && effectiveTarget === 'JSON') {
          resultStr = convertCsvToJson(rawText);
          outExt = 'jsonl.txt';
          mime = 'text/plain;charset=utf-8';
        } else if (effectiveSource === 'JSON' && effectiveTarget === 'CSV') {
          resultStr = convertJsonToCsv(rawText);
          outExt = 'csv';
          mime = 'text/csv;charset=utf-8';
        } else if (effectiveSource === 'MARKDOWN' && effectiveTarget === 'HTML') {
          resultStr = convertMarkdownToSimpleHtml(rawText);
          outExt = 'html';
          mime = 'text/html;charset=utf-8';
        } else if (effectiveSource === 'HTML' && effectiveTarget === 'TXT') {
          resultStr = convertHtmlToPlainText(rawText);
          outExt = 'txt';
        } else if (effectiveTarget === 'BASE64') {
          resultStr = encodeBase64Utf8(rawText);
          outExt = 'b64.txt';
        } else if (effectiveSource === 'BASE64') {
          resultStr = decodeBase64Utf8(rawText);
          outExt = 'txt';
        } else if (effectiveTarget === 'SHA-256') {
          resultStr = await sha256HexBrowser(rawText);
          outExt = 'sha256.txt';
        } else {
          resultStr = effectiveTarget === 'HTML'
            ? convertMarkdownToSimpleHtml(rawText)
            : effectiveTarget === 'TXT'
              ? convertHtmlToPlainText(rawText)
              : rawText;
        }

        const outBlob = new Blob([resultStr], { type: mime });
        const downloadUrl = URL.createObjectURL(outBlob);
        const origBytes = new TextEncoder().encode(rawText).byteLength;

        setTextOutput(resultStr);
        setFileResult({
          downloadUrl,
          filename: `vz-converted-${effectiveSource.toLowerCase()}-to-${effectiveTarget.toLowerCase()}.${outExt}`,
          originalBytes: origBytes,
          outputBytes: outBlob.size,
          meta: `${effectiveSource} → ${effectiveTarget} · ${resultStr.length.toLocaleString('id-ID')} karakter`,
        });
        setProgress(100);
        setStatus('done');
        return;
      }

      // 3. Heavy Document / Multimedia Cloud API (Managed internally by convert.vz.gay — Coming Soon)
      throw new Error(
        `Konversi dokumen cloud (${effectiveSource} → ${effectiveTarget}) melalui layanan internal convert.vz.gay sedang dalam tahap Coming Soon. Sementara ini Anda dapat langsung memakai konversi Gambar (PNG/JPG/WEBP) atau Teks/Data (CSV, JSON, Markdown, HTML, Base64, SHA-256).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kendala saat konversi.');
      setStatus('error');
      setProgress(0);
    }
  };

  return (
    <section
      id={`sec-${block.id}`}
      data-testid="vz-file-converter-block"
      className={`p-5 sm:p-6 ${cardSurfaceClass} ${radiusClass} space-y-5`}
      style={customSurface ? { backgroundColor: customSurface } : undefined}
    >
      {/* Header & Plug-and-Play Add-on Badge */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1.5">
          {block.eyebrow && (
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: accent }}>
              {block.eyebrow}
            </p>
          )}
          <h2 className="font-display text-xl sm:text-2xl font-bold">{block.heading}</h2>
          {block.subheading && (
            <p className={`text-sm leading-relaxed ${mutedTextClass}`}>{block.subheading}</p>
          )}
        </div>
        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono opacity-85 shrink-0">
          {isBrowserImage || isBrowserText ? (
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
          ) : (
            <Clock className="w-3.5 h-3.5 text-amber-500" />
          )}
          <span>{engineBadgeLabel}</span>
        </div>
      </div>

      {/* Format Pair Bar */}
      <div
        className={`p-3.5 border border-current/15 ${radiusClass} flex flex-wrap items-center justify-between gap-3 ${
          isDark ? 'bg-white/[0.02]' : 'bg-slate-50/70'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[11px] font-mono uppercase opacity-65">Dari</label>
          <select
            aria-label="Format Asal"
            disabled={locked}
            value={effectiveSource}
            onChange={(e) => {
              const next = e.target.value;
              setSourceFormat(next);
              if ((TEXT_DATA_FORMATS as readonly string[]).includes(next)) {
                setInputMode('text');
              } else {
                setInputMode('file');
              }
              setStatus('idle');
            }}
            className="px-2.5 py-1.5 rounded-lg border border-current/20 bg-transparent font-mono text-xs font-bold disabled:opacity-70"
          >
            {ALL_CONVERTER_FORMATS.map((fmt) => (
              <option key={fmt} value={fmt} className="text-slate-900">
                {fmt}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={locked}
            onClick={handleSwapFormats}
            aria-label="Tukar format asal dan tujuan"
            className="w-9 h-9 rounded-lg border border-current/15 inline-flex items-center justify-center hover:bg-current/5 disabled:opacity-40 cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
          </button>

          <label className="text-[11px] font-mono uppercase opacity-65">Ke</label>
          <select
            aria-label="Format Tujuan"
            disabled={locked}
            value={effectiveTarget}
            onChange={(e) => {
              setTargetFormat(e.target.value);
              setStatus('idle');
            }}
            className="px-2.5 py-1.5 rounded-lg border border-current/20 bg-transparent font-mono text-xs font-bold disabled:opacity-70"
          >
            {ALL_CONVERTER_FORMATS.map((fmt) => (
              <option key={fmt} value={fmt} className="text-slate-900">
                {fmt}
              </option>
            ))}
          </select>

          {locked && (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono opacity-70 ml-1">
              <Lock className="w-3 h-3" />
              <span>Preset SEO</span>
            </span>
          )}
        </div>

        {/* Mode toggle when text/data format is selected */}
        {isBrowserText && (
          <div className="inline-flex rounded-lg border border-current/15 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setInputMode('text')}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                inputMode === 'text' ? 'bg-current/10 font-semibold' : 'opacity-70'
              }`}
            >
              Tempel Teks
            </button>
            <button
              type="button"
              onClick={() => setInputMode('file')}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                inputMode === 'file' ? 'bg-current/10 font-semibold' : 'opacity-70'
              }`}
            >
              Unggah File
            </button>
          </div>
        )}

        {/* Quality Slider for Image Conversions */}
        {isBrowserImage && effectiveTarget !== 'PNG' && (
          <div className="flex items-center gap-2 text-xs">
            <span className="opacity-70">Kualitas</span>
            <input
              type="range"
              min={50}
              max={100}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="w-24 accent-blue-600"
            />
            <span className="font-mono tabular-nums font-semibold w-9">{quality}%</span>
          </div>
        )}
      </div>

      {/* Input Area: Dropzone OR Textarea */}
      {isBrowserText && inputMode === 'text' ? (
        <div className="space-y-1.5">
          <label className="text-xs font-medium opacity-75 inline-flex items-center gap-1.5">
            <FileCode2 className="w-3.5 h-3.5" />
            <span>Input {effectiveSource}</span>
          </label>
          <textarea
            rows={5}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder={`Tempel konten ${effectiveSource} Anda di sini...`}
            className="w-full p-3 rounded-xl border border-current/20 bg-transparent font-mono text-xs leading-relaxed"
          />
        </div>
      ) : (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0] ?? null;
            handlePickFile(file);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`p-6 sm:p-8 border-2 border-dashed border-current/20 hover:border-current/40 ${radiusClass} text-center cursor-pointer transition-colors space-y-2.5`}
        >
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept={isBrowserImage ? 'image/png,image/jpeg,image/webp' : undefined}
            onChange={(e) => handlePickFile(e.target.files?.[0] ?? null)}
          />
          <div
            className="w-11 h-11 rounded-xl mx-auto inline-flex items-center justify-center"
            style={{ backgroundColor: `${accent}1A`, color: accent }}
          >
            {isBrowserImage ? <Upload className="w-5 h-5" /> : <CloudUpload className="w-5 h-5" />}
          </div>
          {selectedFile ? (
            <div className="space-y-0.5">
              <p className="text-sm font-semibold truncate">{selectedFile.name}</p>
              <p className="font-mono text-xs tabular-nums opacity-70">
                {formatBytesCompact(selectedFile.size)} · Siap dikonversi ke {effectiveTarget}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-sm font-semibold">
                Seret &amp; lepas file {effectiveSource} di sini, atau klik untuk memilih
              </p>
              <p className="font-mono text-xs opacity-65 tabular-nums">
                Batas ukuran: {maxFileMb} MB · Output: {effectiveTarget}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Action Button & Progress */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          data-testid="vz-converter-run-btn"
          disabled={status === 'processing'}
          onClick={() => void runConversion()}
          className={`min-h-[44px] px-5 py-2.5 ${radiusClass} text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 active:scale-[0.98] transition-transform`}
          style={{ backgroundColor: accent, color: accentTextColor }}
        >
          <Wand2 className="w-4 h-4" />
          <span>
            {status === 'processing'
              ? `Memproses (${progress}%)...`
              : `Konversi ${effectiveSource} → ${effectiveTarget}`}
          </span>
        </button>

        {progress > 0 && status === 'processing' && (
          <div className="flex-1 min-w-[140px] h-2 rounded-full bg-current/10 overflow-hidden">
            <div
              className="h-full transition-all duration-200"
              style={{ width: `${progress}%`, backgroundColor: accent }}
            />
          </div>
        )}
      </div>

      {/* Error Message */}
      {errorMsg && (
        <div className="p-3 rounded-xl border border-red-400/40 bg-red-500/10 text-xs text-red-600 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Conversion Result */}
      {status === 'done' && fileResult && (
        <div
          data-testid="vz-converter-result"
          className={`p-4 border border-emerald-500/35 bg-emerald-500/[0.06] ${radiusClass} space-y-3`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300 truncate">
                Konversi Selesai · {fileResult.filename}
              </div>
              <div className="font-mono text-[11px] tabular-nums opacity-80">
                {fileResult.meta} · {formatBytesCompact(fileResult.originalBytes)} →{' '}
                {formatBytesCompact(fileResult.outputBytes)}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {textOutput && (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(textOutput);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className={`min-h-[40px] px-3 py-1.5 border border-current/20 ${radiusClass} text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-current/5`}
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Disalin' : 'Salin'}</span>
                </button>
              )}
              <a
                href={fileResult.downloadUrl}
                download={fileResult.filename}
                className={`min-h-[40px] px-3.5 py-1.5 ${radiusClass} text-xs font-semibold inline-flex items-center gap-1.5`}
                style={{ backgroundColor: accent, color: accentTextColor }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Hasil</span>
              </a>
            </div>
          </div>

          {textOutput && (
            <pre className="p-3 rounded-lg border border-current/15 bg-black/5 dark:bg-black/30 font-mono text-[11px] overflow-x-auto max-h-56 whitespace-pre-wrap break-words">
              {textOutput}
            </pre>
          )}
        </div>
      )}
    </section>
  );
}

// ============================================================================
// 6. PER-SITE INTERNAL SUBDOMAIN SEARCH BLOCK (`site_search`)
// ============================================================================

export function SiteSearchBlockView({
  block,
  site,
  accent,
  accentTextColor,
  radiusClass,
  cardSurfaceClass,
  mutedTextClass,
  customSurface,
  onNavigateHref,
  onNavigatePost,
}: {
  block: SiteBlock;
  site: SiteProject;
  accent: string;
  accentTextColor: string;
  radiusClass: string;
  cardSurfaceClass: string;
  mutedTextClass: string;
  customSurface?: string;
  onNavigateHref: (href: string, e: MouseEvent<HTMLAnchorElement>) => void;
  onNavigatePost?: (postSlug: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | SiteSearchCategory>('all');

  const includePages = block.searchIncludePages !== false;
  const includePosts = block.searchIncludePosts !== false;
  const includeProducts = block.searchIncludeProducts !== false;

  const availableTabs: Array<['all' | SiteSearchCategory, string]> = [
    ['all', 'Semua'],
    ...(includePages ? ([['page', 'Halaman']] as Array<['page', string]>) : []),
    ...(includePosts ? ([['post', 'Artikel']] as Array<['post', string]>) : []),
    ...(includeProducts ? ([['product', 'Produk']] as Array<['product', string]>) : []),
  ];

  const results: SiteSearchResultItem[] = searchSiteSubdomainContent(site, query, {
    includePages,
    includePosts,
    includeProducts,
    category: selectedCategory,
    limit: 12,
  });

  const placeholderText =
    block.searchPlaceholder?.trim() ||
    `Cari halaman, artikel, atau produk di ${site.hostname}...`;

  return (
    <section
      id={`sec-${block.id}`}
      data-testid="site-internal-search-block"
      className={`p-5 sm:p-6 ${cardSurfaceClass} ${radiusClass} space-y-4`}
      style={customSurface ? { backgroundColor: customSurface } : undefined}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div className="space-y-1">
          {block.eyebrow && (
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: accent }}>
              {block.eyebrow}
            </p>
          )}
          <h2 className="font-display text-xl sm:text-2xl font-bold">{block.heading}</h2>
          {block.subheading && (
            <p className={`text-sm leading-relaxed ${mutedTextClass}`}>{block.subheading}</p>
          )}
        </div>
        <span className="font-mono text-[11px] opacity-70 shrink-0">
          Indeks: https://{site.hostname}
        </span>
      </div>

      {/* Search Input Bar */}
      <div className="relative">
        <Search className="w-4 h-4 opacity-55 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          aria-label={`Pencarian internal ${site.hostname}`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholderText}
          className={`w-full pl-10 pr-10 py-3 text-sm border border-current/20 bg-transparent ${radiusClass} focus:outline-none focus:ring-2`}
          style={{ outlineColor: accent }}
        />
        {query && (
          <button
            type="button"
            aria-label="Hapus kata kunci pencarian"
            onClick={() => setQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-current/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Category Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {availableTabs.map(([catKey, catLabel]) => (
            <button
              key={catKey}
              type="button"
              onClick={() => setSelectedCategory(catKey)}
              className={`px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                selectedCategory === catKey
                  ? 'border-transparent'
                  : 'border-current/15 opacity-75 hover:opacity-100'
              }`}
              style={
                selectedCategory === catKey
                  ? { backgroundColor: accent, color: accentTextColor }
                  : undefined
              }
            >
              {catLabel}
            </button>
          ))}
        </div>
        <span className="font-mono text-[11px] opacity-65 tabular-nums">
          {query.trim()
            ? `${results.length} hasil ditemukan`
            : `${results.length} item terindeks`}
        </span>
      </div>

      {/* Results List */}
      {results.length === 0 ? (
        <div className={`p-5 border border-dashed border-current/20 ${radiusClass} text-center text-xs opacity-75`}>
          Tidak ada konten di <span className="font-mono font-semibold">{site.hostname}</span> yang cocok dengan kata kunci &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {results.map((item) => (
            <a
              key={item.id}
              href={sanitizeHref(item.urlPath)}
              onClick={(e) => {
                if (item.kind === 'post' && item.targetPostSlug && onNavigatePost) {
                  e.preventDefault();
                  onNavigatePost(item.targetPostSlug);
                  return;
                }
                onNavigateHref(item.urlPath, e);
              }}
              className={`group p-3.5 border border-current/15 hover:border-current/35 ${radiusClass} transition-all bg-current/[0.02] hover:bg-current/[0.05] flex flex-col justify-between gap-2`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-mono text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: accent }}
                  >
                    {item.badgeLabel}
                  </span>
                  {item.priceLabel && (
                    <span className="font-mono text-[10px] opacity-75 font-semibold shrink-0 tabular-nums">
                      {item.priceLabel}
                    </span>
                  )}
                </div>
                <h3 className="font-display text-sm font-bold group-hover:underline leading-snug">
                  {item.title}
                </h3>
                {item.snippet && (
                  <p className={`text-xs leading-relaxed line-clamp-2 ${mutedTextClass}`}>
                    {item.snippet}
                  </p>
                )}
              </div>
              <div className="font-mono text-[10px] opacity-60 truncate">
                {item.fullUrl}
              </div>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

// ============================================================================
// 7. HELPER TO RENDER CUSTOM_HEADER & CUSTOM_FOOTER BLOCKS IN CANVAS
// ============================================================================

export function CustomHeaderBlockView({
  block,
  site,
  activePageSlug,
  primaryDisplayHost,
  accent,
  accentTextColor,
  isDark,
  radiusClass,
  forcedViewport,
  onNavigateHref,
  onNavigatePost,
  visitorThemePreference,
  onChangeVisitorTheme,
}: {
  block: SiteBlock;
  site: SiteProject;
  activePageSlug: string | null;
  primaryDisplayHost: string;
  accent: string;
  accentTextColor: string;
  isDark: boolean;
  radiusClass: string;
  forcedViewport?: 'desktop' | 'tablet' | 'mobile';
  onNavigateHref: (href: string, e: MouseEvent<HTMLAnchorElement>) => void;
  onNavigatePost?: (postSlug: string) => void;
  visitorThemePreference?: VisitorThemePreference;
  onChangeVisitorTheme?: (next: VisitorThemePreference) => void;
}) {
  const links =
    block.navLinks && block.navLinks.length > 0
      ? block.navLinks
      : resolveEffectiveHeaderNavLinks(site);

  return (
    <section id={`sec-${block.id}`} aria-label={block.heading || 'Custom Header'}>
      <SiteNavigationHeader
        site={site}
        activePageSlug={activePageSlug}
        links={links}
        navStyle={block.navStyle ?? 'hybrid_responsive'}
        mobileTriggerStyle={block.mobileTriggerStyle ?? 'hamburger'}
        headerCta={
          block.ctaLabel
            ? {
                enabled: true,
                label: block.ctaLabel,
                href: block.ctaHref || '#cta',
              }
            : undefined
        }
        brandTitle={block.heading || site.name}
        brandSubtitle={block.subheading}
        primaryDisplayHost={primaryDisplayHost}
        accent={accent}
        accentTextColor={accentTextColor}
        isDark={isDark}
        radiusClass={radiusClass}
        containerWidthClass="w-full"
        headerClassName={`border ${radiusClass} ${
          isDark
            ? 'border-[#252B3B] bg-[#13161C]'
            : 'border-slate-200 bg-white'
        }`}
        showHeaderSearch={Boolean(site.advancedDesign?.showHeaderSearch)}
        showHeaderThemeSwitcher={Boolean(site.advancedDesign?.showHeaderThemeSwitcher)}
        headerThemeSwitcherStyle={site.advancedDesign?.headerThemeSwitcherStyle ?? 'cycle'}
        visitorThemePreference={visitorThemePreference}
        onChangeVisitorTheme={onChangeVisitorTheme}
        forcedViewport={forcedViewport}
        onNavigateHref={onNavigateHref}
        onNavigatePost={onNavigatePost}
        isInlineBlock
      />
    </section>
  );
}

// ============================================================================
// 7. VISITOR THEME SWITCHER CONTROL, BLOCK & FLOATING CORNER WIDGET
// ============================================================================

const VISITOR_THEME_OPTIONS: ReadonlyArray<{
  value: VisitorThemePreference;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: 'light',
    label: 'Terang (Light)',
    shortLabel: 'Terang',
    description: 'Tampilan latar terang berfokus kontras siang hari',
  },
  {
    value: 'dark',
    label: 'Gelap (Dark)',
    shortLabel: 'Gelap',
    description: 'Tampilan latar gelap nyaman untuk mata',
  },
  {
    value: 'system',
    label: 'Sistem Perangkat',
    shortLabel: 'Sistem',
    description: 'Otomatis mengikuti mode terang/gelap OS perangkat Anda',
  },
];

function VisitorThemeIcon({
  mode,
  className = 'w-4 h-4 shrink-0',
}: {
  mode: VisitorThemePreference;
  className?: string;
}) {
  if (mode === 'light') return <Sun className={className} />;
  if (mode === 'dark') return <Moon className={className} />;
  return <Monitor className={className} />;
}

export interface SiteThemeSwitcherControlProps {
  styleVariant: ThemeSwitcherUiStyle;
  preference: VisitorThemePreference;
  onChangePreference: (next: VisitorThemePreference) => void;
  isDark: boolean;
  accent: string;
  accentTextColor: string;
  radiusClass: string;
  showLabels?: boolean;
  compact?: boolean;
  testIdPrefix?: string;
}

export function SiteThemeSwitcherControl({
  styleVariant,
  preference,
  onChangePreference,
  isDark,
  accent,
  accentTextColor,
  radiusClass,
  showLabels = true,
  compact = false,
  testIdPrefix = 'site-theme-switcher',
}: SiteThemeSwitcherControlProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const currentOpt =
    VISITOR_THEME_OPTIONS.find((o) => o.value === preference) ?? VISITOR_THEME_OPTIONS[0];

  if (styleVariant === 'cycle') {
    const nextMode = getNextCycledVisitorTheme(preference);
    const nextOpt =
      VISITOR_THEME_OPTIONS.find((o) => o.value === nextMode) ?? VISITOR_THEME_OPTIONS[0];
    return (
      <button
        type="button"
        data-testid={`${testIdPrefix}-cycle-btn`}
        aria-label={`Mode tema saat ini: ${currentOpt.label}. Klik untuk beralih ke ${nextOpt.label}`}
        title={`Tema: ${currentOpt.label} (Klik untuk ${nextOpt.shortLabel})`}
        onClick={() => onChangePreference(nextMode)}
        className={`inline-flex items-center justify-center gap-1.5 ${
          compact ? 'min-h-[38px] px-2.5 py-1.5 text-xs' : 'min-h-[40px] px-3.5 py-2 text-xs'
        } font-semibold border ${radiusClass} transition-all active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer ${
          isDark
            ? 'border-white/15 bg-white/[0.06] text-slate-100 hover:bg-white/10'
            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
        }`}
      >
        <VisitorThemeIcon mode={preference} className="w-4 h-4 shrink-0" />
        {showLabels && <span>{currentOpt.shortLabel}</span>}
      </button>
    );
  }

  if (styleVariant === 'dropdown') {
    const panelSurface = isDark
      ? 'bg-[#121620] border-[#252B3B] text-slate-100'
      : 'bg-white border-slate-200 text-slate-900';

    return (
      <div className="relative inline-block text-left shrink-0">
        <button
          type="button"
          data-testid={`${testIdPrefix}-dropdown-trigger`}
          aria-expanded={dropdownOpen}
          aria-haspopup="listbox"
          aria-label={`Pilih tema tampilan situs (aktif: ${currentOpt.label})`}
          onClick={() => setDropdownOpen((v) => !v)}
          className={`inline-flex items-center justify-between gap-2 ${
            compact ? 'min-h-[38px] px-2.5 py-1.5 text-xs' : 'min-h-[40px] px-3.5 py-2 text-xs'
          } font-semibold border ${radiusClass} transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isDark
              ? 'border-white/15 bg-white/[0.06] text-slate-100 hover:bg-white/10'
              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <VisitorThemeIcon mode={preference} className="w-4 h-4 shrink-0" />
            {showLabels && <span>{currentOpt.shortLabel}</span>}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 opacity-70 transition-transform ${
              dropdownOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {dropdownOpen && (
          <div
            role="listbox"
            data-testid={`${testIdPrefix}-dropdown-menu`}
            className={`absolute right-0 mt-1.5 w-52 p-1.5 border shadow-xl z-50 ${radiusClass} ${panelSurface}`}
          >
            {VISITOR_THEME_OPTIONS.map((opt) => {
              const active = opt.value === preference;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={active}
                  data-testid={`${testIdPrefix}-option-${opt.value}`}
                  onClick={() => {
                    onChangePreference(opt.value);
                    setDropdownOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    active ? 'font-semibold' : 'hover:bg-current/5 opacity-85 hover:opacity-100'
                  }`}
                  style={
                    active
                      ? { backgroundColor: accent, color: accentTextColor }
                      : undefined
                  }
                >
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    <VisitorThemeIcon mode={opt.value} className="w-3.5 h-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Default: 'segmented' 3-button bar (Terang / Gelap / Sistem)
  return (
    <div
      role="group"
      aria-label="Pemilih tema tampilan (Terang, Gelap, Sistem)"
      data-testid={`${testIdPrefix}-segmented`}
      className={`inline-flex items-center gap-1 p-1 border ${radiusClass} ${
        isDark
          ? 'border-white/15 bg-white/[0.05]'
          : 'border-slate-200 bg-slate-100/90'
      }`}
    >
      {VISITOR_THEME_OPTIONS.map((opt) => {
        const active = opt.value === preference;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            data-testid={`${testIdPrefix}-option-${opt.value}`}
            onClick={() => onChangePreference(opt.value)}
            title={opt.label}
            className={`inline-flex items-center justify-center gap-1.5 ${
              compact ? 'min-h-[30px] px-2.5 py-1 text-[11px]' : 'min-h-[34px] px-3 py-1.5 text-xs'
            } font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'shadow-sm'
                : isDark
                  ? 'text-slate-300 hover:text-white hover:bg-white/5'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
            style={
              active
                ? { backgroundColor: accent, color: accentTextColor }
                : undefined
            }
          >
            <VisitorThemeIcon mode={opt.value} className="w-3.5 h-3.5 shrink-0" />
            {showLabels && <span>{opt.shortLabel}</span>}
          </button>
        );
      })}
    </div>
  );
}

export interface SiteThemeSwitcherBlockProps {
  block: SiteBlock;
  site: SiteProject;
  primaryDisplayHost: string;
  preference: VisitorThemePreference;
  systemPrefersDark: boolean;
  onChangePreference: (next: VisitorThemePreference) => void;
  isDark: boolean;
  accent: string;
  accentTextColor: string;
  radiusClass: string;
  cardBorderClass: string;
  cardBgClass: string;
  mutedTextClass: string;
}

export function SiteThemeSwitcherBlock({
  block,
  site,
  primaryDisplayHost,
  preference,
  systemPrefersDark,
  onChangePreference,
  isDark,
  accent,
  accentTextColor,
  radiusClass,
  cardBorderClass,
  cardBgClass,
  mutedTextClass,
}: SiteThemeSwitcherBlockProps) {
  const styleVariant: ThemeSwitcherUiStyle = block.themeSwitcherStyle ?? 'segmented';
  const showLabels = block.themeSwitcherShowLabels !== false;
  const showSystemHint = block.themeSwitcherShowSystemHint !== false;
  const centered = block.alignment !== 'left';

  const activeOption =
    VISITOR_THEME_OPTIONS.find((o) => o.value === preference) ?? VISITOR_THEME_OPTIONS[0];
  const resolvedLabel = isDark ? 'Gelap (Dark)' : 'Terang (Light)';

  return (
    <section
      id={`sec-${block.id}`}
      data-testid="site-theme-switcher-block"
      aria-label={block.heading || 'Pengalih Tema Tampilan'}
      className="py-4"
    >
      <div
        className={`p-5 sm:p-6 ${radiusClass} ${cardBorderClass} ${cardBgClass} ${
          centered ? 'text-center' : 'text-left'
        }`}
      >
        <div
          className={`flex flex-col ${
            centered
              ? 'items-center justify-center'
              : 'sm:flex-row sm:items-center sm:justify-between'
          } gap-4`}
        >
          <div className={centered ? 'max-w-xl mx-auto space-y-1.5' : 'max-w-xl space-y-1.5'}>
            {block.eyebrow && (
              <p
                className="font-mono text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: accent }}
              >
                {block.eyebrow}
              </p>
            )}
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight">
              {block.heading || 'Pilih Mode Tampilan Situs'}
            </h2>
            {block.subheading && (
              <p className={`text-xs sm:text-sm leading-relaxed ${mutedTextClass}`}>
                {block.subheading}
              </p>
            )}
          </div>

          <div className="shrink-0">
            <SiteThemeSwitcherControl
              testIdPrefix={`block-theme-switcher-${block.id}`}
              styleVariant={styleVariant}
              preference={preference}
              onChangePreference={onChangePreference}
              isDark={isDark}
              accent={accent}
              accentTextColor={accentTextColor}
              radiusClass={radiusClass}
              showLabels={showLabels}
            />
          </div>
        </div>

        {showSystemHint && (
          <div
            className={`mt-4 pt-3 border-t ${
              isDark ? 'border-white/10' : 'border-slate-200/80'
            } flex flex-wrap items-center ${
              centered ? 'justify-center' : 'justify-between'
            } gap-2 text-xs ${mutedTextClass}`}
          >
            <span>
              Mode dipilih: <strong className="text-current">{activeOption.label}</strong>
              {preference === 'system'
                ? ` · Mengikuti OS (${systemPrefersDark ? 'Gelap' : 'Terang'})`
                : ` · Aktif: ${resolvedLabel}`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px]">
              Tersimpan untuk {primaryDisplayHost || site.hostname}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

export interface SiteFloatingThemeSwitcherProps {
  position: FloatingThemeSwitcherPosition;
  styleVariant: ThemeSwitcherUiStyle;
  preference: VisitorThemePreference;
  onChangePreference: (next: VisitorThemePreference) => void;
  isDark: boolean;
  accent: string;
  accentTextColor: string;
  radiusClass: string;
  hasMobileBottomDeck?: boolean;
}

export function SiteFloatingThemeSwitcher({
  position,
  styleVariant,
  preference,
  onChangePreference,
  isDark,
  accent,
  accentTextColor,
  radiusClass,
  hasMobileBottomDeck = false,
}: SiteFloatingThemeSwitcherProps) {
  const posClass =
    position === 'bottom_left'
      ? 'left-4 sm:left-5'
      : 'right-4 sm:right-5';
  const bottomClass = hasMobileBottomDeck
    ? 'bottom-20 sm:bottom-5'
    : 'bottom-4 sm:bottom-5';

  return (
    <div
      data-testid="site-floating-theme-switcher"
      className={`fixed ${posClass} ${bottomClass} z-40 shadow-lg ${radiusClass}`}
    >
      <SiteThemeSwitcherControl
        testIdPrefix="floating-theme-switcher"
        styleVariant={styleVariant}
        preference={preference}
        onChangePreference={onChangePreference}
        isDark={isDark}
        accent={accent}
        accentTextColor={accentTextColor}
        radiusClass={radiusClass}
        showLabels={styleVariant !== 'cycle'}
        compact
      />
    </div>
  );
}
