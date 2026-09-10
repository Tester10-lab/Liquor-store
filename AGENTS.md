# Diplon Developer & Agent Guidelines

## Validation
- Before committing, always run the validation suite:
  - Windows / Node: `node scripts/validate.js`
  - Bash: `bash scripts/validate.sh`
- The validation script checks that all JSON files in `assets/data/` (and root `prd.json`) are valid syntax, and verifies every JavaScript file with `node --check`.

## Code & Architecture Conventions
- Vanilla HTML5 / CSS3 / ES6+ JavaScript.
- Sourcing Gate: Real source data cannot be copied/watermarked unless `SOURCING_CONFIRMED.md` is present in repo root.
- All product-derived text must be set using `textContent` or escaped, never raw `innerHTML`.
- Age gate is strictly 18+.
- Every product must have a stable bookmarkable/shareable URL.
- Stock must be re-checked upon add-to-cart and at checkout.
- Cash on Delivery (COD) is the only active checkout method.
