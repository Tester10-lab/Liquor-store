#!/usr/bin/env python3
"""
Diplon Drinks Processing Pipeline
Filters source liquor catalog to the 11 approved beverage categories,
watermarks images with the DIPLON luxury crest/watermark,
and generates assets/data/products.json.
"""

import os
import sys
import json
import re
from urllib.parse import urlparse
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFont, ImageEnhance

SOURCE_JSON = r"C:\Users\Diplon\Desktop\Liquor store\cheers_products.json"
SOURCE_IMAGES_DIR = r"C:\Users\Diplon\Desktop\Liquor store\images"
REPO_ROOT = os.path.dirname(os.path.abspath(__file__))
CONFIRMATION_FILE = os.path.join(REPO_ROOT, "SOURCING_CONFIRMED.md")
DEST_IMAGES_DIR = os.path.join(REPO_ROOT, "assets", "images", "products")
DEST_PRODUCTS_JSON = os.path.join(REPO_ROOT, "assets", "data", "products.json")

# 11 Standardized Target Categories
CATEGORY_MAPPING = {
    "Whisky": "Whisky",
    "Vodka": "Vodka",
    "Wine": "Wine",
    "Beer": "Beer",
    "Rum": "Rum",
    "Gin": "Gin",
    "Brandy": "Brandy",
    "Japanese Liquor": "Japanese Liquors",
    "Japanese Liquors": "Japanese Liquors",
    "Mixers": "Mixers",
    "Beverages": "Beverages",
    "Liqueur": "Liqueurs"
}

def sanitize_filename(name):
    name = re.sub(r'[\\/*?:"<>|]', "", name)
    return re.sub(r"\s+", "_", name).strip()

def get_product_slug(item):
    slug = item.get("product_url", "").rstrip("/").split("/")[-1]
    if not slug:
        slug = sanitize_filename(item.get("title", "drink"))
    return slug

def get_font(size=24):
    font_candidates = [
        r"C:\Windows\Fonts\georgia.ttf",
        r"C:\Windows\Fonts\times.ttf",
        r"C:\Windows\Fonts\arial.ttf",
    ]
    for p in font_candidates:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()

