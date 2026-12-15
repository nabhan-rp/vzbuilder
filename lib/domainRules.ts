import type {
  BuilderAccountMode,
  PortalHost,
  ServiceType,
  SiteProject,
  WildcardRootDomain,
} from './types';

export const WILDCARD_DOMAINS: readonly WildcardRootDomain[] = [
  'kaca.blog',
  'orgz.top',
  'jajanan.online',
  'kopi.pw',
] as const;

export const PORTAL_HOSTS: readonly PortalHost[] = [
  'builder.vz.gay',
  'business.vz.gay',
  'go-blog.vz.gay',
] as const;

export const RESERVED_SLUGS: Readonly<Record<string, readonly string[]>> = {
  '*': [
    // Infrastruktur, Protokol, DNS & Jaringan
    'www', 'api', 'graphql', 'grpc', 'ws', 'wss', 'socket', 'rpc',
    'v1', 'v2', 'v3', 'ns', 'ns1', 'ns2', 'ns3', 'ns4', 'ns5', 'ns6', 'ns7', 'ns8',
    'dns', 'doh', 'cname', 'cnames', 'aname', 'alias', 'aliases', 'txt', 'srv',
    'ptr', 'soa', 'caa', 'naptr', 'dnskey', 'ds', 'nsec', 'nsec3', 'rrsig',
    'tlsa', 'sshfp', 'svcb', 'https', 'dnssec', 'ddns', 'dyndns', 'rdap',
    'anycast', 'unicast', 'multicast', 'bgp', 'asn', 'peering', 'ix', 'ixp',
    'reverse', 'arpa', 'in-addr',
    'cdn', 'static', 'assets', 'media', 'files', 'storage', 'r2', 's3', 'd1', 'kv',
    'do', 'durable', 'durable-objects', 'queues', 'queue', 'hyperdrive', 'vectorize',
    'ai-gateway', 'turnstile', 'challenge', 'captcha', 'cloudflared', 'argo', 'warp',
    'zerotrust', 'zero-trust', 'access', 'pages', 'opennext', 'wrangler', 'miniflare', 'workerd',
    'custom-domain', 'customdomain', 'custom-domains', 'customdomains',
    'domain', 'domains', 'subdomain', 'subdomains', 'hostname', 'hostnames',
    'host', 'hosts', 'zone', 'zones', 'route', 'routes', 'router', 'routing',
    'fallback', 'fallback-origin', 'tunnel', 'tunnels',
    'well-known', 'security-txt', 'ads-txt', 'app-ads-txt', 'humans-txt',
    'favicon', 'manifest', 'service-worker', 'sw', 'bot', 'bots', 'crawler', 'spider',
    'proxy', 'worker', 'workers', 'edge', 'gateway', 'ingress', 'origin',
    'lb', 'mirror', 'relay', 'resolver', 'waf', 'firewall', 'bastion',
    'ftp', 'sftp', 'ssh', 'vpn', 'wpad', 'isatap', 'teredo',
    'intranet', 'extranet', 'corp', 'localhost', 'local', 'internal',
    'webhook', 'webhooks', 'cron', 'rss', 'sitemap', 'robots',
    'cache', 'db', 'database', 'sql', 'redis', 'git', 'ci', 'cd',
    'k8s', 'docker', 'registry', 'backup', 'backups', 'logs', 'log',
    'audit', 'telemetry', 'analytics', 'status', 'health', 'monitor', 'metrics',
    'grafana', 'prometheus', 'kibana', 'elastic', 'elasticsearch', 'jaeger',
    'sentry', 'datadog', 'newrelic', 'uptime', 'ping', 'healthcheck', 'health-check',
    'heartbeat', 'readiness', 'liveness', 'debug', 'trace', 'profiler',
    'phpmyadmin', 'pgadmin', 'adminer', 'mongo', 'mongodb', 'postgres', 'postgresql',
    'mysql', 'mariadb', 'sqlite', 'supabase', 'pocketbase', 'directus', 'strapi', 'ghost',
    'wp', 'wp-admin', 'wp-login', 'wp-json', 'wp-content', 'xmlrpc', 'joomla', 'drupal',
    'laravel', 'nextjs', 'nuxt', 'remix', 'astro', 'vite', 'jenkins', 'gitlab-ci',
    'actions', 'runner', 'runners', 'harbor', 'consul', 'nomad', 'terraform', 'ansible',
    'kubernetes', 'helm', 'argocd', 'rancher', 'portainer', 'traefik', 'nginx', 'apache',
    'caddy', 'haproxy', 'envoy', 'squid', 'varnish',
    'upload', 'uploads', 'img', 'images', 'download', 'downloads',
    'update', 'updates', 'install', 'setup', 'config', 'settings',
    'app', 'apps', 'mobile', 'amp', 'server', 'servers',

    // Email & Sertifikat
    'mail', 'webmail', 'email', 'emails', 'smtp', 'imap', 'pop', 'pop3', 'mx', 'mx1', 'mx2', 'mx3',
    'postmaster', 'hostmaster', 'webmaster', 'noreply', 'no-reply',
    'autodiscover', 'autoconfig', 'mta-sts', 'tls-rpt', 'dane', 'dkim', 'spf', 'dmarc', 'bimi',
    'acme', 'cert', 'certs', 'ssl', 'tls', 'pki', 'ocsp', 'crl',
    'postfix', 'dovecot', 'exim', 'roundcube', 'rainloop', 'snappymail', 'zimbra', 'mailcow',
    'mailgun', 'sendgrid', 'postmark', 'ses', 'brevo', 'sendinblue', 'resend', 'listmonk', 'mautic',
    'bounce', 'unsubscribe', 'newsletter', 'alerts', 'notifications',

    // Admin, Auth & Panel
    'admin', 'administrator', 'moderator', 'root', 'system', 'sys', 'sistem',
    'auth', 'auth0', 'clerk', 'keycloak', 'authentik', 'authelia',
    'accounts', 'account', 'login', 'signin', 'signup', 'register',
    'logout', 'signout', 'sso', 'oauth', 'oauth2', 'oidc', 'saml',
    'verify', 'verification', 'confirm', 'reset', 'recovery', 'password',
    'passwd', 'token', 'callback', 'redirect', 'mfa', '2fa',
    'cpanel', 'whm', 'plesk', 'panel', 'dashboard', 'console',

    // Environment & Testing
    'dev', 'staging', 'stage', 'test', 'sandbox', 'beta', 'alpha', 'preview',

    // Legal, Support & Navigasi Platform
    'security', 'abuse', 'dmca', 'legal', 'privacy', 'terms', 'tos', 'whois',
    'support', 'help', 'helpdesk', 'docs', 'ticket', 'tickets', 'cs', 'livechat',
    'billing', 'pay', 'payment', 'checkout', 'pricing', 'plans', 'pro',
    'premium', 'enterprise', 'partners', 'affiliate', 'careers', 'jobs',
    'about', 'contact', 'faq', 'press', 'community', 'forum', 'wiki',
    'changelog', 'roadmap', 'feedback', 'report', 'trust', 'safety',
    'explore', 'discover', 'trending', 'featured', 'directory',
    'templates', 'themes', 'plugins', 'bayar',

    // JS / Runtime Reserved
    'constructor', 'prototype', 'null', 'undefined', 'true', 'false', 'nan',

    // Ekosistem & Brand Internal (vz.gay & sub-layanan)
    'vz', 'vz-builder', 'builder', 'business', 'work', 'biz',
    'desk', 'view', 'pub', 'sheets', 'presentations', 'forms', 'diary',
    'craft', 'design', 'motion', 'draw', 'flowcharts', 'math',
    'ekonometrics', 'econometrics', 'groups', 'contacts',
    'search', 'file', 'links', 'link', 'lynk', 'ads', 'profile',
    'codeplace', 'code', 'cloud', 'platform', 'tools', 'nurdb',
    'play', 'game', 'games', 'wonderplace', 'menfess',
    'film', 'music', 'photo', 'comic', 'manga',
    'culture', 'books', 'library', 'journal', 'green', 'fit',
    'talk', 'room', 'cast',
    'religion', 'religi', 'spiritual', 'consiousness', 'consciousness',
    '21zone',
    'vault', 'data', 'disk', 'drive', 'nic', 'portal', 'home', 'go',
    'blog', 'blogs', 'go-blog', 'goblog', 'site', 'sites', 'web', 'webs',
    'website', 'websites', 'service', 'services',
    'jajanserver', 'jajanservers', 'skripx', 'qiospay', 'qioslink',
    'omnipostai', 'omnipost', 'lovelogicai', 'lovelogicalai', 'wiyataxlms',
    'lensastudio', 'lensa-studio', 'marimenulis', 'mari-menulis',
    'republikjomokerto', 'jomokerto', 'myvault', 'ciphervaultpro',
    'pdftoblade', 'directqr', 'inkframeflipbook', 'inkframe',
    'reaksi-cepat', 'reaksicepat', 'semangatliterasi',
    'wisatamasalalu', 'wisata-masalalu', 'wisata-masa-lalu',
    'ai-wisatamasalalu', 'wisatamasalalu-ai', 'wisatamasalalu-id',
    'wisatamasalalu-web', 'wisatamasalalu-hub',
    'nabhan', 'nabhanrp', 'nabhanrafli', 'nabhanraflipratama', 'raflipratama',
    'narprastore', 'narpra', 'narpradigital', 'visionzinc',
    'unul', 'unul-ai', 'unulai', 'enki', 'anf', 'anis',

    // TLD / SLDs & Kata Generik Sensitif
    'ooo', 'or', 'id', 'org', 'com', 'net', 'gay', 'to', 'ac', 'ai', 'my', 'me',
    'or-id', 'ac-id', 'go-id', 'co-id', 'web-id', 'sch-id', 'mil-id',
    'video', 'videos', 'movie', 'movies', 'chat', 'chats',
    'office', 'offices', 'official', 'officials', 'real', 'reals',
    'studio', 'studios', 'porn', 'porns', 'crime', 'crimes', 'drug', 'drugs',
    'phising', 'phishing',

    // Instansi Pemerintah, Kementerian, Lembaga Negara, Militer & Layanan Publik (RI & Global)
    'gov', 'govt', 'govs', 'police', 'polices', 'polisi', 'polri',
    'militer', 'military', 'militaries', 'tni', 'tni-ad', 'tni-al', 'tni-au',
    'presiden', 'wapres', 'istana', 'istananegara', 'setneg', 'setkab', 'kabinet', 'ri1',
    'dpr', 'dpr-ri', 'dprri', 'mpr', 'mpr-ri', 'mprri', 'dpd', 'dpd-ri', 'dpdri',
    'bpk', 'bpkp', 'mahkamahagung', 'mahkamah-agung', 'mahkamahkonstitusi', 'mahkamah-konstitusi',
    'kejaksaan', 'kejagung', 'kpu', 'bawaslu', 'dkpp', 'kpk', 'ombudsman', 'komnasham', 'komnas-ham',
    'kominfo', 'komdigi', 'kemkominfo', 'kemenkomdigi', 'kemnaker', 'kemkes', 'kemenkes',
    'kemenkeu', 'kemendikbud', 'kemendikbudristek', 'kemdikbud', 'kemendagri', 'kemlu', 'kemenlu',
    'kemhan', 'kemenhan', 'kemenag', 'kemenhub', 'kemensos', 'kemenkop', 'kemenkopukm',
    'kemenpora', 'kemenparekraf', 'kemenperin', 'kemendag', 'kementan', 'kemenlhk',
    'kemenkumham', 'kemenkum', 'kemenpan', 'kemenpanrb', 'kemendesa', 'kemenbumn',
    'kemenpppa', 'kemenesdm', 'kemenpupr', 'kemenatr', 'kemenko', 'bappenas', 'bkpm',
    'bnn', 'bnpt', 'bnpb', 'basarnas', 'bmkg', 'bpom', 'bps', 'brin', 'bulog', 'bssn', 'bin',
    'bpjs', 'bpjskesehatan', 'bpjsketenagakerjaan', 'pajak', 'djp', 'coretax',
    'efaktur', 'emeterai', 'prakerja', 'bansos', 'cekbansos', 'sscasn',
    'cpns', 'bkn', 'dukcapil', 'imigrasi', 'satusehat', 'pertamina', 'mypertamina', 'pln', 'pdam',
    'telkom', 'telkomsel', 'indihome', 'indosat', 'smartfren',
    'kai', 'posindonesia', 'jne', 'jnt', 'sicepat', 'anteraja',

    // Tokoh Publik & Pimpinan Nasional (Anti-Impersonasi)
    'soekarno', 'sukarno', 'soeharto', 'suharto', 'habibie', 'bjhabibie',
    'gusdur', 'abdurrahmanwahid', 'megawati', 'megawatisoekarnoputri',
    'sby', 'susilobambangyudhoyono', 'jokowi', 'jokowidodo',
    'prabowo', 'prabowosubianto', 'gibran', 'gibranrakabuming',
    'anies', 'aniesbaswedan', 'ganjar', 'ganjarpranowo', 'mahfud', 'mahfudmd',
    'kaesang', 'puan', 'puanmaharani', 'airlangga', 'srimulyani', 'erickthohir',
    'luhut', 'bahlil', 'ahok', 'ridwankamil', 'khofifah',

    // Bank, Fintech, Payment, Pinjol & Kripto
    'bri', 'brimo', 'bni', 'bjb', 'bca', 'mybca', 'my-bca', 'mybank', 'my-bank',
    'bankjateng', 'bank-jateng', 'mandiri', 'livin', 'bsi', 'btn', 'cimb',
    'danamon', 'permata', 'ocbc', 'maybank', 'panin', 'seabank',
    'bankjago', 'jago', 'neobank', 'jenius', 'allobank',
    'bankindonesia', 'ojk', 'lps', 'pegadaian',
    'dana', 'ovo', 'gopay', 'linkaja', 'shopeepay', 'qris', 'bifast',
    'midtrans', 'tripay', 'duitku', 'xendit', 'doku', 'flip',
    'duit', 'pinjamduit', 'pinjam-duit', 'adakami', 'ada-kami',
    'kredivo', 'akulaku', 'indodana', 'kreditpintar', 'easycash',
    'paylater', 'spaylater',
    'indodax', 'tokocrypto', 'pintu', 'ajaib', 'bibit', 'stockbit',
    'paypal', 'stripe', 'wise', 'binance', 'metamask',

    // E-Commerce, Tech, Sosmed & Brand Populer
    'gojek', 'grab', 'shopee', 'tokopedia', 'blibli', 'bli-bli',
    'lazada', 'bukalapak', 'traveloka', 'tiket', 'amazon', 'shopify',
    'google', 'googles', 'gmail', 'youtube', 'firebase', 'gemini',
    'meta', 'facebook', 'instagram', 'threads', 'whatsapp', 'whatsapps',
    'microsoft', 'azure', 'office365', 'outlook', 'github', 'linkedin',
    'apple', 'iphone', 'ios', 'mac', 'ipod', 'itunes', 'icloud',
    'twitter', 'tiktok', 'telegram', 'discord', 'reddit', 'line', 'dubsmash', 'dubmash',
    'openai', 'chatgpt', 'claude', 'cloudflare', 'vercel', 'netlify', 'aws', 'gitlab',
    'netflix', 'spotify', 'twitch', 'steam', 'roblox', 'garena',
    'yahoo', 'zoom', 'slack', 'notion', 'canva', 'adobe', 'dropbox', 'wordpress',
    'samsung', 'nokia', 'blackberry', 'xos', 'lenovo', 'asus', 'acer', 'hp',
    'toshiba', 'polytron', 'sharp',
    'aqua', 'le-minerale', 'leminerale', 'kfc', 'mcd', 'mcdonalds', 'mc-donalds',
    'mcdonals', 'mc-donals', 'adidas',
  ],
  'jajanan.online': [
    'demo', 'selfhost', 'reseller-demo', 'marketplace', 'store-admin', 'jajanan',
    'seller', 'merchant', 'mitra', 'kasir', 'pos', 'toko', 'katalog',
    'kurir', 'ongkir', 'escrow', 'rekber', 'cart', 'order', 'orders',
    'invoice', 'promo', 'voucher', 'flashsale', 'store', 'shop',
  ],
  'kaca.blog': [
    'go-blog', 'goblog', 'blog', 'editorial-admin', 'kaca',
    'writer', 'author', 'editor', 'redaksi', 'news', 'berita', 'artikel',
    'feed', 'feeds', 'archive', 'tags', 'category', 'categories',
  ],
  'kopi.pw': ['lovelogicai', 'lovelogicalai', 'bladegenerator', 'kopi'],
  'orgz.top': ['wiyataxlms', 'myvault', 'qioslink-demo', 'semangatliterasi', 'orgz'],
};

