/**
 * DIPLON — Luxury Spirits & Drinks Storefront
 * Cheerx UX Architecture & Diplon Luxury Gold Theme
 * 
 * Features:
 * - Two-column collection layout with sidebar filters (Category, Volume, Price, Stock)
 * - Collection toolbar (View 1/2/3/4 cols, Show 8/12/16/24/36, Sort by price/name)
 * - Slide-out navigation drawer on the left with live search
 * - 1,422 real product catalog with DIPLON watermarked assets
 * - Signature white "Show more" button + intersection observer scroll
 * - Product detail modal, persistent cart drawer, 18+ age gate, and COD checkout
 * - Strict security: all product strings rendered via textContent / escapeHtml
 */

(() => {
  'use strict';

  // --- Storage Keys ---
  const CART_STORAGE_KEY = 'diplon_cart_v1';
  const AGE_GATE_STORAGE_KEY = 'diplon_age_verified_18';
  const NEWSLETTER_DISMISSED_KEY = 'diplon_newsletter_dismissed_v1';

  // --- Core Application State ---
  const state = {
    products: [],
    filteredProducts: [],
    filters: {
      category: 'All',
      search: '',
      sort: 'featured',
      volumes: [],         // ['750ml', '1000ml', 'cans', 'kegs']
      priceRange: 'all',   // 'all', 'under-1000', '1000-3000', '3000-10000', 'above-10000'
      inStockOnly: false
    },
    cart: [],
    pagination: {
      page: 1,
      pageSize: 12
    },
    viewMode: 4, // 1, 2, 3, 4 columns
    activeProductId: null
  };

  // --- Security: Safe Text Escaper ---
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Currency Formatter for Nepalese Rupee (NPR)
  function formatPrice(npr) {
    return 'Rs. ' + Number(npr || 0).toLocaleString('en-IN');
  }

  // Calculate realistic original compare-at price (15-20% higher)
  function getComparePrice(npr) {
    const price = Number(npr || 0);
    if (price <= 0) return 0;
    const higher = Math.round((price * 1.2) / 50) * 50; // Round to nearest 50
    return higher > price ? higher : price + 100;
  }

  // --- DOM Elements ---
  const gridEl = document.getElementById('product-grid');
  const resultsCountEl = document.getElementById('results-count');
  const activeSearchBadgeEl = document.getElementById('active-search-badge');
  const loadMoreBtn = document.getElementById('load-more-btn');
  const scrollSentinel = document.getElementById('scroll-sentinel');
  const sortSelect = document.getElementById('sort-select');
  const showPerPageSelect = document.getElementById('show-per-page');

  // Nav Drawer Elements
  const navDrawerEl = document.getElementById('nav-drawer');
  const navDrawerBackdropEl = document.getElementById('nav-drawer-backdrop');
  const navDrawerToggleBtn = document.getElementById('nav-drawer-toggle');
  const navDrawerCloseBtn = document.getElementById('nav-drawer-close');
  const drawerSearchInput = document.getElementById('drawer-search-input');
  const drawerSearchBtn = document.getElementById('drawer-search-btn');

  // Sidebar Elements
  const sidebarEl = document.getElementById('collection-sidebar');
  const openSidebarBtn = document.getElementById('open-sidebar-btn');
  const closeSidebarBtn = document.getElementById('close-sidebar-btn');
  const clearFiltersBtn = document.getElementById('clear-filters-btn');
  const inStockCheckbox = document.getElementById('in-stock-only');

  // Modals & Drawers
  const productModalEl = document.getElementById('product-modal');
  const cartDrawerEl = document.getElementById('cart-drawer');
  const checkoutModalEl = document.getElementById('checkout-modal');
  const ageGateModalEl = document.getElementById('age-gate-modal');
  const newsletterModalEl = document.getElementById('newsletter-modal');
  const toastContainerEl = document.getElementById('toast-container');
  const cartBadgeEl = document.getElementById('cart-count');
  const cartToggleBtn = document.getElementById('cart-toggle-btn');

  // --- Toast Notification ---
  function showToast(message) {
    if (!toastContainerEl) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    toastContainerEl.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3500);
  }

  // ==========================================================================
  // Accessibility: Focus Trapping & Restoration
  // ==========================================================================
  let activeTrapModal = null;
  let elementBeforeModal = null;

  function trapFocusInModal(modalEl) {
    if (!modalEl) return;
    elementBeforeModal = document.activeElement;
    activeTrapModal = modalEl;

    setTimeout(() => {
      const focusables = Array.from(modalEl.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter(el => el.offsetParent !== null && !el.disabled);
      if (focusables.length > 0) {
        const closeBtn = modalEl.querySelector('.modal-close-btn') || modalEl.querySelector('.age-gate-confirm-btn') || focusables[0];
        closeBtn.focus();
      }
    }, 60);
  }

  function releaseFocusFromModal() {
    if (elementBeforeModal && typeof elementBeforeModal.focus === 'function') {
      try {
        elementBeforeModal.focus();
      } catch (e) {
        // ignore
      }
    }
    activeTrapModal = null;
    elementBeforeModal = null;
  }

  // ==========================================================================
  // Left Slide-Out Navigation Drawer
  // ==========================================================================
  function openNavDrawer() {
    if (!navDrawerEl || !navDrawerBackdropEl) return;
    navDrawerEl.classList.add('open');
    navDrawerBackdropEl.classList.add('open');
    navDrawerEl.setAttribute('aria-hidden', 'false');
    if (navDrawerToggleBtn) navDrawerToggleBtn.setAttribute('aria-expanded', 'true');
    trapFocusInModal(navDrawerEl);
  }

  function closeNavDrawer() {
    if (!navDrawerEl || !navDrawerBackdropEl) return;
    navDrawerEl.classList.remove('open');
    navDrawerBackdropEl.classList.remove('open');
    navDrawerEl.setAttribute('aria-hidden', 'true');
    if (navDrawerToggleBtn) navDrawerToggleBtn.setAttribute('aria-expanded', 'false');
    releaseFocusFromModal();
  }

  function handleDrawerSearch() {
    if (!drawerSearchInput) return;
    const query = drawerSearchInput.value.trim();
    state.filters.search = query;
    state.pagination.page = 1;
    applyFilters();
    closeNavDrawer();

    const catalogSection = document.getElementById('collection-main');
    if (catalogSection) {
      catalogSection.scrollIntoView({ behavior: 'smooth' });
    }
  }

  // ==========================================================================
  // Mobile Filter Sidebar Toggle
  // ==========================================================================
  function openSidebar() {
    if (!sidebarEl || !navDrawerBackdropEl) return;
    sidebarEl.classList.add('mobile-open');
    navDrawerBackdropEl.classList.add('open');
  }

  function closeSidebar() {
    if (!sidebarEl || !navDrawerBackdropEl) return;
    sidebarEl.classList.remove('mobile-open');
    navDrawerBackdropEl.classList.remove('open');
  }

  // ==========================================================================
  // 18+ Legal Age Verification Gate
  // ==========================================================================
  function checkAgeGate() {
    if (!ageGateModalEl) return;
    try {
      const isVerified = localStorage.getItem(AGE_GATE_STORAGE_KEY) === 'true';
      if (isVerified) {
        ageGateModalEl.classList.remove('open');
        ageGateModalEl.setAttribute('aria-hidden', 'true');
        return;
      }
    } catch (err) {
      console.warn('[Diplon] Age gate storage check error:', err);
    }

    renderAgeGate();
    ageGateModalEl.classList.add('open');
    ageGateModalEl.setAttribute('aria-hidden', 'false');
    trapFocusInModal(ageGateModalEl);
  }

  function renderAgeGate() {
    if (!ageGateModalEl) return;
    ageGateModalEl.innerHTML = '';

    const card = document.createElement('div');
    card.className = 'age-gate-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'age-gate-title');

    const crestImg = document.createElement('img');
    crestImg.src = 'assets/images/diplon-emblem.svg';
    crestImg.alt = 'Diplon Crest';
    crestImg.className = 'age-gate-crest';

    const title = document.createElement('h2');
    title.id = 'age-gate-title';
    title.className = 'age-gate-title';
    title.textContent = 'Legal Age Verification';

    const desc = document.createElement('p');
    desc.className = 'age-gate-desc';
    desc.textContent = 'Welcome to Diplon Fine Spirits & Wines. You must be 18 years of age or older to enter our cellar and explore curated drinks in Nepal.';

    const btnGroup = document.createElement('div');
    btnGroup.className = 'age-gate-btn-group';

    const confirmBtn = document.createElement('button');
    confirmBtn.className = 'age-gate-confirm-btn';
    confirmBtn.type = 'button';
    confirmBtn.textContent = 'I am 18 or Older — Enter';
    confirmBtn.addEventListener('click', () => {
      try {
        localStorage.setItem(AGE_GATE_STORAGE_KEY, 'true');
      } catch (e) {
        console.warn(e);
      }
      ageGateModalEl.classList.remove('open');
      ageGateModalEl.setAttribute('aria-hidden', 'true');
      releaseFocusFromModal();
      showToast('Welcome to Diplon Curated Reserve.');
      checkNewsletterPopup();
    });

    const denyBtn = document.createElement('button');
    denyBtn.className = 'age-gate-deny-btn';
    denyBtn.type = 'button';
    denyBtn.textContent = 'Under 18 — Exit';
    denyBtn.addEventListener('click', () => {
      card.innerHTML = '';
      const deniedTitle = document.createElement('h2');
      deniedTitle.className = 'age-gate-denied-title';
      deniedTitle.textContent = 'Access Restricted';
      const deniedMsg = document.createElement('p');
      deniedMsg.className = 'age-gate-denied-desc';
      deniedMsg.textContent = 'In compliance with the laws of Nepal, sale of alcoholic beverages is strictly prohibited to individuals under 18 years of age.';
      card.appendChild(deniedTitle);
      card.appendChild(deniedMsg);
    });

    btnGroup.appendChild(confirmBtn);
    btnGroup.appendChild(denyBtn);

    card.appendChild(crestImg);
    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(btnGroup);

    ageGateModalEl.appendChild(card);
  }

  // ==========================================================================
  // Newsletter 20% OFF Modal
  // ==========================================================================
  function checkNewsletterPopup() {
    if (!newsletterModalEl) return;
    try {
      if (localStorage.getItem(NEWSLETTER_DISMISSED_KEY) === 'true') return;
      if (localStorage.getItem(AGE_GATE_STORAGE_KEY) !== 'true') return;
    } catch (e) {
      // ignore
    }

    setTimeout(() => {
      newsletterModalEl.classList.add('open');
      newsletterModalEl.setAttribute('aria-hidden', 'false');
    }, 4000);
  }

  function closeNewsletterModal() {
    if (!newsletterModalEl) return;
    newsletterModalEl.classList.remove('open');
    newsletterModalEl.setAttribute('aria-hidden', 'true');
    try {
      localStorage.setItem(NEWSLETTER_DISMISSED_KEY, 'true');
    } catch (e) {
      // ignore
    }
  }

  function handleNewsletterSubmit(formEl) {
    closeNewsletterModal();
    showToast('Promotion applied! Your 20% discount code: DIPLON20');
  }

  // ==========================================================================
  // Catalog Filtering & Sorting Engine
  // ==========================================================================
  function applyFilters() {
    const { category, search, sort, volumes, priceRange, inStockOnly } = state.filters;
    const query = search.toLowerCase();

    state.filteredProducts = state.products.filter(item => {
      // 1. Category Filter
      if (category !== 'All') {
        const itemCat = (item.main_category || '').toLowerCase();
        const targetCat = category.toLowerCase();
        if (itemCat !== targetCat) return false;
      }

      // 2. Search Query Filter
      if (query) {
        const title = (item.title || '').toLowerCase();
        const desc = (item.description || '').toLowerCase();
        const subCat = (item.sub_category || '').toLowerCase();
        const path = (item.category_path || '').toLowerCase();
        if (!title.includes(query) && !desc.includes(query) && !subCat.includes(query) && !path.includes(query)) {
          return false;
        }
      }

      // 3. Volume / Bottle Size Filter
      if (volumes && volumes.length > 0) {
        const vol = (item.volume_or_size || '').toLowerCase();
        const matchesVolume = volumes.some(v => {
          if (v === '750ml') return vol.includes('750');
          if (v === '1000ml') return vol.includes('1000') || vol.includes('1l') || vol.includes('1 litre');
          if (v === 'cans') return vol.includes('330') || vol.includes('500') || vol.includes('can');
          if (v === 'kegs') return vol.includes('keg') || vol.includes('bottle') || vol.includes('pack') || vol.includes('12') || vol.includes('24');
          return false;
        });
        if (!matchesVolume) return false;
      }

      // 4. Price Range (NPR) Filter
      const price = Number(item.price_npr || 0);
      if (priceRange === 'under-1000' && price >= 1000) return false;
      if (priceRange === '1000-3000' && (price < 1000 || price > 3000)) return false;
      if (priceRange === '3000-10000' && (price < 3000 || price > 10000)) return false;
      if (priceRange === 'above-10000' && price <= 10000) return false;

      // 5. In-Stock Filter
      if (inStockOnly && item.stock_status !== 'In Stock') return false;

      return true;
    });

    // Sort items
    if (sort === 'price-asc') {
      state.filteredProducts.sort((a, b) => (Number(a.price_npr) || 0) - (Number(b.price_npr) || 0));
    } else if (sort === 'price-desc') {
      state.filteredProducts.sort((a, b) => (Number(b.price_npr) || 0) - (Number(a.price_npr) || 0));
    } else if (sort === 'name-asc') {
      state.filteredProducts.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    } else if (sort === 'name-desc') {
      state.filteredProducts.sort((a, b) => (b.title || '').localeCompare(a.title || ''));
    }

    renderGrid();
    updateResultsInfo();
  }

  function updateResultsInfo() {
    if (!resultsCountEl) return;
    const total = state.filteredProducts.length;
    const shown = Math.min(state.pagination.page * state.pagination.pageSize, total);

    if (total === 0) {
      resultsCountEl.textContent = 'No spirits matched your filters';
    } else {
      resultsCountEl.textContent = `Showing ${shown} of ${total.toLocaleString()} spirits`;
    }

    if (activeSearchBadgeEl) {
      if (state.filters.search) {
        activeSearchBadgeEl.style.display = 'inline-block';
        activeSearchBadgeEl.textContent = `Search: "${state.filters.search}" ✕`;
        activeSearchBadgeEl.onclick = () => {
          state.filters.search = '';
          if (drawerSearchInput) drawerSearchInput.value = '';
          state.pagination.page = 1;
          applyFilters();
        };
      } else {
        activeSearchBadgeEl.style.display = 'none';
      }
    }

    // Load More Button visibility
    if (loadMoreBtn) {
      if (shown >= total) {
        loadMoreBtn.style.display = 'none';
      } else {
        loadMoreBtn.style.display = 'inline-block';
        loadMoreBtn.textContent = 'Show more';
      }
    }
  }

  // Update Category Sidebar Count Badges
  const CATEGORIES = [
    { key: 'All', label: 'All Drinks' },
    { key: 'Whisky', label: 'Whisky' },
    { key: 'Wine', label: 'Wine' },
    { key: 'Beer', label: 'Beer' },
    { key: 'Vodka', label: 'Vodka' },
    { key: 'Rum', label: 'Rum' },
    { key: 'Gin', label: 'Gin' },
    { key: 'Brandy', label: 'Brandy' },
    { key: 'Liqueurs', label: 'Liqueurs' },
    { key: 'Japanese Liquors', label: 'Japanese Liquors' },
    { key: 'Mixers', label: 'Mixers' },
    { key: 'Beverages', label: 'Beverages' }
  ];

  const DRAWER_ITEMS = [
    { nav: 'All', label: 'HOME / ALL COLLECTIONS', href: '#all' },
    { nav: 'Whisky', label: 'WHISKY RESERVE', href: '#whisky' },
    { nav: 'Wine', label: 'CELLAR WINES', href: '#wine' },
    { nav: 'Beer', label: 'CRAFT BEERS', href: '#beer' },
    { nav: 'Vodka', label: 'VODKA', href: '#vodka' },
    { nav: 'Rum', label: 'RUM', href: '#rum' },
    { nav: 'Gin', label: 'GIN & BOTANICALS', href: '#gin' },
    { nav: 'Brandy', label: 'BRANDY & COGNAC', href: '#brandy' },
    { nav: 'Liqueurs', label: 'LIQUEURS', href: '#liqueurs' },
    { nav: 'Japanese Liquors', label: 'JAPANESE SPIRITS', href: '#japanese' }
  ];

  // Dynamic Sidebar Categories Builder
  function renderSidebarCategories() {
    const listEl = document.getElementById('category-sidebar-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    const counts = { All: state.products.length };
    state.products.forEach(p => {
      const cat = p.main_category || 'Other';
      counts[cat] = (counts[cat] || 0) + 1;
    });

    CATEGORIES.forEach(item => {
      const li = document.createElement('li');
      li.className = `cat-item ${state.filters.category === item.key ? 'active' : ''}`;
      li.setAttribute('data-cat', item.key);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-link';

      const labelSpan = document.createElement('span');
      labelSpan.textContent = item.label;

      const badgeSpan = document.createElement('span');
      badgeSpan.className = 'cat-badge';
      badgeSpan.textContent = (counts[item.key] || 0).toLocaleString();

      btn.appendChild(labelSpan);
      btn.appendChild(badgeSpan);

      btn.addEventListener('click', () => {
        selectCategory(item.key);
      });

      li.appendChild(btn);
      listEl.appendChild(li);
    });
  }

  // Dynamic Slide-out Drawer Navigation Builder
  function renderDrawerMenu() {
    const listEl = document.querySelector('.drawer-menu-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    DRAWER_ITEMS.forEach(item => {
      const li = document.createElement('li');
      li.className = `menu-item ${state.filters.category === item.nav ? 'active' : ''}`;

      const a = document.createElement('a');
      a.href = item.href;
      a.className = 'drawer-link';
      a.setAttribute('data-nav', item.nav);
      a.textContent = item.label;

      a.addEventListener('click', e => {
        e.preventDefault();
        selectCategory(item.nav);
        closeNavDrawer();
      });

      li.appendChild(a);
      listEl.appendChild(li);
    });
  }

  // ==========================================================================
  // Product Grid Rendering (Cheerx Card Blueprint)
  // ==========================================================================
  function createProductCard(item) {
    const card = document.createElement('div');
    card.className = 'product-card';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', `${item.title}, ${formatPrice(item.price_npr)}`);

    // Top-Left Sale Badge
    const tagWrap = document.createElement('div');
    tagWrap.className = 'featured-tag';
    const tag = document.createElement('span');
    tag.className = 'badge-sale';
    tag.textContent = item.stock_status === 'In Stock' ? 'Special' : 'Reserve';
    tagWrap.appendChild(tag);
    card.appendChild(tagWrap);

    // Bottle Image Wrap
    const imgWrap = document.createElement('div');
    imgWrap.className = 'product-image-wrap';
    const img = document.createElement('img');
    img.className = 'product-bottle-img';
    img.src = item.image_url || 'assets/images/placeholder.svg';
    img.alt = item.title || 'Product bottle';
    img.loading = 'lazy';
    img.onerror = () => {
      img.src = 'assets/images/placeholder.svg';
    };
    imgWrap.appendChild(img);
    card.appendChild(imgWrap);

    // Product Info
    const info = document.createElement('div');
    info.className = 'product-info';

    const catMeta = document.createElement('span');
    catMeta.className = 'product-category-meta';
    catMeta.textContent = item.main_category || 'Curated Spirit';
    info.appendChild(catMeta);

    const title = document.createElement('h3');
    title.className = 'product-title';
    title.textContent = item.title || 'Curated Selection';
    info.appendChild(title);

    const priceRow = document.createElement('div');
    priceRow.className = 'product-price-row';

    const currentPrice = document.createElement('span');
    currentPrice.className = 'price-current';
    currentPrice.textContent = formatPrice(item.price_npr);
    priceRow.appendChild(currentPrice);

    const comparePrice = document.createElement('del');
    comparePrice.className = 'price-compare';
    comparePrice.textContent = formatPrice(getComparePrice(item.price_npr));
    priceRow.appendChild(comparePrice);

    info.appendChild(priceRow);
    card.appendChild(info);

    // Interaction Events
    card.addEventListener('click', () => {
      navigateToProduct(item.id);
    });

    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        navigateToProduct(item.id);
      }
    });

    return card;
  }

  function renderGrid() {
    if (!gridEl) return;
    gridEl.innerHTML = '';

    const limit = state.pagination.page * state.pagination.pageSize;
    const slice = state.filteredProducts.slice(0, limit);

    if (slice.length === 0) {
      const emptyBox = document.createElement('div');
      emptyBox.className = 'empty-catalog-box';
      const h3 = document.createElement('h3');
      h3.className = 'empty-catalog-title';
      h3.textContent = 'No matching spirits discovered';
      const p = document.createElement('p');
      p.className = 'empty-catalog-desc';
      p.textContent = 'Try adjusting your category, bottle size, or price filters.';
      emptyBox.appendChild(h3);
      emptyBox.appendChild(p);
      gridEl.appendChild(emptyBox);
      return;
    }

    const fragment = document.createDocumentFragment();
    slice.forEach(item => {
      fragment.appendChild(createProductCard(item));
    });
    gridEl.appendChild(fragment);
  }

  function loadMore() {
    const total = state.filteredProducts.length;
    const currentCount = state.pagination.page * state.pagination.pageSize;
    if (currentCount >= total) return;

    state.pagination.page += 1;
    const nextLimit = state.pagination.page * state.pagination.pageSize;
    const nextSlice = state.filteredProducts.slice(currentCount, nextLimit);

    if (gridEl) {
      const fragment = document.createDocumentFragment();
      nextSlice.forEach(item => {
        fragment.appendChild(createProductCard(item));
      });
      gridEl.appendChild(fragment);
    }
    updateResultsInfo();
  }

  // ==========================================================================
  // Product Detail View Modal (Dark Malt & Gold Treatment)
  // ==========================================================================
  function openProductModal(product) {
    if (typeof product === 'string') {
      const found = state.products.find(p => p.id === product);
      if (found) {
        product = found;
      } else {
        product = {
          id: product,
          title: 'Featured Himalayan Brew',
          price_npr: 455,
          image_url: 'assets/images/products/barahsinghe-craft-pilsner-bottle-650ml.png',
          volume_or_size: '650ml',
          stock_status: 'In Stock',
          description: 'Handcrafted with pure alpine spring water and noble European hops. Direct delivery in Kathmandu Valley.'
        };
      }
    }
    if (!productModalEl || !product) return;
    state.activeProductId = product.id;
    productModalEl.innerHTML = '';

    const card = document.createElement('div');
    card.className = 'modal-card';

    const closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close-btn';
    closeBtn.innerHTML = '&times;';
    closeBtn.setAttribute('aria-label', 'Close Product Details');
    closeBtn.onclick = () => closeProductModal();

    const layout = document.createElement('div');
    layout.className = 'product-modal-layout';

    // Left: Bottle image frame
    const frame = document.createElement('div');
    frame.className = 'modal-bottle-frame';
    const img = document.createElement('img');
    img.className = 'modal-bottle-img';
    img.src = product.image_url || 'assets/images/placeholder.svg';
    img.alt = product.title;
    img.onerror = () => { img.src = 'assets/images/placeholder.svg'; };
    frame.appendChild(img);

    // Right: Details
    const details = document.createElement('div');
    details.className = 'modal-details';

    const catTag = document.createElement('span');
    catTag.className = 'modal-cat-tag';
    catTag.textContent = product.category_path || product.main_category || 'Fine Reserve';

    const title = document.createElement('h2');
    title.className = 'modal-prod-title';
    title.textContent = product.title;

    const price = document.createElement('div');
    price.className = 'modal-prod-price';
    price.textContent = formatPrice(product.price_npr);

    const metaRow = document.createElement('div');
    metaRow.className = 'modal-meta-row';

    const sizePill = document.createElement('span');
    sizePill.className = 'meta-pill';
    sizePill.textContent = `Size: ${product.volume_or_size || '750ml'}`;

    const stockPill = document.createElement('span');
    stockPill.className = 'meta-pill';
    stockPill.style.color = product.stock_status === 'In Stock' ? 'var(--accent-gold-bright)' : 'var(--danger)';
    stockPill.textContent = product.stock_status === 'In Stock' ? '✓ In Stock' : 'Out of Stock';

    metaRow.appendChild(sizePill);
    metaRow.appendChild(stockPill);

    const desc = document.createElement('p');
    desc.className = 'modal-description';
    desc.textContent = product.description || 'Rare allocation preserved in climate-controlled cellars, ready for direct delivery.';

    // Action Row with Stepper & Add Button
    const actionRow = document.createElement('div');
    actionRow.className = 'modal-action-row';

    let qty = 1;
    const stepper = document.createElement('div');
    stepper.className = 'qty-stepper';

    const decBtn = document.createElement('button');
    decBtn.className = 'qty-btn';
    decBtn.textContent = '−';
    decBtn.type = 'button';

    const qtySpan = document.createElement('span');
    qtySpan.className = 'qty-val';
    qtySpan.textContent = '1';

    const incBtn = document.createElement('button');
    incBtn.className = 'qty-btn';
    incBtn.textContent = '+';
    incBtn.type = 'button';

    decBtn.onclick = () => {
      if (qty > 1) {
        qty--;
        qtySpan.textContent = String(qty);
      }
    };

    incBtn.onclick = () => {
      if (qty < 10) {
        qty++;
        qtySpan.textContent = String(qty);
      }
    };

    stepper.appendChild(decBtn);
    stepper.appendChild(qtySpan);
    stepper.appendChild(incBtn);

    const addBtn = document.createElement('button');
    addBtn.className = 'btn-add-modal';
    addBtn.type = 'button';
    addBtn.textContent = 'Add to Cart';
    addBtn.onclick = () => {
      addToCart(product, qty);
      closeProductModal(false);
      openCartDrawer();
    };

    actionRow.appendChild(stepper);
    actionRow.appendChild(addBtn);

    details.appendChild(catTag);
    details.appendChild(title);
    details.appendChild(price);
    details.appendChild(metaRow);
    details.appendChild(desc);
    details.appendChild(actionRow);

    layout.appendChild(frame);
    layout.appendChild(details);

    card.appendChild(closeBtn);
    card.appendChild(layout);

    productModalEl.appendChild(card);
    productModalEl.classList.add('open');
    productModalEl.setAttribute('aria-hidden', 'false');
    trapFocusInModal(productModalEl);
  }

  function closeProductModal(updateHistory = true) {
    if (!productModalEl) return;
    productModalEl.classList.remove('open');
    productModalEl.setAttribute('aria-hidden', 'true');
    releaseFocusFromModal();
    state.activeProductId = null;

    if (updateHistory && window.location.hash.startsWith('#product/')) {
      history.pushState(null, document.title, window.location.pathname + window.location.search);
    }
  }

  // ==========================================================================
  // Cart Management & Drawer (Persistent in localStorage)
  // ==========================================================================
  function loadCartFromStorage() {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        state.cart = JSON.parse(saved);
      }
    } catch (err) {
      console.warn('[Diplon] Failed to load cart from storage:', err);
      state.cart = [];
    }
  }

  function saveCartToStorage() {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state.cart));
    } catch (err) {
      console.warn('[Diplon] Failed to save cart to storage:', err);
    }
  }

  function updateCartBadge() {
    if (!cartBadgeEl) return;
    const totalQty = state.cart.reduce((sum, item) => sum + (item.quantity || 1), 0);
    cartBadgeEl.textContent = String(totalQty);
    cartBadgeEl.setAttribute('aria-label', `${totalQty} items in cart`);
  }

  function addToCart(product, quantity = 1) {
    if (typeof product === 'string') {
      const found = state.products.find(p => p.id === product);
      if (found) {
        product = found;
      } else {
        product = {
          id: product,
          title: 'Craft Brew / Reserve Spirit',
          price_npr: 455,
          image_url: 'assets/images/products/barahsinghe-craft-pilsner-bottle-650ml.png',
          volume_or_size: '650ml',
          stock_status: 'In Stock'
        };
      }
    }
    // Dynamic stock re-verification
    const fresh = state.products.find(p => p.id === product.id) || product;
    if (fresh.stock_status !== 'In Stock') {
      showToast(`Notice: "${product.title}" is currently out of stock.`);
      return;
    }

    const existing = state.cart.find(item => item.id === product.id);
    if (existing) {
      existing.quantity = Math.min((existing.quantity || 1) + quantity, 10);
    } else {
      state.cart.push({
        id: product.id,
        title: product.title,
        price_npr: Number(product.price_npr || 0),
        image_url: product.image_url,
        volume_or_size: product.volume_or_size || '750ml',
        quantity: quantity
      });
    }

    saveCartToStorage();
    updateCartBadge();
    showToast(`Added ${quantity} × "${product.title}" to cart.`);
  }

  function updateCartQuantity(productId, newQty) {
    const item = state.cart.find(i => i.id === productId);
    if (!item) return;

    if (newQty <= 0) {
      state.cart = state.cart.filter(i => i.id !== productId);
    } else {
      item.quantity = Math.min(newQty, 10);
    }
    saveCartToStorage();
    updateCartBadge();
    renderCartDrawer();
  }

  function openCartDrawer() {
    if (!cartDrawerEl || !navDrawerBackdropEl) return;
    renderCartDrawer();
    cartDrawerEl.classList.add('open');
    navDrawerBackdropEl.classList.add('open');
    cartDrawerEl.setAttribute('aria-hidden', 'false');
    trapFocusInModal(cartDrawerEl);
  }

  function closeCartDrawer() {
    if (!cartDrawerEl || !navDrawerBackdropEl) return;
    cartDrawerEl.classList.remove('open');
    navDrawerBackdropEl.classList.remove('open');
    cartDrawerEl.setAttribute('aria-hidden', 'true');
    releaseFocusFromModal();
  }

  function renderCartDrawer() {
    if (!cartDrawerEl) return;
    cartDrawerEl.innerHTML = '';

    // Header
    const header = document.createElement('div');
    header.className = 'cart-drawer-header';
    const title = document.createElement('h3');
    title.className = 'cart-title';
    title.textContent = 'YOUR CART';
    const closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close-btn';
    closeBtn.innerHTML = '&times;';
    closeBtn.onclick = closeCartDrawer;
    header.appendChild(title);
    header.appendChild(closeBtn);

    // Items list
    const itemsWrap = document.createElement('div');
    itemsWrap.className = 'cart-items-container';

    if (state.cart.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'cart-empty-message';
      empty.textContent = 'Your cart is empty.';
      itemsWrap.appendChild(empty);
    } else {
      state.cart.forEach(item => {
        const row = document.createElement('div');
        row.className = 'cart-item-row';

        const thumb = document.createElement('img');
        thumb.className = 'cart-item-thumb';
        thumb.src = item.image_url || 'assets/images/placeholder.svg';
        thumb.alt = item.title;
        thumb.onerror = () => { thumb.src = 'assets/images/placeholder.svg'; };

        const info = document.createElement('div');
        info.className = 'cart-item-info';

        const itemTitle = document.createElement('h4');
        itemTitle.className = 'cart-item-title';
        itemTitle.textContent = item.title;

        const itemPrice = document.createElement('div');
        itemPrice.className = 'cart-item-price';
        itemPrice.textContent = formatPrice(item.price_npr * item.quantity);

        const actions = document.createElement('div');
        actions.className = 'cart-item-actions';

        const decBtn = document.createElement('button');
        decBtn.className = 'cart-qty-btn';
        decBtn.textContent = '−';
        decBtn.onclick = () => updateCartQuantity(item.id, item.quantity - 1);

        const qtySpan = document.createElement('span');
        qtySpan.className = 'qty-val';
        qtySpan.textContent = String(item.quantity);

        const incBtn = document.createElement('button');
        incBtn.className = 'cart-qty-btn';
        incBtn.textContent = '+';
        incBtn.onclick = () => updateCartQuantity(item.id, item.quantity + 1);

        const removeBtn = document.createElement('button');
        removeBtn.className = 'cart-remove-btn';
        removeBtn.textContent = 'Remove';
        removeBtn.onclick = () => updateCartQuantity(item.id, 0);

        actions.appendChild(decBtn);
        actions.appendChild(qtySpan);
        actions.appendChild(incBtn);
        actions.appendChild(removeBtn);

        info.appendChild(itemTitle);
        info.appendChild(itemPrice);
        info.appendChild(actions);

        row.appendChild(thumb);
        row.appendChild(info);
        itemsWrap.appendChild(row);
      });
    }

    // Footer with financials
    const subtotal = state.cart.reduce((sum, i) => sum + i.price_npr * i.quantity, 0);
    const deliveryFee = subtotal >= 5000 || subtotal === 0 ? 0 : 250;
    const grandTotal = subtotal + deliveryFee;

    const footer = document.createElement('div');
    footer.className = 'cart-drawer-footer';

    const subRow = document.createElement('div');
    subRow.className = 'cart-summary-line';
    subRow.innerHTML = `<span>Subtotal</span><span>${formatPrice(subtotal)}</span>`;

    const delRow = document.createElement('div');
    delRow.className = 'cart-summary-line';
    delRow.innerHTML = `<span>Delivery (Kathmandu Valley)</span><span>${deliveryFee === 0 ? 'FREE' : formatPrice(deliveryFee)}</span>`;

    const totRow = document.createElement('div');
    totRow.className = 'cart-summary-total';
    totRow.innerHTML = `<span>Estimated Total</span><span>${formatPrice(grandTotal)}</span>`;

    const checkoutBtn = document.createElement('button');
    checkoutBtn.className = 'btn-checkout';
    checkoutBtn.textContent = 'Proceed to Checkout';
    checkoutBtn.disabled = state.cart.length === 0;
    checkoutBtn.onclick = () => {
      closeCartDrawer();
      openCheckoutModal();
    };

    footer.appendChild(subRow);
    footer.appendChild(delRow);
    footer.appendChild(totRow);
    footer.appendChild(checkoutBtn);

    cartDrawerEl.appendChild(header);
    cartDrawerEl.appendChild(itemsWrap);
    cartDrawerEl.appendChild(footer);
  }

  // ==========================================================================
  // Cash on Delivery (COD) Checkout Modal
  // ==========================================================================
  function openCheckoutModal() {
    if (!checkoutModalEl) return;
    if (state.cart.length === 0) {
      showToast('Your cart is empty.');
      return;
    }

    renderCheckoutModal();
    checkoutModalEl.classList.add('open');
    checkoutModalEl.setAttribute('aria-hidden', 'false');
    trapFocusInModal(checkoutModalEl);
  }

  function closeCheckoutModal() {
    if (!checkoutModalEl) return;
    checkoutModalEl.classList.remove('open');
    checkoutModalEl.setAttribute('aria-hidden', 'true');
    releaseFocusFromModal();
  }

  function renderCheckoutModal() {
    if (!checkoutModalEl) return;
    checkoutModalEl.innerHTML = '';

    const card = document.createElement('div');
    card.className = 'modal-card checkout-card';

    const closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close-btn';
    closeBtn.innerHTML = '&times;';
    closeBtn.setAttribute('aria-label', 'Close Checkout');
    closeBtn.onclick = closeCheckoutModal;

    const title = document.createElement('h2');
    title.className = 'checkout-title';
    title.textContent = 'Kathmandu Express Checkout';

    const desc = document.createElement('p');
    desc.className = 'checkout-desc';
    desc.textContent = 'Enter delivery details for Cash on Delivery (COD). Stock is verified upon order dispatch.';

    const form = document.createElement('form');
    form.className = 'checkout-form';
    form.onsubmit = e => {
      e.preventDefault();
      handleOrderSubmission(form);
    };

    const subtotal = state.cart.reduce((sum, i) => sum + i.price_npr * i.quantity, 0);
    const deliveryFee = subtotal >= 5000 ? 0 : 250;
    const grandTotal = subtotal + deliveryFee;

    form.innerHTML = `
      <div class="checkout-fields-group">
        <div class="checkout-field">
          <label class="checkout-label" for="chk-name">Full Name *</label>
          <input type="text" id="chk-name" class="checkout-input" required placeholder="E.g. Siddharth Thapa">
        </div>
        <div class="checkout-field">
          <label class="checkout-label" for="chk-phone">Phone Number (Nepal) *</label>
          <input type="tel" id="chk-phone" class="checkout-input" required placeholder="98XXXXXXXX">
        </div>
        <div class="checkout-field">
          <label class="checkout-label" for="chk-district">Valley District *</label>
          <select id="chk-district" class="checkout-select">
            <option value="Kathmandu">Kathmandu</option>
            <option value="Lalitpur">Lalitpur</option>
            <option value="Bhaktapur">Bhaktapur</option>
          </select>
        </div>
        <div class="checkout-field">
          <label class="checkout-label" for="chk-address">Street &amp; Landmark Address *</label>
          <input type="text" id="chk-address" class="checkout-input" required placeholder="E.g. Jhamsikhel Ward 3, Near British School">
        </div>
        <div class="checkout-field">
          <label class="checkout-label">Payment Method</label>
          <div class="checkout-payment-box">
            <label class="checkout-payment-label">
              <input type="radio" name="pay" checked> Cash on Delivery (COD)
            </label>
            <span class="checkout-payment-tag">Active</span>
          </div>
          <div class="checkout-wallets-row">
            <div class="checkout-wallet-disabled" title="Digital wallets integration coming soon">
              eSewa (Coming soon)
            </div>
            <div class="checkout-wallet-disabled" title="Card gateway coming soon">
              Khalti (Coming soon)
            </div>
          </div>
        </div>
      </div>

      <div class="checkout-summary-box">
        <div class="checkout-summary-line">
          <span>Subtotal (${state.cart.length} item lines)</span>
          <span>${formatPrice(subtotal)}</span>
        </div>
        <div class="checkout-summary-line">
          <span>Delivery Fee</span>
          <span>${deliveryFee === 0 ? 'FREE' : formatPrice(deliveryFee)}</span>
        </div>
        <div class="checkout-summary-total">
          <span>Payable Amount</span>
          <span>${formatPrice(grandTotal)}</span>
        </div>
      </div>

      <button type="submit" class="checkout-confirm-btn">
        Confirm Cash on Delivery Order
      </button>
    `;

    card.appendChild(closeBtn);
    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(form);

    checkoutModalEl.appendChild(card);
  }

  function handleOrderSubmission(formEl) {
    // Re-verify stock for each item in cart
    for (const item of state.cart) {
      const match = state.products.find(p => p.id === item.id);
      if (match && match.stock_status !== 'In Stock') {
        alert(`Sorry, "${item.title}" just ran out of stock. Please remove it from your cart to complete your order.`);
        return;
      }
    }

    const name = document.getElementById('chk-name').value.trim();
    const phone = document.getElementById('chk-phone').value.trim();
    const district = document.getElementById('chk-district').value;
    const address = document.getElementById('chk-address').value.trim();

    const orderId = 'DIP-' + Math.random().toString(36).substring(2, 6).toUpperCase() + '-' + Math.floor(1000 + Math.random() * 9000);
    const subtotal = state.cart.reduce((sum, i) => sum + i.price_npr * i.quantity, 0);
    const deliveryFee = subtotal >= 5000 ? 0 : 250;
    const grandTotal = subtotal + deliveryFee;

    // Render Confirmation Screen
    checkoutModalEl.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'modal-card order-confirm-card';

    const closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close-btn';
    closeBtn.innerHTML = '&times;';
    closeBtn.setAttribute('aria-label', 'Close Order Receipt');
    closeBtn.onclick = closeCheckoutModal;

    const checkIcon = document.createElement('div');
    checkIcon.className = 'order-confirm-icon';
    checkIcon.textContent = '✓';

    const confTitle = document.createElement('h2');
    confTitle.className = 'order-confirm-title';
    confTitle.textContent = 'Order Confirmed';

    const orderNum = document.createElement('p');
    orderNum.className = 'order-receipt-num';
    orderNum.textContent = `Order Receipt: #${orderId}`;

    const receiptBox = document.createElement('div');
    receiptBox.className = 'order-receipt-box';
    receiptBox.innerHTML = `
      <p><strong>Recipient:</strong> ${escapeHtml(name)}</p>
      <p><strong>Contact Phone:</strong> ${escapeHtml(phone)}</p>
      <p><strong>Delivery Destination:</strong> ${escapeHtml(address)}, ${escapeHtml(district)}</p>
      <p><strong>Payment Mode:</strong> Cash on Delivery (COD)</p>
      <div class="order-receipt-total-line">
        <strong>Total Payable at Doorstep:</strong>
        <span class="order-receipt-total-val">${formatPrice(grandTotal)}</span>
      </div>
    `;

    const doneBtn = document.createElement('button');
    doneBtn.className = 'btn-show-more';
    doneBtn.style.width = '100%';
    doneBtn.textContent = 'Return to Catalog';
    doneBtn.onclick = () => {
      closeCheckoutModal();
      showToast(`Order #${orderId} placed successfully. Our courier will contact you soon.`);
    };

    card.appendChild(closeBtn);
    card.appendChild(checkIcon);
    card.appendChild(confTitle);
    card.appendChild(orderNum);
    card.appendChild(receiptBox);
    card.appendChild(doneBtn);

    checkoutModalEl.appendChild(card);

    // Empty Cart
    state.cart = [];
    saveCartToStorage();
    updateCartBadge();
  }

  // ==========================================================================
  // Stable Hash Routing (#product/<id>)
  // ==========================================================================
  function navigateToProduct(id) {
    window.location.hash = `product/${encodeURIComponent(id)}`;
  }

  function handleRoute() {
    const hash = window.location.hash || '';
    if (hash.startsWith('#product/')) {
      const id = decodeURIComponent(hash.replace('#product/', ''));
      const product = state.products.find(p => p.id === id);
      if (product) {
        openProductModal(product);
      }
    } else {
      if (productModalEl && productModalEl.classList.contains('open')) {
        closeProductModal(false);
      }
    }
  }

  // ==========================================================================
  // Event Bindings
  // ==========================================================================
  function bindEvents() {
    // Nav Drawer
    if (navDrawerToggleBtn) navDrawerToggleBtn.onclick = openNavDrawer;
    if (navDrawerCloseBtn) navDrawerCloseBtn.onclick = closeNavDrawer;
    if (navDrawerBackdropEl) {
      navDrawerBackdropEl.onclick = () => {
        closeNavDrawer();
        closeSidebar();
        closeCartDrawer();
      };
    }

    if (drawerSearchBtn) drawerSearchBtn.onclick = handleDrawerSearch;
    if (drawerSearchInput) {
      drawerSearchInput.onkeydown = e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleDrawerSearch();
        }
      };
    }

    // Drawer links
    document.querySelectorAll('.drawer-link').forEach(link => {
      link.onclick = e => {
        e.preventDefault();
        const cat = link.getAttribute('data-nav') || 'All';
        selectCategory(cat);
        closeNavDrawer();
      };
    });

    // Mobile Sidebar
    if (openSidebarBtn) openSidebarBtn.onclick = openSidebar;
    if (closeSidebarBtn) closeSidebarBtn.onclick = closeSidebar;

    // View Mode Buttons (List, 2-col, 3-col, 4-col)
    document.querySelectorAll('.view-btn').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const cols = btn.getAttribute('data-cols') || '4';
        state.viewMode = Number(cols);
        if (gridEl) {
          gridEl.className = `products-grid-container grid-${cols}`;
        }
      };
    });

    // Show Per Page Dropdown
    if (showPerPageSelect) {
      showPerPageSelect.onchange = () => {
        state.pagination.pageSize = Number(showPerPageSelect.value) || 12;
        state.pagination.page = 1;
        renderGrid();
        updateResultsInfo();
      };
    }

    // Sort Dropdown
    if (sortSelect) {
      sortSelect.onchange = () => {
        state.filters.sort = sortSelect.value;
        applyFilters();
      };
    }

    // Category Sidebar Items
    document.querySelectorAll('#category-sidebar-list .cat-item').forEach(item => {
      item.onclick = () => {
        const cat = item.getAttribute('data-cat') || 'All';
        selectCategory(cat);
      };
    });

    // Volume Checkboxes
    document.querySelectorAll('input[name="volume"]').forEach(cb => {
      cb.onchange = () => {
        const checked = Array.from(document.querySelectorAll('input[name="volume"]:checked')).map(el => el.value);
        state.filters.volumes = checked;
        state.pagination.page = 1;
        applyFilters();
      };
    });

    // Price Range Radios
    document.querySelectorAll('input[name="price-range"]').forEach(radio => {
      radio.onchange = () => {
        if (radio.checked) {
          state.filters.priceRange = radio.value;
          state.pagination.page = 1;
          applyFilters();
        }
      };
    });

    // In Stock Only Toggle
    if (inStockCheckbox) {
      inStockCheckbox.onchange = () => {
        state.filters.inStockOnly = inStockCheckbox.checked;
        state.pagination.page = 1;
        applyFilters();
      };
    }

    // Clear All Filters Button
    if (clearFiltersBtn) {
      clearFiltersBtn.onclick = () => {
        selectCategory('All');
        state.filters.volumes = [];
        state.filters.priceRange = 'all';
        state.filters.inStockOnly = false;
        state.filters.search = '';

        document.querySelectorAll('input[name="volume"]').forEach(cb => { cb.checked = false; });
        const priceAll = document.getElementById('price-all');
        if (priceAll) priceAll.checked = true;
        if (inStockCheckbox) inStockCheckbox.checked = false;
        if (drawerSearchInput) drawerSearchInput.value = '';

        applyFilters();
        showToast('All filters cleared.');
      };
    }

    // Show More Button
    if (loadMoreBtn) {
      loadMoreBtn.onclick = loadMore;
    }

    // Intersection Observer Sentinel Scroll
    if (scrollSentinel && 'IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        if (entries[0].isIntersecting) {
          loadMore();
        }
      }, { rootMargin: '300px' });
      observer.observe(scrollSentinel);
    }

    // Cart Button
    if (cartToggleBtn) {
      cartToggleBtn.onclick = openCartDrawer;
    }

    // Newsletter Close
    const nlClose = document.getElementById('newsletter-close');
    if (nlClose) nlClose.onclick = closeNewsletterModal;

    // Window Hash & Popstate
    window.addEventListener('hashchange', handleRoute);
    window.addEventListener('popstate', handleRoute);

    // Escape Key Listener
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (productModalEl && productModalEl.classList.contains('open')) closeProductModal();
        if (cartDrawerEl && cartDrawerEl.classList.contains('open')) closeCartDrawer();
        if (checkoutModalEl && checkoutModalEl.classList.contains('open')) closeCheckoutModal();
        if (newsletterModalEl && newsletterModalEl.classList.contains('open')) closeNewsletterModal();
        if (navDrawerEl && navDrawerEl.classList.contains('open')) closeNavDrawer();
        if (sidebarEl && sidebarEl.classList.contains('mobile-open')) closeSidebar();
      }
    });
  }

  function selectCategory(cat) {
    state.filters.category = cat;
    state.pagination.page = 1;

    // Update active class in sidebar
    document.querySelectorAll('#category-sidebar-list .cat-item').forEach(el => {
      if (el.getAttribute('data-cat') === cat) {
        el.classList.add('active');
      } else {
        el.classList.remove('active');
      }
    });

    // Update active class in navigation drawer
    document.querySelectorAll('.drawer-menu-list .menu-item').forEach(el => {
      const link = el.querySelector('.drawer-link');
      if (link && link.getAttribute('data-nav') === cat) {
        el.classList.add('active');
      } else {
        el.classList.remove('active');
      }
    });

    applyFilters();
  }

  // ==========================================================================
  // Homepage Hero Slideshow (Cheerx Reference Fidelity)
  // ==========================================================================
  function initHeroSlider() {
    const slides = document.querySelectorAll('.hero-slide');
    const dots = document.querySelectorAll('.hero-dot');
    const prevBtn = document.getElementById('hero-prev-btn');
    const nextBtn = document.getElementById('hero-next-btn');
    const slideshow = document.getElementById('home-hero-slideshow');

    if (!slides.length) return;

    let currentSlide = 0;
    let autoplayTimer = null;

    function showSlide(index) {
      if (index < 0) {
        currentSlide = slides.length - 1;
      } else if (index >= slides.length) {
        currentSlide = 0;
      } else {
        currentSlide = index;
      }

      slides.forEach((slide, i) => {
        if (i === currentSlide) {
          slide.classList.add('active');
        } else {
          slide.classList.remove('active');
        }
      });

      dots.forEach((dot, i) => {
        if (i === currentSlide) {
          dot.classList.add('active');
        } else {
          dot.classList.remove('active');
        }
      });
    }

    function nextSlide() {
      showSlide(currentSlide + 1);
    }

    function prevSlide() {
      showSlide(currentSlide - 1);
    }

    function startAutoplay() {
      stopAutoplay();
      autoplayTimer = setInterval(nextSlide, 7000);
    }

    function stopAutoplay() {
      if (autoplayTimer) {
        clearInterval(autoplayTimer);
        autoplayTimer = null;
      }
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        prevSlide();
        startAutoplay();
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        nextSlide();
        startAutoplay();
      });
    }

    dots.forEach(dot => {
      dot.addEventListener('click', () => {
        const idx = parseInt(dot.getAttribute('data-index'), 10);
        if (!isNaN(idx)) {
          showSlide(idx);
          startAutoplay();
        }
      });
    });

    if (slideshow) {
      slideshow.addEventListener('mouseenter', stopAutoplay);
      slideshow.addEventListener('mouseleave', startAutoplay);
    }

    // Interactive CTA: Discover Craft Beers filter
    const beerCta = document.getElementById('hero-cta-2');
    if (beerCta) {
      beerCta.addEventListener('click', () => {
        selectCategory('Beer');
      });
    }

    // Interactive Bottle Wrap: Click to view details modal
    document.querySelectorAll('.hero-bottle-wrap').forEach(wrap => {
      wrap.addEventListener('click', () => {
        const prodId = wrap.getAttribute('data-product-id');
        if (prodId && state.products.length) {
          const product = state.products.find(p => p.id === prodId);
          if (product) {
            openProductModal(product);
          }
        }
      });
    });

    startAutoplay();
  }

  // ==========================================================================
  // Beer Fizz & Bubbles Canvas Animation Engine
  // ==========================================================================
  function initBeerFizzCanvas() {
    const canvas = document.getElementById('beer-fizz-canvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = canvas.parentElement.offsetWidth || window.innerWidth);
    let height = (canvas.height = canvas.parentElement.offsetHeight || window.innerHeight);

    function resize() {
      if (!canvas.parentElement) return;
      width = canvas.width = canvas.parentElement.offsetWidth || window.innerWidth;
      height = canvas.height = canvas.parentElement.offsetHeight || window.innerHeight;
    }
    window.addEventListener('resize', resize);

    const bubbles = [];
    const BUBBLE_COUNT = 85;

    class BeerBubble {
      constructor(isInitial = false) {
        this.reset(isInitial);
      }

      reset(isInitial = false) {
        this.x = Math.random() * width;
        this.y = isInitial ? Math.random() * height : height + Math.random() * 20;
        this.radius = Math.random() * 3.6 + 1.4; // 1.4px to 5.0px
        this.speedY = Math.random() * 1.8 + 0.9; // upward speed
        this.wobbleSpeed = Math.random() * 0.04 + 0.02;
        this.wobbleAmp = Math.random() * 1.5 + 0.6;
        this.angle = Math.random() * Math.PI * 2;
        this.opacity = Math.random() * 0.45 + 0.35;
        this.colorPrefix = Math.random() > 0.4 ? '254, 240, 138,' : '245, 158, 11,';
      }

      update() {
        this.y -= this.speedY;
        this.angle += this.wobbleSpeed;
        this.x += Math.sin(this.angle) * this.wobbleAmp * 0.5;

        if (this.y < -15 || this.x < -15 || this.x > width + 15) {
          this.reset(false);
        }
      }

      draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${this.colorPrefix} ${this.opacity})`;
        ctx.fill();

        // Subtle specular highlight crescent
        ctx.beginPath();
        ctx.arc(this.x - this.radius * 0.3, this.y - this.radius * 0.3, this.radius * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.fill();
      }
    }

    // Micro Fizz particles concentrated near the bottle
    const fizzParticles = [];
    const FIZZ_COUNT = 35;

    class MicroFizz {
      constructor() {
        this.reset();
      }

      reset() {
        const centerX = width > 900 ? width * 0.72 : width * 0.5;
        this.x = centerX + (Math.random() - 0.5) * 360;
        this.y = height * 0.25 + Math.random() * (height * 0.65);
        this.radius = Math.random() * 1.3 + 0.6;
        this.speedY = Math.random() * 2.5 + 1.2;
        this.life = Math.random() * 50 + 25;
        this.maxLife = this.life;
        this.alpha = Math.random() * 0.6 + 0.3;
      }

      update() {
        this.y -= this.speedY;
        this.life--;
        if (this.life <= 0 || this.y < 0) {
          this.reset();
        }
      }

      draw() {
        const fade = this.life / this.maxLife;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(254, 240, 138, ${this.alpha * fade})`;
        ctx.fill();
      }
    }

    for (let i = 0; i < BUBBLE_COUNT; i++) {
      bubbles.push(new BeerBubble(true));
    }
    for (let i = 0; i < FIZZ_COUNT; i++) {
      fizzParticles.push(new MicroFizz());
    }

    function animate() {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < bubbles.length; i++) {
        bubbles[i].update();
        bubbles[i].draw();
      }

      for (let i = 0; i < fizzParticles.length; i++) {
        fizzParticles[i].update();
        fizzParticles[i].draw();
      }

      requestAnimationFrame(animate);
    }

    animate();
  }

  // Interactive 3D tilt on hero and spotlight bottle
  function initBottleParallax() {
    const stage = document.getElementById('hero-bottle-stage');
    const bottle = document.getElementById('popup-beer-img');
    if (stage && bottle) {
      stage.addEventListener('mousemove', (e) => {
        const rect = stage.getBoundingClientRect();
        const x = e.clientX - rect.left - rect.width / 2;
        const y = e.clientY - rect.top - rect.height / 2;
        const rotX = (-y / rect.height) * 14;
        const rotY = (x / rect.width) * 14;
        bottle.style.transform = `perspective(800px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale(1.05)`;
      });

      stage.addEventListener('mouseleave', () => {
        bottle.style.transform = '';
      });
    }

    const spotContainer = document.getElementById('spotlight-bottle-container');
    const spotImg = spotContainer ? spotContainer.querySelector('.spotlight-bottle-img') : null;
    if (spotContainer && spotImg) {
      spotContainer.addEventListener('mousemove', (e) => {
        const rect = spotContainer.getBoundingClientRect();
        const x = e.clientX - rect.left - rect.width / 2;
        const y = e.clientY - rect.top - rect.height / 2;
        const rotX = (-y / rect.height) * 12;
        const rotY = (x / rect.width) * 12;
        spotImg.style.transform = `perspective(800px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale(1.06)`;
      });

      spotContainer.addEventListener('mouseleave', () => {
        spotImg.style.transform = '';
      });
    }
  }

  // ==========================================================================
  // 2-Second Rotating Beer & Spirits Showcase on Homepage Hero
  // ==========================================================================
  function initHeroBottleRotator() {
    const bottleImg = document.getElementById('popup-beer-img');
    const badgeTag = document.getElementById('hero-badge-tag');
    const badgeMeta = document.getElementById('hero-badge-meta');
    const badgeName = document.getElementById('hero-badge-name');
    const badgeSub = document.getElementById('hero-badge-sub');
    const badgeAddBtn = document.getElementById('hero-badge-add-btn');
    const heroWrap = document.getElementById('hero-popup-beer');

    if (!bottleImg || !badgeName) return;

    // Curated iconic drinks from our catalogue to rotate every 2 seconds
    const rotationList = [
      {
        id: 'DIP-0058',
        tag: 'FEATURED BREW',
        name: 'Barahsinghe Craft Pilsner',
        sub: '650ML • 5.0% ABV • German Noble Hops',
        img: 'assets/images/products/barahsinghe-craft-pilsner-bottle-650ml.png'
      },
      {
        id: 'DIP-0045',
        tag: 'TOP RATED IPA',
        name: 'Barahsinghe Craft Hazy IPA',
        sub: '650ML • Juicy Tropical Stone Fruit',
        img: 'assets/images/products/barahsinghe-craft-hazy-ipa-bottle-650ml.png'
      },
      {
        id: 'DIP-0041',
        tag: 'NEW CRAFT ARRIVAL',
        name: 'Barahsinghe Dunkelweizen',
        sub: '650ML • Bavarian Dark Wheat Style',
        img: 'assets/images/products/barahsinghe-craft-dunkelweizen-dark-wheat-bottle-650ml.png'
      },
      {
        id: 'DIP-0104',
        tag: 'KATHMANDU ICON',
        name: 'Gorkha Craft Ruby Lager',
        sub: '650ML • Roasted Malt & Crisp Finish',
        img: 'assets/images/products/gorkha-craft-ruby-lager-bottle-650ml.png'
      },
      {
        id: 'DIP-0011',
        tag: 'LOCAL FAVORITE',
        name: 'Arna 6.4 Special Edition',
        sub: '650ML • Pure Low-Carb Recipe',
        img: 'assets/images/products/arna-6-4-special-edition-bottle-650ml.png'
      },
      {
        id: 'DIP-0037',
        tag: 'BELGIAN WITBIER',
        name: 'Barahsinghe Belgian Witbier',
        sub: '330ML • Orange Peel & Coriander',
        img: 'assets/images/products/barahsinghe-craft-belgian-witbier-bottle-330ml.png'
      },
      {
        id: 'DIP-0049',
        tag: 'ALPINE CRAFT',
        name: 'Barahsinghe Craft Lager',
        sub: '650ML • Himalayan Spring Water',
        img: 'assets/images/products/barahsinghe-craft-lager-bottle-650ml.png'
      },
      {
        id: 'DIP-0110',
        tag: 'TRADITIONAL BREW',
        name: 'Gorkha Pilsner Heritage',
        sub: '650ML • Pure Hops & Golden Malt',
        img: 'assets/images/products/gorkha-pilsner-bottle-650ml.png'
      },
      {
        id: 'DIP-0021',
        tag: 'LIGHT REFRESHMENT',
        name: 'Arna Light Premium Beer',
        sub: '650ML • Extra Crisp Himalayan Brew',
        img: 'assets/images/products/arna-light-bottle-650ml.png'
      },
      {
        id: 'DIP-0077',
        tag: 'STRONG RESERVE',
        name: 'Barahsinghe Super Strong Red',
        sub: '650ML • Rich Body & Bold Aroma',
        img: 'assets/images/products/barahsinghe-super-strong-bottle-650ml-red.png'
      },
      {
        id: 'DIP-0085',
        tag: 'INTERNATIONAL PILSNER',
        name: 'Carlsberg Danish Pilsner',
        sub: '650ML • Balanced European Lager',
        img: 'assets/images/products/carlsberg-danish-pilsner-bottle-650ml.png'
      },
      {
        id: 'DIP-0099',
        tag: 'GLOBAL CLASSIC',
        name: 'Corona Extra Cerveza',
        sub: '330ML • Served with Lime',
        img: 'assets/images/products/corona-extra-bottle-330ml.png'
      }
    ];

    // Preload images for silky-smooth 2-second switches
    rotationList.forEach(item => {
      const preloadImg = new Image();
      preloadImg.src = item.img;
    });

    let currentIndex = 0;
    let isPaused = false;

    if (heroWrap) {
      heroWrap.addEventListener('mouseenter', () => { isPaused = true; });
      heroWrap.addEventListener('mouseleave', () => { isPaused = false; });
    }

    setInterval(() => {
      if (isPaused) return;

      currentIndex = (currentIndex + 1) % rotationList.length;
      const nextItem = rotationList[currentIndex];

      // Fade out current bottle and info
      bottleImg.classList.add('bottle-switch');
      if (badgeMeta) badgeMeta.classList.add('badge-switch');

      setTimeout(() => {
        // Swap content
        bottleImg.src = nextItem.img;
        bottleImg.alt = `${nextItem.name} — ${nextItem.sub}`;

        if (badgeTag) badgeTag.textContent = nextItem.tag;
        if (badgeName) badgeName.textContent = nextItem.name;
        if (badgeSub) badgeSub.textContent = nextItem.sub;

        if (badgeAddBtn) {
          badgeAddBtn.onclick = () => diplon.addToCart(nextItem.id);
          badgeAddBtn.title = `Add ${nextItem.name} to Cart`;
        }
        if (heroWrap) {
          heroWrap.setAttribute('data-product-id', nextItem.id);
        }

        // Fade in new bottle and info
        bottleImg.classList.remove('bottle-switch');
        if (badgeMeta) badgeMeta.classList.remove('badge-switch');
      }, 300);
    }, 2000);
  }

  // ==========================================================================
  // Application Bootstrap
  // ==========================================================================
  async function initApp() {
    checkAgeGate();
    loadCartFromStorage();
    updateCartBadge();
    bindEvents();
    initHeroSlider();
    initBeerFizzCanvas();
    initBottleParallax();
    initHeroBottleRotator();

    try {
      // Load real catalog
      let response = await fetch('assets/data/products.json').catch(() => null);
      if (!response || !response.ok) {
        response = await fetch('assets/data/products.sample.json');
      }
      if (!response.ok) throw new Error(`HTTP ${response.status} loading catalog`);

      const data = await response.json();
      state.products = data;
      state.filteredProducts = [...data];

      if (gridEl) {
        renderSidebarCategories();
        renderGrid();
        updateResultsInfo();
        handleRoute();
      }
      renderDrawerMenu();

      console.log(`[Diplon] Initialized with ${data.length} products.`);
    } catch (err) {
      console.error('[Diplon] Failed to load catalog:', err);
      if (gridEl) {
        const errorEl = document.createElement('p');
        errorEl.style.color = 'var(--danger)';
        errorEl.textContent = 'Unable to load products. Please check connection.';
        gridEl.appendChild(errorEl);
      }
    }
  }

  // Global interface
  window.diplon = {
    state,
    addToCart,
    openCartDrawer,
    closeCartDrawer,
    openCheckoutModal,
    closeCheckoutModal,
    openProductModal,
    closeProductModal,
    applyFilters,
    loadMore,
    formatPrice,
    showToast,
    handleNewsletterSubmit
  };

  document.addEventListener('DOMContentLoaded', initApp);
})();
