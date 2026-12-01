import { API_BASE_URL } from '../config';
import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Search,
  Building2,
  ArrowDownLeft,
  ArrowUpRight,
  X,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Edit2
} from 'lucide-react';
import { UserSession } from '../types';
import SlideOverDrawer from './common/SlideOverDrawer';
import CustomSelect from './common/CustomSelect';
import CustomUnitSelect, { saveCustomUnit } from './common/CustomUnitSelect';
import TablePagination, { usePagination } from './common/TablePagination';

interface StockSummaryItem {
  companyId: string;
  companyName: string;
  currentBalance: number;
  lastUpdated: string | null;
  receiptsCount: number;
  challansCount: number;
}

interface MaterialOption {
  id: string;
  productName: string;
  productNumber?: string | null;
  drawingNumber?: string | null;
  partNumber?: string | null;
  hsnSacCode: string;
  rate: string | number;
  gstRate: string | number;
  uom: string;
  companyId?: string | null;
  company?: { id: string; name: string } | null;
  isActive: boolean;
}

interface RawMaterialReceipt {
  id: string;
  receiptDate: string;
  materialId?: string | null;
  materialName: string;
  productNumber?: string | null;
  drawingNumber?: string | null;
  partNumber?: string | null;
  hsnSacCode?: string | null;
  rate?: string | number;
  gstRate?: string | number;
  gstAmount?: string | number;
  totalAmount?: string | number;
  quantity: string | number;
  uom: string;
  challanNumber?: string | null;
  vehicleNumber?: string | null;
  remarks?: string | null;
  company: {
    id: string;
    name: string;
  };
}

interface InwardDCItem {
  id: string;
  challanNumber: string;
  materialId: string;
  companyId: string;
  materialName: string;
  productNumber: string;
  drawingNumber: string;
  partNumber: string;
  hsnSacCode: string;
  uom: string;
  rate: number;
  gstRate: number;
  quantity: string;
  vehicleNumber: string;
  remarks: string;
}

interface StockLedgerEntry {
  id: string;
  transactionDate: string;
  movementType: string;
  quantityIn: string | number;
  quantityOut: string | number;
  balance: string | number;
  remarks?: string | null;
  company: {
    name: string;
  };
}

interface StockManagerProps {
  session: UserSession;
}