const GLOBAL_RESERVED_SET: ReadonlySet<string> = new Set(RESERVED_SLUGS['*'] ?? []);
const DOMAIN_RESERVED_SETS: Readonly<Record<string, ReadonlySet<string>>> = Object.fromEntries(
  Object.entries(RESERVED_SLUGS)
    .filter(([key]) => key !== '*')
    .map(([domain, slugs]) => [domain, new Set(slugs)])
);

const RESERVED_PATTERN_RULES: ReadonlyArray<{
  id: string;
  regex: RegExp;
  label: string;
}> = [
  { id: 'underscore_service', regex: /^_/, label: 'Prefiks record layanan DNS (_dmarc, _acme-challenge, dll.)' },
  { id: 'punycode', regex: /^xn--/, label: 'Prefiks IDN Punycode (xn--) dicadangkan sistem' },
  { id: 'vz_brand_prefix', regex: /^vz-/, label: 'Prefiks brand ekosistem (vz-*) dicadangkan sistem' },
  { id: 'nameserver_pattern', regex: /^ns\d+$/, label: 'Pola nameserver (ns1, ns2, ...) dicadangkan sistem' },
  {
    id: 'numbered_infra',
    regex: /^(www|api|cdn|mx|mail|smtp|app|web|edge|node|srv|server|db|cache)\d+$/,
    label: 'Pola node/server bernomor (www2, api1, cdn1, mx1, dll.) dicadangkan sistem',
  },
  {
    id: 'infra_suffix',
    regex: /-(admin|auth|sso|internal|system|api|mail|webmail|status|health|cpanel)$/,
    label: 'Akhiran infrastruktur/keamanan (-admin, -auth, -api, -status, dll.) dicadangkan sistem',
  },
  {
    id: 'infra_prefix',
    regex: /^(admin|auth|sso|internal|system|cpanel|webmail)-/,
    label: 'Prefiks infrastruktur/keamanan (admin-, auth-, sso-, system-, dll.) dicadangkan sistem',
  },
  {
    id: 'dns_system_infrastructure',
    regex: /^(cname|cnames|aname|alias|aliases|txt|srv|ptr|soa|caa|naptr|dnskey|dnssec|ddns|dyndns|rdap|dns|doh|ns|mx|smtp|imap|pop|pop3|dkim|spf|dmarc|bimi|mta-sts|tls-rpt|dane|acme|ssl|tls|pki|ocsp|crl|wpad|isatap|teredo|autodiscover|autoconfig|whois|d1|kv|r2|turnstile|cloudflared|wrangler|opennext|workerd|miniflare|zerotrust|zero-trust|hyperdrive|vectorize|well-known|custom-domain|customdomain|custom-domains|customdomains|fallback-origin|phpmyadmin|pgadmin|adminer|wp-admin|wp-login|wp-json|xmlrpc|grafana|prometheus|kibana|traefik|haproxy|postfix|dovecot|roundcube|mailcow)(-|$)|-(cname|cnames|aname|txt|srv|ptr|soa|caa|naptr|dnskey|dnssec|ddns|dyndns|rdap|dns|doh|dkim|spf|dmarc|bimi|acme|ssl|tls|pki|ocsp|d1|kv|r2|turnstile|cloudflared|wrangler|opennext|workerd|miniflare|zerotrust|hyperdrive|vectorize|well-known|phpmyadmin|pgadmin|adminer|wp-admin|wp-login|wp-json|xmlrpc|grafana|prometheus|kibana|traefik|haproxy|postfix|dovecot|roundcube|mailcow)$/,
    label: 'Record protokol DNS, gateway custom domain, atau infrastruktur sistem inti (cname, txt, srv, caa, soa, d1, kv, turnstile, dll.) dicadangkan dan tidak dapat didaftarkan',
  },
  {
    id: 'judol_illegal_content',
    regex: /(slot|gacor|maxwin|togel|judol|judi|casino|kasino|sbobet|bokep|porn|hentai|xxx|openbo|phishing|phising|carding|ransomware)/,
    label: 'Kata kunci konten ilegal, perjudian, atau penyalahgunaan tidak diperbolehkan',
  },
  {
    id: 'brand_impersonation',
    regex: /(^|-)(bca|bri|bni|mandiri|brimo|livin|dana|ovo|gopay|shopeepay|shopee|tokopedia|gojek|grab|whatsapp|instagram|facebook|google|apple|icloud|microsoft|paypal|binance|kominfo|komdigi|bpjs|pajak|djp|polri|pertamina|pln)(-|$)/,
    label: 'Nama brand finansial, teknologi, atau instansi pemerintah tidak diperbolehkan (mencegah phishing)',
  },
  {
    id: 'phishing_lure',
    regex: /(^|-)(login|signin|verify|verifikasi|reset-password|helpdesk|bansos|cekbansos|undian)(-|$)/,
    label: 'Pola tautan sensitif/rawan phishing tidak diperbolehkan',
  },
  {
    id: 'numeric_only',
    regex: /^\d+$/,
    label: 'Subdomain tidak boleh hanya berisi angka',
  },
  {
    id: 'ecosystem_project_impersonation',
    regex: /(wisatamasalalu|wisata-masa-lalu|wisata-masalalu|wiyataxlms|lovelogicai|omnipostai|jajanserver|narprastore|visionzinc|ciphervaultpro|inkframeflipbook|republikjomokerto)/,
    label: 'Nama proyek resmi ekosistem vz.gay dan variasinya dicadangkan oleh sistem',
  },
  {
    id: 'government_institution_impersonation',
    regex: /(^|-)(dpr|dpr-ri|dprri|mpr|mpr-ri|mprri|dpd|dpd-ri|dpdri|bpk|bpkp|kpu|bawaslu|dkpp|kpk|ombudsman|komnasham|komnas-ham|mahkamahagung|mahkamah-agung|mahkamahkonstitusi|mahkamah-konstitusi|kejaksaan|kejagung|presiden|wapres|istana|istananegara|setneg|setkab|bappenas|bkpm|kemnaker|kemkes|kemenkes|kemenkeu|kemendikbud|kemendikbudristek|kemdikbud|kemendagri|kemlu|kemenlu|kemhan|kemenhan|kemenag|kemenhub|kemensos|kemenkop|kemenkopukm|kemenpora|kemenparekraf|kemenperin|kemendag|kementan|kemenlhk|kemenkumham|kemenkum|kemenpan|kemenpanrb|kemendesa|kemenbumn|kemenpppa|kemenesdm|kemenpupr|kemenatr|kemenkomdigi|kemenko|bnn|bnpt|bnpb|basarnas|bmkg|bpom|bps|brin|bulog|bssn|bin|dukcapil|imigrasi|bkn|sscasn|cpns|prakerja|satusehat|coretax|tni|polri)(-|$)/,
    label: 'Nama lembaga tinggi negara, kementerian RI, atau instansi pemerintah tidak diperbolehkan (mencegah impersonasi resmi)',
  },
  {
    id: 'public_figure_impersonation',
    regex: /(^|-)(soekarno|sukarno|soeharto|suharto|habibie|bjhabibie|gusdur|abdurrahmanwahid|megawati|megawatisoekarnoputri|sby|susilobambangyudhoyono|jokowi|jokowidodo|prabowo|prabowosubianto|gibran|gibranrakabuming|anies|aniesbaswedan|ganjar|ganjarpranowo|mahfud|mahfudmd|kaesang|puanmaharani|airlangga|srimulyani|erickthohir|luhut|bahlil|ahok|ridwankamil|khofifah)(-|$)/,
    label: 'Nama tokoh publik atau pimpinan nasional tidak diperbolehkan (mencegah impersonasi)',
  },
];

