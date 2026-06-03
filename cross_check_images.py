import json
from pathlib import Path
import os

def cross_check():
    data_path = Path('catalog/catalog-data.js')
    content = data_path.read_text('utf-8')
    json_str = content.replace('window.stolabCatalogData = ', '').rstrip(';')
    data = json.loads(json_str)
    
    products = data.get('products', [])
    fixes = 0
    
    # Map brands to keywords for validation
    brand_keywords = {
        'Sartorius': ['sartorius', 'arium', 'cubis', 'quintix'],
        'MEGACOR': ['megacor', 'fastest'],
        'R-Biopharm': ['r-biopharm', 'rida', 'bioavid'],
        'EuroProxima': ['europroxima'],
        'Kikkoman': ['kikkoman', 'lumitester'],
        'Sugentech': ['sugentech', 's-blot', 'sgti'],
        'Actim': ['actim'],
        'Interscience': ['interscience', 'bagmixer', 'scan'],
        'Implen': ['implen'],
        'Jonlnbio': ['jonln']
    }

    # Common generic images in catalog/assets
    assets = os.listdir('catalog/assets')
    
    for p in products:
        name = p['name'].lower()
        brand = p.get('brand', '').lower()
        img = p.get('image', '').lower()
        
        mismatch = False
        
        # Check brand consistency if brand is specified
        for b, keywords in brand_keywords.items():
            if b.lower() in name or b.lower() == brand:
                # If product is from brand B, image shouldn't contain keywords of brand C
                for other_b, other_keywords in brand_keywords.items():
                    if other_b == b: continue
                    for ok in other_keywords:
                        if ok in img:
                            print(f"Potential Mismatch: ID {p['id']} - '{p['name']}' has image '{img}' (contains '{ok}' from {other_b})")
                            mismatch = True
                            break
                    if mismatch: break
            if mismatch: break
            
    # Also check for duplicate images for different products where it might not make sense
    img_map = {}
    for p in products:
        img = p.get('image', '')
        if img:
            if img not in img_map: img_map[img] = []
            img_map[img].append(p['name'])
            
    print("\nImages shared by more than 5 products (likely placeholders or series):")
    for img, names in img_map.items():
        if len(names) > 5:
            print(f"- {img}: {len(names)} products (e.g., '{names[0]}')")

if __name__ == '__main__':
    cross_check()
