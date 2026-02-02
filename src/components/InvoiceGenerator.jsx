
import React, { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet';
import { useToast } from '@/components/ui/use-toast';
import InvoiceForm from '@/components/InvoiceForm';
import InvoiceItems from '@/components/InvoiceItems';
import InvoiceSummary from '@/components/InvoiceSummary';
import InvoicePreview from '@/components/InvoicePreview';
import InvoicePDF from '@/components/InvoicePDF';
import PDFPreviewModal from '@/components/PDFPreviewModal';
import InvoiceLayoutEditor, { DEFAULT_LAYOUT } from '@/components/InvoiceLayoutEditor';
import QuickProductEntry from '@/components/QuickProductEntry';
import PDFImporter from '@/components/PDFImporter';
import { pdf } from '@react-pdf/renderer';
import { motion } from 'framer-motion';
import { useRUCLookup } from '@/hooks/useRUCLookup';
import { useCaja } from '@/contexts/CajaContext';

// Helper to get local date in YYYY-MM-DD format to avoid UTC shifts
const getLocalTodayDate = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getInitialFormData = () => ({
  ruc: '0',
  clientName: 'SIN NOMBRE',
  clientPhone: '',
  clientAddress: '',
  invoiceDate: getLocalTodayDate(),
  saleCondition: 'Contado',
  seller: '',
  deliveryCost: '',
  notes: '',
  paymentMethod: 'Efectivo',
  paymentMethod2: '',
  companyName: 'My Company',
  invoiceNumber: '001',
  dueDate: '',
  vatRate: '10'
});

function InvoiceGenerator() {
  const { toast } = useToast();
  const { saveRUC } = useRUCLookup();
  const { currentSession, addTransaction } = useCaja();

  // Load data from localStorage
  const loadFromStorage = (key, defaultValue) => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) : defaultValue;
    } catch {
      return defaultValue;
    }
  };

  const [formData, setFormData] = useState(() => loadFromStorage('invoiceFormData', getInitialFormData()));

  const [items, setItems] = useState(() => loadFromStorage('invoiceItems', []));
  const [discount, setDiscount] = useState(() => loadFromStorage('invoiceDiscount', '0'));
  const [cashReceived, setCashReceived] = useState('0');

  // Layout State
  const [layout, setLayout] = useState(() => {
    const saved = loadFromStorage('invoiceLayoutCoordsV2', null);
    if (saved) {
      return { ...DEFAULT_LAYOUT, ...saved };
    }
    return DEFAULT_LAYOUT;
  });

  const [editorOpen, setEditorOpen] = useState(false);
  const [errors, setErrors] = useState({});
  const [previewOpen, setPreviewOpen] = useState(false);

  // Save to localStorage whenever data changes
  useEffect(() => {
    localStorage.setItem('invoiceFormData', JSON.stringify(formData));
  }, [formData]);

  useEffect(() => {
    localStorage.setItem('invoiceItems', JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    localStorage.setItem('invoiceDiscount', JSON.stringify(discount));
  }, [discount]);

  useEffect(() => {
    localStorage.setItem('invoiceLayoutCoordsV2', JSON.stringify(layout));
  }, [layout]);

  const validateForm = () => {
    const newErrors = {};
    if (!formData.clientName?.trim()) {
      newErrors.clientName = 'Razón Social is required';
    }
    if (!formData.invoiceDate) {
      newErrors.invoiceDate = 'Date is required';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const clearInvoiceData = () => {
    setFormData(getInitialFormData());
    setItems([]);
    setDiscount('0');
    setCashReceived('0');
    setErrors({});
  };

  const generateAndDownloadPDF = async (type) => {
    // Check if there's an active cash opening
    if (!currentSession) {
      toast({
        title: "Caja Cerrada",
        description: "Debe realizar una Apertura de Caja antes de facturar.",
        variant: "destructive",
      });
      return;
    }

    if (!validateForm()) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    if (items.length === 0) {
      toast({
        title: "No Items",
        description: "Please add at least one item",
        variant: "destructive",
      });
      return;
    }

    // Try to save RUC if valid
    if (formData.ruc && formData.ruc !== '0') {
      const saveResult = await saveRUC(formData.ruc, formData.clientName);
      if (saveResult === true) {
        toast({
          title: "Cliente Nuevo",
          description: "Se ha registrado el RUC en la base de datos.",
          variant: "success"
        });
      }
    }

    try {
      // Calculate total for cash flow
      const subtotal = items.reduce((acc, item) => {
        const qty = parseFloat(item.quantity) || 0;
        const price = parseFloat(item.unitPrice) || 0;
        const itemDiscount = parseFloat(item.discount) || 0;
        const gross = qty * price;
        return acc + (gross - (gross * (itemDiscount / 100)));
      }, 0);
      const delivery = parseFloat(formData.deliveryCost) || 0;
      const discountVal = parseFloat(discount) || 0;
      const totalAmount = subtotal + delivery - discountVal;

      // Register transaction in Cash Flow via Context
      const newTransaction = addTransaction({
        description: `${type.toUpperCase()} - ${formData.clientName}`,
        amount: totalAmount,
        type: 'income',
        paymentMethod: formData.paymentMethod || 'Efectivo',
        clientName: formData.clientName,
        invoiceNumber: formData.invoiceNumber || 'S/N',
        isManual: false
      });


      // Register in detailed Sales History for Ventas module
      const detailedSale = {
        id: newTransaction.id,
        date: formData.invoiceDate,
        time: newTransaction.time,
        clientName: formData.clientName,
        ruc: formData.ruc,
        type: type.toUpperCase(), // TICKET, INVOICE, SALE
        total: totalAmount,
        paymentMethod: formData.paymentMethod,
        items: items, // ACTUALIZACIÓN: Guardamos la lista completa de objetos (antes era solo items.length)
        status: 'Completado'
      };

      const salesHistory = JSON.parse(localStorage.getItem('salesHistory') || '[]');
      localStorage.setItem('salesHistory', JSON.stringify([detailedSale, ...salesHistory]));

      // --- ACTUALIZACIÓN DE STOCK: Descontar productos del inventario ---
      const currentProducts = JSON.parse(localStorage.getItem('products') || '[]');
      const updatedProducts = [...currentProducts];

      items.forEach(soldItem => {
        const productIdx = updatedProducts.findIndex(p => p.code === soldItem.code);
        if (productIdx > -1) {
          // Manejo de formato paraguayo (10,0 -> 10.0)
          const currentStockStr = (updatedProducts[productIdx].stock || '0').toString().replace(',', '.');
          const currentStockNum = parseFloat(currentStockStr);
          const soldQtyNum = parseFloat(soldItem.quantity) || 0;

          const newStock = Math.max(0, currentStockNum - soldQtyNum);
          // Volvemos a guardar en formato coma para consistencia si es necesario, 
          // aunque el sistema parece preferir coma o punto según el campo. 
          // Usaremos .replace('.', ',') para mantener el estilo original.
          updatedProducts[productIdx].stock = newStock.toFixed(2).replace('.', ',');
        }
      });

      localStorage.setItem('products', JSON.stringify(updatedProducts));

      // New Logic: If it's just a sale, don't generate/download PDF
      if (type === 'sale') {
        toast({
          title: "¡Venta Registrada!",
          description: "La venta se ha guardado correctamente en el sistema y caja.",
        });
        clearInvoiceData(); // Auto-reset after sale
        return;
      }

      const blob = await pdf(
        <InvoicePDF
          formData={{ ...formData, invoiceNumber: type === 'ticket' ? 'TKT-001' : 'INV-001' }}
          items={items}
          taxRate={formData.vatRate}
          discount={discount}
          layout={layout}
        />
      ).toBlob();

      const url = URL.createObjectURL(blob);

      // Open in new tab for direct printing instead of downloading
      window.open(url, '_blank');

      toast({
        title: "¡Documento Generado!",
        description: `${type.toUpperCase()} abierto en nueva pestaña para imprimir.`,
      });

      // Auto-reset after successful PDF generation/view
      clearInvoiceData();
    } catch (error) {
      console.error(error);
      toast({
        title: "Error",
        description: "Failed to generate PDF. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handlePreviewOpen = () => {
    if (items.length === 0) {
      toast({
        title: "Factura Vacía",
        description: "Agrega productos para ver la vista previa.",
        variant: "warning",
      });
      return;
    }
    setPreviewOpen(true);
  };

  const addProductFromQuickEntry = (product) => {
    // Check if product already exists in items
    const existingIndex = items.findIndex(item => item.code === product.code);

    if (existingIndex > -1) {
      // Update quantity
      const newItems = [...items];
      newItems[existingIndex].quantity = (parseFloat(newItems[existingIndex].quantity) || 0) + (product.quantity || 1);
      setItems(newItems);
      toast({
        title: "Cantidad Actualizada",
        description: `${product.description} (+${product.quantity || 1})`,
      });
    } else {
      // Add as new item
      const newItem = {
        id: Date.now(),
        code: product.code,
        quantity: product.quantity || 1,
        um: product.unit || 'Unid',
        description: product.description,
        unitPrice: parseFloat(product.retailPrice) || 0,
        discount: 0,
      };
      setItems([...items, newItem]);
      toast({
        title: "Producto Agregado",
        description: `${product.description} añadido al carrito.`,
      });
    }
  };

  const handleImportPDF = (data) => {
    setFormData(prev => ({
      ...prev,
      clientName: data.clientName || prev.clientName,
      ruc: data.ruc || prev.ruc,
      clientAddress: data.clientAddress || prev.clientAddress,
      invoiceDate: data.invoiceDate || prev.invoiceDate,
    }));

    if (data.items && data.items.length > 0) {
      setItems(data.items);
      toast({
        title: "Items Importados",
        description: "Se han reemplazado los ítems con la información del PDF."
      });
    }
  };

  return (
    <>
      <Helmet>
        <title>Generador de Facturas</title>
      </Helmet>

      <div className="min-h-screen bg-gray-50 py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1400px] mx-auto">
          {/* Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              <h1 className="text-4xl font-bold text-gray-900 mb-2">Punto de Venta</h1>
              <p className="text-gray-600">Generación de Comprobantes</p>
            </motion.div>

            <PDFImporter onImport={handleImportPDF} />
          </div>

          <div className="space-y-8">
            {/* Form Section */}
            <InvoiceForm
              formData={formData}
              setFormData={setFormData}
              errors={errors}
              onGenerateTicket={() => generateAndDownloadPDF('ticket')}
              onGenerateInvoice={() => generateAndDownloadPDF('invoice')}
              onGenerateSale={() => generateAndDownloadPDF('sale')}
              onPreview={handlePreviewOpen}
              onEditLayout={() => setEditorOpen(true)}
            />

            <div className="grid grid-cols-1 gap-8">
              {/* Items & Summary */}
              <div className="space-y-6">
                <QuickProductEntry onAddProduct={addProductFromQuickEntry} />

                <InvoiceItems
                  items={items}
                  setItems={setItems}
                  errors={errors}
                  defaultUnitPrice={formData.unitPrice}
                />
                <InvoiceSummary
                  items={items}
                  vatRate={formData.vatRate}
                  discount={discount}
                  setDiscount={setDiscount}
                  cashReceived={cashReceived}
                  setCashReceived={setCashReceived}
                />
              </div>
            </div>

            {/* Live Preview Section (Always visible for editing feedback loop) */}
            <div className="bg-white p-6 rounded-lg shadow-sm">
              <h2 className="text-lg font-semibold mb-4 text-gray-800">Vista Previa de Diseño (IVA Incluido)</h2>
              <InvoicePreview
                formData={formData}
                items={items}
                taxRate={formData.vatRate}
                discount={discount}
                layout={layout}
              />
            </div>
          </div>
        </div>
      </div>

      {/* PDF Preview Modal */}
      <PDFPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        invoiceData={{
          formData,
          items,
          taxRate: formData.vatRate,
          discount,
          layout
        }}
      />

      {/* Layout Editor Modal */}
      <InvoiceLayoutEditor
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        currentLayout={layout}
        onGeneratePreview={() => {
          handlePreviewOpen();
        }}
        onSave={(newLayout) => {
          setLayout(newLayout);
          toast({
            title: "Diseño Actualizado",
            description: "Las nuevas coordenadas se han guardado.",
          });
        }}
      />
    </>
  );
}

export default InvoiceGenerator;