export interface ReservedGuardResult {
  reserved: boolean;
  ruleId?: string;
  reason?: string;
}

/**
 * Guard rule IDs whose blocked slugs must never produce alternative subdomain
 * suggestions (-id, -web, -hub, or generic fallbacks) to prevent phishing,
 * impersonation, illegal content, nested DNS, or brand-prefix abuse.
 */
export const NO_SUGGESTION_RULE_IDS: ReadonlySet<string> = new Set([
  'judol_illegal_content',
  'brand_impersonation',
  'ecosystem_project_impersonation',
  'government_institution_impersonation',
  'public_figure_impersonation',
  'dns_system_infrastructure',
  'phishing_lure',
  'nested_subdomain',
  'underscore_service',
  'punycode',
  'vz_brand_prefix',
  'numeric_only',
]);

export function shouldSuppressSubdomainSuggestions(ruleId?: string): boolean {
  return Boolean(ruleId && NO_SUGGESTION_RULE_IDS.has(ruleId));
}

/**
 * Multi-layer guard blocking nested 4th-level subdomains, exact global reserved names,
 * per-domain active system/project names, and structural DNS/security/anti-abuse patterns.
 */
export function checkReservedSubdomainGuard(
  rawSlug: string,
  rootDomain: WildcardRootDomain
): ReservedGuardResult {
  const loweredRaw = rawSlug.toLowerCase().trim();
  if (loweredRaw.includes('.')) {
    return {
      reserved: true,
      ruleId: 'nested_subdomain',
      reason: `Subdomain bertingkat (tingkat 4 seperti "a.b.${rootDomain}") tidak didukung. Gunakan satu tingkat subdomain tanpa tanda titik (.).`,
    };
  }
  if (loweredRaw.startsWith('_')) {
    return {
      reserved: true,
      ruleId: 'underscore_service',
      reason: 'Prefiks underscore (_) dicadangkan khusus untuk record layanan DNS sistem.',
    };
  }
  if (loweredRaw.startsWith('xn--')) {
    return {
      reserved: true,
      ruleId: 'punycode',
      reason: 'Prefiks IDN Punycode (xn--) dicadangkan oleh sistem dan tidak diperbolehkan sebagai subdomain.',
    };
  }

  const normalized = sanitizeSlug(rawSlug);
  if (!normalized) {
    return { reserved: false };
  }

  // Evaluate security, impersonation, illegal-content, vz-*, and numeric-only patterns
  // BEFORE exact global/domain reserved sets so overlapping slugs (e.g. "wisatamasalalu",
  // "bca", "porn", "vz-builder") receive their specific security ruleId and suppress suggestions.
  for (const rule of RESERVED_PATTERN_RULES) {
    if (NO_SUGGESTION_RULE_IDS.has(rule.id) && rule.regex.test(normalized)) {
      return {
        reserved: true,
        ruleId: rule.id,
        reason: `Subdomain "${normalized}.${rootDomain}" ditolak oleh guard sistem: ${rule.label}.`,
      };
    }
  }

  if (GLOBAL_RESERVED_SET.has(normalized)) {
    return {
      reserved: true,
      ruleId: 'global_reserved',
      reason: `Subdomain "${normalized}.${rootDomain}" termasuk daftar cadangan sistem global ekosistem vz.gay.`,
    };
  }

  if (DOMAIN_RESERVED_SETS[rootDomain]?.has(normalized)) {
    return {
      reserved: true,
      ruleId: 'domain_reserved',
      reason: `Subdomain "${normalized}.${rootDomain}" dicadangkan khusus untuk layanan aktif pada zona .${rootDomain}.`,
    };
  }

  for (const rule of RESERVED_PATTERN_RULES) {
    if (!NO_SUGGESTION_RULE_IDS.has(rule.id) && rule.regex.test(normalized)) {
      return {
        reserved: true,
        ruleId: rule.id,
        reason: `Subdomain "${normalized}.${rootDomain}" ditolak oleh guard sistem: ${rule.label}.`,
      };
    }
  }

  return { reserved: false };
}

