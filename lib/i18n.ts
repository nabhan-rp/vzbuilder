import type { Language } from './types';

export const UI_COPY: Record<
  Language,
  {
    brandTagline: string;
    nav: {
      workspace: string;
      hubAll: string;
      serviceBuilder: string;
      serviceBusiness: string;
      serviceBlog: string;
      automation: string;
      assets: string;
      autopost: string;
      auditLog: string;
      trash: string;
      health: string;
      legal: string;
      changelog: string;
      ownerSection: string;
      moderation: string;
      createSite: string;
      portalVz: string;
      ssoAccount: string;
    };
    topBar: {
      hostSwitchAria: string;
      themeLight: string;
      themeDark: string;
      signIn: string;
      saveDraft: string;
      savingDraft: string;
      switchToDraft: string;
      switchingToDraft: string;
      installApp: string;
      publish: string;
      publishing: string;
      previewSite: string;
      backToHub: string;
    };
    hub: {
      titleBuilder: string;
      subtitleBuilder: string;
      titleBusiness: string;
      subtitleBusiness: string;
      titleBlog: string;
      subtitleBlog: string;
      statSites: string;
      statPublished: string;
      statScheduled: string;
      statViews: string;
      quickLaunchTitle: string;
      quickBlogTitle: string;
      quickBlogDesc: string;
      quickBuilderTitle: string;
      quickBuilderDesc: string;
      quickBusinessTitle: string;
      quickBusinessDesc: string;
      searchPlaceholder: string;
      filterAll: string;
      colSite: string;
      colService: string;
      colSubdomain: string;
      colStatus: string;
      colContent: string;
      colActions: string;
      openStudio: string;
      preview: string;
      deleteConfirm: string;
      emptyTitle: string;
      emptyDesc: string;
    };
    createModal: {
      title: string;
      subtitle: string;
      stepService: string;
      builderModeLabel: string;
      modePersonal: string;
      modeBusiness: string;
      siteNameLabel: string;
      siteNamePlaceholder: string;
      subdomainLabel: string;
      slugPlaceholder: string;
      domainRulePrefix: string;
      seoDescLabel: string;
      seoDescPlaceholder: string;
      cancel: string;
      submit: string;
      submitting: string;
    };
    autopost: {
      title: string;
      subtitle: string;
      runCronNow: string;
      runningCron: string;
      newJobTitle: string;
      targetSite: string;
      payloadType: string;
      postTitle: string;
      postExcerpt: string;
      postBody: string;
      scheduleAt: string;
      recurrence: string;
      makeDueNow: string;
      createJob: string;
      queueTitle: string;
      logsTitle: string;
      webhookTitle: string;
      webhookDesc: string;
      publishNowBtn: string;
    };
    status: {
      published: string;
      draft: string;
      scheduled: string;
      failed: string;
      paused: string;
    };
    footer: {
      operatorLabel: string;
      sponsorLabel: string;
      ecosystemHeading: string;
      legalHeading: string;
      terms: string;
      privacy: string;
      storage: string;
      abuse: string;
      changelog: string;
    };
  }
