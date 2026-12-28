const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('=== Running Diplon Validation Suite ===');

let hasError = false;

// 1. Check JSON files in assets/data
const dataDir = path.join(__dirname, '..', 'assets', 'data');
if (fs.existsSync(dataDir)) {
  const files = fs.readdirSync(dataDir).filter(f => f.endsWith('.json'));
  for (const file of files) {
    const fullPath = path.join(dataDir, file);
    try {
      const content = fs.readFileSync(fullPath, 'utf8');
      JSON.parse(content);
      console.log(`[PASS] JSON valid: assets/data/${file}`);
    } catch (err) {
      console.error(`[FAIL] Invalid JSON in assets/data/${file}:`, err.message);
      hasError = true;
    }
  }
} else {
  console.log('[INFO] assets/data directory does not exist yet (skipping).');
}

// Check prd.json in root if present
const prdPath = path.join(__dirname, '..', 'prd.json');
if (fs.existsSync(prdPath)) {
  try {
    JSON.parse(fs.readFileSync(prdPath, 'utf8'));
    console.log('[PASS] JSON valid: prd.json');
  } catch (err) {
    console.error('[FAIL] Invalid JSON in prd.json:', err.message);
    hasError = true;
  }
}

// 2. Find and check all .js files (excluding node_modules / .git)
function findJsFiles(dir) {
  let results = [];
  const list = fs.readdirSync(dir, { withFileTypes: true });
  for (const dirent of list) {
    if (dirent.name === 'node_modules' || dirent.name === '.git') continue;
    const fullPath = path.join(dir, dirent.name);
    if (dirent.isDirectory()) {
      results = results.concat(findJsFiles(fullPath));
    } else if (dirent.isFile() && dirent.name.endsWith('.js')) {
      results.push(fullPath);
    }
  }
  return results;
}

const rootDir = path.join(__dirname, '..');
const jsFiles = findJsFiles(rootDir);

for (const jsFile of jsFiles) {
  const relPath = path.relative(rootDir, jsFile);
  try {
    execSync(`node --check "${jsFile}"`, { stdio: 'pipe' });
    console.log(`[PASS] JS syntax valid: ${relPath}`);
  } catch (err) {
    console.error(`[FAIL] Syntax error in ${relPath}:`, err.stderr ? err.stderr.toString() : err.message);
    hasError = true;
  }
}

// 3. Check local image asset resolution if products.json exists
const productsJsonPath = path.join(dataDir, 'products.json');
if (fs.existsSync(productsJsonPath)) {
  try {
    const products = JSON.parse(fs.readFileSync(productsJsonPath, 'utf8'));
    let missingAssets = 0;
    let externalUrls = 0;
    for (const prod of products) {
      if (/^https?:\/\//i.test(prod.image_url)) {
        externalUrls++;
      }
      const assetPath = path.join(rootDir, prod.image_url);
      if (!fs.existsSync(assetPath)) {
        missingAssets++;
      }
    }
    if (externalUrls > 0) {
      console.error(`[FAIL] ${externalUrls} products reference external URLs instead of local assets.`);
      hasError = true;
    } else if (missingAssets > 0) {
      console.error(`[FAIL] ${missingAssets} product local image files are missing on disk.`);
      hasError = true;
    } else {
      console.log(`[PASS] All ${products.length} products resolve directly to local asset files (0 remote URLs, 0 missing).`);
    }
  } catch (err) {
    console.error('[FAIL] Error verifying product assets:', err.message);
    hasError = true;
  }
}

// 4. Check that every drink featured in app.js exists, and that cut-out photos are present
const appSource = fs.readFileSync(path.join(rootDir, 'app.js'), 'utf8');
if (fs.existsSync(productsJsonPath) && !hasError) {
  const ids = new Set(JSON.parse(fs.readFileSync(productsJsonPath, 'utf8')).map(p => p.id));
  const code = appSource.slice(appSource.indexOf('const CATS'), appSource.indexOf('const $ ='));
  const shelves = code.indexOf('const SHELVES');
  const featured = [...code.matchAll(/'(DIP-\d+)'/g)];
  const unknown = featured.filter(m => !ids.has(m[1])).map(m => m[1]);
  const noCut = featured.filter(m => m.index < shelves && !fs.existsSync(path.join(rootDir, 'assets/images/cut', m[1] + '.webp'))).map(m => m[1]);
  if (!featured.length || unknown.length || noCut.length) {
    console.error('[FAIL] Featured drinks: unknown ' + unknown.join(', ') + '; missing cut-out ' + noCut.join(', '));
    hasError = true;
  } else {
    console.log(`[PASS] ${featured.length} featured drink references resolve.`);
  }
}

if (hasError) {
  console.error('\n❌ Validation checks failed.');
  process.exit(1);
} else {
  console.log('\n✅ All validation checks passed successfully!');
  process.exit(0);
}