export interface DomainRuleDescriptor {
  allowedDomains: WildcardRootDomain[];
  defaultDomain: WildcardRootDomain;
  locked: boolean;
  reasonId: string;
  reasonEn: string;
}

/**
 * Enforces vz.gay's strict 3-way mutually exclusive wildcard subdomain rules:
 * - blog (go-blog.vz.gay) -> STRICTLY *.kaca.blog only (locked)
 * - business / marketplace (business.vz.gay OR builder.vz.gay in business/marketplace mode) -> STRICTLY *.jajanan.online only (locked)
 * - builder (builder.vz.gay in individual/personal mode) -> STRICTLY *.orgz.top and *.kopi.pw only (cannot use *.jajanan.online or *.kaca.blog)
 */
export function getAllowedDomainsForService(
  service: ServiceType,
  accountMode: BuilderAccountMode = 'personal'
): DomainRuleDescriptor {
  if (service === 'blog') {
    return {
      allowedDomains: ['kaca.blog'],
      defaultDomain: 'kaca.blog',
      locked: true,
      reasonId:
        'Go-Blog (go-blog.vz.gay) terkunci eksklusif pada subdomain wildcard *.kaca.blog.',
      reasonEn:
        'Go-Blog (go-blog.vz.gay) is strictly locked to *.kaca.blog wildcard subdomains.',
    };
  }

  if (service === 'business' || accountMode === 'business') {
    return {
      allowedDomains: ['jajanan.online'],
      defaultDomain: 'jajanan.online',
      locked: true,
      reasonId:
        'Marketplace / VZ Business terkunci eksklusif pada subdomain *.jajanan.online (edisi SaaS, sponsor jajanserver.com; demo.jajanan.online dicadangkan untuk kode self-hosted).',
      reasonEn:
        'Marketplace / VZ Business is strictly locked to *.jajanan.online (SaaS edition, sponsored by jajanserver.com; demo.jajanan.online is reserved for self-hosted code).',
    };
  }

  return {
    allowedDomains: ['orgz.top', 'kopi.pw'],
    defaultDomain: 'orgz.top',
    locked: false,
    reasonId:
      'VZ Web Builder (Individual / Personal) hanya mendukung *.orgz.top dan *.kopi.pw. Domain *.jajanan.online khusus Marketplace dan *.kaca.blog khusus Go-Blog.',
    reasonEn:
      'VZ Web Builder (Individual / Personal) supports *.orgz.top and *.kopi.pw only. *.jajanan.online is reserved exclusively for Marketplace and *.kaca.blog for Go-Blog.',
  };
}

