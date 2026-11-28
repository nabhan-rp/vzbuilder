import type { BlogPost, MarketplaceProduct } from './types';

export interface BlogDraftFormState {
  editingPostId: string | null;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  imageUrl: string;
  tags: string;
  authorName: string;
  status: BlogPost['status'];
  updatedAt: string | null;
}

export interface ProductDraftFormState {
  editingProductId: string | null;
  name: string;
  sku: string;
  category: string;
  price: string;
  stock: string;
  imageUrl: string;
  summary: string;
}

export function createEmptyBlogDraftForm(defaultAuthorName = ''): BlogDraftFormState {
  return {
    editingPostId: null,
    title: '',
    slug: '',
    excerpt: '',
    content: '',
    imageUrl: '',
    tags: 'go-blog, artikel',
    authorName: defaultAuthorName,
    status: 'draft',
    updatedAt: null,
  };
}

export function populateBlogDraftFormFromPost(post: BlogPost): BlogDraftFormState {
  return {
    editingPostId: post.id,
    title: typeof post.title === 'string' ? post.title : '',
    slug: typeof post.slug === 'string' ? post.slug : '',
    excerpt: typeof post.excerpt === 'string' ? post.excerpt : '',
    content: typeof post.content === 'string' ? post.content : '',
    imageUrl: typeof post.imageUrl === 'string' ? post.imageUrl : '',
    tags: Array.isArray(post.tags) ? post.tags.join(', ') : '',
    authorName: typeof post.authorName === 'string' ? post.authorName : '',
    status: post.status ?? 'draft',
    updatedAt: post.updatedAt ?? post.publishedAt ?? null,
  };
}

export function computeBlogPostStoreSignature(post: BlogPost): string {
  const tags = Array.isArray(post.tags) ? post.tags.join(',') : '';
  return [
    post.id,
    post.updatedAt ?? '',
    post.status ?? '',
    post.title ?? '',
    post.slug ?? '',
    post.excerpt ?? '',
    post.content ?? '',
    post.imageUrl ?? '',
    post.authorName ?? '',
    tags,
  ].join('|');
}

export interface BlogDraftSyncResult {
  shouldUpdate: boolean;
  resetSelection: boolean;
  nextForm: BlogDraftFormState;
  nextSignature: string | null;
}

/**
 * Pure store-to-editor synchronization resolver for Blog drafts/posts.
 * Guarantees that:
 * 1. Selecting a draft immediately populates title, content, and all metadata from the store.
 * 2. Store re-hydration or status toggles refresh fields when the user has no unsaved edits.
 * 3. Active unsaved typing on the same draft is preserved.
 * 4. Deleting the currently selected draft resets the form cleanly.
 */
export function resolveBlogDraftEditorSync(params: {
  selectedPostId: string | null;
  posts: BlogPost[];
  currentForm: BlogDraftFormState;
  isDirty: boolean;
  lastSyncedSignature: string | null;
  defaultAuthorName?: string;
}): BlogDraftSyncResult {
  const {
    selectedPostId,
    posts,
    currentForm,
    isDirty,
    lastSyncedSignature,
    defaultAuthorName = '',
  } = params;

  if (!selectedPostId) {
    return {
      shouldUpdate: false,
      resetSelection: false,
      nextForm: currentForm,
      nextSignature: lastSyncedSignature,
    };
  }

  const matchedPost = posts.find((p) => p.id === selectedPostId) ?? null;
  if (!matchedPost) {
    return {
      shouldUpdate: true,
      resetSelection: true,
      nextForm: createEmptyBlogDraftForm(defaultAuthorName),
      nextSignature: null,
    };
  }

  const storeSignature = computeBlogPostStoreSignature(matchedPost);
  const switchedSelection = currentForm.editingPostId !== matchedPost.id;

  if (switchedSelection || (!isDirty && lastSyncedSignature !== storeSignature)) {
    return {
      shouldUpdate: true,
      resetSelection: false,
      nextForm: populateBlogDraftFormFromPost(matchedPost),
      nextSignature: storeSignature,
    };
  }

  return {
    shouldUpdate: false,
    resetSelection: false,
    nextForm: currentForm,
    nextSignature: lastSyncedSignature,
  };
}

export function createEmptyProductDraftForm(): ProductDraftFormState {
  return {
    editingProductId: null,
    name: '',
    sku: '',
    category: 'Produk Baru',
    price: '75000',
    stock: '25',
    imageUrl: '',
    summary: '',
  };
}

export function populateProductDraftFormFromStore(
  product: MarketplaceProduct
): ProductDraftFormState {
  return {
    editingProductId: product.id,
    name: typeof product.name === 'string' ? product.name : '',
    sku: typeof product.sku === 'string' ? product.sku : '',
    category: typeof product.category === 'string' ? product.category : '',
    price: String(product.priceIdr ?? 0),
    stock: String(product.stock ?? 0),
    imageUrl: typeof product.imageUrl === 'string' ? product.imageUrl : '',
    summary: typeof product.summary === 'string' ? product.summary : '',
  };
}

export function computeProductStoreSignature(product: MarketplaceProduct): string {
  return [
    product.id,
    product.sku ?? '',
    product.name ?? '',
    product.category ?? '',
    String(product.priceIdr ?? 0),
    String(product.stock ?? 0),
    product.imageUrl ?? '',
    product.summary ?? '',
    product.status ?? '',
  ].join('|');
}

export function resolveProductEditorSync(params: {
  selectedProductId: string | null;
  products: MarketplaceProduct[];
  currentForm: ProductDraftFormState;
  isDirty: boolean;
  lastSyncedSignature: string | null;
}): {
  shouldUpdate: boolean;
  resetSelection: boolean;
  nextForm: ProductDraftFormState;
  nextSignature: string | null;
} {
  const { selectedProductId, products, currentForm, isDirty, lastSyncedSignature } = params;

  if (!selectedProductId) {
    return {
      shouldUpdate: false,
      resetSelection: false,
      nextForm: currentForm,
      nextSignature: lastSyncedSignature,
    };
  }

  const matched = products.find((p) => p.id === selectedProductId) ?? null;
  if (!matched) {
    return {
      shouldUpdate: true,
      resetSelection: true,
      nextForm: createEmptyProductDraftForm(),
      nextSignature: null,
    };
  }

  const storeSignature = computeProductStoreSignature(matched);
  const switchedSelection = currentForm.editingProductId !== matched.id;

  if (switchedSelection || (!isDirty && lastSyncedSignature !== storeSignature)) {
    return {
      shouldUpdate: true,
      resetSelection: false,
      nextForm: populateProductDraftFormFromStore(matched),
      nextSignature: storeSignature,
    };
  }

  return {
    shouldUpdate: false,
    resetSelection: false,
    nextForm: currentForm,
    nextSignature: lastSyncedSignature,
  };
}
