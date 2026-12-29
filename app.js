/**
 * Diplon storefront.
 * Views are routed on the URL hash: #home, #all, #whisky, #DIP-0603 (a product).
 * Older #product/DIP-0603 links still open. All catalogue text is set with textContent.
 */
(() => {
  'use strict';

  const SHOP = Object.assign(
    { whatsapp: '', phone: '', address: '', licence: '', deliveryFee: 250, freeDeliveryFrom: 5000, maxPerItem: 10 },
    window.SHOP
  );
  const CART_KEY = 'diplon_cart_v1';
  const AGE_KEY = 'diplon_age_verified_18';
  const DETAILS_KEY = 'diplon_delivery_v1';
  const PAGE = 24;
  const STOCK_MAX_AGE = 30000; // re-read the catalogue if our copy is older than this

  // slug, catalogue name, menu label, cut-out photo for the home shelf
  const CATS = [
    ['beer', 'Beer', '', 'DIP-0058'],
    ['whisky', 'Whisky', '', 'DIP-0799'],
    ['wine', 'Wine', '', 'DIP-0976'],
    ['rum', 'Rum', '', 'DIP-0603'],
    ['vodka', 'Vodka', '', 'DIP-0613'],
    ['gin', 'Gin', '', 'DIP-0340'],
    ['brandy', 'Brandy', '', 'DIP-0300'],
    ['liqueurs', 'Liqueurs', '', 'DIP-0401'],
    ['japanese', 'Japanese Liquors', 'Japanese', 'DIP-0348'],
    ['mixers', 'Mixers', '', ''],
    ['beverages', 'Beverages', 'Soft drinks', '']
  ].map(([slug, name, label, cut]) => ({ slug, name, cut, label: label || name }));
  const catByName = Object.fromEntries(CATS.map(c => [c.name, c]));
  const catBySlug = Object.fromEntries(CATS.map(c => [c.slug, c]));

  // Bottles that circle on the home page.
  const LINEUP = ['DIP-0603', 'DIP-0613', 'DIP-0104', 'DIP-1172', 'DIP-0340', 'DIP-0799', 'DIP-1271', 'DIP-0058'];
  const SHELVES = [
    ['Made in Nepal', '', ['DIP-0603', 'DIP-0861', 'DIP-0613', 'DIP-0104', 'DIP-0340', 'DIP-0593', 'DIP-0759', 'DIP-0045']],
    ['Wine under Rs. 2,500', 'wine', ['DIP-1172', 'DIP-0976', 'DIP-1170', 'DIP-1076']],
    ['Whisky worth gifting', 'whisky', ['DIP-0760', 'DIP-0917', 'DIP-0906', 'DIP-0799']]
  ];

  const $ = id => document.getElementById(id);
  const rs = n => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');

  /** Build an element. Strings become text nodes, never markup. */
  function el(tag, props, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (k === 'class') node.className = v;
      else if (k === 'style') node.style.cssText = v;
      else node.setAttribute(k, v === true ? '' : v);
    }
    node.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
    return node;
  }

  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: keep in memory */ } }
  };

  // ---------------------------------------------------------------- Catalogue
  let products = [];
  let byId = new Map();
  let loadedAt = 0;

  function prepare(raw) {
    const title = String(raw.title || '').trim();
    const sub = String(raw.sub_category || '').replace(/\s+/g, ' ').replace('Non Alcoholic', 'Non-alcoholic').trim();
    const isCase = sub === 'Beer Case' || /\bx\s*\d+\s*(bottles?|cans?|pcs)?$/i.test(title);
    const vol = /([\d.]+)\s*(ml|l)\b/i.exec(raw.volume_or_size || '') || /([\d.]+)\s*(ml|l)\b/i.exec(title);
    const ml = vol ? Number(vol[1]) * (vol[2].toLowerCase() === 'l' ? 1000 : 1) : 0;
    return {
      id: raw.id, sub, isCase, title,
      name: isCase ? title : title.replace(/\s*[\d.]+\s*(ml|l)$/i, '') || title,
      size: isCase ? '' : ml ? (ml >= 1000 ? ml / 1000 + ' L' : ml + ' ml') : String(raw.volume_or_size || ''),
      price: Number(raw.price_npr) || 0,
      inStock: raw.stock_status === 'In Stock',
      cat: catByName[raw.main_category] || CATS[CATS.length - 1],
      image: raw.image_url || 'assets/images/placeholder.svg',
      desc: String(raw.description || ''),
      bucket: isCase ? 'case' : !ml ? '' : ml <= 200 ? 'mini' : ml <= 500 ? 'small' : ml < 1000 ? 'std' : 'large'
    };
  }

  /** Featured order: available singles first, mixing sub-categories instead of running A to Z. */
  function rank(list) {
    const picks = new Set(SHELVES.flatMap(s => s[2]).concat(LINEUP));
    const seen = {};
    for (const p of list) {
      const key = p.cat.slug + p.sub;
      seen[key] = (seen[key] || 0) + 1;
      p.rank = (p.inStock ? 0 : 1e6) + (p.isCase ? 1e5 : 0) + (picks.has(p.id) ? 0 : 1e3) + seen[key];
    }
  }

  async function loadCatalogue() {
    const res = await fetch('assets/data/products.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('Catalogue request failed: ' + res.status);
    products = (await res.json()).map(prepare);
    rank(products);
    byId = new Map(products.map(p => [p.id, p]));
    loadedAt = Date.now();
  }

  /** Re-check stock and prices. Keeps the copy we have if the network is down. */
  async function refreshStock(maxAge) {
    if (Date.now() - loadedAt <= maxAge) return true;
    try { await loadCatalogue(); return true; } catch (e) { console.warn('[Diplon]', e); return false; }
  }

  // ---------------------------------------------------------------- Cart
  let cart = (Array.isArray(store.get(CART_KEY)) ? store.get(CART_KEY) : [])
    .filter(i => i && typeof i.id === 'string')
    .map(i => ({ id: i.id, quantity: Math.min(Math.max(1, Math.floor(Number(i.quantity)) || 1), SHOP.maxPerItem) }));

  const lines = () => cart.map(i => ({ p: byId.get(i.id), qty: i.quantity })).filter(l => l.p);
  function totals() {
    const sub = lines().filter(l => l.p.inStock).reduce((s, l) => s + l.p.price * l.qty, 0);
    const fee = !sub || sub >= SHOP.freeDeliveryFrom ? 0 : SHOP.deliveryFee;
    return { sub, fee, total: sub + fee };
  }
  function saveCart() {
    store.set(CART_KEY, cart);
    const n = cart.reduce((s, i) => s + i.quantity, 0);
    $('cart-count').textContent = n;
    $('cart-btn').setAttribute('aria-label', `Cart, ${n} ${n === 1 ? 'item' : 'items'}`);
  }
  function setQty(id, qty) {
    const line = cart.find(i => i.id === id);
    if (qty <= 0) cart = cart.filter(i => i.id !== id);
    else if (line) line.quantity = Math.min(qty, SHOP.maxPerItem);
    saveCart();
  }
  async function addToCart(id, qty = 1) {
    await refreshStock(STOCK_MAX_AGE);
    const p = byId.get(id);
    if (!p || !p.inStock) { toast(`${p ? p.name : 'That drink'} is out of stock.`); return false; }
    const line = cart.find(i => i.id === id);
    const had = line ? line.quantity : 0;
    const now = Math.min(had + qty, SHOP.maxPerItem);
    if (line) line.quantity = now; else cart.push({ id, quantity: now });
    saveCart();
    toast(now < had + qty ? `You can order up to ${SHOP.maxPerItem} of each drink.` : `Added ${p.name} to your cart.`);
    return true;
  }

  function toast(text) {
    const t = el('p', null, text);
    $('toasts').replaceChildren(t);
    // A modal dialog sits above the page, so the message has to move into it.
    (document.querySelector('dialog[open]') || document.body).append($('toasts'));
    setTimeout(() => t.remove(), 3200);
  }

  // ---------------------------------------------------------------- Shared pieces
  function photo(p, lazy = true) {
    const img = el('img', { src: p.image, alt: '', width: 512, height: 640, loading: lazy ? 'lazy' : 'eager', decoding: 'async' });
    img.addEventListener('error', () => { img.src = 'assets/images/placeholder.svg'; }, { once: true });
    return img;
  }
  /** Some cases have no photo of their own, so they show three of the single bottle and the pack size. */
  function pic(p, lazy) {
    const pack = p.sub === 'Beer Case' && !/-x-\d+/.test(p.image) && /([\d.]+)\s*ml.*?x\s*(\d+)/i.exec(p.title);
    return pack
      ? el('div', { class: 'pic pack' }, photo(p, lazy), photo(p, lazy), photo(p, lazy), el('span', null, `${pack[2]} × ${pack[1]} ml`))
      : el('div', { class: 'pic' }, photo(p, lazy));
  }

  function card(p) {
    return el('article', { class: 'card' + (p.inStock ? '' : ' out') },
      pic(p),
      el('h3', null, el('a', { href: '#' + p.id }, p.name)),
      el('p', { class: 'meta' }, [p.sub, p.size].filter(Boolean).join(', ')),
      el('div', { class: 'buy' },
        el('span', { class: 'price' }, rs(p.price)),
        p.inStock
          ? el('button', { class: 'add', type: 'button', 'aria-label': `Add ${p.title} to cart`, onclick: () => addToCart(p.id) }, 'Add')
          : el('span', { class: 'gone' }, 'Out of stock')));
  }

  function stepper(qty, label, onchange) {
    const out = el('output', null, String(qty));
    const less = el('button', { type: 'button', 'aria-label': `One fewer ${label}` }, '−');
    const more = el('button', { type: 'button', 'aria-label': `One more ${label}` }, '+');
    const set = n => {
      qty = n; out.textContent = n;
      less.disabled = n <= 1; more.disabled = n >= SHOP.maxPerItem;
    };
    less.addEventListener('click', () => { set(qty - 1); onchange(qty); });
    more.addEventListener('click', () => { set(qty + 1); onchange(qty); });
    set(qty);
    return el('div', { class: 'qty' }, less, out, more);
  }

  const closeBtn = dlg => el('button', { class: 'link', type: 'button', onclick: () => dlg.close() }, 'Close');

  // ---------------------------------------------------------------- Home
  function renderHome() {
    ring(LINEUP.map(id => byId.get(id)).filter(Boolean));

    $('tiles').replaceChildren(...CATS.filter(c => c.cut).map(c =>
      el('a', { class: 'tile', href: '#' + c.slug },
        el('span', null, el('img', { src: `assets/images/cut/${c.cut}.webp`, alt: '', loading: 'lazy' })),
        el('b', null, c.label),
        el('small', null, `${products.filter(p => p.cat === c).length} drinks`))));

    $('shelves').replaceChildren(...SHELVES.map(([title, slug, ids]) => {
      const items = ids.map(id => byId.get(id)).filter(p => p && p.inStock);
      return items.length ? el('section', { class: 'wrap shelf' },
        el('div', { class: 'shelf-head' }, el('h2', null, title), slug && el('a', { href: '#' + slug }, `All ${slug}`)),
        el('div', { class: 'grid scroll' }, items.map(card))) : null;
    }).filter(Boolean));
  }

  /** Bottles turning in a circle. Drag to spin; stops when paused, hovered, focused or off screen. */
  let stopRing = () => {};
  function ring(items) {
    stopRing();
    const stage = $('lineup');
    const links = items.map(p => el('a', { href: '#' + p.id, draggable: 'false', 'aria-label': `${p.name}, ${rs(p.price)}` },
      el('img', { src: `assets/images/cut/${p.id}.webp`, alt: '', draggable: 'false', decoding: 'async' })));
    const name = el('b'), price = el('span');
    const caption = el('a', { class: 'ring-name', 'aria-hidden': 'true', tabindex: '-1' }, name, price);
    const step = Math.PI * 2 / items.length;
    let turn = 0, front = -1, last = 0, frame = 0, drag = null, moved = false;
    let paused = matchMedia('(prefers-reduced-motion: reduce)').matches, held = false, seen = true;

    function draw() {
      const w = stage.clientWidth, h = stage.clientHeight;
      let best = 0, bestZ = -2;
      links.forEach((a, i) => {
        const angle = turn + i * step, z = Math.cos(angle), near = (z + 1) / 2;
        if (z > bestZ) { bestZ = z; best = i; }
        a.style.transform = `translate(-50%, 0) translate(${(Math.sin(angle) * w * .41).toFixed(1)}px, ${(-(1 - near) * h * .2).toFixed(1)}px) scale(${(.56 + .44 * near).toFixed(3)})`;
        a.style.zIndex = Math.round(near * 100);
        a.firstChild.style.filter = `brightness(${(.42 + .58 * near).toFixed(2)})`;
      });
      if (best !== front) {
        front = best;
        name.textContent = items[best].name;
        price.textContent = rs(items[best].price);
        caption.setAttribute('href', '#' + items[best].id);
      }
    }
    function tick(now) {
      if (last) turn -= Math.min(now - last, 60) * Math.PI * 2 / 36000; // one turn in 36 seconds
      last = now;
      draw();
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      last = 0;
      if (!paused && !held && !drag && seen) frame = requestAnimationFrame(tick);
      toggle.textContent = paused ? 'Play' : 'Pause';
      toggle.setAttribute('aria-label', paused ? 'Play the moving bottles' : 'Pause the moving bottles');
    }
    const toggle = el('button', { class: 'ring-toggle', type: 'button', onclick: () => { paused = !paused; sync(); } });

    stage.replaceChildren(...links);
    $('ring-foot').replaceChildren(caption, toggle);
    stage.onpointerenter = e => { if (e.pointerType === 'mouse') { held = true; sync(); } };
    stage.onpointerleave = () => { held = false; sync(); };
    links.forEach((a, i) => {
      a.addEventListener('focus', () => { if (!a.matches(':focus-visible')) return; held = true; turn = -i * step; sync(); draw(); });
      a.addEventListener('blur', () => { held = false; sync(); });
    });
    stage.onpointerdown = e => { drag = { x: e.clientX, turn }; moved = false; sync(); };
    const move = e => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 6) moved = true;
      turn = drag.turn + dx / (stage.clientWidth * .41);
      draw();
    };
    const up = () => { if (drag) { drag = null; sync(); } };
    stage.onclick = e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    const watch = new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; sync(); });
    const size = new ResizeObserver(draw);
    watch.observe(stage); size.observe(stage);
    stopRing = () => {
      cancelAnimationFrame(frame); watch.disconnect(); size.disconnect();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    draw();
    sync();
  }

  function renderStatic() {
    $('facts').replaceChildren(
      el('li', null, `Delivery is ${rs(SHOP.deliveryFee)}, free from ${rs(SHOP.freeDeliveryFrom)}`),
      el('li', null, 'Cash on delivery'),
      el('li', null, 'For people aged 18 or over'));
    $('how').replaceChildren(...[
      ['Fill your cart', `Pick your drinks, up to ${SHOP.maxPerItem} of each. Delivery is free from ${rs(SHOP.freeDeliveryFrom)}.`],
      ['Send us the order', 'Add your name, phone number and address, then send the order to us on WhatsApp.'],
      ['Pay at the door', 'Pay in cash when your drinks arrive. Whoever receives them must be 18 or older.']
    ].map(([t, d]) => el('li', null, el('b', null, t), d)));
    const nav = [{ slug: 'all', label: 'All drinks' }, ...CATS];
    $('cat-nav').replaceChildren(...nav.map(c => el('a', { href: '#' + c.slug }, c.label)));
    $('foot-nav').replaceChildren(...nav.map(c => el('li', null, el('a', { href: '#' + c.slug }, c.label))));
    $('contact').replaceChildren(...[
      SHOP.address || 'Kathmandu Valley, Nepal',
      SHOP.phone && el('a', { href: 'tel:' + SHOP.phone.replace(/[^\d+]/g, '') }, SHOP.phone),
      SHOP.licence && `Licence ${SHOP.licence}`
    ].filter(Boolean).flatMap((x, i) => (i ? [el('br'), x] : [x])));
  }

  // ---------------------------------------------------------------- Listing
  const view = { cat: null, sub: '', q: '', price: '', sizes: [], stock: false, sort: 'featured', shown: PAGE };

  function matches() {
    const words = view.q.toLowerCase().split(/\s+/).filter(Boolean);
    const [lo, hi] = view.price ? view.price.split('-').map(Number) : [0, 0];
    const found = [];
    for (const p of products) {
      if (view.cat && p.cat !== view.cat) continue;
      if (view.sub && p.sub !== view.sub) continue;
      if (view.stock && !p.inStock) continue;
      if (view.price && (p.price < lo || (hi && p.price >= hi))) continue;
      if (view.sizes.length && !view.sizes.includes(p.bucket)) continue;
      let weak = 0;
      if (words.length) {
        const main = `${p.title} ${p.sub} ${p.cat.name}`.toLowerCase();
        if (!words.every(w => main.includes(w))) {
          const all = main + ' ' + p.desc.toLowerCase();
          if (!words.every(w => all.includes(w))) continue;
          weak = 1; // only mentioned in the description: list after title matches
        }
      }
      found.push([p, weak]);
    }
    const by = {
      featured: (a, b) => a.rank - b.rank,
      low: (a, b) => a.price - b.price,
      high: (a, b) => b.price - a.price,
      name: (a, b) => a.name.localeCompare(b.name)
    }[view.sort];
    return found.sort((a, b) => (view.sort === 'featured' ? a[1] - b[1] : 0) || by(a[0], b[0])).map(f => f[0]);
  }

  function renderList() {
    const title = view.q ? `Results for “${view.q}”` : view.cat ? view.cat.label : 'All drinks';
    $('list-title').textContent = title;
    const list = matches();
    $('count').textContent = `${list.length.toLocaleString('en-IN')} ${list.length === 1 ? 'drink' : 'drinks'}`;

    const subs = {};
    if (view.cat) for (const p of products) if (p.cat === view.cat) subs[p.sub] = (subs[p.sub] || 0) + 1;
    const names = Object.keys(subs).sort((a, b) => subs[b] - subs[a]);
    $('chips').replaceChildren(...(names.length > 1 ? ['', ...names] : []).map(s =>
      el('button', { type: 'button', 'aria-pressed': String(view.sub === s), onclick: e => {
        const i = [...$('chips').children].indexOf(e.currentTarget);
        view.sub = s; view.shown = PAGE; renderList(); $('chips').children[i].focus();
      } }, s || 'All')));

    $('grid').replaceChildren(...(list.length ? list.slice(0, view.shown).map(card) : [
      el('div', { class: 'empty' },
        el('p', null, 'Nothing matches. Try a shorter search or clear the filters.'),
        el('button', { class: 'btn line', type: 'button', onclick: () => { resetView(null); if (location.hash === '#all') route(); else location.hash = 'all'; } }, 'Show all drinks'))
    ]));
    $('more').hidden = list.length <= view.shown;
    const active = (view.price ? 1 : 0) + view.sizes.length + (view.stock ? 1 : 0);
    $('filter-btn').textContent = active ? `Filters (${active})` : 'Filters';
  }

  function resetView(cat) {
    Object.assign(view, { cat, sub: '', q: '', price: '', sizes: [], stock: false, shown: PAGE });
    $('filters').querySelectorAll('input').forEach(i => { i.checked = i.type === 'radio' && !i.value; });
    $('search').value = '';
  }

  // ---------------------------------------------------------------- Product page
  function renderProduct(p) {
    let qty = 1;
    const points = p.desc.split('•').map(s => s.trim()).filter(Boolean);
    const related = products.filter(x => x.cat === p.cat && x.sub === p.sub && x.id !== p.id && x.inStock)
      .sort((a, b) => Math.abs(a.price - p.price) - Math.abs(b.price - p.price)).slice(0, 4);
    $('view-product').replaceChildren(
      el('p', { class: 'crumb' }, el('a', { href: '#' + p.cat.slug }, `Back to ${p.cat.label.toLowerCase()}`)),
      el('div', { class: 'product' },
        pic(p, false),
        el('div', null,
          el('h1', null, p.name),
          el('p', { class: 'meta' }, [p.sub, p.size].filter(Boolean).join(', ')),
          el('p', { class: 'price' }, rs(p.price)),
          el('p', { class: 'stock' }, p.inStock ? 'In stock' : 'Out of stock'),
          p.inStock && el('div', { class: 'order' },
            stepper(1, p.name, n => { qty = n; }),
            el('button', { class: 'btn', type: 'button', onclick: async () => { if (await addToCart(p.id, qty)) openCart(); } }, 'Add to cart')),
          el('div', { class: 'desc', style: p.inStock ? '' : 'margin-top:22px' },
            points.length > 1 ? el('ul', null, points.map(t => el('li', null, t))) : el('p', null, points[0] || '')))),
      related.length ? el('section', { class: 'related' }, el('h2', null, 'Similar drinks'), el('div', { class: 'grid scroll' }, related.map(card))) : '');
  }

  // ---------------------------------------------------------------- Cart drawer
  async function openCart() {
    renderCart();
    if (!$('cart').open) $('cart').showModal();
    if (await refreshStock(STOCK_MAX_AGE)) renderCart();
  }
  function renderCart() {
    const dlg = $('cart');
    const list = lines();
    const sums = el('div', { class: 'sum' });
    const drawSums = () => {
      const now = totals();
      const blocked = !lines().length || lines().some(l => !l.p.inStock);
      sums.replaceChildren(
        el('div', { class: 'row' }, el('span', null, 'Drinks'), el('span', null, rs(now.sub))),
        el('div', { class: 'row' }, el('span', null, 'Delivery'), el('span', null, now.fee ? rs(now.fee) : 'Free')),
        now.fee ? el('p', { class: 'meta' }, `Add ${rs(SHOP.freeDeliveryFrom - now.sub)} more for free delivery.`) : '',
        el('div', { class: 'row total' }, el('span', null, 'Total'), el('span', null, rs(now.total))),
        blocked ? el('p', { class: 'warn' }, 'Remove the drinks that are out of stock to continue.') : '',
        el('button', { class: 'btn', type: 'button', disabled: blocked, onclick: () => { dlg.close(); openCheckout(); } }, 'Go to checkout'));
    };
    if (list.length) drawSums();
    dlg.replaceChildren(
      el('div', { class: 'd-head' }, el('h2', null, 'Your cart'), closeBtn(dlg)),
      el('ul', { class: 'lines' }, list.length ? list.map(({ p, qty }) => {
        const price = el('b', null, rs(p.price * qty));
        return el('li', null, pic(p), el('div', null,
          el('a', { href: '#' + p.id, onclick: () => dlg.close() }, p.title),
          p.inStock ? '' : el('p', { class: 'warn' }, 'Out of stock'),
          el('div', { class: 'row', style: 'margin-top:8px' },
            p.inStock ? stepper(qty, p.name, n => { setQty(p.id, n); price.textContent = rs(p.price * n); drawSums(); }) : el('span'),
            price),
          el('button', { class: 'link', type: 'button', 'aria-label': `Remove ${p.title}`, onclick: () => { setQty(p.id, 0); renderCart(); } }, 'Remove')));
      }) : el('li', { style: 'display:block;border:0' }, 'Your cart is empty.')),
      list.length ? sums : el('div', { class: 'sum' }, el('a', { class: 'btn', href: '#all', onclick: () => dlg.close() }, 'Shop all drinks')));
  }

  // ---------------------------------------------------------------- Checkout
  const cleanPhone = v => v.replace(/[\s()-]/g, '').replace(/^(\+?977)/, '');
  const phoneOk = v => /^(9[678]\d{8}|0?1\d{7})$/.test(cleanPhone(v));

  function openCheckout() {
    const dlg = $('checkout');
    const saved = store.get(DETAILS_KEY) || {};
    const t = totals();
    const field = (id, label, control) => el('div', { class: 'field' }, el('label', { for: id }, label), control, el('p', { class: 'err', id: id + '-err', hidden: true }));
    const input = (id, extra) => { const i = el('input', { id, 'aria-describedby': id + '-err', ...extra }); i.value = saved[id] || ''; return i; };
    const district = el('select', { id: 'co-district' }, ['Kathmandu', 'Lalitpur', 'Bhaktapur'].map(d => el('option', null, d)));
    if (saved['co-district']) district.value = saved['co-district'];
    const fail = el('p', { class: 'err', role: 'alert' });

    const form = el('form', { novalidate: true, onsubmit: submit },
      field('co-name', 'Full name', input('co-name', { autocomplete: 'name' })),
      field('co-phone', 'Phone number', input('co-phone', { type: 'tel', autocomplete: 'tel', placeholder: '98XXXXXXXX' })),
      field('co-district', 'District', district),
      field('co-address', 'Street, ward and nearest landmark', input('co-address', { autocomplete: 'street-address' })),
      field('co-note', 'Note for the rider (optional)', input('co-note', {})),
      el('fieldset', { class: 'pay' }, el('legend', null, 'Payment'),
        el('label', null, el('input', { type: 'radio', name: 'pay', checked: true }), 'Cash on delivery'),
        ['eSewa', 'Khalti', 'Card'].map(x => el('label', { class: 'off' }, el('input', { type: 'radio', name: 'pay', disabled: true }), `${x} (coming soon)`))),
      el('div', { class: 'field' },
        el('label', { class: 'check' }, el('input', { type: 'checkbox', id: 'co-age', 'aria-describedby': 'co-age-err' }), 'I am 18 or older, and so is whoever receives this order'),
        el('p', { class: 'err', id: 'co-age-err', hidden: true })),
      el('div', { class: 'row total' }, el('span', null, 'To pay in cash'), el('span', null, rs(t.total))),
      fail,
      el('button', { class: 'btn', type: 'submit' }, 'Review order'));

    function check() {
      const rules = [
        ['co-name', v => v.length >= 2, 'Enter your full name.'],
        ['co-phone', phoneOk, 'Enter a Nepali number, such as 98XXXXXXXX.'],
        ['co-address', v => v.length >= 6, 'Enter your street, ward and a landmark.'],
        ['co-age', () => $('co-age').checked, 'You must be 18 or older to order.']
      ];
      let first = null;
      for (const [id, ok, msg] of rules) {
        const good = ok($(id).value.trim());
        $(id).setAttribute('aria-invalid', String(!good));
        $(id + '-err').hidden = good;
        $(id + '-err').textContent = good ? '' : msg;
        if (!good) first = first || $(id);
      }
      if (first) first.focus();
      return !first;
    }

    async function submit(e) {
      e.preventDefault();
      if (!check()) return;
      const d = Object.fromEntries(['co-name', 'co-phone', 'co-district', 'co-address', 'co-note'].map(id => [id, $(id).value.trim()]));
      store.set(DETAILS_KEY, { ...d, 'co-note': '' });
      const before = totals().total;
      const fresh = await refreshStock(0);
      if (!fresh) { fail.textContent = "We couldn't check stock. Check your connection and try again."; return; }
      if (!lines().length || lines().some(l => !l.p.inStock)) {
        dlg.close(); await openCart(); toast('Something in your cart just sold out.'); return;
      }
      if (totals().total !== before) { dlg.close(); await openCart(); toast('Prices changed. Please check your new total.'); return; }
      showOrder(d);
    }

    dlg.replaceChildren(el('div', { class: 'd-head' }, el('h2', null, 'Delivery details'), closeBtn(dlg)), form);
    dlg.showModal();
  }

  function showOrder(d) {
    const dlg = $('checkout');
    const t = totals();
    const ref = 'DIP-' + Date.now().toString(36).slice(-6).toUpperCase();
    const text = [
      `Diplon order ${ref}`, '',
      ...lines().map(l => `${l.qty} × ${l.p.title} (${l.p.id}): ${rs(l.p.price * l.qty)}`), '',
      `Delivery: ${t.fee ? rs(t.fee) : 'Free'}`,
      `Total, cash on delivery: ${rs(t.total)}`, '',
      d['co-name'], d['co-phone'], `${d['co-address']}, ${d['co-district']}`,
      ...(d['co-note'] ? [`Note: ${d['co-note']}`] : [])
    ].join('\n');
    const number = String(SHOP.whatsapp).replace(/\D/g, '');
    const copy = el('button', { class: 'btn line', type: 'button', onclick: async () => {
      try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; }
      catch { toast('Copying is blocked here. Select the text above instead.'); }
    } }, 'Copy order');

    dlg.replaceChildren(
      el('div', { class: 'd-head' }, el('h2', { tabindex: '-1', id: 'order-title' }, number ? 'One last step' : 'Not open for orders yet'), closeBtn(dlg)),
      el('div', { class: 'done' },
        el('p', null, number
          ? 'Send this order to us on WhatsApp. It is placed once you send the message.'
          : 'This order has not been sent. Online ordering will open soon, and your cart is saved.'),
        el('pre', null, text),
        number && el('a', { class: 'btn', target: '_blank', rel: 'noopener', href: `https://wa.me/${number}?text=${encodeURIComponent(text)}` }, 'Send on WhatsApp'),
        copy,
        number && el('button', { class: 'link', type: 'button', onclick: () => {
          cart = []; saveCart(); dlg.close(); location.hash = 'home'; toast('Thank you. We will reply on WhatsApp.');
        } }, "I've sent it, empty my cart")));
    $('order-title').focus();
  }

  // ---------------------------------------------------------------- Routing
  const scrolls = new Map();
  let current = null;
  let forward = false; // true when a link was followed, false for back and forward

  function route() {
    const hash = decodeURIComponent(location.hash.slice(1)).replace(/^product\//, '');
    if (hash === 'main') { $('main').focus(); return; }
    const product = byId.get(hash);
    const cat = catBySlug[hash];
    const name = product ? 'product' : cat || hash === 'all' ? 'list' : 'home';
    for (const v of ['home', 'list', 'product', 'error']) $('view-' + v).hidden = v !== name;

    if (product) renderProduct(product);
    if (name === 'list') {
      if (view.cat !== (cat || null)) resetView(cat || null);
      renderList();
    }
    document.title = (product ? `${product.title}, ${rs(product.price)} | ` : name === 'list' ? `${cat ? cat.label : 'All drinks'} | ` : '') + 'Diplon' + (name === 'home' ? ' | Beer, wine and spirits delivered in Kathmandu Valley' : '');
    const here = product ? product.cat.slug : name === 'list' ? (cat ? cat.slug : 'all') : '';
    for (const a of $('cat-nav').children) {
      if (a.getAttribute('href') === '#' + here) {
        a.setAttribute('aria-current', 'page');
        const box = $('cat-nav');
        box.scrollLeft = a.offsetLeft - (box.clientWidth - a.offsetWidth) / 2;
      } else a.removeAttribute('aria-current');
    }
    window.scrollTo(0, forward ? 0 : scrolls.get(location.hash) || 0);
    current = location.hash;
    forward = false;
  }

  function bind() {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.addEventListener('scroll', () => { if (current === location.hash) scrolls.set(current, window.scrollY); }, { passive: true });
    window.addEventListener('hashchange', route);
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      forward = true;
      // Choosing a category from a menu starts it afresh; "Back to" keeps filters.
      const slug = a.getAttribute('href').slice(1);
      if ((slug === 'all' || catBySlug[slug]) && !a.closest('.crumb')) {
        resetView(catBySlug[slug] || null);
        if (location.hash === '#' + slug) { e.preventDefault(); route(); }
      }
    });

    let timer;
    const search = () => {
      clearTimeout(timer);
      const q = $('search').value.trim();
      if (q === view.q && !$('view-list').hidden) return;
      const typed = $('search').value;
      resetView(null);
      view.q = q;
      $('search').value = typed;
      if (location.hash === '#all') { renderList(); window.scrollTo(0, 0); } else { forward = true; view.cat = null; location.hash = 'all'; }
    };
    $('search-form').addEventListener('submit', e => { e.preventDefault(); search(); $('search').blur(); });
    $('search').addEventListener('input', () => {
      clearTimeout(timer);
      if (!$('view-list').hidden) timer = setTimeout(search, 200);
    });

    $('filters').addEventListener('change', () => {
      const f = new FormData($('filters'));
      Object.assign(view, { price: f.get('price') || '', sizes: f.getAll('size'), stock: $('in-stock').checked, shown: PAGE });
      renderList();
    });
    $('filters').addEventListener('submit', e => e.preventDefault());
    $('filters').addEventListener('reset', () => { Object.assign(view, { price: '', sizes: [], stock: false, shown: PAGE }); setTimeout(renderList); });
    $('filter-btn').addEventListener('click', () => {
      const open = $('filters').classList.toggle('open');
      $('filter-btn').setAttribute('aria-expanded', String(open));
    });
    $('sort').addEventListener('change', () => { view.sort = $('sort').value; view.shown = PAGE; renderList(); });
    $('more').addEventListener('click', () => {
      const from = view.shown;
      view.shown += PAGE;
      const list = matches();
      $('grid').append(...list.slice(from, view.shown).map(card));
      $('more').hidden = list.length <= view.shown;
      $('grid').children[from]?.querySelector('a').focus({ preventScroll: true });
    });
    $('cart-btn').addEventListener('click', openCart);
    for (const id of ['cart', 'checkout']) {
      $(id).addEventListener('click', e => { if (id === 'cart' && e.target === e.currentTarget) e.currentTarget.close(); });
      $(id).addEventListener('close', () => document.body.append($('toasts')));
    }
    $('retry').addEventListener('click', start);
  }

  function ageGate() {
    if (store.get(AGE_KEY) === true) return;
    const dlg = $('age');
    dlg.addEventListener('cancel', e => e.preventDefault());
    // Browsers let a second Escape through, so reopen until the answer is yes.
    let ok = false;
    dlg.addEventListener('close', () => { if (!ok) dlg.showModal(); });
    $('age-yes').addEventListener('click', () => { ok = true; store.set(AGE_KEY, true); dlg.close(); });
    $('age-no').addEventListener('click', () => { $('age-ask').hidden = true; $('age-denied').hidden = false; });
    dlg.showModal();
  }

  async function start() {
    try {
      await loadCatalogue();
    } catch (e) {
      console.error('[Diplon]', e);
      for (const v of ['home', 'list', 'product', 'error']) $('view-' + v).hidden = v !== 'error';
      return;
    }
    cart = cart.filter(i => byId.has(i.id));
    saveCart();
    renderHome();
    route();
  }

  ageGate();
  renderStatic();
  saveCart();
  bind();
  start();
})();