export function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export interface SubdomainValidationResult {
  valid: boolean;
  normalizedSlug: string;
  hostname: string;
  errorCode?:
    | 'INVALID_SLUG'
    | 'RESERVED_SLUG'
    | 'DOMAIN_NOT_ALLOWED'
    | 'DUPLICATE_HOSTNAME';
  errorMessage?: string;
  reservedRuleId?: string;
}

export function validateSiteSubdomain(params: {
  slug: string;
  rootDomain: WildcardRootDomain;
  service: ServiceType;
  accountMode: BuilderAccountMode;
  existingHostnames?: string[];
  excludeHostname?: string;
}): SubdomainValidationResult {
  const rawSlugTrimmed = params.slug.toLowerCase().trim();
  const normalizedSlug = sanitizeSlug(params.slug);
  const rules = getAllowedDomainsForService(params.service, params.accountMode);

  // Guard 4th-level / nested subdomains (dots) before sanitizeSlug strips them
  if (rawSlugTrimmed.includes('.')) {
    return {
      valid: false,
      normalizedSlug,
      hostname: '',
      errorCode: 'INVALID_SLUG',
      reservedRuleId: 'nested_subdomain',
      errorMessage: `Subdomain tingkat 4 / bertingkat tidak diperbolehkan. Jangan gunakan tanda titik (.) pada slug untuk .${params.rootDomain}.`,
    };
  }

  // Guard leading underscore / DNS service labels before stripping characters
  if (rawSlugTrimmed.startsWith('_')) {
    return {
      valid: false,
      normalizedSlug,
      hostname: normalizedSlug ? `${normalizedSlug}.${params.rootDomain}` : '',
      errorCode: 'RESERVED_SLUG',
      reservedRuleId: 'underscore_service',
      errorMessage:
        'Prefiks underscore (_) dicadangkan khusus untuk record layanan DNS sistem.',
    };
  }

  if (!normalizedSlug || normalizedSlug.length < 3) {
    return {
      valid: false,
      normalizedSlug,
      hostname: '',
      errorCode: 'INVALID_SLUG',
      errorMessage: 'Slug subdomain minimal 3 karakter huruf kecil, angka, atau tanda hubung.',
    };
  }

  if (!rules.allowedDomains.includes(params.rootDomain)) {
    return {
      valid: false,
      normalizedSlug,
      hostname: `${normalizedSlug}.${params.rootDomain}`,
      errorCode: 'DOMAIN_NOT_ALLOWED',
      errorMessage: `Domain .${params.rootDomain} tidak diizinkan untuk layanan ${params.service}. Pilihan valid: ${rules.allowedDomains.map((d) => `.${d}`).join(', ')}.`,
    };
  }

  const reservedGuard = checkReservedSubdomainGuard(params.slug, params.rootDomain);
  if (reservedGuard.reserved) {
    return {
      valid: false,
      normalizedSlug,
      hostname: `${normalizedSlug}.${params.rootDomain}`,
      errorCode: 'RESERVED_SLUG',
      reservedRuleId: reservedGuard.ruleId,
      errorMessage:
        reservedGuard.reason ??
        `Subdomain "${normalizedSlug}.${params.rootDomain}" dicadangkan oleh sistem ekosistem vz.gay.`,
    };
  }

  const hostname = `${normalizedSlug}.${params.rootDomain}`;
  const existing = (params.existingHostnames ?? []).map((h) => h.toLowerCase());
  const excluded = params.excludeHostname?.toLowerCase();
  if (existing.includes(hostname) && hostname !== excluded) {
    return {
      valid: false,
      normalizedSlug,
      hostname,
      errorCode: 'DUPLICATE_HOSTNAME',
      errorMessage: `Subdomain "${hostname}" sudah digunakan oleh situs lain.`,
    };
  }

  return {
    valid: true,
    normalizedSlug,
    hostname,
  };
}