> = {
  id: {
    brandTagline: 'a-Nice web builder service · a-Nice blogging platform · a-Nice marketplace landing page creation!',
    nav: {
      workspace: 'Ruang Kerja 3-in-1',
      hubAll: 'Semua Situs & Portal',
      serviceBuilder: 'VZ Web Builder',
      serviceBusiness: 'VZ Business (Marketplace)',
      serviceBlog: 'Go-Blog (*.kaca.blog)',
      automation: 'Otomasi & Aset',
      assets: 'Manajer Aset & Media',
      autopost: 'Auto-Posting Terjadwal',
      auditLog: 'Audit Log',
      trash: 'Recycle Bin (14 Hari)',
      health: 'Service Health',
      legal: 'Legal & Kepatuhan',
      changelog: 'Pembaruan (Changelog)',
      ownerSection: 'Moderasi Owner',
      moderation: 'Kotak Masuk Abuse',
      createSite: 'Buat Situs Baru',
      portalVz: 'Portal vz.gay',
      ssoAccount: 'Sesi & Profil Akun',
    },
    topBar: {
      hostSwitchAria: 'Ganti host portal aktif',
      themeLight: 'Terang',
      themeDark: 'Gelap',
      signIn: 'Akun VZ',
      saveDraft: 'Simpan Draf',
      savingDraft: 'Menyimpan...',
      switchToDraft: 'Ubah ke Draf',
      switchingToDraft: 'Mengubah...',
      installApp: 'Install App',
      publish: 'Publikasikan',
      publishing: 'Menerbitkan...',
      previewSite: 'Pratinjau Subdomain',
      backToHub: 'Kembali ke Hub',
    },
    hub: {
      titleBuilder: 'Pusat VZ Web Builder, Go-Blog & Marketplace',
      subtitleBuilder:
        'Bangun landing page, publikasi blog (*.kaca.blog), dan etalase marketplace SaaS (*.jajanan.online) secara terpadu lengkap dengan auto-posting terjadwal.',
      titleBusiness: 'VZ Business — Marketplace & Storefront Builder',
      subtitleBusiness:
        'Kelola etalase toko online SaaS dengan subdomain khusus *.jajanan.online, katalog produk, QRIS, dan jadwal rilis promo otomatis (sponsor jajanserver.com).',
      titleBlog: 'Go-Blog — Platform Blogging & Auto-Posting',
      subtitleBlog:
        'Tulis, jadwalkan, dan publikasikan artikel SEO-ready khusus pada subdomain *.kaca.blog lengkap dengan RSS 2.0, Sitemap XML, dan JSON-LD otomatis.',
      statSites: 'Total Situs',
      statPublished: 'Aktif / Terbit',
      statScheduled: 'Antrean Auto-Post',
      statViews: 'Kunjungan / Bln',
      quickLaunchTitle: 'Mulai Cepat — Pilih Layanan 3-in-1',
      quickBlogTitle: 'Buat Go-Blog',
      quickBlogDesc: 'Subdomain khusus *.kaca.blog · Editor artikel & RSS otomatis',
      quickBuilderTitle: 'Buat Website Personal',
      quickBuilderDesc: 'Khusus *.orgz.top & *.kopi.pw · Landing page & portofolio',
      quickBusinessTitle: 'Buat Marketplace SaaS',
      quickBusinessDesc: 'Subdomain khusus *.jajanan.online · Katalog produk & promo terjadwal',
      searchPlaceholder: 'Cari nama situs, subdomain wildcard, atau layanan...',
      filterAll: 'Semua',
      colSite: 'Situs',
      colService: 'Layanan',
      colSubdomain: 'Subdomain Aktif',
      colStatus: 'Status',
      colContent: 'Konten',
      colActions: 'Aksi',
      openStudio: 'Buka Editor',
      preview: 'Pratinjau',
      deleteConfirm: 'Hapus situs ini beserta jadwal auto-post terkait?',
      emptyTitle: 'Belum ada situs yang cocok',
      emptyDesc: 'Buat situs website, blog *.kaca.blog, atau marketplace *.jajanan.online pertama Anda.',
    },
    createModal: {
      title: 'Buat Situs & Hubungkan Subdomain Instan',
      subtitle: 'Aturan subdomain otomatis menyesuaikan layanan yang dipilih di ekosistem vz.gay.',
      stepService: '1. Pilih Layanan Utama',
      builderModeLabel: 'Mode Penggunaan VZ Web Builder',
      modePersonal: 'Individual / Personal (.orgz.top, .kopi.pw)',
      modeBusiness: 'Business / Marketplace (Khusus .jajanan.online)',
      siteNameLabel: 'Nama Situs / Brand',
      siteNamePlaceholder: 'Contoh: Warung Kopi Nusantara',
      subdomainLabel: 'Alamat Subdomain Otomatis',
      slugPlaceholder: 'nama-subdomain',
      domainRulePrefix: 'Aturan Subdomain',
      seoDescLabel: 'Deskripsi Singkat SEO',
      seoDescPlaceholder: 'Ringkasan 1-2 kalimat untuk mesin pencari dan OpenGraph.',
      cancel: 'Batal',
      submit: 'Buat & Buka Editor',
      submitting: 'Membuat...',
    },
    autopost: {
      title: 'Mesin Auto-Posting Terjadwal & Webhook',
      subtitle:
        'Jadwalkan penerbitan artikel blog (*.kaca.blog), pengumuman website, atau rilis produk marketplace (*.jajanan.online) secara otomatis dan berkala.',
      runCronNow: 'Jalankan Antrean Auto-Post Sekarang',
      runningCron: 'Memproses Antrean...',
      newJobTitle: 'Jadwalkan Auto-Post Baru',
      targetSite: 'Situs Tujuan',
      payloadType: 'Tipe Publikasi',
      postTitle: 'Judul Artikel / Produk / Pengumuman',
      postExcerpt: 'Ringkasan Singkat',
      postBody: 'Konten Lengkap (Markdown didukung)',
      scheduleAt: 'Waktu Tayang (UTC / Lokal)',
      recurrence: 'Pengulangan',
      makeDueNow: 'Siap Terbit Sekarang',
      createJob: 'Simpan ke Antrean Auto-Post',
      queueTitle: 'Antrean Jadwal Publikasi',
      logsTitle: 'Riwayat Eksekusi Auto-Post & Webhook',
      webhookTitle: 'Pemicu Webhook Eksternal (n8n / GitHub Actions / Zapier)',
      webhookDesc:
        'Kirim permintaan POST JSON dengan header Authorization: Bearer ke endpoint situs untuk memublikasikan konten secara otomatis.',
      publishNowBtn: 'Terbitkan Sekarang',
    },
    status: {
      published: 'Terbit',
      draft: 'Draf',
      scheduled: 'Terjadwal',
      failed: 'Gagal',
      paused: 'Dijeda',
    },
    footer: {
      operatorLabel: 'Dioperasikan oleh PT Galeri Langkah Bahagia Yuwana (galbay)',
      sponsorLabel: 'Didukung oleh JajanServer (jajanserver.com) · Ekosistem vz.gay',
      ecosystemHeading: 'Ekosistem vz.gay',
      legalHeading: 'Legal & Pengembangan',
      terms: 'Syarat & Ketentuan',
      privacy: 'Kebijakan Privasi',
      storage: 'Penyimpanan & Sub-Prosesor',
      abuse: 'Lapor Abuse / DMCA',
      changelog: 'Changelog (Under Development)',
    },
  },
  en: {
    brandTagline: 'a-Nice web builder service · a-Nice blogging platform · a-Nice marketplace landing page creation!',
    nav: {
      workspace: '3-in-1 Workspace',
      hubAll: 'All Sites & Portals',
      serviceBuilder: 'VZ Web Builder',
      serviceBusiness: 'VZ Business (Marketplace)',
      serviceBlog: 'Go-Blog (*.kaca.blog)',
      automation: 'Automation & Assets',
      assets: 'Asset & Media Manager',
      autopost: 'Scheduled Auto-Posting',
      auditLog: 'Audit Log',
      trash: 'Recycle Bin (14 Days)',
      health: 'Service Health',
      legal: 'Legal & Compliance',
      changelog: 'Updates (Changelog)',
      ownerSection: 'Owner Moderation',
      moderation: 'Abuse Inbox',
      createSite: 'Create New Site',
      portalVz: 'vz.gay Portal',
      ssoAccount: 'Account Session',
    },
    topBar: {
      hostSwitchAria: 'Switch active portal host',
      themeLight: 'Light',
      themeDark: 'Dark',
      signIn: 'VZ Account',
      saveDraft: 'Save Draft',
      savingDraft: 'Saving...',
      switchToDraft: 'Switch to Draft',
      switchingToDraft: 'Switching...',
      installApp: 'Install App',
      publish: 'Publish',
      publishing: 'Publishing...',
      previewSite: 'Preview Subdomain',
      backToHub: 'Back to Hub',
    },
    hub: {
      titleBuilder: 'VZ Web Builder, Go-Blog & Marketplace Hub',
      subtitleBuilder:
        'Build websites, blogs (*.kaca.blog), and SaaS storefronts (*.jajanan.online) in one unified workspace with scheduled auto-posting.',
      titleBusiness: 'VZ Business — SaaS Marketplace & Storefront Builder',
      subtitleBusiness:
        'Manage turnkey online storefronts on exclusive *.jajanan.online subdomains, with product catalogs, QRIS checkout, and scheduled promos (sponsored by jajanserver.com).',
      titleBlog: 'Go-Blog — Blogging & Auto-Posting Platform',
      subtitleBlog:
        'Write, schedule, and auto-publish SEO-ready articles exclusively on *.kaca.blog with automatic RSS 2.0, XML Sitemap, and JSON-LD.',
      statSites: 'Total Sites',
      statPublished: 'Published',
      statScheduled: 'Scheduled Queue',
      statViews: 'Monthly Views',
      quickLaunchTitle: 'Quick Launch — Choose a 3-in-1 Service',
      quickBlogTitle: 'Create Go-Blog',
      quickBlogDesc: 'Dedicated *.kaca.blog subdomain · Article studio & RSS feed',
      quickBuilderTitle: 'Create Personal Website',
      quickBuilderDesc: 'Exclusive *.orgz.top & *.kopi.pw · Landing pages & portfolios',
      quickBusinessTitle: 'Create SaaS Marketplace',
      quickBusinessDesc: 'Dedicated *.jajanan.online · Product catalog & scheduled promos',
      searchPlaceholder: 'Search site name, wildcard subdomain, or service...',
      filterAll: 'All',
      colSite: 'Site',
      colService: 'Service',
      colSubdomain: 'Active Subdomain',
      colStatus: 'Status',
      colContent: 'Content',
      colActions: 'Actions',
      openStudio: 'Open Studio',
      preview: 'Preview',
      deleteConfirm: 'Delete this site and its scheduled auto-post jobs?',
      emptyTitle: 'No matching sites found',
      emptyDesc: 'Create your first website, *.kaca.blog publication, or *.jajanan.online marketplace.',
    },
    createModal: {
      title: 'Create Site & Connect Instant Subdomain',
      subtitle: 'Subdomain choices automatically match the service you select in the vz.gay ecosystem.',
      stepService: '1. Select Primary Service',
      builderModeLabel: 'VZ Web Builder Usage Mode',
      modePersonal: 'Individual / Personal (.orgz.top, .kopi.pw)',
      modeBusiness: 'Business / Marketplace (.jajanan.online only)',
      siteNameLabel: 'Site / Brand Name',
      siteNamePlaceholder: 'e.g. Nusantara Coffee Roasters',
      subdomainLabel: 'Automatic Subdomain Address',
      slugPlaceholder: 'your-subdomain',
      domainRulePrefix: 'Subdomain Rule',
      seoDescLabel: 'Short SEO Description',
      seoDescPlaceholder: '1-2 sentence summary for search engines and OpenGraph cards.',
      cancel: 'Cancel',
      submit: 'Create & Open Studio',
      submitting: 'Creating...',
    },
    autopost: {
      title: 'Scheduled Auto-Posting Engine & Webhooks',
      subtitle:
        'Schedule blog articles (*.kaca.blog), website updates, or marketplace product launches (*.jajanan.online) to publish automatically on schedule.',
      runCronNow: 'Run Auto-Post Queue Now',
      runningCron: 'Running Queue...',
      newJobTitle: 'Schedule New Auto-Post',
      targetSite: 'Target Site',
      payloadType: 'Publication Type',
      postTitle: 'Article / Product / Announcement Title',
      postExcerpt: 'Short Excerpt',
      postBody: 'Full Content (Markdown supported)',
      scheduleAt: 'Publish At',
      recurrence: 'Recurrence',
      makeDueNow: 'Mark Due Now',
      createJob: 'Add to Auto-Post Queue',
      queueTitle: 'Scheduled Publication Queue',
      logsTitle: 'Auto-Post & Webhook Execution Logs',
      webhookTitle: 'External Webhook Trigger (n8n / GitHub Actions / Zapier)',
      webhookDesc:
        'Send a POST JSON request with Authorization: Bearer header to a site webhook endpoint for instant automated publishing.',
      publishNowBtn: 'Publish Now',
    },
    status: {
      published: 'Published',
      draft: 'Draft',
      scheduled: 'Scheduled',
      failed: 'Failed',
      paused: 'Paused',
    },
    footer: {
      operatorLabel: 'Operated by PT Galeri Langkah Bahagia Yuwana (galbay)',
      sponsorLabel: 'Sponsored by JajanServer (jajanserver.com) · vz.gay Ecosystem',
      ecosystemHeading: 'vz.gay Ecosystem',
      legalHeading: 'Legal & Development',
      terms: 'Terms of Service',
      privacy: 'Privacy Policy',
      storage: 'Storage & Sub-Processors',
      abuse: 'Report Abuse / DMCA',
      changelog: 'Changelog (Under Development)',
    },
  },
};
