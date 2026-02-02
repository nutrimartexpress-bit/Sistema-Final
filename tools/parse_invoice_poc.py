import re
import json

raw_text = """
FACTURA
Cliente
alimentos funcionales eas
CIF/NIF: 80146837-0
Factura Nº: 26-200-000001
Fecha: 30/1/2026
Vencimiento: 30/1/2026
Estado del pago: Pagado
Total# Descripción de artículo Cantidad Precio Impuesto Descuento
1 Acelga 1 10.000,000,00%10.000,00 ---
2 Cabeza de Ajo Chico 1 23.000,000,00%23.000,00 ---
$ 33.000,00Total
Método de pago:
$ 33.000,00Card:
$ 33.000,00Cantidad pagada:
$ 0,00Cantidad adeudada:
Página 1Created with Aronium - www.aronium.com
"""

def parse_invoice(text):
    data = {
        "clientName": "",
        "ruc": "",
        "date": "",
        "invoiceNumber": "",
        "items": []
    }
    
    lines = text.strip().split('\n')
    
    # Simple state machine or line-by-line check
    for i, line in enumerate(lines):
        line = line.strip()
        if line == "Cliente":
            # Next line usually has the name
            if i + 1 < len(lines):
                data["clientName"] = lines[i+1].strip()
        
        if line.startswith("CIF/NIF:"):
            data["ruc"] = line.replace("CIF/NIF:", "").strip()
            
        if line.startswith("Factura Nº:"):
             data["invoiceNumber"] = line.replace("Factura Nº:", "").strip()
             
        if line.startswith("Fecha:"):
            data["date"] = line.replace("Fecha:", "").strip()

    # Parsings items
    # Looking for lines like "1 Acelga 1 10.000,000,00%10.000,00 ---"
    # Regex: Digit Space Text Space Digit Space Price...
    # Note: "10.000,000,00%" looks like Price + Tax Rate concatenated?
    # Let's inspect "10.000,000,00%10.000,00" -> 10.000,00 (Price) 0,00% (Tax) 10.000,00 (Total)
    # It seems the text extraction mashed them together. "10.000,00" "0,00%"
    
    # Try generic regex for the item line
    # ^\d+\s+(.+?)\s+(\d+)\s+([\d\.,]+)
    
    item_pattern = re.compile(r"^(\d+)\s+(.+?)\s+(\d+)\s+([\d\.,]+)")
    
    start_parsing_items = False
    for line in lines:
        if "Descripción de artículo" in line:
            start_parsing_items = True
            continue
        
        if start_parsing_items:
            if "Total" in line or "Método de pago" in line:
                break
                
            match = item_pattern.match(line.strip())
            if match:
                # Based on: 1 Acelga 1 10.000,000,00%10.000,00 ---
                # Group 1: Index (1)
                # Group 2: Desc (Acelga)
                # Group 3: Qty (1)
                # Group 4: Price/String (10.000,000,00%...)
                
                # The price part is tricky due to extraction artifact.
                # "10.000,000,00%" -> Price 10.000,00 | Tax 0,00%
                
                # Let's clean the price chunk
                raw_price_chunk = match.group(4)
                # Looking for valid price number at start formatted like 10.000,00
                # or just parse until '%'
                
                price_match = re.match(r"([\d\.,]+)", raw_price_chunk)
                price = "0"
                if price_match:
                    # In "10.000,000,00%", the first number is 10.000,00
                    # Wait, 10.000,000,00 might be 10000.00 followed by 0.00
                    # Let's assume standard format X.XXX,XX
                    # If we split by '%'
                    pass
                
                # For this POC, let's just grab the first valid number-looking string
                parts = raw_price_chunk.split('%')
                if len(parts) > 0:
                     # "10.000,000,00" -> likely "10.000,00" and "0,00" stuck together?
                     # actually "10.000,00" is price. "0,00%" is tax.
                     # "10.000,000,00" -> This looks like 10.000,00 + 0,00 ??
                     # Let's assume the first part of the string up to the last comma+2digits
                     pass
                
                # Let's rely on the structure:
                # 1 Acelga 1 10.000,000,00%10.000,00
                # Index: 1
                # Desc: Acelga
                # Qty: 1
                # Rest: 10.000,000,00%10.000,00 ---
                
                # Regex refinement
                # Expecting: \d+ (qty) \s+ (Price)(Tax)(Total)
                # We need to extract Price.
                
                # Let's just store what we found
                item = {
                    "description": match.group(2).strip(),
                    "quantity": match.group(3).strip(),
                    "raw_price": match.group(4).strip()
                }
                
                # Clean price
                # If raw_price is "10.000,000,00%..."
                # Extract first number "10.000,00"
                # Regex for currency: [\d\.]+,\d{2}
                
                price_finder = re.search(r"([\d\.]+,\d{2})", item["raw_price"])
                if price_finder:
                    item["unitPrice"] = price_finder.group(1).replace('.', '').replace(',', '.') # Convert to float friendly
                
                data["items"].append(item)

    return data

result = parse_invoice(raw_text)
print(json.dumps(result, indent=2))