export type ResolvedHostRoute =
  | {
      kind: 'portal';
      host: PortalHost;
      defaultServiceFilter: ServiceType | 'all';
      brandTitle: string;
      brandSubtitleId: string;
      brandSubtitleEn: string;
    }
  | {
      kind: 'tenant';
      hostname: string;
      slug: string;
      rootDomain: WildcardRootDomain;
      inferredService: ServiceType;
    };

export function resolveIncomingHost(rawHost: string): ResolvedHostRoute {
  const host = rawHost.toLowerCase().trim().split(':')[0];

  // Primary 3-in-1 Worker canonical portal hosts
  // Note: alias/root 301 redirects (goblog.vz.gay, blog.vz.gay, kaca.blog -> go-blog.vz.gay)
  // are handled separately by the dedicated vz-wildcard-proxy Worker.
  if (host === 'business.vz.gay') {
    return {
      kind: 'portal',
      host: 'business.vz.gay',
      defaultServiceFilter: 'business',
      brandTitle: 'VZ Business',
      brandSubtitleId: 'Marketplace & Storefront Builder · *.jajanan.online',
      brandSubtitleEn: 'SaaS Marketplace & Storefront Builder · *.jajanan.online',
    };
  }

  if (host === 'go-blog.vz.gay') {
    return {
      kind: 'portal',
      host: 'go-blog.vz.gay',
      defaultServiceFilter: 'blog',
      brandTitle: 'Go-Blog',
      brandSubtitleId: 'Platform Blogging & Auto-Posting · *.kaca.blog',
      brandSubtitleEn: 'Blogging & Auto-Posting Platform · *.kaca.blog',
    };
  }

  // Wildcard tenant subdomains (*.kaca.blog, *.orgz.top, *.jajanan.online, *.kopi.pw)
  for (const rootDomain of WILDCARD_DOMAINS) {
    const suffix = `.${rootDomain}`;
    if (host.endsWith(suffix) && host.length > suffix.length) {
      const slug = host.slice(0, -suffix.length);
      if (!slug.includes('.') && slug.length >= 2) {
        const inferredService: ServiceType =
          rootDomain === 'kaca.blog'
            ? 'blog'
            : rootDomain === 'jajanan.online'
              ? 'business'
              : 'builder';
        return {
          kind: 'tenant',
          hostname: host,
          slug,
          rootDomain,
          inferredService,
        };
      }
    }
  }

  // Default hub: builder.vz.gay (also handles localhost / preview hosts)
  return {
    kind: 'portal',
    host: 'builder.vz.gay',
    defaultServiceFilter: 'all',
    brandTitle: 'VZ Builder',
    brandSubtitleId: '3-in-1 Web Builder, Go-Blog & Marketplace',
    brandSubtitleEn: '3-in-1 Web Builder, Go-Blog & Marketplace',
  };
}

/**
 * Canonical apex & alias redirects matching vz-wildcard-proxy behavior:
 * - Root/apex domains (`kaca.blog`, `orgz.top`, `kopi.pw`, `jajanan.online` + `www.*`)
 *   and portal aliases (`goblog.vz.gay`, `blog.vz.gay`, etc.) permanently redirect (301)
 *   to their corresponding builder studio portal (`go-blog.vz.gay`, `builder.vz.gay`, `business.vz.gay`).
 * - Tenant subdomains (e.g. `catatan.kaca.blog`, `demo.jajanan.online`) NEVER match here.
 */
export const APEX_AND_ALIAS_REDIRECT_TARGETS: Readonly<Record<string, PortalHost>> = {
  // Go-Blog apex & aliases -> go-blog.vz.gay
  'kaca.blog': 'go-blog.vz.gay',
  'www.kaca.blog': 'go-blog.vz.gay',
  'goblog.vz.gay': 'go-blog.vz.gay',
  'blog.vz.gay': 'go-blog.vz.gay',
  // VZ Web Builder Personal apex & aliases -> builder.vz.gay
  'orgz.top': 'builder.vz.gay',
  'www.orgz.top': 'builder.vz.gay',
  'kopi.pw': 'builder.vz.gay',
  'www.kopi.pw': 'builder.vz.gay',
  'webbuilder.vz.gay': 'builder.vz.gay',
  'sites.vz.gay': 'builder.vz.gay',
  // VZ Business Marketplace apex & aliases -> business.vz.gay
  'jajanan.online': 'business.vz.gay',
  'www.jajanan.online': 'business.vz.gay',
  'biz.vz.gay': 'business.vz.gay',
  'marketplace.vz.gay': 'business.vz.gay',
  'store.vz.gay': 'business.vz.gay',
};

export interface ApexOrAliasRedirectResult {
  targetHost: PortalHost;
  location: string;
  status: 301;
}

export function resolveApexOrAliasRedirect(
  rawHost: string,
  pathname = '/',
  search = ''
): ApexOrAliasRedirectResult | null {
  const host = rawHost.toLowerCase().trim().split(':')[0];
  if (!host) return null;
  const targetHost = APEX_AND_ALIAS_REDIRECT_TARGETS[host];
  if (!targetHost) return null;
  const safePath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const safeSearch = search && !search.startsWith('?') ? `?${search}` : search;
  return {
    targetHost,
    location: `https://${targetHost}${safePath}${safeSearch}`,
    status: 301,
  };
}

/**
 * Classifies a tenant hostname (wildcard subdomain or explicit service tag) into
 * its owning Engine Worker service cluster (`builder` | `blog` | `business`).
 */
export function resolveEngineServiceForHostname(
  hostname: string,
  explicitService?: ServiceType | null
): ServiceType {
  if (explicitService === 'blog' || explicitService === 'business' || explicitService === 'builder') {
    return explicitService;
  }
  const clean = hostname.toLowerCase().trim().split(':')[0];
  if (clean.endsWith('.kaca.blog') || clean === 'kaca.blog') return 'blog';
  if (clean.endsWith('.jajanan.online') || clean === 'jajanan.online') return 'business';
  return 'builder';
}

