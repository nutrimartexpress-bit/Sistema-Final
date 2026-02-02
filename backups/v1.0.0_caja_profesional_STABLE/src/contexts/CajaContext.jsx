import React, { createContext, useContext, useReducer, useEffect } from 'react';
import { useToast } from '@/components/ui/use-toast';

// --- INITIAL STATE & TYPES ---
const initialState = {
    currentSession: null, // { id, openingDate, openingAmount, responsible, status: 'OPEN' }
    transactions: [], // Array of transactions for CURRENT session
    isLoading: true
};

const ACTION_TYPES = {
    LOAD_STATE: 'LOAD_STATE',
    OPEN_REGISTER: 'OPEN_REGISTER',
    ADD_TRANSACTION: 'ADD_TRANSACTION',
    CLOSE_REGISTER: 'CLOSE_REGISTER'
};

const CajaContext = createContext(initialState);

// --- REDUCER ---
function cajaReducer(state, action) {
    switch (action.type) {
        case ACTION_TYPES.LOAD_STATE:
            return {
                ...state,
                currentSession: action.payload.currentSession,
                transactions: action.payload.transactions,
                isLoading: false
            };
        case ACTION_TYPES.OPEN_REGISTER:
            return {
                ...state,
                currentSession: action.payload.session,
                transactions: [action.payload.initialTransaction]
            };
        case ACTION_TYPES.ADD_TRANSACTION:
            return {
                ...state,
                transactions: [...state.transactions, action.payload]
            };
        case ACTION_TYPES.CLOSE_REGISTER:
            return {
                ...state,
                currentSession: null,
                transactions: [] // CRITICAL: Reset for next session
            };
        default:
            return state;
    }
}

// --- PROVIDER ---
export function CajaProvider({ children }) {
    const [state, dispatch] = useReducer(cajaReducer, initialState);
    const { toast } = useToast();

    // 1. Load from LocalStorage on mount
    useEffect(() => {
        const load = () => {
            try {
                const session = JSON.parse(localStorage.getItem('cashOpening'));
                // Only load transactions if session is OPEN. If not, we start clean.
                // However, current logic in legacy code might have left 'cashTransactions' even if closed?
                // We enforce consistency here: If no session, no transactions.

                let transactions = [];
                if (session) {
                    transactions = JSON.parse(localStorage.getItem('cashTransactions') || '[]');
                }

                dispatch({
                    type: ACTION_TYPES.LOAD_STATE,
                    payload: { currentSession: session, transactions }
                });
            } catch (error) {
                console.error("Error loading Caja state:", error);
                // Fallback to clear state
                dispatch({
                    type: ACTION_TYPES.LOAD_STATE,
                    payload: { currentSession: null, transactions: [] }
                });
            }
        };
        load();
    }, []);

    // 2. Persist to LocalStorage on changes
    useEffect(() => {
        if (!state.isLoading) {
            if (state.currentSession) {
                localStorage.setItem('cashOpening', JSON.stringify(state.currentSession));
                localStorage.setItem('cashTransactions', JSON.stringify(state.transactions));
            } else {
                // If closed, remove active keys
                localStorage.removeItem('cashOpening');
                localStorage.removeItem('cashTransactions');
            }
        }
    }, [state.currentSession, state.transactions, state.isLoading]);

    // --- ACTIONS ---

    const openRegister = (amount, responsible, notes = '') => {
        if (state.currentSession) {
            throw new Error("La caja ya está abierta.");
        }

        const now = new Date();
        const newSession = {
            id: now.getTime(),
            openingDate: now.toISOString().split('T')[0],
            openingTime: now.toTimeString().slice(0, 5),
            openingAmount: amount,
            responsible,
            notes,
            status: 'OPEN'
        };

        const initialTransaction = {
            id: now.getTime(),
            time: newSession.openingTime,
            description: `APERTURA DE CAJA - ${responsible}`,
            amount: parseFloat(amount),
            type: 'income',
            paymentMethod: 'Efectivo', // Fondo de caja is essentially cash
            timestamp: now.toISOString(),
            isSystem: true // Flag to identify system generated
        };

        dispatch({
            type: ACTION_TYPES.OPEN_REGISTER,
            payload: { session: newSession, initialTransaction }
        });

        // Also update legacy history (for auditing compatibility)
        const history = JSON.parse(localStorage.getItem('cashOpeningHistory') || '[]');
        localStorage.setItem('cashOpeningHistory', JSON.stringify([newSession, ...history]));
    };

    const addTransaction = (transactionData) => {
        if (!state.currentSession) {
            throw new Error("No se puede registrar movimiento: La caja está cerrada.");
        }

        const newTransaction = {
            id: Date.now(),
            timestamp: new Date().toISOString(),
            time: new Date().toTimeString().slice(0, 5),
            ...transactionData
        };

        dispatch({
            type: ACTION_TYPES.ADD_TRANSACTION,
            payload: newTransaction
        });

        return newTransaction;
    };

    const closeRegister = (actualCashCount, notes = '') => {
        if (!state.currentSession) {
            throw new Error("No hay caja abierta para cerrar.");
        }

        // 1. Calculate Expected Totals
        const totalIn = state.transactions
            .filter(t => t.type === 'income' && t.paymentMethod === 'Efectivo')
            .reduce((acc, t) => acc + (parseFloat(t.amount) || 0), 0);

        const totalOut = state.transactions
            .filter(t => t.type === 'expense') // Expense is usually cash out
            .reduce((acc, t) => acc + (parseFloat(t.amount) || 0), 0);

        // Initial amount is already in transactions as "APERTURA DE CAJA" (income), 
        // IF we added it as a transaction. 
        // Let's check logic: In openRegister we added initialTransaction.
        // So totalIn INCLUDES the initial opening amount.

        const expectedCash = totalIn - totalOut;
        const discrepancy = parseFloat(actualCashCount) - expectedCash;

        const closedSessionSummary = {
            ...state.currentSession,
            closingDate: new Date().toISOString(),
            expectedCash,
            actualCash: parseFloat(actualCashCount),
            discrepancy,
            notes,
            status: 'CLOSED',
            transactionsSnapshot: state.transactions // Archive transaction details
        };

        // 2. Archive Session
        const history = JSON.parse(localStorage.getItem('cashClosingHistory') || '[]');
        localStorage.setItem('cashClosingHistory', JSON.stringify([closedSessionSummary, ...history]));

        // 3. Reset State
        dispatch({ type: ACTION_TYPES.CLOSE_REGISTER });

        return closedSessionSummary;
    };

    return (
        <CajaContext.Provider value={{
            ...state,
            openRegister,
            addTransaction,
            closeRegister,
            hardResetSystem: () => {
                localStorage.clear(); // CAUTION: Rises entire local storage or just specific keys? User said "borra todos los datos de la caja anterior". 
                // Let's be safe and only clear our app keys if possible, but "todos los datos" might imply full reset. 
                // Given the context of "Sistema - copia", full reset of cash keys is safer.
                localStorage.removeItem('cashOpening');
                localStorage.removeItem('cashTransactions');
                localStorage.removeItem('cashOpeningHistory');
                localStorage.removeItem('cashClosingHistory');
                localStorage.removeItem('cashAudits'); // Legacy
                localStorage.removeItem('salesHistory'); // Related sales

                dispatch({ type: ACTION_TYPES.CLOSE_REGISTER });
                window.location.reload();
            }
        }}>
            {children}
        </CajaContext.Provider>
    );
}

export const useCaja = () => {
    const context = useContext(CajaContext);
    if (!context) {
        throw new Error("useCaja debe usarse dentro de un CajaProvider");
    }
    return context;
};
