/**
 * DIPLON — Luxury Spirits & Drinks Storefront
 * Complete Core State, Filtering, Search, Pagination, Routing, Detail View,
 * Persistent Cart & Legal Age Gate (US-005 - US-011)
 */

(() => {
  'use strict';

  // --- Storage Keys ---
  const CART_STORAGE_KEY = 'diplon_cart_v1';
  const AGE_GATE_STORAGE_KEY = 'diplon_age_verified_18';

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
  const cartDrawerEl = document.getElementById('cart-drawer');
  const checkoutModalEl = document.getElementById('checkout-modal');
  const ageGateModalEl = document.getElementById('age-gate-modal');
  const toastContainerEl = document.getElementById('toast-container');
  const cartBadgeEl = document.getElementById('cart-count');
  const cartToggleBtn = document.getElementById('cart-toggle-btn');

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

  // ==========================================================================
  // US-014: Accessibility, Focus Trapping & Restoration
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
  // US-011: Legal 18+ Age Verification Gate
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
      console.warn('[Diplon] Error checking age gate in localStorage:', err);
    }

    renderAgeGate();
    ageGateModalEl.classList.add('open');
    ageGateModalEl.setAttribute('aria-hidden', 'false');
    trapFocusInModal(ageGateModalEl);
  }

  function renderAgeGate() {
    if (!ageGateModalEl) return;
    ageGateModalEl.innerHTML = '';

    const box = document.createElement('div');
    box.className = 'age-gate-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'age-gate-title');

    const crest = document.createElement('div');
    crest.className = 'age-gate-crest';
    crest.textContent = 'D';

    const title = document.createElement('h2');
    title.id = 'age-gate-title';
    title.className = 'age-gate-title';
    title.textContent = 'Age Verification Required';

    const notice = document.createElement('p');
    notice.className = 'age-gate-notice';
    notice.innerHTML = 'You must be of legal drinking age (<strong>18 years or older</strong>) in Nepal to enter Diplon and browse fine spirits.';

    const actions = document.createElement('div');
    actions.className = 'age-gate-actions';

    const confirmBtn = document.createElement('button');
    confirmBtn.className = 'age-gate-confirm-btn';
    confirmBtn.type = 'button';
    confirmBtn.textContent = 'I am 18 or Older — Enter Store';
    confirmBtn.addEventListener('click', () => {
      try {
        localStorage.setItem(AGE_GATE_STORAGE_KEY, 'true');
      } catch (err) {
        console.warn('[Diplon] Failed saving age verification:', err);
      }
      ageGateModalEl.classList.remove('open');
      ageGateModalEl.setAttribute('aria-hidden', 'true');
      releaseFocusFromModal();
      showToast('Welcome to Diplon Fine Spirits & Drinks.');
    });

    const denyBtn = document.createElement('button');
    denyBtn.className = 'age-gate-deny-btn';
    denyBtn.type = 'button';
    denyBtn.textContent = 'I am Under 18 — Exit';
    denyBtn.addEventListener('click', () => {
      box.innerHTML = '';
      const deniedCrest = document.createElement('div');
      deniedCrest.className = 'age-gate-crest';
      deniedCrest.style.borderColor = 'var(--danger)';
      deniedCrest.style.color = 'var(--danger)';
      deniedCrest.textContent = '✕';

      const deniedTitle = document.createElement('h2');
      deniedTitle.className = 'age-gate-title';
      deniedTitle.style.color = 'var(--danger)';
      deniedTitle.textContent = 'Access Denied';

      const deniedMsg = document.createElement('p');
      deniedMsg.className = 'age-gate-notice';
      deniedMsg.textContent = 'We are sorry, but individuals under 18 years of age are legally prohibited from browsing or purchasing alcohol in Nepal.';

      box.appendChild(deniedCrest);
      box.appendChild(deniedTitle);
      box.appendChild(deniedMsg);
    });

    actions.appendChild(confirmBtn);
    actions.appendChild(denyBtn);

    box.appendChild(crest);
    box.appendChild(title);
    box.appendChild(notice);
    box.appendChild(actions);

    ageGateModalEl.appendChild(box);
  }

  // ==========================================================================
  // US-010: Cart Persistence & Drawer Logic
  // ==========================================================================
  function loadCartFromStorage() {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          state.cart = parsed;
        }
      }
    } catch (err) {
      console.warn('[Diplon] Failed reading cart from localStorage:', err);
      state.cart = [];
    }
  }

  function saveCartToStorage() {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state.cart));
    } catch (err) {
      console.warn('[Diplon] Failed saving cart to localStorage:', err);
    }
  }

  function updateCartBadge() {
    if (!cartBadgeEl) return;
    const count = state.cart.reduce((sum, item) => sum + item.quantity, 0);
    cartBadgeEl.textContent = String(count);
  }

  function openCartDrawer() {
    if (!cartDrawerEl) return;
    renderCartDrawer();
    cartDrawerEl.classList.add('open');
    cartDrawerEl.setAttribute('aria-hidden', 'false');
    if (cartToggleBtn) cartToggleBtn.setAttribute('aria-expanded', 'true');
    trapFocusInModal(cartDrawerEl);
  }

  function closeCartDrawer() {
    if (!cartDrawerEl) return;
    cartDrawerEl.classList.remove('open');
    cartDrawerEl.setAttribute('aria-hidden', 'true');
    if (cartToggleBtn) cartToggleBtn.setAttribute('aria-expanded', 'false');
    releaseFocusFromModal();
  }

  function updateCartItemQuantity(productId, delta) {
    const item = state.cart.find(i => i.id === productId);
    if (!item) return;

    item.quantity += delta;
    if (item.quantity <= 0) {
      state.cart = state.cart.filter(i => i.id !== productId);
    }

    saveCartToStorage();
    updateCartBadge();
    renderCartDrawer();
  }

  function removeCartItem(productId) {
    state.cart = state.cart.filter(i => i.id !== productId);
    saveCartToStorage();
    updateCartBadge();
    renderCartDrawer();
    showToast('Item removed from cart.');
  }

  function renderCartDrawer() {
    if (!cartDrawerEl) return;
    cartDrawerEl.innerHTML = '';

    // Header
    const header = document.createElement('div');
    header.className = 'cart-drawer-header';

    const title = document.createElement('h2');
    title.className = 'cart-drawer-title';
    title.innerHTML = '<span>🍷</span><span>Your Reserve Cart</span>';

    const closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close-btn';
    closeBtn.style.position = 'static';
    closeBtn.setAttribute('aria-label', 'Close cart');
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', closeCartDrawer);

    header.appendChild(title);
    header.appendChild(closeBtn);

    // Body
    const body = document.createElement('div');
    body.className = 'cart-drawer-body';

    if (state.cart.length === 0) {
      const emptyState = document.createElement('div');
      emptyState.className = 'cart-empty-state';
      emptyState.innerHTML = '<p style="font-size: 2.5rem; margin-bottom: 1rem;">🛒</p><p>Your cart is empty.</p><p style="font-size: 0.85rem; margin-top: 0.5rem;">Explore our cellar to add exceptional drinks.</p>';
      body.appendChild(emptyState);
    } else {
      for (const item of state.cart) {
        const itemEl = document.createElement('div');
        itemEl.className = 'cart-item';

        const img = document.createElement('img');
        img.className = 'cart-item-img';
        img.src = item.image_url || 'assets/images/placeholder.svg';
        img.onerror = () => { img.src = 'assets/images/placeholder.svg'; };
        img.alt = item.title;

        const details = document.createElement('div');
        details.className = 'cart-item-details';

        const itemTitle = document.createElement('h3');
        itemTitle.className = 'cart-item-title';
        itemTitle.textContent = item.title;

        const itemPrice = document.createElement('div');
        itemPrice.className = 'cart-item-price';
        itemPrice.textContent = `${formatPrice(item.price_npr)} × ${item.quantity}`;

        const actions = document.createElement('div');
        actions.className = 'cart-item-actions';

        const qtyControl = document.createElement('div');
        qtyControl.className = 'qty-control';

        const decBtn = document.createElement('button');
        decBtn.className = 'qty-btn';
        decBtn.type = 'button';
        decBtn.textContent = '−';
        decBtn.setAttribute('aria-label', 'Decrease quantity');
        decBtn.addEventListener('click', () => updateCartItemQuantity(item.id, -1));

        const qtyDisplay = document.createElement('span');
        qtyDisplay.style.padding = '0 0.6rem';
        qtyDisplay.style.fontWeight = '600';
        qtyDisplay.textContent = String(item.quantity);

        const incBtn = document.createElement('button');
        incBtn.className = 'qty-btn';
        incBtn.type = 'button';
        incBtn.textContent = '+';
        incBtn.setAttribute('aria-label', 'Increase quantity');
        incBtn.addEventListener('click', () => updateCartItemQuantity(item.id, 1));

        qtyControl.appendChild(decBtn);
        qtyControl.appendChild(qtyDisplay);
        qtyControl.appendChild(incBtn);

        const removeBtn = document.createElement('button');
        removeBtn.className = 'cart-remove-btn';
        removeBtn.type = 'button';
        removeBtn.textContent = 'Remove';
        removeBtn.setAttribute('aria-label', `Remove ${item.title} from cart`);
        removeBtn.addEventListener('click', () => removeCartItem(item.id));

        actions.appendChild(qtyControl);
        actions.appendChild(removeBtn);

        details.appendChild(itemTitle);
        details.appendChild(itemPrice);
        details.appendChild(actions);

        itemEl.appendChild(img);
        itemEl.appendChild(details);
        body.appendChild(itemEl);
      }
    }

    // Calculations
    const subtotal = state.cart.reduce((sum, item) => sum + (item.price_npr * item.quantity), 0);
    const deliveryFee = subtotal === 0 || subtotal >= 5000 ? 0 : 250;
    const total = subtotal + deliveryFee;

    // Footer
    const footer = document.createElement('div');
    footer.className = 'cart-drawer-footer';

    const subtotalLine = document.createElement('div');
    subtotalLine.className = 'cart-summary-line';
    subtotalLine.innerHTML = `<span>Subtotal</span><span>${formatPrice(subtotal)}</span>`;

    const deliveryLine = document.createElement('div');
    deliveryLine.className = 'cart-summary-line';
    deliveryLine.innerHTML = `<span>Delivery Estimate</span><span>${deliveryFee === 0 ? 'FREE' : formatPrice(deliveryFee)}</span>`;

    const totalLine = document.createElement('div');
    totalLine.className = 'cart-total-line';
    totalLine.innerHTML = `<span>Total Order</span><span class="cart-total-price">${formatPrice(total)}</span>`;

    const checkoutBtn = document.createElement('button');
    checkoutBtn.className = 'checkout-btn';
    checkoutBtn.type = 'button';
    checkoutBtn.textContent = 'Proceed to Checkout';
    checkoutBtn.disabled = state.cart.length === 0;
    checkoutBtn.addEventListener('click', () => {
      closeCartDrawer();
      if (window.diplon.openCheckoutModal) {
        window.diplon.openCheckoutModal();
      } else {
        showToast('Checkout ready.');
      }
    });

    footer.appendChild(subtotalLine);
    footer.appendChild(deliveryLine);
    footer.appendChild(totalLine);
    footer.appendChild(checkoutBtn);

    cartDrawerEl.appendChild(header);
    cartDrawerEl.appendChild(body);
    cartDrawerEl.appendChild(footer);
  }

  // ==========================================================================
  // US-012 & US-013: Cash on Delivery Checkout & Digital Placeholders
  // ==========================================================================
  function verifyCartStock() {
    for (const item of state.cart) {
      const product = state.products.find(p => p.id === item.id);
      if (!product) {
        return { valid: false, message: `Spirit "${item.title}" is no longer available in our collection.` };
      }
      if (product.stock_status !== 'In Stock' || product.in_stock === false) {
        return { valid: false, message: `"${product.title}" is currently out of stock. Please update your cart to proceed.` };
      }
      if (typeof product.stock === 'number' && product.stock < item.quantity) {
        return { valid: false, message: `Only ${product.stock} bottle(s) of "${product.title}" available (you requested ${item.quantity}).` };
      }
    }
    return { valid: true };
  }

  function openCheckoutModal() {
    if (!checkoutModalEl) return;
    if (state.cart.length === 0) {
      showToast('Your reserve cart is empty. Add spirits before checkout.');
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

    const subtotal = state.cart.reduce((sum, item) => sum + (item.price_npr * item.quantity), 0);
    const deliveryFee = subtotal === 0 || subtotal >= 5000 ? 0 : 250;
    const total = subtotal + deliveryFee;

    const box = document.createElement('div');
    box.className = 'checkout-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'checkout-title');

    // Header
    const header = document.createElement('div');
    header.className = 'checkout-header';

    const title = document.createElement('h2');
    title.id = 'checkout-title';
    title.className = 'checkout-title';
    title.textContent = 'Luxury Delivery Checkout';

    const closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close-btn';
    closeBtn.setAttribute('aria-label', 'Close checkout');
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', closeCheckoutModal);

    header.appendChild(title);
    header.appendChild(closeBtn);

    // Content container
    const content = document.createElement('div');
    content.className = 'checkout-content';

    // Alert container for validation and stock checks
    const alertBox = document.createElement('div');
    alertBox.className = 'checkout-alert';
    alertBox.style.display = 'none';
    content.appendChild(alertBox);

    // Two-column layout
    const grid = document.createElement('div');
    grid.className = 'checkout-grid';

    // Column 1: Customer details and Payment Method
    const formSection = document.createElement('div');
    formSection.className = 'checkout-form-section';

    const detailsTitle = document.createElement('h3');
    detailsTitle.className = 'checkout-section-title';
    detailsTitle.textContent = 'Delivery Address in Kathmandu Valley';
    formSection.appendChild(detailsTitle);

    // Full Name
    const nameField = document.createElement('div');
    nameField.className = 'checkout-field';
    const nameLabel = document.createElement('label');
    nameLabel.htmlFor = 'checkout-name';
    nameLabel.textContent = 'Full Name *';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.id = 'checkout-name';
    nameInput.placeholder = 'e.g. Aayush Shrestha';
    nameInput.required = true;
    nameField.appendChild(nameLabel);
    nameField.appendChild(nameInput);
    formSection.appendChild(nameField);

    // Phone Number
    const phoneField = document.createElement('div');
    phoneField.className = 'checkout-field';
    const phoneLabel = document.createElement('label');
    phoneLabel.htmlFor = 'checkout-phone';
    phoneLabel.textContent = 'Mobile Contact Number (Nepal) *';
    const phoneInput = document.createElement('input');
    phoneInput.type = 'tel';
    phoneInput.id = 'checkout-phone';
    phoneInput.placeholder = 'e.g. 9841XXXXXX';
    phoneInput.required = true;
    phoneField.appendChild(phoneLabel);
    phoneField.appendChild(phoneInput);
    formSection.appendChild(phoneField);

    // City / Area Dropdown
    const cityField = document.createElement('div');
    cityField.className = 'checkout-field';
    const cityLabel = document.createElement('label');
    cityLabel.htmlFor = 'checkout-city';
    cityLabel.textContent = 'Valley District / City *';
    const citySelect = document.createElement('select');
    citySelect.id = 'checkout-city';
    const cities = ['Kathmandu', 'Lalitpur', 'Bhaktapur'];
    cities.forEach(city => {
      const opt = document.createElement('option');
      opt.value = city;
      opt.textContent = city;
      citySelect.appendChild(opt);
    });
    cityField.appendChild(cityLabel);
    cityField.appendChild(citySelect);
    formSection.appendChild(cityField);

    // Street Address / Landmark
    const addressField = document.createElement('div');
    addressField.className = 'checkout-field';
    const addressLabel = document.createElement('label');
    addressLabel.htmlFor = 'checkout-address';
    addressLabel.textContent = 'Specific Address & Landmark *';
    const addressInput = document.createElement('input');
    addressInput.type = 'text';
    addressInput.id = 'checkout-address';
    addressInput.placeholder = 'e.g. Ward 3, Jhamsikhel, near British School';
    addressInput.required = true;
    addressField.appendChild(addressLabel);
    addressField.appendChild(addressInput);
    formSection.appendChild(addressField);

    // Special Instructions / Notes
    const notesField = document.createElement('div');
    notesField.className = 'checkout-field';
    const notesLabel = document.createElement('label');
    notesLabel.htmlFor = 'checkout-notes';
    notesLabel.textContent = 'Delivery Notes (Optional)';
    const notesInput = document.createElement('textarea');
    notesInput.id = 'checkout-notes';
    notesInput.rows = 2;
    notesInput.placeholder = 'e.g. Discreet gift wrapping / call before arrival';
    notesField.appendChild(notesLabel);
    notesField.appendChild(notesInput);
    formSection.appendChild(notesField);

    // Payment Section
    const paymentTitle = document.createElement('h3');
    paymentTitle.className = 'checkout-section-title';
    paymentTitle.style.marginTop = '0.75rem';
    paymentTitle.textContent = 'Payment Method';
    formSection.appendChild(paymentTitle);

    const paymentGroup = document.createElement('div');
    paymentGroup.className = 'payment-options-group';

    // Option 1: Cash on Delivery (COD) - Active & Default
    const codCard = document.createElement('div');
    codCard.className = 'payment-method-card active';
    codCard.innerHTML = `
      <div class="payment-method-header">
        <label class="payment-method-label" for="pay-cod">
          <input type="radio" id="pay-cod" name="payment_method" value="COD" checked>
          <span>💵 Cash on Delivery (COD)</span>
        </label>
        <span class="receipt-status-badge">Available</span>
      </div>
      <p class="payment-method-desc">Pay cash or scan courier's Fonepay QR upon receipt at your doorstep.</p>
    `;
    paymentGroup.appendChild(codCard);

    // Option 2: eSewa (Placeholder - Coming soon)
    const esewaCard = document.createElement('div');
    esewaCard.className = 'payment-method-card disabled';
    esewaCard.innerHTML = `
      <div class="payment-method-header">
        <label class="payment-method-label">
          <input type="radio" name="payment_method" value="esewa" disabled>
          <span>📱 eSewa Mobile Wallet</span>
        </label>
        <span class="coming-soon-badge">Coming soon</span>
      </div>
      <p class="payment-method-desc">Direct digital wallet payment is currently undergoing integration.</p>
    `;
    esewaCard.addEventListener('click', (e) => {
      e.preventDefault();
      showToast('ℹ️ eSewa integration is coming soon. Please use Cash on Delivery (COD).');
    });
    paymentGroup.appendChild(esewaCard);

    // Option 3: Khalti (Placeholder - Coming soon)
    const khaltiCard = document.createElement('div');
    khaltiCard.className = 'payment-method-card disabled';
    khaltiCard.innerHTML = `
      <div class="payment-method-header">
        <label class="payment-method-label">
          <input type="radio" name="payment_method" value="khalti" disabled>
          <span>🟣 Khalti Digital Wallet</span>
        </label>
        <span class="coming-soon-badge">Coming soon</span>
      </div>
      <p class="payment-method-desc">Direct Khalti SDK checkout will be available shortly.</p>
    `;
    khaltiCard.addEventListener('click', (e) => {
      e.preventDefault();
      showToast('ℹ️ Khalti integration is coming soon. Please use Cash on Delivery (COD).');
    });
    paymentGroup.appendChild(khaltiCard);

    // Option 4: Card (Placeholder - Coming soon)
    const cardOption = document.createElement('div');
    cardOption.className = 'payment-method-card disabled';
    cardOption.innerHTML = `
      <div class="payment-method-header">
        <label class="payment-method-label">
          <input type="radio" name="payment_method" value="card" disabled>
          <span>💳 Credit / Debit Card</span>
        </label>
        <span class="coming-soon-badge">Coming soon</span>
      </div>
      <p class="payment-method-desc">Visa/Mastercard gateway integration in progress.</p>
    `;
    cardOption.addEventListener('click', (e) => {
      e.preventDefault();
      showToast('ℹ️ Card payment gateway is coming soon. Please use Cash on Delivery (COD).');
    });
    paymentGroup.appendChild(cardOption);

    formSection.appendChild(paymentGroup);
    grid.appendChild(formSection);

    // Column 2: Order Summary Card
    const summaryCol = document.createElement('div');
    summaryCol.className = 'checkout-summary-section';

    const summaryCard = document.createElement('div');
    summaryCard.className = 'checkout-summary-card';

    const summaryHeading = document.createElement('h3');
    summaryHeading.className = 'checkout-section-title';
    summaryHeading.textContent = 'Order Breakdown';
    summaryCard.appendChild(summaryHeading);

    const itemsList = document.createElement('div');
    itemsList.className = 'checkout-items-list';

    for (const item of state.cart) {
      const row = document.createElement('div');
      row.className = 'checkout-item-row';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'checkout-item-name';
      nameSpan.textContent = `${item.title} (${item.quantity}x)`;

      const calcSpan = document.createElement('span');
      calcSpan.className = 'checkout-item-calc';
      calcSpan.textContent = formatPrice(item.price_npr * item.quantity);

      row.appendChild(nameSpan);
      row.appendChild(calcSpan);
      itemsList.appendChild(row);
    }
    summaryCard.appendChild(itemsList);

    const subtotalRow = document.createElement('div');
    subtotalRow.className = 'checkout-summary-line';
    subtotalRow.innerHTML = `<span>Subtotal</span><span>${formatPrice(subtotal)}</span>`;
    summaryCard.appendChild(subtotalRow);

    const deliveryRow = document.createElement('div');
    deliveryRow.className = 'checkout-summary-line';
    deliveryRow.innerHTML = `<span>Valley Courier</span><span>${deliveryFee === 0 ? 'FREE' : formatPrice(deliveryFee)}</span>`;
    summaryCard.appendChild(deliveryRow);

    const totalRow = document.createElement('div');
    totalRow.className = 'checkout-summary-total';
    totalRow.innerHTML = `<span>Grand Total</span><span>${formatPrice(total)}</span>`;
    summaryCard.appendChild(totalRow);

    const confirmBtn = document.createElement('button');
    confirmBtn.className = 'confirm-order-btn';
    confirmBtn.type = 'button';
    confirmBtn.textContent = 'Confirm Order (Cash on Delivery)';
    confirmBtn.addEventListener('click', () => {
      // Validation
      alertBox.style.display = 'none';
      alertBox.textContent = '';

      const nameVal = nameInput.value.trim();
      const phoneVal = phoneInput.value.trim();
      const addressVal = addressInput.value.trim();

      if (!nameVal || !phoneVal || !addressVal) {
        alertBox.textContent = '⚠️ Please fill in all required fields (Name, Mobile Phone, and Specific Address).';
        alertBox.style.display = 'block';
        alertBox.scrollIntoView({ behavior: 'smooth' });
        return;
      }

      // Stock re-verification for every cart line before confirming
      const stockCheck = verifyCartStock();
      if (!stockCheck.valid) {
        alertBox.textContent = '⚠️ ' + stockCheck.message;
        alertBox.style.display = 'block';
        alertBox.scrollIntoView({ behavior: 'smooth' });
        return;
      }

      // Generate Order Receipt
      const orderId = 'DIP-' + Math.random().toString(36).substring(2, 6).toUpperCase() + '-' + Math.floor(1000 + Math.random() * 9000);
      const orderData = {
        orderId,
        date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
        customer: {
          name: nameVal,
          phone: phoneVal,
          city: citySelect.value,
          address: addressVal,
          notes: notesInput.value.trim()
        },
        items: [...state.cart],
        subtotal,
        deliveryFee,
        total,
        paymentMethod: 'Cash on Delivery (COD)'
      };

      // Empty cart and persist
      state.cart = [];
      saveCartToStorage();
      updateCartBadge();

      // Show confirmation screen
      renderOrderConfirmation(orderData);
      showToast('✓ Order placed successfully via Cash on Delivery!');
    });

    summaryCard.appendChild(confirmBtn);
    summaryCol.appendChild(summaryCard);
    grid.appendChild(summaryCol);

    content.appendChild(grid);
    box.appendChild(header);
    box.appendChild(content);

    checkoutModalEl.appendChild(box);
  }

  function renderOrderConfirmation(orderData) {
    if (!checkoutModalEl) return;
    checkoutModalEl.innerHTML = '';

    const box = document.createElement('div');
    box.className = 'checkout-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');

    const view = document.createElement('div');
    view.className = 'confirmation-view';

    const crest = document.createElement('div');
    crest.className = 'confirmation-crest';
    crest.textContent = '✓';

    const title = document.createElement('h2');
    title.className = 'confirmation-title';
    title.textContent = 'Order Confirmed & Placed';

    const subtitle = document.createElement('p');
    subtitle.className = 'confirmation-subtitle';
    subtitle.textContent = 'Thank you for choosing Diplon. Your order is being prepared with white-glove care in our cellar.';

    const receipt = document.createElement('div');
    receipt.className = 'confirmation-receipt';

    // Receipt header
    const rHeader = document.createElement('div');
    rHeader.className = 'receipt-header';
    const rId = document.createElement('span');
    rId.className = 'receipt-id';
    rId.textContent = `Order #${orderData.orderId}`;
    const rBadge = document.createElement('span');
    rBadge.className = 'receipt-status-badge';
    rBadge.textContent = 'Payment: Cash on Delivery';
    rHeader.appendChild(rId);
    rHeader.appendChild(rBadge);
    receipt.appendChild(rHeader);

    // Details Grid
    const dGrid = document.createElement('div');
    dGrid.className = 'receipt-details-grid';

    const recipientDiv = document.createElement('div');
    recipientDiv.innerHTML = `<span>Recipient:</span><br><strong>${escapeHtml(orderData.customer.name)}</strong>`;

    const phoneDiv = document.createElement('div');
    phoneDiv.innerHTML = `<span>Contact Phone:</span><br><strong>${escapeHtml(orderData.customer.phone)}</strong>`;

    const addressDiv = document.createElement('div');
    addressDiv.style.gridColumn = '1 / -1';
    addressDiv.innerHTML = `<span>Delivery Location:</span><br><strong>${escapeHtml(orderData.customer.address)}, ${escapeHtml(orderData.customer.city)}</strong>`;

    dGrid.appendChild(recipientDiv);
    dGrid.appendChild(phoneDiv);
    dGrid.appendChild(addressDiv);

    if (orderData.customer.notes) {
      const notesDiv = document.createElement('div');
      notesDiv.style.gridColumn = '1 / -1';
      notesDiv.innerHTML = `<span>Instructions:</span><br><em>${escapeHtml(orderData.customer.notes)}</em>`;
      dGrid.appendChild(notesDiv);
    }
    receipt.appendChild(dGrid);

    // Items table
    const table = document.createElement('div');
    table.className = 'receipt-items-table';
    for (const item of orderData.items) {
      const row = document.createElement('div');
      row.className = 'receipt-item-row';

      const iTitle = document.createElement('span');
      iTitle.textContent = `${item.title} (${item.quantity}x)`;

      const iPrice = document.createElement('span');
      iPrice.textContent = formatPrice(item.price_npr * item.quantity);

      row.appendChild(iTitle);
      row.appendChild(iPrice);
      table.appendChild(row);
    }

    const dFeeRow = document.createElement('div');
    dFeeRow.className = 'receipt-item-row';
    dFeeRow.innerHTML = `<span>Delivery Fee</span><span>${orderData.deliveryFee === 0 ? 'FREE' : formatPrice(orderData.deliveryFee)}</span>`;
    table.appendChild(dFeeRow);

    const totalRow = document.createElement('div');
    totalRow.className = 'receipt-total-row';
    totalRow.innerHTML = `<span>Payable Upon Delivery</span><span>${formatPrice(orderData.total)}</span>`;
    table.appendChild(totalRow);

    receipt.appendChild(table);

    const actions = document.createElement('div');
    actions.className = 'confirmation-actions';

    const continueBtn = document.createElement('button');
    continueBtn.className = 'confirmation-close-btn';
    continueBtn.type = 'button';
    continueBtn.textContent = 'Continue Exploring Spirits';
    continueBtn.addEventListener('click', () => {
      closeCheckoutModal();
      window.location.hash = '';
    });
    actions.appendChild(continueBtn);

    view.appendChild(crest);
    view.appendChild(title);
    view.appendChild(subtitle);
    view.appendChild(receipt);
    view.appendChild(actions);

    box.appendChild(view);
    checkoutModalEl.appendChild(box);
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

    saveCartToStorage();
    updateCartBadge();
    showToast(`✓ Added ${quantity}x ${product.title} to cart`);
    return true;
  }

  // ==========================================================================
  // US-008 & US-009: Routing & Product Detail Modal
  // ==========================================================================
  function navigateToProduct(id) {
    window.location.hash = `#product/${encodeURIComponent(id)}`;
  }

  function closeProductModal(clearHash = true) {
    if (!productModalEl) return;
    productModalEl.classList.remove('open');
    productModalEl.setAttribute('aria-hidden', 'true');
    state.activeProductId = null;
    releaseFocusFromModal();

    if (clearHash && window.location.hash.startsWith('#product/')) {
      if (window.history.pushState) {
        window.history.pushState(null, '', window.location.pathname + window.location.search);
      } else {
        window.location.hash = '';
      }
    }
  }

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
    img.onerror = () => { img.src = 'assets/images/placeholder.svg'; };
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
    trapFocusInModal(productModalEl);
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
    card.setAttribute('tabindex', '0');
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `View details for ${product.title}, ${formatPrice(product.price_npr)}`);

    // Clicking or keyboard-activating card routes to stable product URL
    card.style.cursor = 'pointer';
    card.addEventListener('click', () => {
      navigateToProduct(product.id);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        navigateToProduct(product.id);
      }
    });

    // Image container
    const imgContainer = document.createElement('div');
    imgContainer.className = 'product-image-container';

    const img = document.createElement('img');
    img.className = 'product-image';
    img.src = product.image_url || 'assets/images/placeholder.svg';
    img.onerror = () => { img.src = 'assets/images/placeholder.svg'; };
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
        break;
    }

    state.filteredProducts = result;
    renderGrid();
  }

  // --- Bind Filter, Cart & Modal Events ---
  function bindEvents() {
    // Real-time Search input
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.filters.search = e.target.value;
        applyFilters();
      });
    }

    // Category pills (WAI-ARIA Tablist pattern)
    if (categoryBar) {
      categoryBar.addEventListener('click', (e) => {
        const pill = e.target.closest('.cat-pill');
        if (!pill) return;

        const category = pill.getAttribute('data-category');
        if (!category) return;

        categoryBar.querySelectorAll('.cat-pill').forEach(btn => {
          btn.classList.remove('active');
          btn.setAttribute('aria-selected', 'false');
        });
        pill.classList.add('active');
        pill.setAttribute('aria-selected', 'true');

        state.filters.category = category;
        applyFilters();
      });

      categoryBar.addEventListener('keydown', (e) => {
        const pills = Array.from(categoryBar.querySelectorAll('.cat-pill'));
        const index = pills.indexOf(document.activeElement);
        if (index === -1) return;

        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          const next = pills[(index + 1) % pills.length];
          next.focus();
          next.click();
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          const prev = pills[(index - 1 + pills.length) % pills.length];
          prev.focus();
          prev.click();
        }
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

    // Cart toggle button in header
    if (cartToggleBtn) {
      cartToggleBtn.addEventListener('click', () => {
        openCartDrawer();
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

    if (checkoutModalEl) {
      checkoutModalEl.addEventListener('click', (e) => {
        if (e.target === checkoutModalEl) {
          closeCheckoutModal();
        }
      });
    }

    // Cart drawer click outside
    document.addEventListener('click', (e) => {
      if (cartDrawerEl && cartDrawerEl.classList.contains('open')) {
        if (!cartDrawerEl.contains(e.target) && !cartToggleBtn.contains(e.target) && !e.target.closest('.add-cart-btn') && !e.target.closest('.product-detail-add-btn')) {
          closeCartDrawer();
        }
      }
    });

    document.addEventListener('keydown', (e) => {
      // Tab Focus Trapping within active open modal (US-014)
      if (e.key === 'Tab' && activeTrapModal && activeTrapModal.classList.contains('open')) {
        const focusables = Array.from(activeTrapModal.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )).filter(el => el.offsetParent !== null && !el.disabled);

        if (focusables.length > 0) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];

          if (e.shiftKey) {
            if (document.activeElement === first || !activeTrapModal.contains(document.activeElement)) {
              e.preventDefault();
              last.focus();
            }
          } else {
            if (document.activeElement === last || !activeTrapModal.contains(document.activeElement)) {
              e.preventDefault();
              first.focus();
            }
          }
        }
      }

      if (e.key === 'Escape') {
        if (productModalEl && productModalEl.classList.contains('open')) {
          closeProductModal(true);
        }
        if (checkoutModalEl && checkoutModalEl.classList.contains('open')) {
          closeCheckoutModal();
        }
        if (cartDrawerEl && cartDrawerEl.classList.contains('open')) {
          closeCartDrawer();
        }
      }
    });
  }

  // --- Init Application ---
  async function initApp() {
    checkAgeGate();
    loadCartFromStorage();
    updateCartBadge();
    bindEvents();

    try {
      // Real catalog when available (US-002), with sample fallback
      let response = await fetch('assets/data/products.json').catch(() => null);
      if (!response || !response.ok) {
        response = await fetch('assets/data/products.sample.json');
      }
      if (!response.ok) throw new Error(`HTTP ${response.status} loading catalog`);
      const data = await response.json();
      state.products = data;
      state.filteredProducts = [...data];
      renderGrid();

      // Check initial URL hash for direct product link (US-008)
      handleRoute();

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

  // Expose state and methods
  window.diplon = {
    state,
    addToCart,
    openCartDrawer,
    closeCartDrawer,
    renderCartDrawer,
    openCheckoutModal,
    closeCheckoutModal,
    verifyCartStock,
    updateCartBadge,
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