export type PortalNavigationAction =
  | { mode: 'redirect'; href: string; host: PortalHost }
  | { mode: 'local_switch'; host: PortalHost };

/**
 * Mirrors nabhan-rp/vzmail's dedicated-subdomain navigation pattern:
 * - On live production vz.gay / tenant hosts, switching portal in the dropdown
 *   navigates directly to the target dedicated subdomain (e.g. https://business.vz.gay)
 *   so each service runs on its own origin & session.
 * - On localhost / preview hosts, switches the active workspace view in-place.
 */
export function resolvePortalNavigationAction(
  currentHostname: string,
  targetHost: PortalHost
): PortalNavigationAction {
  const normalizedCurrent = currentHostname.toLowerCase().trim().split(':')[0];
  const isProductionEcosystemHost =
    PORTAL_HOSTS.includes(normalizedCurrent as PortalHost) ||
    normalizedCurrent === 'vz.gay' ||
    normalizedCurrent.endsWith('.vz.gay') ||
    WILDCARD_DOMAINS.some(
      (domain) => normalizedCurrent === domain || normalizedCurrent.endsWith(`.${domain}`)
    );

  if (isProductionEcosystemHost && normalizedCurrent !== targetHost) {
    return {
      mode: 'redirect',
      href: `https://${targetHost}`,
      host: targetHost,
    };
  }

  return {
    mode: 'local_switch',
    host: targetHost,
  };
}

export const DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT = 25;
export const LEGACY_BLOG_DAILY_FAIR_USE_LIMIT = 10;
export const DEFAULT_BLOG_FIXED_CAP_FALLBACK = 50;
export const MAX_BLOG_POST_BODY_CHARS = 50_000;

export function getEffectiveBlogLimitConfig(site: SiteProject): {
  mode: 'unlimited_fair_use' | 'fixed_cap';
  dailyFairUseLimit: number;
  maxTotalPosts: number;
} {
  const cfg = site.blogLimitConfig;
  const mode = cfg?.mode === 'fixed_cap' ? 'fixed_cap' : 'unlimited_fair_use';
  const dailyFairUseLimit = Math.max(
    1,
    Math.min(100, Math.floor(cfg?.dailyFairUseLimit ?? DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT))
  );
  const maxTotalPosts = Math.max(
    1,
    Math.min(10_000, Math.floor(cfg?.maxTotalPosts ?? DEFAULT_BLOG_FIXED_CAP_FALLBACK))
  );
  return { mode, dailyFairUseLimit, maxTotalPosts };
}

export interface BlogPostQuotaCheck {
  allowed: boolean;
  mode: 'unlimited_fair_use' | 'fixed_cap';
  totalPosts: number;
  maxTotalPosts: number | null;
  postsPublishedToday: number;
  dailyFairUseLimit: number;
  errorMessage?: string;
}

/**
 * Evaluates Go-Blog post limits:
 * - Default mode (`unlimited_fair_use`): Unlimited total articles, guarded by a fair-use
 *   daily publishing rate limit (default 25 posts/day) and max 50,000 chars per article.
 * - Optional `fixed_cap` mode: Enforces an explicit total article ceiling configured per blog.
 */
export function evaluateBlogPostQuota(params: {
  site: SiteProject;
  nextPosts: SiteProject['posts'];
  nowIso?: string;
}): BlogPostQuotaCheck {
  const { site, nextPosts } = params;
  const todayPrefix = (params.nowIso ?? new Date().toISOString()).slice(0, 10);
  const cfg = getEffectiveBlogLimitConfig(site);

  const existingIds = new Set(site.posts.map((p) => p.id));
  const newlyAdded = nextPosts.filter((p) => !existingIds.has(p.id));

  const postsToday = nextPosts.filter((p) =>
    (p.publishedAt ?? p.updatedAt).slice(0, 10) === todayPrefix
  ).length;

  for (const post of newlyAdded) {
    if (post.content.length > MAX_BLOG_POST_BODY_CHARS) {
      return {
        allowed: false,
        mode: cfg.mode,
        totalPosts: nextPosts.length,
        maxTotalPosts: cfg.mode === 'fixed_cap' ? cfg.maxTotalPosts : null,
        postsPublishedToday: postsToday,
        dailyFairUseLimit: cfg.dailyFairUseLimit,
        errorMessage: `Panjang isi artikel melebihi batas wajar ${MAX_BLOG_POST_BODY_CHARS.toLocaleString('id-ID')} karakter.`,
      };
    }
  }

  if (site.service !== 'blog' || newlyAdded.length === 0) {
    return {
      allowed: true,
      mode: cfg.mode,
      totalPosts: nextPosts.length,
      maxTotalPosts: cfg.mode === 'fixed_cap' ? cfg.maxTotalPosts : null,
      postsPublishedToday: postsToday,
      dailyFairUseLimit: cfg.dailyFairUseLimit,
    };
  }

  if (cfg.mode === 'fixed_cap' && nextPosts.length > cfg.maxTotalPosts) {
    return {
      allowed: false,
      mode: cfg.mode,
      totalPosts: nextPosts.length,
      maxTotalPosts: cfg.maxTotalPosts,
      postsPublishedToday: postsToday,
      dailyFairUseLimit: cfg.dailyFairUseLimit,
      errorMessage: `Batas maksimal ${cfg.maxTotalPosts} artikel untuk blog ini telah tercapai. Hapus artikel lama atau ubah ke mode Unlimited (Fair-Use) di Pengaturan.`,
    };
  }

  if (postsToday > cfg.dailyFairUseLimit) {
    return {
      allowed: false,
      mode: cfg.mode,
      totalPosts: nextPosts.length,
      maxTotalPosts: cfg.mode === 'fixed_cap' ? cfg.maxTotalPosts : null,
      postsPublishedToday: postsToday,
      dailyFairUseLimit: cfg.dailyFairUseLimit,
      errorMessage: `Batas wajar harian Go-Blog (${cfg.dailyFairUseLimit} artikel/hari) telah tercapai untuk mencegah spam. Total artikel tetap unlimited — silakan lanjutkan besok atau jadwalkan lewat Auto-Post.`,
    };
  }

  return {
    allowed: true,
    mode: cfg.mode,
    totalPosts: nextPosts.length,
    maxTotalPosts: cfg.mode === 'fixed_cap' ? cfg.maxTotalPosts : null,
    postsPublishedToday: postsToday,
    dailyFairUseLimit: cfg.dailyFairUseLimit,
  };
}

/**
 * Validates URLs before forwarding to links.vz.gay (imy.li) shortlink API.
 * Strictly permits only HTTPS URLs within the vz.gay multi-tenant ecosystem.
 */
