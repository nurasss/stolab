import json
from pathlib import Path

def check_images():
    data_path = Path('catalog/catalog-data.js')
    content = data_path.read_text('utf-8')
    # Remove window.stolabCatalogData = and trailing ;
    json_str = content.replace('window.stolabCatalogData = ', '').rstrip(';')
    data = json.loads(json_str)
    
    products = data.get('products', [])
    total = len(products)
    missing_path = 0
    missing_file = 0
    local_asset = 0
    upload_file = 0
    
    missing_details = []
    
    for p in products:
        img = p.get('image', '')
        if not img:
            missing_path += 1
            missing_details.append(f"ID {p['id']}: {p['name']} (Path empty)")
            continue
            
        # Path is like ../upload/iblock/... or assets/...
        # catalog/catalog-data.js is in catalog/ folder.
        # But our script is running from root.
        # Paths in JSON are relative to catalog/index.html
        
        if img.startswith('../'):
            actual_path = Path(img[3:]) # remove ../
        else:
            actual_path = Path('catalog') / img
            
        if not actual_path.exists():
            missing_file += 1
            missing_details.append(f"ID {p['id']}: {p['name']} (File missing: {actual_path})")
        else:
            if 'assets/' in img:
                local_asset += 1
            else:
                upload_file += 1
                
    print(f"Total products: {total}")
    print(f"Products with images from 'upload/': {upload_file}")
    print(f"Products with generic icons from 'assets/': {local_asset}")
    print(f"Products with empty path: {missing_path}")
    print(f"Products with missing files: {missing_file}")
    
    if missing_details:
        print("\nFirst 10 missing/empty:")
        for m in missing_details[:10]:
            print(f"- {m}")

if __name__ == '__main__':
    check_images()
