/**
 * DIPLON — Luxury Spirits & Drinks Storefront
 * Core State, Filtering, Search, Pagination, Per-Product Routing & Product Detail View (US-005 - US-009)
 */

(() => {
  'use strict';

  // --- Core Application State ---
  const state = {
    products: [],
    filteredProducts: [],
    filters: {
      category: 'All',
      search: '',
      sort: 'featured',
      volume: 'all',
      inStockOnly: false
    },
    cart: [],
    pagination: {
      page: 1,
      pageSize: 12
    },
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
    return 'रू ' + Number(npr || 0).toLocaleString('en-IN');
  }

  // --- DOM Elements ---
  const gridEl = document.getElementById('product-grid');
  const resultsCountEl = document.getElementById('results-count');
  const searchInput = document.getElementById('search-input');
  const categoryBar = document.getElementById('category-bar');
  const sortSelect = document.getElementById('sort-select');
  const volumeSelect = document.getElementById('volume-select');
  const inStockCheckbox = document.getElementById('in-stock-only');
  const loadMoreBtn = document.getElementById('load-more-btn');
  const scrollSentinel = document.getElementById('scroll-sentinel');
  const productModalEl = document.getElementById('product-modal');
  const toastContainerEl = document.getElementById('toast-container');
  const cartBadgeEl = document.getElementById('cart-count');

  // --- Toast Notifications ---
  function showToast(message) {
    if (!toastContainerEl) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    toastContainerEl.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3200);
  }

  // --- Cart Badge Update ---
  function updateCartBadge() {
    if (!cartBadgeEl) return;
    const count = state.cart.reduce((sum, item) => sum + item.quantity, 0);
    cartBadgeEl.textContent = String(count);
  }

  // --- Add to Cart with Dynamic Stock Re-check (Rule compliance) ---
  function addToCart(productId, quantity = 1) {
    const product = state.products.find(p => p.id === productId);
    // Stock is re-checked at add-to-cart (not just page load)
    if (!product || product.stock_status !== 'In Stock') {
      showToast('⚠️ Sorry, this spirit is currently out of stock.');
      return false;
    }

    const existing = state.cart.find(item => item.id === productId);
    if (existing) {
      existing.quantity += quantity;
    } else {
      state.cart.push({
        id: product.id,
        title: product.title,
        price_npr: product.price_npr,
        image_url: product.image_url,
        volume_or_size: product.volume_or_size,
        quantity
      });
    }

    updateCartBadge();
    showToast(`✓ Added ${quantity}x ${product.title} to cart`);
    return true;
  }

  // --- Router & URL Navigation (US-008) ---
  function navigateToProduct(id) {
    window.location.hash = `#product/${encodeURIComponent(id)}`;
  }

  function closeProductModal(clearHash = true) {
    if (!productModalEl) return;
    productModalEl.classList.remove('open');
    productModalEl.setAttribute('aria-hidden', 'true');
    state.activeProductId = null;

    if (clearHash && window.location.hash.startsWith('#product/')) {
      if (window.history.pushState) {
        window.history.pushState(null, '', window.location.pathname + window.location.search);
      } else {
        window.location.hash = '';
      }
    }
  }

  // --- Full Product Detail View (US-009) ---
  function openProductModal(id) {
    if (!productModalEl) return;
    const product = state.products.find(p => p.id === id);
    if (!product) {
      console.warn(`[Diplon] Product with ID '${id}' not found.`);
      closeProductModal(true);
      return;
    }

    state.activeProductId = id;
    productModalEl.innerHTML = '';

    const content = document.createElement('div');
    content.className = 'modal-content';

    // Close Button
    const closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close-btn';
    closeBtn.setAttribute('aria-label', 'Close product view');
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', () => closeProductModal(true));

    // Layout
    const layout = document.createElement('div');
    layout.className = 'product-detail-layout';

    // Image box
    const imgBox = document.createElement('div');
    imgBox.className = 'product-detail-img-box';

    const img = document.createElement('img');
    img.className = 'product-detail-img';
    img.src = product.image_url || 'assets/images/placeholder.svg';
    img.alt = product.title;
    imgBox.appendChild(img);

    // Info section (All text uses textContent to prevent XSS)
    const info = document.createElement('div');
    info.className = 'product-detail-info';

    const cat = document.createElement('div');
    cat.className = 'product-detail-cat';
    cat.textContent = `${product.main_category || 'Spirits'} ${product.sub_category ? '• ' + product.sub_category : ''}`;

    const title = document.createElement('h1');
    title.className = 'product-detail-title';
    title.textContent = product.title;

    const meta = document.createElement('div');
    meta.className = 'product-detail-meta';

    const volume = document.createElement('span');
    volume.textContent = product.volume_or_size || 'Standard Bottle';

    const stock = document.createElement('span');
    const inStock = product.stock_status === 'In Stock';
    stock.className = `product-stock ${inStock ? 'stock-in' : 'stock-out'}`;
    stock.textContent = inStock ? 'In Stock' : 'Sold Out';

    meta.appendChild(volume);
    meta.appendChild(stock);

    const price = document.createElement('div');
    price.className = 'product-detail-price';
    price.textContent = formatPrice(product.price_npr);

    const desc = document.createElement('p');
    desc.className = 'product-detail-desc';
    desc.textContent = product.description || 'Rare allocation bottled at origin. Crafted with traditional distillation methods and matured in seasoned casks.';

    // Actions (Qty + Add to cart)
    const actions = document.createElement('div');
    actions.className = 'product-detail-actions';

    const qtyControl = document.createElement('div');
    qtyControl.className = 'qty-control';

    let currentQty = 1;

    const decBtn = document.createElement('button');
    decBtn.className = 'qty-btn';
    decBtn.type = 'button';
    decBtn.textContent = '−';
    decBtn.setAttribute('aria-label', 'Decrease quantity');

    const qtyInput = document.createElement('input');
    qtyInput.className = 'qty-input';
    qtyInput.type = 'text';
    qtyInput.value = '1';
    qtyInput.readOnly = true;
    qtyInput.setAttribute('aria-label', 'Selected quantity');

    const incBtn = document.createElement('button');
    incBtn.className = 'qty-btn';
    incBtn.type = 'button';
    incBtn.textContent = '+';
    incBtn.setAttribute('aria-label', 'Increase quantity');

    decBtn.addEventListener('click', () => {
      if (currentQty > 1) {
        currentQty--;
        qtyInput.value = String(currentQty);
      }
    });

    incBtn.addEventListener('click', () => {
      if (currentQty < 10) {
        currentQty++;
        qtyInput.value = String(currentQty);
      }
    });

    qtyControl.appendChild(decBtn);
    qtyControl.appendChild(qtyInput);
    qtyControl.appendChild(incBtn);

    const addBtn = document.createElement('button');
    addBtn.className = 'product-detail-add-btn';
    addBtn.type = 'button';
    addBtn.textContent = inStock ? 'Add to Cart' : 'Currently Unavailable';
    addBtn.disabled = !inStock;
    addBtn.addEventListener('click', () => {
      addToCart(product.id, currentQty);
    });

    actions.appendChild(qtyControl);
    actions.appendChild(addBtn);

    info.appendChild(cat);
    info.appendChild(title);
    info.appendChild(meta);
    info.appendChild(price);
    info.appendChild(desc);
    info.appendChild(actions);

    layout.appendChild(imgBox);
    layout.appendChild(info);

    content.appendChild(closeBtn);
    content.appendChild(layout);

    productModalEl.appendChild(content);
    productModalEl.classList.add('open');
    productModalEl.setAttribute('aria-hidden', 'false');
  }

  function handleRoute() {
    const hash = window.location.hash;
    if (hash.startsWith('#product/')) {
      const rawId = hash.replace('#product/', '');
      const productId = decodeURIComponent(rawId);
      openProductModal(productId);
    } else {
      closeProductModal(false);
    }
  }

  // --- Render Product Card ---
  function createProductCard(product) {
    const card = document.createElement('article');
    card.className = 'product-card';
    card.setAttribute('data-id', product.id);

    // Clicking card routes to stable product URL
    card.style.cursor = 'pointer';
    card.addEventListener('click', () => {
      navigateToProduct(product.id);
    });

    // Image container
    const imgContainer = document.createElement('div');
    imgContainer.className = 'product-image-container';

    const img = document.createElement('img');
    img.className = 'product-image';
    img.src = product.image_url || 'assets/images/placeholder.svg';
    img.alt = product.title;
    img.loading = 'lazy';
    imgContainer.appendChild(img);

    // Category
    const categoryEl = document.createElement('div');
    categoryEl.className = 'product-category';
    categoryEl.textContent = product.main_category || 'Spirits';

    // Title
    const titleEl = document.createElement('h2');
    titleEl.className = 'product-title';
    titleEl.textContent = product.title;

    // Meta (Volume & Stock)
    const metaEl = document.createElement('div');
    metaEl.className = 'product-meta';

    const volumeEl = document.createElement('span');
    volumeEl.textContent = product.volume_or_size || 'Standard Bottle';

    const stockEl = document.createElement('span');
    const inStock = product.stock_status === 'In Stock';
    stockEl.className = `product-stock ${inStock ? 'stock-in' : 'stock-out'}`;
    stockEl.textContent = inStock ? 'In Stock' : 'Sold Out';

    metaEl.appendChild(volumeEl);
    metaEl.appendChild(stockEl);

    // Price
    const priceEl = document.createElement('div');
    priceEl.className = 'product-price';
    priceEl.textContent = formatPrice(product.price_npr);

    // Add to Cart Button
    const btn = document.createElement('button');
    btn.className = 'add-cart-btn';
    btn.type = 'button';
    btn.textContent = inStock ? 'Add to Cart' : 'Out of Stock';
    btn.disabled = !inStock;
    btn.setAttribute('aria-label', `Add ${product.title} to cart`);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      addToCart(product.id, 1);
    });

    // Assemble card
    card.appendChild(imgContainer);
    card.appendChild(categoryEl);
    card.appendChild(titleEl);
    card.appendChild(metaEl);
    card.appendChild(priceEl);
    card.appendChild(btn);

    return card;
  }

  // --- Paginated Chunk Renderer (US-007) ---
  function updatePaginationControls(total, currentlyShown) {
    if (resultsCountEl) {
      resultsCountEl.textContent = `Showing ${currentlyShown} of ${total} drinks`;
    }

    if (loadMoreBtn) {
      if (currentlyShown < total) {
        loadMoreBtn.style.display = 'inline-block';
        loadMoreBtn.textContent = `Discover More Spirits (${total - currentlyShown} remaining)`;
      } else {
        loadMoreBtn.style.display = 'none';
      }
    }
  }

  function loadMore() {
    const total = state.filteredProducts.length;
    const currentlyShown = state.pagination.page * state.pagination.pageSize;
    if (currentlyShown >= total) return;

    const nextBatch = state.filteredProducts.slice(currentlyShown, currentlyShown + state.pagination.pageSize);
    const fragment = document.createDocumentFragment();
    for (const product of nextBatch) {
      fragment.appendChild(createProductCard(product));
    }
    gridEl.appendChild(fragment);

    state.pagination.page += 1;
    const newShown = Math.min(total, state.pagination.page * state.pagination.pageSize);
    updatePaginationControls(total, newShown);
  }

  // --- Render Grid ---
  function renderGrid() {
    if (!gridEl) return;
    gridEl.innerHTML = '';

    const total = state.filteredProducts.length;

    if (total === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'empty-grid-msg';
      emptyMsg.style.gridColumn = '1 / -1';
      emptyMsg.style.textAlign = 'center';
      emptyMsg.style.padding = '4rem 1rem';
      emptyMsg.style.color = 'var(--text-muted)';
      emptyMsg.textContent = 'No matching spirits or drinks found in catalog.';
      gridEl.appendChild(emptyMsg);
      updatePaginationControls(0, 0);
      return;
    }

    const itemsToRender = state.filteredProducts.slice(0, state.pagination.page * state.pagination.pageSize);
    const fragment = document.createDocumentFragment();
    for (const product of itemsToRender) {
      fragment.appendChild(createProductCard(product));
    }
    gridEl.appendChild(fragment);

    updatePaginationControls(total, itemsToRender.length);
  }

  // --- Filter & Sort Engine (US-006) ---
  function applyFilters() {
    // Reset pagination to first page when filter changes
    state.pagination.page = 1;

    const { category, search, sort, volume, inStockOnly } = state.filters;
    const query = search.trim().toLowerCase();

    let result = state.products.filter(item => {
      // 1. Category Filter
      if (category !== 'All' && item.main_category !== category) {
        return false;
      }

      // 2. In-Stock Filter
      if (inStockOnly && item.stock_status !== 'In Stock') {
        return false;
      }

      // 3. Volume/Size Filter
      if (volume !== 'all') {
        const itemVol = (item.volume_or_size || '').toLowerCase();
        if (volume === '750ml' && !itemVol.includes('750ml')) return false;
        if (volume === '1000ml' && !itemVol.includes('1000ml') && !itemVol.includes('1l')) return false;
        if (volume === 'beer-cans' && !itemVol.includes('can') && !itemVol.includes('pack') && !itemVol.includes('330ml')) return false;
      }

      // 4. Real-time Search Filter (across title, description, category, sub_category)
      if (query) {
        const titleMatch = (item.title || '').toLowerCase().includes(query);
        const descMatch = (item.description || '').toLowerCase().includes(query);
        const catMatch = (item.main_category || '').toLowerCase().includes(query);
        const subCatMatch = (item.sub_category || '').toLowerCase().includes(query);
        if (!titleMatch && !descMatch && !catMatch && !subCatMatch) {
          return false;
        }
      }

      return true;
    });

    // 5. Sorting
    switch (sort) {
      case 'price-asc':
        result.sort((a, b) => (a.price_npr || 0) - (b.price_npr || 0));
        break;
      case 'price-desc':
        result.sort((a, b) => (b.price_npr || 0) - (a.price_npr || 0));
        break;
      case 'name-asc':
        result.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
        break;
      case 'featured':
      default:
        // Keep natural catalog order
        break;
    }

    state.filteredProducts = result;
    renderGrid();
  }

  // --- Bind Filter & Modal Events ---
  function bindEvents() {
    // Real-time Search input
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.filters.search = e.target.value;
        applyFilters();
      });
    }

    // Category pills
    if (categoryBar) {
      categoryBar.addEventListener('click', (e) => {
        const pill = e.target.closest('.cat-pill');
        if (!pill) return;

        const category = pill.getAttribute('data-category');
        if (!category) return;

        categoryBar.querySelectorAll('.cat-pill').forEach(btn => btn.classList.remove('active'));
        pill.classList.add('active');

        state.filters.category = category;
        applyFilters();
      });
    }

    // Sort selector
    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        state.filters.sort = e.target.value;
        applyFilters();
      });
    }

    // Volume selector
    if (volumeSelect) {
      volumeSelect.addEventListener('change', (e) => {
        state.filters.volume = e.target.value;
        applyFilters();
      });
    }

    // In-Stock toggle
    if (inStockCheckbox) {
      inStockCheckbox.addEventListener('change', (e) => {
        state.filters.inStockOnly = e.target.checked;
        applyFilters();
      });
    }

    // Load More Button
    if (loadMoreBtn) {
      loadMoreBtn.addEventListener('click', () => {
        loadMore();
      });
    }

    // IntersectionObserver for native infinite scroll
    if (scrollSentinel && 'IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) {
          const total = state.filteredProducts.length;
          const currentlyShown = state.pagination.page * state.pagination.pageSize;
          if (currentlyShown < total) {
            loadMore();
          }
        }
      }, { rootMargin: '200px' });
      observer.observe(scrollSentinel);
    }

    // Hash change & popstate router (US-008)
    window.addEventListener('hashchange', handleRoute);
    window.addEventListener('popstate', handleRoute);

    // Modal background click or Escape key
    if (productModalEl) {
      productModalEl.addEventListener('click', (e) => {
        if (e.target === productModalEl) {
          closeProductModal(true);
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && productModalEl && productModalEl.classList.contains('open')) {
        closeProductModal(true);
      }
    });
  }

  // --- Init Application ---
  async function initApp() {
    bindEvents();

    try {
      // US-001 placeholder dataset until US-002 unblocks
      const response = await fetch('assets/data/products.sample.json');
      if (!response.ok) throw new Error(`HTTP ${response.status} loading catalog`);
      const data = await response.json();
      state.products = data;
      state.filteredProducts = [...data];
      renderGrid();

      // Check initial URL hash for direct product link (US-008)
      handleRoute();

      console.log(`[Diplon] Initialized with ${data.length} sample products.`);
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

  // Expose state and methods
  window.diplon = {
    state,
    addToCart,
    navigateToProduct,
    openProductModal,
    closeProductModal,
    applyFilters,
    loadMore,
    renderGrid,
    formatPrice,
    escapeHtml
  };

  document.addEventListener('DOMContentLoaded', initApp);
})();