def apply_diplon_watermark(src_path, dest_path):
    """
    Applies luxury 'DIPLON' watermark onto the product bottle image.
    Uses an RGBA overlay with gold/champagne text and subtle drop shadow.
    """
    try:
        with Image.open(src_path) as base_img:
            img = base_img.convert("RGBA")
            width, height = img.size

            # Create transparent watermark layer
            watermark = Image.new("RGBA", (width, height), (0, 0, 0, 0))
            draw = ImageDraw.Draw(watermark)

            # Font sizing proportional to image width
            font_size = max(18, int(width * 0.065))
            font = get_font(font_size)
            small_font = get_font(max(10, int(font_size * 0.4)))

            text = "DIPLON"
            subtext = "CURATED RESERVE"

            # Bottom-right placement with margin
            margin_right = int(width * 0.05)
            margin_bottom = int(height * 0.05)

            # Calculate bounding box
            try:
                bbox = draw.textbbox((0, 0), text, font=font)
                tw = bbox[2] - bbox[0]
                th = bbox[3] - bbox[1]
            except Exception:
                tw, th = len(text) * font_size * 0.6, font_size

            x = width - tw - margin_right
            y = height - th - margin_bottom - 16

            # Draw subtle backdrop pill for readability against dark or light bottles
            pad = 8
            draw.rounded_rectangle(
                [x - pad, y - pad, x + tw + pad, y + th + 18],
                radius=6,
                fill=(11, 14, 20, 160),
                outline=(212, 175, 55, 140),
                width=1
            )

            # Text with gold champagne color (#f3c649)
            draw.text((x, y), text, font=font, fill=(243, 198, 73, 220))
            draw.text((x + 2, y + th + 2), subtext, font=small_font, fill=(180, 190, 205, 200))

            # Center crest overlay (subtle 10% opacity watermark across bottle)
            crest_size = max(24, int(width * 0.08))
            crest_font = get_font(crest_size)
            cx = width // 2
            cy = height // 2
            try:
                c_bbox = draw.textbbox((0, 0), "DIPLON", font=crest_font)
                cw = c_bbox[2] - c_bbox[0]
                ch = c_bbox[3] - c_bbox[1]
                draw.text((cx - cw // 2, cy - ch // 2), "DIPLON", font=crest_font, fill=(212, 175, 55, 35))
            except Exception:
                pass

            # Composite layers and save as optimized PNG
            watermarked = Image.alpha_composite(img, watermark)
            watermarked.save(dest_path, "PNG", optimize=True)
            return True
    except Exception as err:
        print(f"[!] Error watermarking {src_path}: {err}")
        return False

def main():
    print("=== DIPLON Catalog Sourcing & Processing Pipeline ===")
    
    # 1. Check human data sourcing gate
    if not os.path.exists(CONFIRMATION_FILE):
        print(f"[!] CRITICAL: Sourcing confirmation missing at '{CONFIRMATION_FILE}'.")
        print("[!] Halting execution. SOURCING_CONFIRMED.md is strictly required.")
        sys.exit(1)

    print("[*] Verified: SOURCING_CONFIRMED.md is present in repo root.")

    if not os.path.exists(SOURCE_JSON):
        print(f"[!] Source dataset not found at '{SOURCE_JSON}'.")
        sys.exit(1)

    with open(SOURCE_JSON, "r", encoding="utf-8") as f:
        raw_products = json.load(f)

    print(f"[*] Loaded {len(raw_products)} raw items from source catalog.")

    os.makedirs(DEST_IMAGES_DIR, exist_ok=True)
    os.makedirs(os.path.dirname(DEST_PRODUCTS_JSON), exist_ok=True)

    # 2. Filter products to the 11 valid beverage categories
    processed_products = []
    item_counter = 1

    for item in raw_products:
        main_cat = item.get("main_category")
        sub_cat = item.get("sub_category")

        target_cat = CATEGORY_MAPPING.get(main_cat)
        if not target_cat and main_cat == "Liquor":
            if sub_cat in ("Liqueur", "Tequila"):
                target_cat = "Liqueurs"

        if not target_cat:
            # Exclude snacks, grocery, household, tobacco, etc.
            continue

        slug = get_product_slug(item)

        # Determine source image file
        img_url = item.get("image_url", "")
        parsed_url = urlparse(img_url)
        ext = os.path.splitext(parsed_url.path)[1]
        if not ext or len(ext) > 5:
            ext = ".png"

        src_filename = f"{slug}{ext}"
        src_filepath = os.path.join(SOURCE_IMAGES_DIR, src_filename)

        # Dest watermarked image
        dest_filename = f"{slug}.png"
        dest_filepath = os.path.join(DEST_IMAGES_DIR, dest_filename)

        processed_products.append({
            "id": f"DIP-{item_counter:04d}",
            "title": (item.get("title") or "Unnamed Spirit").strip(),
            "price_npr": int(item.get("price_npr") or 0),
            "stock_status": "In Stock" if item.get("stock_status") == "In Stock" else "Out of Stock",
            "main_category": target_cat,
            "sub_category": item.get("sub_category") or target_cat,
            "category_path": item.get("category_path") or f"{target_cat} > {item.get('title')}",
            "volume_or_size": item.get("volume_or_size") or "750ml",
            "image_url": f"assets/images/products/{dest_filename}",
            "description": (item.get("description") or f"Distinguished {target_cat} selection available from Diplon reserve cellar.").strip(),
            "_src_image": src_filepath,
            "_dest_image": dest_filepath
        })
        item_counter += 1

    print(f"[*] Filtered down to {len(processed_products)} beverage products.")

    # 3. Watermark and generate images concurrently
    print(f"[*] Generating 'DIPLON' watermarked images into '{DEST_IMAGES_DIR}'...")
    
    def process_image(prod):
        src = prod["_src_image"]
        dest = prod["_dest_image"]
        if os.path.exists(dest) and os.path.getsize(dest) > 0:
            return True
        if os.path.exists(src):
            return apply_diplon_watermark(src, dest)
        else:
            # Fallback to placeholder if source file missing
            placeholder = os.path.join(DEST_IMAGES_DIR, "placeholder.svg")
            prod["image_url"] = "assets/images/placeholder.svg"
            return False

    with ThreadPoolExecutor(max_workers=16) as executor:
        results = list(executor.map(process_image, processed_products))

    successful_imgs = sum(1 for r in results if r)
    print(f"[*] Watermarked {successful_imgs}/{len(processed_products)} product images.")

    # Clean internal temp fields before saving JSON
    final_catalog = []
    for prod in processed_products:
        # Verify image resolves
        clean_entry = {
            "id": prod["id"],
            "title": prod["title"],
            "price_npr": prod["price_npr"],
            "stock_status": prod["stock_status"],
            "main_category": prod["main_category"],
            "sub_category": prod["sub_category"],
            "category_path": prod["category_path"],
            "volume_or_size": prod["volume_or_size"],
            "image_url": prod["image_url"] if os.path.exists(prod["_dest_image"]) else "assets/images/placeholder.svg",
            "description": prod["description"]
        }
        final_catalog.append(clean_entry)

    # 4. Output assets/data/products.json
    with open(DEST_PRODUCTS_JSON, "w", encoding="utf-8") as f:
        json.dump(final_catalog, f, indent=2, ensure_ascii=False)

    print(f"[+] Successfully wrote {len(final_catalog)} products to '{DEST_PRODUCTS_JSON}'")
    print("[OK] Pipeline execution complete!")

if __name__ == "__main__":
    main()
