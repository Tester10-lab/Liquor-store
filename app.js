/**
 * DIPLON — Luxury Spirits & Drinks Storefront
 * Core Application State & Grid Rendering (US-005)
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
      inStockOnly: false
    },
    cart: [],
    pagination: {
      page: 1,
      pageSize: 24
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

  // --- Render Grid ---
  function renderGrid() {
    if (!gridEl) return;
    gridEl.innerHTML = '';

    const itemsToRender = state.filteredProducts;

    if (itemsToRender.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'empty-grid-msg';
      emptyMsg.style.gridColumn = '1 / -1';
      emptyMsg.style.textAlign = 'center';
      emptyMsg.style.padding = '4rem 1rem';
      emptyMsg.style.color = 'var(--text-muted)';
      emptyMsg.textContent = 'No matching spirits or drinks found in catalog.';
      gridEl.appendChild(emptyMsg);
    } else {
      const fragment = document.createDocumentFragment();
      for (const product of itemsToRender) {
        fragment.appendChild(createProductCard(product));
      }
      gridEl.appendChild(fragment);
    }

    if (resultsCountEl) {
      resultsCountEl.textContent = `Showing ${itemsToRender.length} drinks`;
    }
  }

  // --- Init Application ---
  async function initApp() {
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

  // Expose state for subsequent story modules
  window.diplon = {
    state,
    renderGrid,
    formatPrice,
    escapeHtml
  };

  document.addEventListener('DOMContentLoaded', initApp);
})();
