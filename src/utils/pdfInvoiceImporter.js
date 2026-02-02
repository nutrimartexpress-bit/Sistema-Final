import * as pdfjsLib from 'pdfjs-dist';

// Use a more robust way to load the worker in Vite
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
).toString();

export const extractTextFromPDF = async (file) => {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = '';

        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();

            // Group items by their vertical position (y-coordinate) with 5px tolerance
            const linesMap = {};
            textContent.items.forEach((item) => {
                const y = item.transform[5];
                let foundY = null;

                // Find if there's an existing line within 5px tolerance
                for (const existingY of Object.keys(linesMap)) {
                    if (Math.abs(y - parseFloat(existingY)) < 5) {
                        foundY = existingY;
                        break;
                    }
                }

                if (foundY !== null) {
                    linesMap[foundY].push(item);
                } else {
                    linesMap[y] = [item];
                }
            });

            // Sort Y coordinates descending (top to bottom)
            const sortedY = Object.keys(linesMap).sort((a, b) => parseFloat(b) - parseFloat(a));

            sortedY.forEach((y) => {
                // Sort items in the same line by horizontal position (x-coordinate)
                const lineItems = linesMap[y].sort((a, b) => a.transform[4] - b.transform[4]);
                const lineText = lineItems.map((item) => item.str.trim()).filter(s => s.length > 0).join(' ');
                if (lineText) fullText += lineText + '\n';
            });
        }

        return fullText;
    } catch (error) {
        console.error("Error extracting text from PDF:", error);
        throw new Error("No se pudo leer el contenido del PDF. Verifique que el archivo no esté protegido.");
    }
};

