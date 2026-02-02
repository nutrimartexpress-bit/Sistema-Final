import React, { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Upload, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { extractTextFromPDF, parseInvoiceData } from '@/utils/pdfInvoiceImporter';

export default function PDFImporter({ onImport }) {
    const fileInputRef = useRef(null);
    const [loading, setLoading] = useState(false);
    const { toast } = useToast();

    const handleFileChange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (file.type !== 'application/pdf') {
            toast({
                title: "Archivo inválido",
                description: "Por favor seleccione un archivo PDF.",
                variant: "destructive"
            });
            return;
        }

        setLoading(true);
        try {
            const text = await extractTextFromPDF(file);
            const data = parseInvoiceData(text);

            if (!data.clientName && !data.ruc && data.items.length === 0) {
                throw new Error("No se pudieron encontrar datos válidos de factura en el PDF.");
            }

            onImport(data);
            toast({
                title: "Importación Exitosa",
                description: `Se han cargado datos para ${data.clientName || 'Cliente'}, ${data.items.length} ítems${data.clientAddress ? ' y dirección' : ''}.`,
                variant: "success"
            });
        } catch (error) {
            console.error(error);
            toast({
                title: "Error de Importación",
                description: "Hubo un problema al procesar el PDF: " + error.message,
                variant: "destructive"
            });
        } finally {
            setLoading(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = ''; // Reset input
            }
        }
    };

    return (
        <>
            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept=".pdf"
                className="hidden"
            />
            <Button
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
                className="gap-2 min-w-[140px] flex items-center justify-center"
            >
                <span className="flex items-center justify-center w-4 h-4 mr-1">
                    {loading ? (
                        <Loader2 key="loader" className="h-4 w-4 animate-spin" />
                    ) : (
                        <Upload key="upload" className="h-4 w-4" />
                    )}
                </span>
                {loading ? 'Procesando...' : 'Importar PDF'}
            </Button>
        </>
    );
}