export function validateShortlinkTargetUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1024) {
    return { valid: false, error: 'URL tujuan tidak boleh kosong.' };
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'https:') {
      return { valid: false, error: 'Hanya alamat https:// yang diperbolehkan untuk tautan pendek imy.li.' };
    }
    const host = parsed.hostname.toLowerCase();
    const isAllowedEcosystem =
      host === 'vz.gay' ||
      host.endsWith('.vz.gay') ||
      WILDCARD_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));

    if (!isAllowedEcosystem) {
      return {
        valid: false,
        error: 'Pemendek tautan imy.li di VZ Builder hanya menerima domain situs ekosistem vz.gay (*.kaca.blog, *.jajanan.online, *.orgz.top, *.kopi.pw, *.vz.gay).',
      };
    }

    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return { valid: false, error: 'Format URL tujuan tidak valid.' };
  }
}

export interface BuildVzLinksUpstreamHeadersInput {
  actorEmail: string;
  incomingAuthHeader?: string | null;
  incomingOrigin?: string | null;
  ecosystemApiKey?: string | null;
}

/**
 * Builds the server-to-server request headers forwarded from VZ Builder
 * (`app/api/shortlinks/route.ts`) to `https://links.vz.gay/api/links/shortlinks`
 * so authenticated SSO users bypass Turnstile and bind shortlink ownership (`ownerUser`).
 */
export function buildVzLinksUpstreamHeaders(
  input: BuildVzLinksUpstreamHeadersInput
): Record<string, string> {
  const incomingAuthHeader = (input.incomingAuthHeader ?? '').trim();
  const incomingOrigin = (input.incomingOrigin ?? '').trim() || 'https://builder.vz.gay';
  const ecosystemApiKey = (input.ecosystemApiKey ?? '').trim();

  const upstreamHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Origin: incomingOrigin.startsWith('https://') ? incomingOrigin : 'https://builder.vz.gay',
    Referer: 'https://builder.vz.gay/',
    'X-VZ-Actor-Email': input.actorEmail.trim().toLowerCase(),
  };
  if (incomingAuthHeader) {
    upstreamHeaders.Authorization = incomingAuthHeader;
  }
  if (ecosystemApiKey) {
    upstreamHeaders['X-VZ-Ecosystem-Key'] = ecosystemApiKey;
  }
  return upstreamHeaders;
}

/**
 * Allows only safe raster image URLs (internal media proxy, local assets, https URLs,
 * or safe non-SVG raster data URIs). Explicitly blocks javascript: and image/svg+xml.
 */
export function sanitizeMediaImageUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/media/') || trimmed.startsWith('/assets/')) {
    return trimmed;
  }
  if (/^data:image\/(webp|avif|jpeg|jpg|png|gif);base64,[a-zA-Z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Strict URL sanitizer blocking javascript:, data:, vbscript: schemes.
 */
export function sanitizeHref(rawUrl: string | undefined, fallback = '#'): string {
  if (!rawUrl) return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('#') || trimmed.startsWith('/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildTenantRssXml(site: SiteProject): string {
  const publishedPosts = site.posts
    .filter((p) => p.status === 'published')
    .sort((a, b) => (b.publishedAt ?? b.updatedAt).localeCompare(a.publishedAt ?? a.updatedAt));

  const itemsXml = publishedPosts
    .map((post) => {
      const link = `https://${site.hostname}/post/${encodeURIComponent(post.slug)}`;
      const pubDate = new Date(post.publishedAt ?? post.updatedAt).toUTCString();
      return [
        '    <item>',
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <description>${escapeXml(post.excerpt || post.content.slice(0, 180))}</description>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    '  <channel>',
    `    <title>${escapeXml(site.seoTitle || site.name)}</title>`,
    `    <link>https://${escapeXml(site.hostname)}/</link>`,
    `    <description>${escapeXml(site.seoDescription || site.name)}</description>`,
    `    <lastBuildDate>${escapeXml(new Date(site.updatedAt).toUTCString())}</lastBuildDate>`,
    itemsXml,
    '  </channel>',
    '</rss>',
  ].join('\n');
}

export function buildTenantSitemapXml(site: SiteProject): string {
  const baseUrl = `https://${site.hostname}`;
  const urls: Array<{ loc: string; lastmod: string; priority: string }> = [
    { loc: `${baseUrl}/`, lastmod: site.updatedAt.slice(0, 10), priority: '1.0' },
  ];

  for (const page of (site.pages ?? []).filter((p) => p.status === 'published')) {
    urls.push({
      loc: `${baseUrl}/${encodeURIComponent(page.slug)}`,
      lastmod: (page.updatedAt || site.updatedAt).slice(0, 10),
      priority: '0.9',
    });
  }

  for (const post of site.posts.filter((p) => p.status === 'published')) {
    urls.push({
      loc: `${baseUrl}/post/${encodeURIComponent(post.slug)}`,
      lastmod: (post.publishedAt ?? post.updatedAt).slice(0, 10),
      priority: '0.8',
    });
  }

  for (const product of site.products.filter((p) => p.status === 'active')) {
    urls.push({
      loc: `${baseUrl}/product/${encodeURIComponent(product.sku.toLowerCase())}`,
      lastmod: product.publishedAt.slice(0, 10),
      priority: '0.8',
    });
  }

  const entries = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>`;
}

export function buildTenantJsonLd(site: SiteProject): Record<string, unknown> {
  if (site.service === 'blog') {
    return {
      '@context': 'https://schema.org',
      '@type': 'Blog',
      name: site.seoTitle || site.name,
      description: site.seoDescription,
      url: `https://${site.hostname}/`,
      publisher: {
        '@type': 'Organization',
        name: 'Go-Blog · PT Galeri Langkah Bahagia Yuwana (galbay)',
      },
      blogPost: site.posts
        .filter((p) => p.status === 'published')
        .slice(0, 10)
        .map((p) => ({
          '@type': 'BlogPosting',
          headline: p.title,
          description: p.excerpt,
          datePublished: p.publishedAt ?? p.updatedAt,
          author: { '@type': 'Person', name: p.authorName },
          url: `https://${site.hostname}/post/${p.slug}`,
        })),
    };
  }

  if (site.service === 'business') {
    return {
      '@context': 'https://schema.org',
      '@type': 'Store',
      name: site.seoTitle || site.name,
      description: site.seoDescription,
      url: `https://${site.hostname}/`,
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: `${site.name} Catalog`,
        itemListElement: site.products
          .filter((p) => p.status === 'active')
          .slice(0, 12)
          .map((p) => ({
            '@type': 'Offer',
            priceCurrency: 'IDR',
            price: p.priceIdr,
            availability:
              p.stock > 0
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
            itemOffered: {
              '@type': 'Product',
              name: p.name,
              sku: p.sku,
              description: p.summary,
            },
          })),
      },
    };
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: site.seoTitle || site.name,
    description: site.seoDescription,
    url: `https://${site.hostname}/`,
  };
}
