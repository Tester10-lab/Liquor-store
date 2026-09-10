/**
 * DIPLON — Luxury Spirits & Drinks Storefront
 * Core Application State, Filtering, Search & Paginated/Virtualized Grid (US-005, US-006, US-007)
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
    }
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

  // --- Render Product Card ---
  function createProductCard(product) {
    const card = document.createElement('article');
    card.className = 'product-card';
    card.setAttribute('data-id', product.id);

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
      console.log('Cart add queued for:', product.id);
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

  // --- Bind Filter & Pagination Event Listeners ---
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
    applyFilters,
    loadMore,
    renderGrid,
    formatPrice,
    escapeHtml
  };

  document.addEventListener('DOMContentLoaded', initApp);
})();