export default function StockManager({ session }: StockManagerProps) {
  const [activeSubTab, setActiveSubTab] = useState<'receipts' | 'ledger'>('receipts');
  const [_summaries, setSummaries] = useState<StockSummaryItem[]>([]);
  const [receipts, setReceipts] = useState<RawMaterialReceipt[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<StockLedgerEntry[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [selectedCompanyBalance, setSelectedCompanyBalance] = useState<number>(0);
  const [companies, setCompanies] = useState<Array<{ id: string; name: string }>>([]);
  const [materials, setMaterials] = useState<MaterialOption[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);

  // Modal States
  const [inwardModalOpen, setInwardModalOpen] = useState(false);
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [editingReceiptId, setEditingReceiptId] = useState<string | null>(null);

  const createDefaultDCItem = (seed?: Partial<InwardDCItem>): InwardDCItem => ({
    id: `dc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    challanNumber: '',
    materialId: '',
    companyId: seed?.companyId || '',
    materialName: '',
    productNumber: '',
    drawingNumber: '',
    partNumber: '',
    hsnSacCode: '',
    uom: '',
    rate: 0,
    gstRate: 18,
    quantity: '',
    vehicleNumber: seed?.vehicleNumber || '',
    remarks: '',
  });

  // Inward Multi-DC Form State
  const [inwardItems, setInwardItems] = useState<InwardDCItem[]>([createDefaultDCItem()]);

  // Adjust Form State - Start empty by default
  const [adjustForm, setAdjustForm] = useState({
    companyId: '',
    movementType: '',
    quantityOut: '',
    uom: '',
    remarks: '',
  });

  const [formError, setFormError] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Fetch summaries, companies and materials on mount
  useEffect(() => {
    fetchStockSummary();
    fetchReceipts();
    fetchMaterials();
  }, []);

  const fetchMaterials = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/materials`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json();
      if (res.ok && data.materials) {
        setMaterials(data.materials.filter((m: MaterialOption) => m.isActive));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchStockSummary = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/stock/summary`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json();
      if (res.ok && data.summary) {
        setSummaries(data.summary);
        setCompanies(data.summary.map((s: StockSummaryItem) => ({ id: s.companyId, name: s.companyName })));
        if (data.summary.length > 0 && !selectedCompanyId) {
          setSelectedCompanyId(data.summary[0].companyId);
          fetchLedger(data.summary[0].companyId);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchReceipts = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/stock/receipts`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json();
      if (res.ok && data.receipts) {
        setReceipts(data.receipts);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchLedger = async (companyId: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/stock/ledger?companyId=${companyId}`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json();
      if (res.ok && data.ledger) {
        setLedgerEntries(data.ledger);
        setSelectedCompanyBalance(data.currentBalance || 0);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCompanySelectForLedger = (id: string) => {
    setSelectedCompanyId(id);
    fetchLedger(id);
  };

  const handleInwardMaterialChange = (index: number, matId: string) => {
    const mat = materials.find((m) => m.id === matId);
    setInwardItems((prev) => {
      const updated = [...prev];
      if (!mat) {
        updated[index] = {
          ...updated[index],
          materialId: '',
          materialName: '',
          productNumber: '',
          drawingNumber: '',
          partNumber: '',
          hsnSacCode: '',
          uom: '',
          rate: 0,
          gstRate: 18,
        };
      } else {
        updated[index] = {
          ...updated[index],
          materialId: mat.id,
          companyId: mat.companyId || updated[index].companyId,
          materialName: mat.productName,
          productNumber: mat.productNumber || '',
          drawingNumber: mat.drawingNumber || '',
          partNumber: mat.partNumber || '',
          hsnSacCode: mat.hsnSacCode || '',
          uom: mat.uom || 'nos',
          rate: Number(mat.rate || 0),
          gstRate: Number(mat.gstRate ?? 18),
        };
      }
      return updated;
    });
  };

  const updateInwardField = (index: number, field: keyof InwardDCItem, val: any) => {
    setInwardItems((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: val };
      return updated;
    });
  };

  const addInwardDCRow = () => {
    const last = inwardItems[inwardItems.length - 1];
    setInwardItems((prev) => [...prev, createDefaultDCItem(last)]);
  };

  const removeInwardDCRow = (index: number) => {
    if (inwardItems.length <= 1) return;
    setInwardItems((prev) => prev.filter((_, i) => i !== index));
  };

  const openEditReceipt = (rec: RawMaterialReceipt) => {
    setEditingReceiptId(rec.id);
    setInwardItems([
      {
        id: rec.id,
        challanNumber: rec.challanNumber || '',
        materialId: rec.materialId || '',
        companyId: rec.company.id,
        materialName: rec.materialName,
        productNumber: rec.productNumber || '',
        drawingNumber: rec.drawingNumber || '',
        partNumber: rec.partNumber || '',
        hsnSacCode: rec.hsnSacCode || '',
        uom: rec.uom || 'nos',
        rate: Number(rec.rate || 0),
        gstRate: Number(rec.gstRate ?? 18),
        quantity: rec.quantity.toString(),
        vehicleNumber: rec.vehicleNumber || '',
        remarks: rec.remarks || '',
      },
    ]);
    setFormError(null);
    setInwardModalOpen(true);
  };

  const handleInwardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (let i = 0; i < inwardItems.length; i++) {
      const it = inwardItems[i];
      const prefix = inwardItems.length > 1 ? `DC #${i + 1}: ` : '';
      if (!it.challanNumber.trim()) {
        setFormError(`${prefix}Customer DC Number is required.`);
        return;
      }
      if (!it.materialId && !it.materialName.trim()) {
        setFormError(`${prefix}Please select a material.`);
        return;
      }
      if (!it.companyId) {
        setFormError(`${prefix}Please select a customer company.`);
        return;
      }
      if (!it.quantity || parseFloat(it.quantity) <= 0) {
        setFormError(`${prefix}Quantity must be greater than 0.`);
        return;
      }
    }

    try {
      setFormError(null);

      if (editingReceiptId) {
        const it = inwardItems[0];
        const res = await fetch(`${API_BASE_URL}/api/stock/receipts/${editingReceiptId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({
            companyId: it.companyId,
            materialId: it.materialId || undefined,
            materialName: it.materialName,
            productNumber: it.productNumber || undefined,
            drawingNumber: it.drawingNumber || undefined,
            partNumber: it.partNumber || undefined,
            hsnSacCode: it.hsnSacCode || undefined,
            rate: it.rate,
            gstRate: it.gstRate,
            uom: it.uom || 'nos',
            quantity: parseFloat(it.quantity),
            challanNumber: it.challanNumber,
            vehicleNumber: it.vehicleNumber || undefined,
            remarks: it.remarks || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to update receipt');
        setNotification({ type: 'success', message: 'Inward raw material updated successfully!' });
      } else {
        for (const it of inwardItems) {
          const res = await fetch(`${API_BASE_URL}/api/stock/receipts`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.token}`,
            },
            body: JSON.stringify({
              companyId: it.companyId,
              materialId: it.materialId || undefined,
              materialName: it.materialName,
              productNumber: it.productNumber || undefined,
              drawingNumber: it.drawingNumber || undefined,
              partNumber: it.partNumber || undefined,
              hsnSacCode: it.hsnSacCode || undefined,
              rate: it.rate,
              gstRate: it.gstRate,
              uom: it.uom || 'nos',
              quantity: parseFloat(it.quantity),
              challanNumber: it.challanNumber,
              vehicleNumber: it.vehicleNumber || undefined,
              remarks: it.remarks || undefined,
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to record receipt');
        }
        setNotification({
          type: 'success',
          message: `${inwardItems.length} customer ${inwardItems.length === 1 ? 'DC' : 'DCs'} recorded successfully!`,
        });
      }

      setTimeout(() => setNotification(null), 3500);
      setInwardModalOpen(false);
      setEditingReceiptId(null);
      setInwardItems([createDefaultDCItem()]);
      fetchStockSummary();
      fetchReceipts();
      if (selectedCompanyId) fetchLedger(selectedCompanyId);
    } catch (err: any) {
      setFormError(err.message || 'Operation failed');
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustForm.companyId) {
      setFormError('Please select a customer company.');
      return;
    }
    if (!adjustForm.movementType) {
      setFormError('Please select a movement operation.');
      return;
    }
    if (!adjustForm.quantityOut || parseFloat(adjustForm.quantityOut) <= 0) {
      setFormError('Please enter a valid outward/scrap quantity.');
      return;
    }
    if (!adjustForm.uom.trim()) {
      setFormError('Please select a unit of measurement.');
      return;
    }

    try {
      setFormError(null);
      const res = await fetch(`${API_BASE_URL}/api/stock/movement`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          companyId: adjustForm.companyId,
          movementType: adjustForm.movementType,
          quantityIn: 0,
          quantityOut: parseFloat(adjustForm.quantityOut),
          uom: adjustForm.uom || 'kg',
          remarks: adjustForm.remarks,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to record movement');
      }

      if (adjustForm.uom) {
        saveCustomUnit(adjustForm.uom);
      }

      setNotification({
        type: 'success',
        message: `Stock movement recorded! New Balance: ${data.newBalance} ${adjustForm.uom || ''}`.trim(),
      });
      setTimeout(() => setNotification(null), 3500);

      setAdjustModalOpen(false);
      setAdjustForm({
        companyId: '',
        movementType: '',
        quantityOut: '',
        uom: '',
        remarks: '',
      });
      fetchStockSummary();
      if (selectedCompanyId) fetchLedger(selectedCompanyId);
    } catch (err: any) {
      setFormError(err.message || 'Operation failed');
    }
  };

  const handleDeleteReceipt = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this inward receipt? The stock ledger balance will be automatically adjusted.')) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/stock/receipts/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (res.ok) {
        setNotification({ type: 'success', message: 'Inward receipt deleted and ledger reversed' });
        setTimeout(() => setNotification(null), 3000);
        fetchReceipts();
        fetchStockSummary();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to delete receipt');
      }
    } catch (e: any) {
      alert(e.message || 'Error deleting receipt');
    }
  };

  // Helper: Extract original unit for each ledger entry
  const getLedgerRowUnit = (row: StockLedgerEntry, companyId?: string): string => {
    const remarks = row.remarks || '';

    // 1. Direct unit in remarks like "(nos)", "[pcs]", "1000 nos", "(2000 nos)"
    const match = remarks.match(/(?:\[|\(|\s)(kg|nos|pcs|sets|meters|tonnes)(?:\]|\)|\s|$)/i);
    if (match && match[1]) {
      return match[1].toLowerCase();
    }

    // 2. Material Name match with receipts
    const matMatch = remarks.match(/Material:\s*([^•\(\[\n]+)/i);
    if (matMatch && matMatch[1]) {
      const targetMat = matMatch[1].trim().toLowerCase();
      const matchedRec = receipts.find(
        (r) => r.materialName.toLowerCase() === targetMat && (!companyId || r.company?.id === companyId)
      );
      if (matchedRec && matchedRec.uom) {
        return matchedRec.uom.toLowerCase();
      }
    }

    // 3. Customer DC match with receipts
    const dcMatch = remarks.match(/Customer DC:\s*([^\s•]+)/i);
    if (dcMatch && dcMatch[1]) {
      const targetDc = dcMatch[1].trim();
      const matchedRec = receipts.find(
        (r) => r.challanNumber === targetDc && (!companyId || r.company?.id === companyId)
      );
      if (matchedRec && matchedRec.uom) {
        return matchedRec.uom.toLowerCase();
      }
    }

    // 4. If company only uses a single unit
    if (companyId) {
      const compUnits = Array.from(
        new Set(receipts.filter((r) => r.company?.id === companyId).map((r) => r.uom.toLowerCase()))
      );
      if (compUnits.length === 1) {
        return compUnits[0];
      }
    }

    return '';
  };

  // Helper: Calculate exact per-unit company balance (never mix tonnes + nos)
  const computeUnitLedgerBalances = (entries: StockLedgerEntry[], companyId: string) => {
    const chronological = [...entries].sort(
      (a, b) => new Date(a.transactionDate).getTime() - new Date(b.transactionDate).getTime()
    );
    const unitTotals: Record<string, number> = {};
    const rowBalanceMap: Record<string, number> = {};

    chronological.forEach((row) => {
      const unit = getLedgerRowUnit(row, companyId) || 'units';
      const inQty = Number(row.quantityIn || 0);
      const outQty = Number(row.quantityOut || 0);
      unitTotals[unit] = Math.round(((unitTotals[unit] || 0) + inQty - outQty) * 1000) / 1000;
      rowBalanceMap[row.id] = Math.max(0, unitTotals[unit]);
    });

    return { unitTotals, rowBalanceMap };
  };

  const { unitTotals: ledgerUnitTotals, rowBalanceMap: ledgerRowBalances } = useMemo(
    () => computeUnitLedgerBalances(ledgerEntries, selectedCompanyId),
    [ledgerEntries, selectedCompanyId, receipts]
  );

  const getCompanyBalanceDisplay = (_companyId: string, _balance: number) => {
    const entries = Object.entries(ledgerUnitTotals).filter(([_, qty]) => Math.round(qty * 1000) / 1000 > 0);
    if (entries.length === 0) return '0';

    return entries
      .map(([unit, qty]) => `${qty.toLocaleString('en-IN', { maximumFractionDigits: 3 })} ${unit}`)
      .join(' • ');
  };

  const filteredReceipts = receipts.filter(r =>
    r.company.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.materialName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (r.challanNumber && r.challanNumber.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const receiptsPagination = usePagination(filteredReceipts, 10);
  const ledgerPagination = usePagination(ledgerEntries, 10);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`p-4 rounded-2xl border text-xs font-medium flex items-center justify-between ${notification.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
          >
            <div className="flex items-center gap-2">
              {notification.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600" />
              )}
              <span>{notification.message}</span>
            </div>
            <button onClick={() => setNotification(null)} className="text-slate-400 hover:text-slate-600 whitespace-nowrap">
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Controls & KPI Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900 tracking-tight">Raw Material Inventory & Ledgers</h2>
          <p className="text-xs text-slate-500 font-normal">
            Track customer-owned raw steel receipts, machine shop issues, and company balances
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              setAdjustForm({
                companyId: '',
                movementType: '',
                quantityOut: '',
                uom: '',
                remarks: '',
              });
              setFormError(null);
              setAdjustModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <ArrowUpRight className="w-4 h-4 text-slate-500" />
            <span>Issue Raw Stock</span>
          </button>

          <button
            onClick={() => {
              setEditingReceiptId(null);
              setInwardItems([createDefaultDCItem()]);
              setFormError(null);
              setInwardModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 active:scale-[0.99] transition-all shadow-2xs whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Record Inward Raw Stock</span>
          </button>
        </div>
      </div>

      {/* Metric Card */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <div className="p-6 rounded-3xl border border-slate-200 bg-white shadow-subtle flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Customer Inward Slips</span>
            <span className="w-8 h-8 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-700">
              <ArrowDownLeft className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-4">
            <div className="text-2xl font-semibold text-slate-900 tracking-tight">{receipts.length} Receipts</div>
            <div className="text-xs text-slate-500 font-normal mt-1">Logged with customer delivery notes</div>
          </div>
        </div>
      </div>

      {/* Sub-Tabs: Inward Receipts vs Company Stock Ledger */}
      <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
        <button
          onClick={() => setActiveSubTab('receipts')}
          className={`px-4 py-2 rounded-2xl text-xs font-medium transition-all ${activeSubTab === 'receipts'
              ? 'bg-slate-100 border border-slate-300 text-slate-900 font-semibold shadow-2xs'
              : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
            } whitespace-nowrap`}
        >
          Customer Inward Receipts ({receipts.length})
        </button>
        <button
          onClick={() => setActiveSubTab('ledger')}
          className={`px-4 py-2 rounded-2xl text-xs font-medium transition-all ${activeSubTab === 'ledger'
              ? 'bg-slate-100 border border-slate-300 text-slate-900 font-semibold shadow-2xs'
              : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
            } whitespace-nowrap`}
        >
          Company-Wise Stock Ledger
        </button>
      </div>

      {/* ──────────────────────────────────────────────────────────── */}
      {/* VIEW 1: RAW MATERIAL INWARD RECEIPTS TABLE                   */}
      {/* ──────────────────────────────────────────────────────────── */}
      {activeSubTab === 'receipts' && (
        <div className="space-y-4">
          <div className="p-4 rounded-3xl border border-slate-200 bg-white shadow-subtle flex items-center gap-3">
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-slate-500 text-xs w-full sm:w-80 focus-within:border-slate-400 focus-within:bg-white transition-all">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by customer, material, DC no..."
                className="bg-transparent border-none outline-none w-full placeholder:text-slate-400 font-normal"
              />
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white shadow-subtle overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-slate-400 font-medium">
                    <th className="py-3.5 px-6 font-medium whitespace-nowrap text-left">RECEIPT DATE</th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">CUSTOMER DC</th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">COMPANY</th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">MATERIAL</th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">QUANTITY</th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">PRICE (₹)</th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">GST (₹)</th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">TOTAL (₹)</th>
                    {session.role === 'ADMIN' && (
                      <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">ACTIONS</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400 whitespace-nowrap">
                        Loading inward receipts...
                      </td>
                    </tr>
                  ) : filteredReceipts.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400 whitespace-nowrap">
                        No customer inward receipts found. Click "+ Record Inward Stock" above.
                      </td>
                    </tr>
                  ) : (
                    receiptsPagination.paginatedItems.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-4 px-6 text-slate-500 font-normal whitespace-nowrap">
                          {new Date(rec.receiptDate).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-4 px-4 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                          {rec.challanNumber ? (
                            <span className="bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                              {rec.challanNumber}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">None</span>
                          )}
                        </td>
                        <td className="py-4 px-4 font-semibold text-slate-900 whitespace-nowrap">
                          {rec.company?.name}
                        </td>
                        <td className="py-4 px-4 font-medium text-slate-800 whitespace-nowrap">
                          <div>{rec.materialName}</div>
                          {(rec.productNumber || rec.partNumber || rec.hsnSacCode) && (
                            <div className="text-[10px] text-slate-500 font-mono">
                              {[
                                rec.productNumber ? `Prod: ${rec.productNumber}` : '',
                                rec.partNumber ? `Part: ${rec.partNumber}` : '',
                                rec.hsnSacCode ? `HSN: ${rec.hsnSacCode}` : '',
                              ]
                                .filter(Boolean)
                                .join(' • ')}
                            </div>
                          )}
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          <span className="font-semibold text-slate-900 text-xs">
                            {Number(rec.quantity).toLocaleString('en-IN')} {rec.uom}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-slate-700 whitespace-nowrap">
                          ₹{Number(rec.rate || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-4 px-4 text-slate-700 whitespace-nowrap">
                          ₹{Number(rec.gstAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          {rec.gstRate !== undefined && (
                            <span className="text-[10px] text-slate-400 ml-1">({Number(rec.gstRate)}%)</span>
                          )}
                        </td>
                        <td className="py-4 px-4 font-semibold text-slate-950 whitespace-nowrap">
                          ₹{Number(rec.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        {session.role === 'ADMIN' && (
                          <td className="py-4 px-4 text-left whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => openEditReceipt(rec)}
                                title="Edit Inward Receipt"
                                className="w-7 h-7 rounded-xl border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteReceipt(rec.id)}
                                title="Delete Inward Receipt"
                                className="w-7 h-7 rounded-xl border border-slate-200 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors whitespace-nowrap"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={receiptsPagination.page}
              pageSize={receiptsPagination.pageSize}
              totalItems={receiptsPagination.totalItems}
              onPageChange={receiptsPagination.setPage}
              onPageSizeChange={receiptsPagination.setPageSize}
            />
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────── */}
      {/* VIEW 2: COMPANY-WISE STOCK LEDGER                            */}
      {/* ──────────────────────────────────────────────────────────── */}
      {activeSubTab === 'ledger' && (
        <div className="space-y-5">
          {/* Company Selector Ribbon */}
          <div className="p-5 rounded-3xl border border-slate-200 bg-white shadow-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="w-56 sm:w-64">
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                  Customer Company Ledger
                </label>
                <CustomSelect
                  value={selectedCompanyId}
                  onChange={(val) => handleCompanySelectForLedger(val)}
                  options={companies.map((c) => ({
                    value: c.id,
                    label: c.name,
                  }))}
                  placeholder="-- Select Company --"
                />
              </div>
            </div>

            <div className="p-3 px-5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-4">
              <div>
                <div className="text-[10px] text-slate-400 uppercase font-medium">Available Balance</div>
                <div className="text-base sm:text-lg font-semibold text-slate-900 tracking-tight">
                  {getCompanyBalanceDisplay(selectedCompanyId, selectedCompanyBalance)}
                </div>
              </div>
              <div className="w-2 h-2 rounded-full bg-emerald-500" />
            </div>
          </div>

          {/* Ledger Table */}
          <div className="rounded-3xl border border-slate-200 bg-white shadow-subtle overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-slate-400 font-medium">
                    <th className="py-3.5 px-6 font-medium whitespace-nowrap text-left">DATE</th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">MOVEMENT TYPE</th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">IN (+)</th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">OUT (-)</th>
                    <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">RUNNING BALANCE</th>
                    <th className="py-3.5 px-6 font-medium whitespace-nowrap text-left">REMARKS / REFERENCE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledgerEntries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 whitespace-nowrap">
                        No transactions recorded for this company yet.
                      </td>
                    </tr>
                  ) : (
                    ledgerPagination.paginatedItems.map((row) => {
                      const rowUnit = getLedgerRowUnit(row, selectedCompanyId);
                      const unitBal = ledgerRowBalances[row.id] ?? Number(row.balance);
                      return (
                        <tr key={row.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3.5 px-6 text-slate-500 font-normal whitespace-nowrap">
                            {new Date(row.transactionDate).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium border ${row.movementType === 'INWARD_RECEIPT'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : row.movementType === 'RETURNED_RAW'
                                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                                    : row.movementType === 'SCRAP_WASTAGE'
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : row.movementType === 'ISSUED_MACHINING'
                                        ? 'bg-blue-50 text-blue-800 border-blue-200'
                                        : 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                            >
                              {row.movementType === 'RETURNED_RAW'
                                ? 'Material Rejection'
                                : row.movementType === 'SCRAP_WASTAGE'
                                  ? 'Machine Rejection'
                                  : row.movementType === 'ISSUED_MACHINING'
                                    ? 'Without process'
                                    : row.movementType === 'INWARD_RECEIPT'
                                      ? 'Inward Receipt'
                                      : row.movementType.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-medium text-emerald-600 whitespace-nowrap">
                            {Number(row.quantityIn) > 0 ? `+${Number(row.quantityIn).toLocaleString('en-IN')}${rowUnit ? ' ' + rowUnit : ''}` : '-'}
                          </td>
                          <td className="py-3.5 px-4 font-medium text-rose-600 whitespace-nowrap">
                            {Number(row.quantityOut) > 0 ? `-${Number(row.quantityOut).toLocaleString('en-IN')}${rowUnit ? ' ' + rowUnit : ''}` : '-'}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                            {unitBal.toLocaleString('en-IN', { maximumFractionDigits: 3 })}{rowUnit ? ' ' + rowUnit : ''}
                          </td>
                          <td className="py-3.5 px-6 text-slate-500 font-normal whitespace-nowrap">
                            {row.remarks || '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              page={ledgerPagination.page}
              pageSize={ledgerPagination.pageSize}
              totalItems={ledgerPagination.totalItems}
              onPageChange={ledgerPagination.setPage}
              onPageSizeChange={ledgerPagination.setPageSize}
            />
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────── */}
      {/* MODAL 1: RECORD RAW MATERIAL ARRIVAL SLIDE-OVER DRAWER       */}
      {/* ──────────────────────────────────────────────────────────── */}
      <SlideOverDrawer
        isOpen={inwardModalOpen}
        onClose={() => setInwardModalOpen(false)}
        title={editingReceiptId ? "Edit Raw Stock Receipt" : "Record Raw Stock Receipt"}
        subtitle={editingReceiptId ? "Update receipt and adjust customer stock ledger" : "Adds incoming material to customer stock ledger"}
        footer={
          <>
            <button
              type="button"
              onClick={() => setInwardModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="inward-form"
              className="px-5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 active:scale-95 transition-all shadow-2xs whitespace-nowrap"
            >
              {editingReceiptId ? 'Update Receipt' : 'Save Raw Stock Receipt'}
            </button>
          </>
        }
      >
        {formError && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form id="inward-form" onSubmit={handleInwardSubmit} className="space-y-4">
          {inwardItems.map((item, idx) => {
            const qtyNum = parseFloat(item.quantity) || 0;
            const subtotal = Math.round(qtyNum * item.rate * 100) / 100;
            const gstAmt = Math.round(subtotal * (item.gstRate / 100) * 100) / 100;
            const totalAmt = Math.round((subtotal + gstAmt) * 100) / 100;

            return (
              <div key={item.id} className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3.5">
                {inwardItems.length > 1 && (
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-semibold text-slate-800">DC Entry #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => removeInwardDCRow(idx)}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Customer DC Number */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Customer DC Number *</label>
                    <input
                      type="text"
                      required
                      value={item.challanNumber}
                      onChange={(e) => updateInwardField(idx, 'challanNumber', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 font-mono outline-none focus:border-slate-300"
                    />
                  </div>

                  {/* Material Dropdown */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Material *</label>
                    <CustomSelect
                      value={item.materialId}
                      onChange={(val) => handleInwardMaterialChange(idx, val)}
                      options={materials.map((m) => ({
                        value: m.id,
                        label: m.productName,
                        sublabel: [m.productNumber, m.partNumber, m.company?.name].filter(Boolean).join(' • ') || undefined,
                      }))}
                      placeholder="-- Choose Material --"
                    />
                  </div>
                </div>

                {/* Auto-Displayed Material Details */}
                {(item.materialId || item.materialName) && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11px]">
                    <div>
                      <span className="text-slate-400 block">Product Number</span>
                      <span className="font-mono font-semibold text-slate-800">{item.productNumber || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Drawing Number</span>
                      <span className="font-mono font-semibold text-slate-800">{item.drawingNumber || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Part Number</span>
                      <span className="font-mono font-semibold text-slate-800">{item.partNumber || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">HSN / SAC</span>
                      <span className="font-mono font-semibold text-slate-800">{item.hsnSacCode || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Price / {item.uom || 'unit'}</span>
                      <span className="font-semibold text-slate-900">₹{item.rate.toFixed(2)}</span>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Company Selection (auto-filled from material if linked) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Customer Company *</label>
                    <CustomSelect
                      value={item.companyId}
                      onChange={(val) => updateInwardField(idx, 'companyId', val)}
                      options={companies.map((c) => ({
                        value: c.id,
                        label: c.name,
                      }))}
                      placeholder="-- Select Customer Company --"
                    />
                  </div>

                  {/* Quantity */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Quantity ({item.uom || 'nos'}) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={item.quantity}
                      onChange={(e) => updateInwardField(idx, 'quantity', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 font-semibold outline-none focus:border-slate-300"
                    />
                  </div>

                  {/* GST % */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">GST Rate (%) *</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="100"
                      required
                      value={item.gstRate}
                      onChange={(e) => updateInwardField(idx, 'gstRate', parseFloat(e.target.value) || 0)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 font-semibold outline-none focus:border-slate-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Vehicle Number</label>
                    <input
                      type="text"
                      value={item.vehicleNumber}
                      onChange={(e) => updateInwardField(idx, 'vehicleNumber', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-slate-300"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Remarks</label>
                    <input
                      type="text"
                      value={item.remarks}
                      onChange={(e) => updateInwardField(idx, 'remarks', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-slate-300"
                    />
                  </div>
                </div>

                {/* Live GST & Total Calculation */}
                {qtyNum > 0 && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Subtotal:</span>
                      <span className="font-medium text-slate-900">₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">GST ({item.gstRate}%):</span>
                      <span className="font-medium text-slate-900">₹{gstAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1">
                      <span className="font-semibold text-slate-800">Total Amount:</span>
                      <span className="font-bold text-slate-950">₹{totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {!editingReceiptId && (
            <button
              type="button"
              onClick={addInwardDCRow}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-slate-200 hover:border-slate-400 bg-slate-50/60 hover:bg-slate-50 text-xs font-semibold text-slate-700 hover:text-slate-900 transition-all"
            >
              <Plus className="w-4 h-4 text-slate-500" />
              <span>Add Another DC</span>
            </button>
          )}
        </form>
      </SlideOverDrawer>

      {/* ──────────────────────────────────────────────────────────── */}
      {/* MODAL 2: ISSUE TO MACHINES / SCRAP ADJUSTMENT SLIDE-OVER     */}
      {/* ──────────────────────────────────────────────────────────── */}
      <SlideOverDrawer
        isOpen={adjustModalOpen}
        onClose={() => setAdjustModalOpen(false)}
        title="Record Raw Stock Issue or Scrap"
        subtitle="Issues raw stock to machining or records scrap"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAdjustModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="adjust-form"
              className="px-5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 active:scale-95 transition-all shadow-2xs whitespace-nowrap"
            >
              Record Movement
            </button>
          </>
        }
      >
        {formError && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form id="adjust-form" onSubmit={handleAdjustSubmit} className="space-y-4">
          {/* Company Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Customer Company *</label>
            <CustomSelect
              value={adjustForm.companyId}
              onChange={(val) => setAdjustForm({ ...adjustForm, companyId: val })}
              options={companies.map((c) => ({
                value: c.id,
                label: c.name,
              }))}
              placeholder="-- Select Customer Company --"
            />
          </div>

          {/* Movement Type */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Movement Operation *</label>
            <CustomSelect
              value={adjustForm.movementType}
              onChange={(val) => setAdjustForm({ ...adjustForm, movementType: val })}
              options={[
                { value: 'RETURNED_RAW', label: 'Material Rejection' },
                { value: 'SCRAP_WASTAGE', label: 'Machine Rejection' },
                { value: 'ISSUED_MACHINING', label: 'Without process' },
              ]}
              placeholder="-- Select Movement Operation --"
              searchable={false}
            />
          </div>

          {/* Outward Quantity & Unit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Quantity *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={adjustForm.quantityOut}
                onChange={(e) => setAdjustForm({ ...adjustForm, quantityOut: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 font-semibold outline-none focus:border-slate-300"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Unit of Measurement *</label>
              <CustomUnitSelect
                value={adjustForm.uom}
                onChange={(val) => setAdjustForm({ ...adjustForm, uom: val })}
                placeholder="-- Select Unit --"
              />
            </div>
          </div>
          <div className="text-[11px] text-slate-400">
            System verifies that quantity does not exceed current stock.
          </div>

          {/* Remarks */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Remarks</label>
            <input
              type="text"
              value={adjustForm.remarks}
              onChange={(e) => setAdjustForm({ ...adjustForm, remarks: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-slate-300"
            />
          </div>
        </form>
      </SlideOverDrawer>
    </div>
  );
}
