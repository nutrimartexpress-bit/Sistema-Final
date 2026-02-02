const parseInvoiceData = (text) => {
    const data = {
        clientName: '',
        ruc: '0',
        clientAddress: '',
        invoiceDate: '',
        items: [],
    };

    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

    const extractField = (labels) => {
        for (const label of labels) {
            const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const sameLineRegex = new RegExp(`(?:^|\\s)${escapedLabel}[:\\s\\.]+([^\\n]+)`, 'i');
            const exactLabelRegex = new RegExp(`(?:^|\\s)${escapedLabel}[:\\s\\.]*$`, 'i');

            for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                const match = line.match(sameLineRegex);

                if (match) {
                    let val = match[1].split(/(?:CIF|RUC|NIF|Factura|Fecha|Tel|Direc)/i)[0].trim();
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

    let rawClientValue = extractField(['Cliente', 'Razon Social', 'Señor(es)']);
    let rawRucValue = extractField(['CIF/NIF', 'R\.U\.C\.', 'RUC', 'NIF', 'ID']);

    console.log(`DEBUG: rawRucValue="${rawRucValue}", rawClientValue="${rawClientValue}"`);

    const isMostlyRuc = (str) => {
        if (!str) return false;
        const clean = str.replace(/[\s\.\-]/g, '');
        const digits = clean.replace(/[^\d]/g, '').length;
        if (digits === 0) return false;
        return digits >= clean.length * 0.6;
    };

    data.clientName = rawClientValue;
    data.ruc = isMostlyRuc(rawRucValue) ? rawRucValue : '0';

    const clientIsRuc = isMostlyRuc(rawClientValue);
    const rucIsName = rawRucValue.length > 0 && !isMostlyRuc(rawRucValue);

    if (clientIsRuc && rucIsName) {
        data.clientName = rawRucValue;
        data.ruc = rawClientValue;
    } else if (clientIsRuc && (!data.ruc || data.ruc === '0')) {
        data.ruc = rawClientValue;
        data.clientName = '';
    } else if (rucIsName && !data.clientName) {
        data.clientName = rawRucValue;
    }

    if (data.ruc === '0' || data.ruc.length < 5) {
        const globalRucMatch = text.match(/(?:CIF[\s\/]*NIF|RUC|R\.U\.C\.|NIF)[:\s\.]+([\d\.\-]{5,15})/i);
        if (globalRucMatch) data.ruc = globalRucMatch[1].trim();
    }

    if (!data.ruc || data.ruc.length < 5) data.ruc = '0';

    const dateMatch = text.match(/Fecha[:\s\.]+(\d{1,2})\s*[\/\-\.]\s*(\d{1,2})\s*[\/\-\.]\s*(\d{2,4})/i);
    if (dateMatch) {
        const day = dateMatch[1].padStart(2, '0');
        const month = dateMatch[2].padStart(2, '0');
        let year = dateMatch[3];
        if (year.length === 2) year = '20' + year;
        data.invoiceDate = `${year}-${month}-${day}`;
    }

    const addressMatch = text.match(/(?:Direcci[oó]n|Direcc|Address)[:\s\.]+([^\n]+?)(?:\s+(?:CIF|RUC|NIF|R\.U\.C\.|Factura|Fecha|Tel|$))/i);
    if (addressMatch && addressMatch[1].trim().length > 3) {
        data.clientAddress = addressMatch[1].trim();
    }

    if (!data.clientName) {
        const fallbackMatch = text.match(/(?:Raz[oó]n Social|Cliente|Se[ñn]or\(es\))[:\s\.]+([^\n]+?)(?:\s+(?:CIF|RUC|Factura|Fecha)|$)/i);
        if (fallbackMatch && fallbackMatch[1].trim().length > 2) {
            data.clientName = fallbackMatch[1].trim();
        }
    }

    // Items Parsing
    let isItemSection = false;
    const itemPattern = /^(\d+)\s+(.+?)\s+([\d\.,]+)\s+([\d\.,]+)\s+([-\d\.,%]+|---)\s+([\d\.,%]+)\s+([\d\.,]+)/;

    for (const line of lines) {
        if (line.includes("Descripción de artículo")) {
            isItemSection = true;
            continue;
        }
        if (isItemSection && (line.includes("Total") || line.includes("Página"))) {
            isItemSection = false;
            break;
        }

        if (isItemSection) {
            const match = line.match(itemPattern);
            if (match) {
                const quantity = parseFloat(match[3].replace(/\./g, '').replace(',', '.'));
                const unitPrice = parseFloat(match[4].replace(/\./g, '').replace(',', '.'));
                const description = match[2].trim();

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
        }
    }

    return data;
};

const testCases = [
    {
        name: "Standard Aronium",
        text: `
FACTURA
Cliente
Juan Perez
CIF/NIF: 80.146.837-0
Fecha: 30/1/2026
Descripción de artículo Cantidad Precio Impuesto Descuento Total
1 Acelga 1 1,00 --- 0,00% 1,00
`,
        expected: { clientName: 'Juan Perez', ruc: '80.146.837-0', invoiceDate: '2026-01-30' }
    },
    {
        name: "Swapped Aronium (RUC under Cliente)",
        text: `
FACTURA
Cliente: 80.146.837-0
CIF/NIF: Maria Lopez
Fecha: 30/1/2026
Descripción de artículo Cantidad Precio Impuesto Descuento Total
1 Acelga 1 1,00 --- 0,00% 1,00
`,
        expected: { clientName: 'Maria Lopez', ruc: '80.146.837-0', invoiceDate: '2026-01-30' }
    },
    {
        name: "Standard Aronium with Address",
        text: `
FACTURA
Cliente
alimentos funcionales eas
Dirección: Calle Falsa 123, Asunción
CIF/NIF: 80146837-0
Factura Nº: 26-200-000001
Fecha: 30/1/2026
Descripción de artículo Cantidad Precio Impuesto Descuento Total
1 Acelga 1 1,00 --- 0,00% 1,00
`,
        expected: { clientName: 'alimentos funcionales eas', ruc: '80146837-0', invoiceDate: '2026-01-30', clientAddress: 'Calle Falsa 123, Asunción' }
    },
    {
        name: "RUC with dots and short address",
        text: `
Cliente: Juan Perez
Direcc.: Av. Mariscal Lopez 555
R.U.C.: 80.146.837-0
Fecha.: 01.02.2025
Descripción de artículo Cantidad Precio Impuesto Descuento Total
1 Tomate 10 5.000,00 --- 0,00% 50.000,00
`,
        expected: { clientName: 'Juan Perez', ruc: '80.146.837-0', invoiceDate: '2025-02-01', clientAddress: 'Av. Mariscal Lopez 555' }
    }
];

let failedCount = 0;

testCases.forEach(tc => {
    console.log(`\n--- Running test: ${tc.name} ---`);
    const result = parseInvoiceData(tc.text);
    console.log("Result:", JSON.stringify({ clientName: result.clientName, ruc: result.ruc, date: result.invoiceDate, address: result.clientAddress }, null, 2));

    let failed = false;
    if (result.clientName !== tc.expected.clientName) {
        console.error(`  FAILED: clientName expected "${tc.expected.clientName}", got "${result.clientName}"`);
        failed = true;
    }
    if (result.ruc !== tc.expected.ruc) {
        console.error(`  FAILED: ruc expected "${tc.expected.ruc}", got "${result.ruc}"`);
        failed = true;
    }
    if (tc.expected.invoiceDate && result.invoiceDate !== tc.expected.invoiceDate) {
        console.error(`  FAILED: invoiceDate expected "${tc.expected.invoiceDate}", got "${result.invoiceDate}"`);
        failed = true;
    }

    if (failed) failedCount++;
    else console.log("  PASSED");
});

if (failedCount === 0) {
    console.log("\nALL TESTS PASSED");
} else {
    console.log(`\n${failedCount} TESTS FAILED`);
    process.exit(1);
}