export const parseInvoiceData = (text) => {
    const data = {
        clientName: '',
        ruc: '0',
        clientAddress: '',
        invoiceDate: '',
        items: [],
    };

    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

    // Basic Header Parsing
    const extractField = (labels) => {
        for (const label of labels) {
            const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const sameLineRegex = new RegExp(`(?:^|\\s)${escapedLabel}[:\\s\\.]+([^\\n]+)`, 'i');
            const exactLabelRegex = new RegExp(`(?:^|\\s)${escapedLabel}[:\\s\\.]*$`, 'i');

            for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                const match = line.match(sameLineRegex);

                if (match) {
                    let val = match[1].split(/(?:CIF|RUC|NIF|Factura|Fecha|Tel|Direc|Address)/i)[0].trim();
                    if (val.length > 1) return val;
                }

                if (exactLabelRegex.test(line)) {
                    if (i + 1 < lines.length) {
                        const nextLine = lines[i + 1].trim();
                        if (nextLine && !nextLine.includes(':') && !nextLine.includes('/') && nextLine.length > 2) {
                            return nextLine;
                        }
                    }
                }
            }
        }
        return '';
    };

    // Debug extracted text (will help user see what's going on)
    console.log("DEBUG: Extracted text from PDF:\n", text);

    // 1. Column Separator Logic (Specific for Aronium layout)
    // Aronium PDFs often merge the "Client" column (Left) and "Invoice" column (Right) 
    // when extracting text line by line. We need to strip the Right side labels.
    const rightSideLabels = ['Factura', 'Fecha', 'Vencimiento', 'Estado del pago', 'Página', 'Pág', 'Vence'];

    const isolateLeftSide = (line) => {
        if (!line) return '';
        let result = line;
        for (const label of rightSideLabels) {
            // Find the label preceded by at least one space to avoid matching inside words
            const regex = new RegExp(`\\s+${label}.*`, 'i');
            result = result.replace(regex, '');
        }
        return result.trim();
    };

    // 2. Contextual Block Parsing (Primary Strategy)
    let clientBlockIndex = -1;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim().toLowerCase();
        // Match "Cliente" block, avoiding the company's own header (which might also have these keywords)
        if ((line === 'cliente' || line === 'customer' || line.startsWith('cliente ')) && i > 3) {
            clientBlockIndex = i;
            break;
        }
    }

    if (clientBlockIndex !== -1) {
        // Name is usually in the NEXT line, on the left side
        if (clientBlockIndex + 1 < lines.length) {
            const potentialNameLine = lines[clientBlockIndex + 1];
            const name = isolateLeftSide(potentialNameLine);
            if (name.length > 2 && !name.includes(':') && !name.includes('/') && !name.match(/^\d+$/)) {
                data.clientName = name;
            }
        }

        // RUC is usually in Line N+2 or N+1, on the left side
        for (let j = clientBlockIndex; j < Math.min(clientBlockIndex + 4, lines.length); j++) {
            const leftPart = isolateLeftSide(lines[j]);
            const rucMatch = leftPart.match(/(?:CIF[\s\/]*NIF|RUC|R\.U\.C\.|NIF|ID|Tax ID)[:\s\.]+([\d\.\-]{5,15})/i);
            if (rucMatch) {
                data.ruc = rucMatch[1].trim();
                break;
            }
        }
    }


    // 2. Fallbacks if contextual parsing didn't find everything
    if (!data.clientName) {
        data.clientName = extractField(['Cliente', 'Razon Social', 'Señor(es)', 'Customer']);
    }

    if (data.ruc === '0' || data.ruc.length < 5) {
        const rawRucValue = extractField(['CIF/NIF', 'R\.U\.C\.', 'RUC', 'NIF', 'ID', 'Tax ID']);

        const isMostlyRuc = (str) => {
            if (!str) return false;
            const clean = str.replace(/[\s\.\-]/g, '');
            const digits = clean.replace(/[^\d]/g, '').length;
            if (digits === 0) return false;
            return digits >= clean.length * 0.6;
        };

        data.ruc = isMostlyRuc(rawRucValue) ? rawRucValue : '0';

        // Check for swapped values if we used fallbacks
        const clientIsRuc = isMostlyRuc(data.clientName);
        const rucIsName = rawRucValue.length > 0 && !isMostlyRuc(rawRucValue);

        if (clientIsRuc && rucIsName) {
            const temp = data.clientName;
            data.clientName = rawRucValue;
            data.ruc = temp;
        } else if (clientIsRuc && (data.ruc === '0' || data.ruc.length < 5)) {
            data.ruc = data.clientName;
            data.clientName = '';
        } else if (rucIsName && !data.clientName) {
            data.clientName = rawRucValue;
        }
    }

    // Final global RUC search as last resort (often found in small text)
    if (data.ruc === '0' || data.ruc.length < 5) {
        const globalRucMatch = text.match(/(?:CIF[\s\/]*NIF|RUC|R\.U\.C\.|NIF)[:\s\.]+([\d\.\-]{5,15})/i);
        if (globalRucMatch) data.ruc = globalRucMatch[1].trim();
    }

    if (!data.ruc || data.ruc.length < 5) data.ruc = '0';

    // Date Parsing
    const dateMatch = text.match(/(?:Fecha|Date)[:\s\.]+(\d{1,2})\s*[\/\-\.]\s*(\d{1,2})\s*[\/\-\.]\s*(\d{2,4})/i);
    if (dateMatch) {
        const day = dateMatch[1].padStart(2, '0');
        const month = dateMatch[2].padStart(2, '0');
        let year = dateMatch[3];
        if (year.length === 2) year = '20' + year;
        data.invoiceDate = `${year}-${month}-${day}`;
    }

    // Address extraction
    const addressMatch = text.match(/(?:Direcci[oó]n|Direcc|Address)[:\s\.]+([^\n]+?)(?:\s+(?:CIF|RUC|NIF|R\.U\.C\.|Factura|Fecha|Tel|Email|$))/i);
    if (addressMatch && addressMatch[1].trim().length > 3) {
        data.clientAddress = addressMatch[1].trim();
    }

    // Fallback if client name still empty
    if (!data.clientName) {
        const fallbackMatch = text.match(/(?:Raz[oó]n Social|Cliente|Se[ñn]or\(es\))[:\s\.]+(.+?)(?:\s+(?:CIF|RUC|Factura|Fecha)|$)/i);
        if (fallbackMatch && fallbackMatch[1].trim().length > 2) {
            data.clientName = fallbackMatch[1].trim();
        }
    }

    // Items Parsing
    let isItemSection = false;

    // Improved header detection (case insensitive and more variations)
    const itemHeaders = [
        "Descripción de artículo",
        "Descripcion de articulo",
        "Descripción",
        "Descripcion",
        "ARTÍCULO",
        "PRODUCTO",
        "ITEM"
    ];

    // More flexible item pattern: index optional, some columns optional
    // We prioritize getting Description, Quantity and a "Price Chunk" which we will then clean
    // This handles "1 Acelga 1 10.000,000,00%10.000,00"
    const itemPattern = /^(\d+\s+)?(.+?)\s+([\d\.,]+)\s+([\d\.,]+.*)/;

    for (const line of lines) {
        const upperLine = line.toUpperCase();

        if (itemHeaders.some(h => upperLine.includes(h.toUpperCase()))) {
            isItemSection = true;
            continue;
        }

        if (isItemSection && (upperLine.includes("TOTAL") || upperLine.includes("PÁGINA") || upperLine.includes("PAGINA") || upperLine.includes("SUBTOTAL"))) {
            if (data.items.length > 0) {
                isItemSection = false;
                break;
            }
        }

        if (isItemSection) {
            const match = line.match(itemPattern);
            if (match && match[3] && match[4]) {
                try {
                    // match[3] is Quantity
                    // match[4] is the rest of the line starting with Price
                    const quantity = parseFloat(match[3].replace(/\./g, '').replace(',', '.'));

                    // Extract the first valid price from the chunk (e.g., "10.000,00" from "10.000,000,00%...")
                    // A valid price in Aronium is usually dots for thousands and comma for 2-digit decimals
                    const priceChunk = match[4];
                    const priceMatch = priceChunk.match(/([\d\.]{1,15},\d{2})/);

                    let unitPrice;
                    if (priceMatch) {
                        unitPrice = parseFloat(priceMatch[1].replace(/\./g, '').replace(',', '.'));
                    } else {
                        // Fallback: just take the first block of digits/dots/commas
                        const simplePriceMatch = priceChunk.match(/([\d\.,]+)/);
                        if (simplePriceMatch) {
                            unitPrice = parseFloat(simplePriceMatch[1].replace(/\./g, '').replace(',', '.'));
                        }
                    }

                    const description = match[2].trim();

                    if (!isNaN(quantity) && !isNaN(unitPrice) && description.length > 1) {
                        data.items.push({
                            id: Date.now() + Math.random(),
                            code: `IMP-${data.items.length + 1}`,
                            quantity: quantity,
                            description: description,
                            unitPrice: unitPrice,
                            discount: 0,
                            um: 'Unid'
                        });
                    }
                } catch (e) {
                    console.warn("Error parsing item line:", line, e);
                }
            }
        }
    }


    return data;
};

