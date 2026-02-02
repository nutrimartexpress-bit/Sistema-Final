import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    TrendingUp,
    ArrowUpCircle,
    ArrowDownCircle,
    Search,
    Save,
    X,
    AlertTriangle,
    Trash2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { useCaja } from '@/contexts/CajaContext';

function CashFlow() {
    const { toast } = useToast();
    const { currentSession, transactions, addTransaction } = useCaja();

    // Local state for UI forms only. Data comes from Context.
    const [isAdding, setIsAdding] = useState(false);
    const [newMovement, setNewMovement] = useState({ type: 'income', description: '', amount: '' });

    // Helper functions
    const fmt = (val) => new Intl.NumberFormat('es-PY').format(val);

    // If no session, show empty state or block
    if (!currentSession) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="text-center p-8 bg-white rounded-xl shadow-lg border border-red-100 max-w-md">
                    <AlertTriangle className="w-16 h-16 text-red-400 mx-auto mb-4" />
                    <h2 className="text-2xl font-black text-gray-800 uppercase mb-2">Caja Cerrada</h2>
                    <p className="text-gray-500 mb-6">No hay una sesión de caja activa. Debe realizar una apertura para ver o registrar movimientos.</p>
                </div>
            </div>
        );
    }

    const handleAddMovement = () => {
        if (!newMovement.description || !newMovement.amount) {
            toast({ title: "Error", description: "Descripción y monto son obligatorios.", variant: "destructive" });
            return;
        }

        try {
            addTransaction({
                type: newMovement.type,
                description: newMovement.description.toUpperCase(),
                amount: parseFloat(newMovement.amount),
                paymentMethod: 'Efectivo', // Manual movements usually cash
                isManual: true
            });

            setIsAdding(false);
            setNewMovement({ type: 'income', description: '', amount: '' });
            toast({ title: "Movimiento registrado", description: "Registro guardado correctamente." });
        } catch (error) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        }
    };

    // Calculations based on Context Transactions
    // Note: transactions includes the initial Opening transaction if we implemented it that way.
    // In CajaContext, we added 'APERTURA DE CAJA' as a transaction.

    const totalIn = transactions
        .filter(t => t.type === 'income')
        .reduce((acc, t) => acc + (parseFloat(t.amount) || 0), 0);

    const totalOut = transactions
        .filter(t => t.type === 'expense')
        .reduce((acc, t) => acc + (parseFloat(t.amount) || 0), 0);

    const currentCashBalance = totalIn - totalOut;
    // Since initial amount is a transaction, simply In - Out is the balance.

    return (
        <div className="min-h-screen bg-gray-50 py-8 px-4 sm:px-6 lg:px-8 italic font-bold">
            <div className="max-w-6xl mx-auto">
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-2">
                            <TrendingUp className="w-8 h-8 text-green-600" />
                            Flujo de Caja
                        </h1>
                        <p className="text-gray-600">Sesión iniciada por: <span className="text-blue-600">{currentSession.responsible}</span> a las {currentSession.openingTime}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-2 font-black uppercase text-xs"
                            onClick={() => { setIsAdding(true); setNewMovement({ ...newMovement, type: 'income' }); }}
                        >
                            <ArrowUpCircle className="w-4 h-4" />
                            Nuevo Ingreso
                        </Button>
                        <Button
                            className="bg-red-600 hover:bg-red-700 text-white flex items-center gap-2 font-black uppercase text-xs"
                            onClick={() => { setIsAdding(true); setNewMovement({ ...newMovement, type: 'expense' }); }}
                        >
                            <ArrowDownCircle className="w-4 h-4" />
                            Nuevo Egreso
                        </Button>
                    </div>
                </div>

                {/* Manual Entry Form */}
                <AnimatePresence>
                    {isAdding && (
                        <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="bg-white p-6 rounded-xl shadow-md border border-gray-100 mb-8 overflow-hidden"
                        >
                            <div className="flex items-center justify-between mb-4">
                                <h3 className={`text-sm font-black uppercase tracking-widest ${newMovement.type === 'income' ? 'text-emerald-700' : 'text-red-700'}`}>
                                    Registrar {newMovement.type === 'income' ? 'Ingreso de Efectivo' : 'Egreso / Pago'}
                                </h3>
                                <button onClick={() => setIsAdding(false)} className="text-gray-400 hover:text-gray-600">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="md:col-span-2">
                                    <label className="text-[10px] uppercase text-gray-400 block mb-1">Concepto / Descripción</label>
                                    <input
                                        type="text"
                                        placeholder="Ej: Aporte extra, Compra de insumos..."
                                        className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm italic"
                                        value={newMovement.description}
                                        onChange={(e) => setNewMovement({ ...newMovement, description: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] uppercase text-gray-400 block mb-1">Monto (Gs.)</label>
                                    <input
                                        type="number"
                                        placeholder="0"
                                        className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm font-black text-blue-800"
                                        value={newMovement.amount}
                                        onChange={(e) => setNewMovement({ ...newMovement, amount: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="mt-4 flex justify-end">
                                <Button className={`font-black uppercase tracking-widest ${newMovement.type === 'income' ? 'bg-emerald-600' : 'bg-red-600'}`} onClick={handleAddMovement}>
                                    <Save className="w-4 h-4 mr-2" />
                                    Confirmar Registro
                                </Button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8 text-center md:text-left">
                    <motion.div whileHover={{ scale: 1.02 }} className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-green-500">
                        <div className="text-[9px] font-black text-gray-400 uppercase mb-1">Entradas Totales</div>
                        <div className="text-xl font-bold text-green-700">{fmt(totalIn)} Gs.</div>
                        <div className="text-[10px] text-green-500 mt-2 italic">Incluye fondo inicial</div>
                    </motion.div>

                    <motion.div whileHover={{ scale: 1.02 }} className="bg-white p-6 rounded-xl shadow-sm border-l-4 border-red-400">
                        <div className="text-[9px] font-black text-gray-400 uppercase mb-1">Salidas / Gastos</div>
                        <div className="text-xl font-bold text-red-600">{fmt(totalOut)} Gs.</div>
                    </motion.div>

                    <motion.div whileHover={{ scale: 1.05 }} className="bg-gradient-to-br from-blue-600 to-indigo-700 p-6 rounded-xl shadow-xl border-l-4 border-blue-900 text-white">
                        <div className="text-[9px] font-black uppercase mb-1 opacity-80">Saldo en Caja (Teórico)</div>
                        <div className="text-2xl font-black">{fmt(currentCashBalance)} Gs.</div>
                        <div className="text-[10px] mt-2 font-bold uppercase tracking-tighter">Disponible ahora</div>
                    </motion.div>
                </div>

                {/* Transaction Table */}
                <div className="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-100 italic">
                    <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                        <h2 className="font-bold text-gray-800 uppercase text-xs tracking-widest">Movimientos de la Sesión</h2>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="bg-gray-50 text-gray-400 text-[10px] uppercase font-bold tracking-tight">
                                    <th className="px-6 py-4">Hora</th>
                                    <th className="px-6 py-4">Concepto</th>
                                    <th className="px-6 py-4">Método</th>
                                    <th className="px-6 py-4 text-right">Importe</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {transactions.length === 0 ? (
                                    <tr>
                                        <td colSpan="4" className="px-6 py-12 text-center text-gray-400 text-sm italic">
                                            Sin movimientos registrados.
                                        </td>
                                    </tr>
                                ) : (
                                    [...transactions].reverse().map((t) => (
                                        <tr key={t.id} className="hover:bg-gray-50/50 transition-colors">
                                            <td className="px-6 py-4 text-xs text-gray-400 font-mono italic">{t.time}</td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-2">
                                                    <div className={`p-1 rounded-full ${t.type === 'income' ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                                                        {t.type === 'income' ? <ArrowUpCircle className="w-3 h-3" /> : <ArrowDownCircle className="w-3 h-3" />}
                                                    </div>
                                                    <span className="text-sm text-gray-700 font-black italic">{t.description}</span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 italic">
                                                <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${t.paymentMethod === 'Efectivo'
                                                    ? 'bg-emerald-100 text-emerald-700'
                                                    : 'bg-orange-100 text-orange-700'
                                                    }`}>
                                                    {t.paymentMethod || 'Efectivo'}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                <span className={`text-sm font-black italic ${t.type === 'income' ? 'text-emerald-700' : 'text-red-700'}`}>
                                                    {t.type === 'income' ? '+' : '-'} {fmt(t.amount)} Gs.
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default CashFlow;
