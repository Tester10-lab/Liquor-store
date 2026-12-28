# Diplon

Static shop: plain HTML, CSS and JavaScript, with no build step.

| File | What it is |
|---|---|
| `config.js` | Shop settings: WhatsApp number for orders, phone, address, licence, delivery fee |
| `assets/data/products.json` | Drinks, prices and stock |
| `index.html`, `styles.css`, `app.js` | The site |
| `collection.html` | Sends old links to the new page |

## Before opening

Set `whatsapp` in `config.js`. Orders reach you only through that number. While it is empty, checkout tells customers that ordering is not open.

## Run and check

    python3 -m http.server 8000
    node scripts/validate.js

## Host on Cloudflare

In the Cloudflare dashboard open Workers & Pages, create an application, import this repository and keep the deploy command `npx wrangler deploy`. `wrangler.jsonc` does the rest. Every push to the connected branch redeploys the site. Add your own domain in the project's settings.

GitHub Pages is not suitable: its terms exclude online shops.
