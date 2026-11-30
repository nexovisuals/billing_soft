import { API_BASE_URL } from '../config';
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Truck,
  Plus,
  Search,
  Printer,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Clock,
  Edit2
} from 'lucide-react';
import { UserSession } from '../types';
import DCPrintView, { DeliveryChallanData } from './DCPrintView';
import SlideOverDrawer from './common/SlideOverDrawer';
import CustomSelect from './common/CustomSelect';
import CustomUnitSelect, { saveCustomUnit } from './common/CustomUnitSelect';
import CustomDatePicker from './common/CustomDatePicker';
import TablePagination, { usePagination } from './common/TablePagination';

interface DeliveryChallan extends DeliveryChallanData {
  companyId?: string;
  customerDcRef?: string | null;
  status: 'PENDING_INVOICING' | 'INVOICED' | 'CANCELLED';
  materialValue?: string | number | null;
  invoice?: {
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
  } | null;
}

interface MaterialOption {
  id: string;
  productName: string;
  productNumber?: string | null;
  drawingNumber?: string | null;
  partNumber?: string | null;
  companyId?: string | null;
  uom: string;
}

interface CustomerDCReceipt {
  id: string;
  receiptDate: string;
  customerDcNo?: string | null;
  challanNumber?: string | null;
  materialName?: string;
  material?: { productName: string } | null;
  quantity: string | number;
  consumedQty?: string | number;
  uom: string;
  company: { id: string; name: string };
}

interface DeliveryChallanManagerProps {
  session: UserSession;
}

export default function DeliveryChallanManager({ session }: DeliveryChallanManagerProps) {
  const [dcSubTab, setDcSubTab] = useState<'outward' | 'customer_dcs'>('outward');
  const [dcs, setDcs] = useState<DeliveryChallan[]>([]);
  const [allCustomerDCs, setAllCustomerDCs] = useState<CustomerDCReceipt[]>([]);
  const [companyCustomerDCs, setCompanyCustomerDCs] = useState<CustomerDCReceipt[]>([]);
  const [companies, setCompanies] = useState<Array<{ id: string; name: string; address: string; gstin?: string | null }>>([]);
  const [materials, setMaterials] = useState<MaterialOption[]>([]);
  const [nextDcNumber, setNextDcNumber] = useState<number | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING_INVOICING' | 'INVOICED' | 'CANCELLED'>('ALL');
  const [loading, setLoading] = useState(false);

  // Print view state
  const [selectedDcForPrint, setSelectedDcForPrint] = useState<DeliveryChallan | null>(null);

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDc, setEditingDc] = useState<DeliveryChallan | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    companyId: '',
    dcDate: new Date().toISOString().split('T')[0],
    yourOrderNo: '',
    yourOrderDate: '',
    ewayBillNumber: '',
    remarks: '',
    items: [
      {
        materialId: '',
        description: '',
        drawingNumber: '',
        partNumber: '',
        quantity: '' as number | string,
        uom: '',
        remarks: '',
      },
    ],
  });

  useEffect(() => {
    fetchDcs();
    fetchMetadata();
  }, []);

  const fetchDcs = async () => {
    try {
      setLoading(true);
      const [dcRes, custDcRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/dcs`, {
          headers: { Authorization: `Bearer ${session.token}` },
        }),
        fetch(`${API_BASE_URL}/api/stock/receipts?order=asc`, {
          headers: { Authorization: `Bearer ${session.token}` },
        }),
      ]);
      const data = await dcRes.json();
      if (dcRes.ok && data.dcs) {
        setDcs(data.dcs);
      }
      if (custDcRes.ok) {
        const custData = await custDcRes.json();
        setAllCustomerDCs(custData.receipts || []);
      }
    } catch (err) {
      console.error('Failed to fetch DCs:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchMetadata = async () => {
    try {
      // Companies
      const compRes = await fetch(`${API_BASE_URL}/api/companies`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const compData = await compRes.json();
      if (compRes.ok && compData.companies) {
        setCompanies(compData.companies);
      }

      // Materials
      const matRes = await fetch(`${API_BASE_URL}/api/materials`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const matData = await matRes.json();
      if (matRes.ok && matData.materials) {
        setMaterials(matData.materials);
      }

      // Next DC Number
      const nextRes = await fetch(`${API_BASE_URL}/api/dcs/next-number`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const nextData = await nextRes.json();
      if (nextRes.ok && nextData.nextDcNumber) {
        setNextDcNumber(nextData.nextDcNumber);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCompanySelectInDC = async (companyId: string) => {
    const companyMaterials = materials.filter((m) => m.companyId === companyId);
    const autoMat = companyMaterials.length > 0 ? companyMaterials[0] : null;

    setFormData((prev) => ({
      ...prev,
      companyId,
      items: prev.items.map((it, idx) =>
        idx === 0 && autoMat
          ? {
              ...it,
              materialId: autoMat.id,
              description: `${autoMat.productName}${autoMat.partNumber ? ` - Part No: ${autoMat.partNumber}` : ''}`,
              drawingNumber: autoMat.drawingNumber || '',
              partNumber: autoMat.partNumber || '',
              uom: autoMat.uom || 'nos',
            }
          : idx === 0
          ? { ...it, materialId: '', description: '', drawingNumber: '', partNumber: '' }
          : it
      ),
    }));

    if (!companyId) {
      setCompanyCustomerDCs([]);
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/stock/receipts?companyId=${companyId}&order=asc`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setCompanyCustomerDCs(data.receipts || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const openCreateModal = () => {
    fetchMetadata();
    setEditingDc(null);
    setCompanyCustomerDCs([]);
    setFormData({
      companyId: '',
      dcDate: new Date().toISOString().split('T')[0],
      yourOrderNo: '',
      yourOrderDate: '',
      ewayBillNumber: '',
      remarks: '',
      items: [
        {
          materialId: '',
          description: '',
          drawingNumber: '',
          partNumber: '',
          quantity: '',
          uom: '',
          remarks: '',
        },
      ],
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleMaterialSelect = (index: number, materialId: string) => {
    const selectedMat = materials.find((m) => m.id === materialId);
    if (!selectedMat) return;

    const newItems = [...formData.items];
    newItems[index] = {
      ...newItems[index],
      materialId: selectedMat.id,
      description: `${selectedMat.productName} - Part No: ${selectedMat.partNumber || selectedMat.productName}`,
      drawingNumber: selectedMat.drawingNumber || '',
      partNumber: selectedMat.partNumber || '',
      uom: selectedMat.uom || '',
    };
    setFormData({ ...formData, items: newItems });
  };

  const addItemRow = () => {
    setFormData({
      ...formData,
      items: [
        ...formData.items,
        {
          materialId: '',
          description: '',
          drawingNumber: '',
          partNumber: '',
          quantity: '',
          uom: '',
          remarks: '',
        },
      ],
    });
  };

  const removeItemRow = (index: number) => {
    if (formData.items.length <= 1) return;
    setFormData({
      ...formData,
      items: formData.items.filter((_, i) => i !== index),
    });
  };

  const updateItemField = (index: number, field: string, value: any) => {
    const newItems = [...formData.items];
    newItems[index] = { ...newItems[index], [field]: value };
    setFormData({ ...formData, items: newItems });
  };

  const openEditModal = (dc: DeliveryChallan) => {
    setEditingDc(dc);
    setFormData({
      companyId: (dc as any).companyId || (dc.company as any)?.id || '',
      dcDate: dc.dcDate ? dc.dcDate.split('T')[0] : new Date().toISOString().split('T')[0],
      yourOrderNo: dc.yourOrderNo || '',
      yourOrderDate: dc.yourOrderDate ? dc.yourOrderDate.split('T')[0] : '',
      ewayBillNumber: dc.ewayBillNumber || '',
      remarks: dc.remarks || '',
      items: dc.items && dc.items.length > 0 ? dc.items.map((it: any) => ({
        materialId: it.materialId || '',
        description: it.description || '',
        drawingNumber: it.drawingNumber || '',
        partNumber: it.partNumber || '',
        quantity: it.quantity,
        uom: it.uom || '',
        remarks: it.remarks || '',
      })) : [
        {
          materialId: '',
          description: '',
          drawingNumber: '',
          partNumber: '',
          quantity: '',
          uom: '',
          remarks: '',
        },
      ],
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.companyId) {
      setFormError('Please select a customer company');
      return;
    }

    if (formData.items.some((item) => !item.description || Number(item.quantity) <= 0)) {
      setFormError('Each item must have a description and valid quantity (> 0).');
      return;
    }

    if (formData.items.some((item) => !item.uom || !item.uom.trim())) {
      setFormError('Please select a unit of measurement for all items.');
      return;
    }

    try {
      setFormError(null);
      // Automatically store any custom units in dropdown options
      formData.items.forEach((item) => {
        if (item.uom) saveCustomUnit(item.uom);
      });

      const url = editingDc
        ? `${API_BASE_URL}/api/dcs/${editingDc.id}`
        : `${API_BASE_URL}/api/dcs`;
      const method = editingDc ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          ...formData,
          items: formData.items.map((item) => ({
            ...item,
            quantity: Number(item.quantity),
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save Delivery Challan');
      }

      setNotification({
        type: 'success',
        message: data.message || `Delivery Challan ${editingDc ? 'updated' : 'generated'} successfully!`,
      });
      setTimeout(() => setNotification(null), 3500);

      setModalOpen(false);
      setEditingDc(null);
      fetchDcs();
      fetchMetadata();
    } catch (err: any) {
      setFormError(err.message || 'Operation failed');
    }
  };

  const handleCancelDc = async (dc: DeliveryChallan) => {
    if (dc.status === 'INVOICED') {
      alert(`Cannot cancel DC #${dc.dcNumber} because it is already invoiced.`);
      return;
    }

    const reason = window.prompt(`Enter reason for cancelling DC #${dc.dcNumber}:`);
    if (reason === null) return;

    try {
      const res = await fetch(`${API_BASE_URL}/api/dcs/${dc.id}/cancel`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (res.ok) {
        setNotification({ type: 'success', message: data.message });
        setTimeout(() => setNotification(null), 3500);
        fetchDcs();
      } else {
        alert(data.error || 'Cancellation failed');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filteredDcs = dcs.filter((dc) => {
    const matchesSearch =
      `dc-${dc.dcNumber}`.toLowerCase().includes(searchTerm.toLowerCase()) ||
      dc.company.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (dc.yourOrderNo && dc.yourOrderNo.toLowerCase().includes(searchTerm.toLowerCase())) ||
      dc.items.some((item) => item.description.toLowerCase().includes(searchTerm.toLowerCase()));

    if (statusFilter === 'ALL') return matchesSearch;
    return matchesSearch && dc.status === statusFilter;
  });

  const dcsPagination = usePagination(filteredDcs, 10);
  const customerDcsPagination = usePagination(allCustomerDCs, 10);

  const selectedCompany = companies.find((c) => c.id === formData.companyId);

  const pendingDcsCount = dcs.filter((d) => d.status === 'PENDING_INVOICING').length;
  const invoicedDcsCount = dcs.filter((d) => d.status === 'INVOICED').length;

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

      {/* Header & Action Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900 tracking-tight">Delivery Challans</h2>
          <p className="text-xs text-slate-500 font-normal">
            Generate continuous sequential delivery slips for finished parts dispatched to customer companies
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 active:scale-[0.99] transition-all shadow-2xs whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">New Delivery Challan</span>
        </button>
      </div>

      {/* Metric Cards - 2x2 on Mobile */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-5">
        <div className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 bg-white shadow-subtle flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Total Challans</span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl sm:rounded-2xl bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
              <Truck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <div className="mt-3 sm:mt-4">
            <div className="text-lg sm:text-2xl font-semibold text-slate-900 tracking-tight">{dcs.length} Challans</div>
            <div className="text-[10px] sm:text-xs text-slate-500 font-normal mt-0.5 sm:mt-1 truncate">Continuous sequence from #368</div>
          </div>
        </div>

        <div className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 bg-white shadow-subtle flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Pending Invoicing</span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl sm:rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200 shrink-0">
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <div className="mt-3 sm:mt-4">
            <div className="text-lg sm:text-2xl font-semibold text-slate-900 tracking-tight">{pendingDcsCount} Ready</div>
            <div className="text-[10px] sm:text-xs text-slate-500 font-normal mt-0.5 sm:mt-1 truncate">Available for monthly billing</div>
          </div>
        </div>

        <div className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 bg-white shadow-subtle flex flex-col justify-between col-span-2 md:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Invoiced Challans</span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl sm:rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <div className="mt-3 sm:mt-4">
            <div className="text-lg sm:text-2xl font-semibold text-slate-900 tracking-tight">{invoicedDcsCount} Billed</div>
            <div className="text-[10px] sm:text-xs text-slate-500 font-normal mt-0.5 sm:mt-1 truncate">Locked against duplicate billing</div>
          </div>
        </div>
      </div>

      {/* Sub-Tab Toggle: Outward DCs vs Customer DC Stock (Date Order) */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-100 border border-slate-200/80">
          <button
            type="button"
            onClick={() => setDcSubTab('outward')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all whitespace-nowrap ${
              dcSubTab === 'outward'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Outward DCs
          </button>
          <button
            type="button"
            onClick={() => setDcSubTab('customer_dcs')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all whitespace-nowrap ${
              dcSubTab === 'customer_dcs'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Customer DC Stock (Date Order)
          </button>
        </div>
      </div>

      {dcSubTab === 'customer_dcs' ? (
        <div className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white shadow-subtle overflow-hidden w-full max-w-full">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left text-xs min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-slate-400 font-medium">
                  <th className="py-3.5 px-6 font-medium whitespace-nowrap text-left">DATE (OLDEST FIRST)</th>
                  <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">CUSTOMER DC NUMBER</th>
                  <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">COMPANY</th>
                  <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">MATERIAL</th>
                  <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">RECEIVED</th>
                  <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">USED</th>
                  <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">BALANCE</th>
                  <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allCustomerDCs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No Customer DCs recorded yet.
                    </td>
                  </tr>
                ) : (
                  customerDcsPagination.paginatedItems.map((rec) => {
                    const tot = Number(rec.quantity || 0);
                    const used = Number(rec.consumedQty || 0);
                    const rem = Math.max(0, Math.round((tot - used) * 1000) / 1000);
                    const statusLabel = rem <= 0 ? 'Completed' : used > 0 ? 'Partial' : 'Available';
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3.5 px-6 text-slate-600 whitespace-nowrap">
                          {new Date(rec.receiptDate).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {rec.customerDcNo || rec.challanNumber || '—'}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                          {rec.company?.name || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-slate-800 whitespace-nowrap">
                          {rec.material?.productName || rec.materialName || '—'}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                          {tot.toLocaleString('en-IN')} {rec.uom}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-slate-600 whitespace-nowrap">
                          {used.toLocaleString('en-IN')} {rec.uom}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                          {rem.toLocaleString('en-IN')} {rec.uom}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                              rem <= 0
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : used > 0
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={customerDcsPagination.page}
            pageSize={customerDcsPagination.pageSize}
            totalItems={customerDcsPagination.totalItems}
            onPageChange={customerDcsPagination.setPage}
            onPageSizeChange={customerDcsPagination.setPageSize}
          />
        </div>
      ) : (
      <>
      {/* Search and Filters Bar */}
      <div className="p-4 rounded-3xl border border-slate-200 bg-white shadow-subtle flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-slate-500 text-xs w-full sm:w-80 focus-within:border-slate-400 focus-within:bg-white transition-all">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search DC no, company, part..."
            className="bg-transparent border-none outline-none w-full placeholder:text-slate-400 font-normal"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto py-1">
          {(
            [
              { key: 'ALL', label: 'All Dispatches' },
              { key: 'PENDING_INVOICING', label: 'Pending Invoicing' },
              { key: 'INVOICED', label: 'Invoiced' },
              { key: 'CANCELLED', label: 'Cancelled' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all ${statusFilter === tab.key
                  ? 'bg-slate-100 border border-slate-300 text-slate-900 font-semibold shadow-2xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
                } whitespace-nowrap`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Delivery Challans Table */}
      <div className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white shadow-subtle overflow-hidden w-full max-w-full">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-slate-400 font-medium">
                <th className="py-3.5 px-6 font-medium whitespace-nowrap text-left">DC NUMBER</th>
                <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">DATE</th>
                <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">COMPANY</th>
                <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">DISPATCHED ITEMS</th>
                <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">CUSTOMER DC(S)</th>
                <th className="py-3.5 px-4 font-medium whitespace-nowrap text-left">INVOICE STATUS</th>
                <th className="py-3.5 px-6 text-left font-medium whitespace-nowrap">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 whitespace-nowrap">
                    Loading Delivery Challans...
                  </td>
                </tr>
              ) : filteredDcs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 whitespace-nowrap">
                    No Delivery Challans found. Click "+ New Delivery Challan" above.
                  </td>
                </tr>
              ) : (
                dcsPagination.paginatedItems.map((dc) => (
                  <tr key={dc.id} className="hover:bg-slate-50/60 transition-colors">
                    {/* DC Number */}
                    <td className="py-4 px-6 font-semibold text-slate-900 font-mono text-xs whitespace-nowrap">
                      DC - {String(dc.dcNumber).padStart(3, '0')}
                    </td>

                    {/* Date */}
                    <td className="py-4 px-4 text-slate-500 font-normal whitespace-nowrap">
                      {new Date(dc.dcDate).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>

                    {/* Company */}
                    <td className="py-4 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {dc.company.name}
                    </td>

                    {/* Items */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="space-y-1">
                        {dc.items.map((item, idx) => (
                          <div key={idx} className="text-slate-800">
                            <span className="font-semibold text-slate-900">
                              {Number(item.quantity).toLocaleString('en-IN')} {item.uom}
                            </span>
                            <span className="text-slate-500 ml-1.5">• {item.description}</span>
                          </div>
                        ))}
                      </div>
                    </td>

                    {/* Customer DCs Consumed */}
                    <td className="py-4 px-4 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                      {dc.customerDcRef || '—'}
                    </td>

                    {/* Status */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${dc.status === 'PENDING_INVOICING'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : dc.status === 'INVOICED'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                      >
                        {dc.status === 'PENDING_INVOICING' ? (
                          <>
                            <Clock className="w-3 h-3 text-amber-600" />
                            <span>Pending Invoicing</span>
                          </>
                        ) : dc.status === 'INVOICED' ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Invoiced {dc.invoice ? `(#${dc.invoice.invoiceNumber})` : ''}</span>
                          </>
                        ) : (
                          <span>Cancelled</span>
                        )}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-4 px-6 text-left whitespace-nowrap">
                      <div className="flex items-center justify-start gap-1.5">
                        <button
                          onClick={() => setSelectedDcForPrint(dc)}
                          title="Print / View Delivery Challan"
                          className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 text-xs font-medium transition-colors whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5 text-slate-500" />
                          <span>Print</span>
                        </button>

                        {session.role === 'ADMIN' && dc.status === 'PENDING_INVOICING' && (
                          <>
                            <button
                              onClick={() => openEditModal(dc)}
                              title="Edit Delivery Challan"
                              className="w-7 h-7 rounded-xl border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleCancelDc(dc)}
                              title="Cancel / Delete Delivery Challan"
                              className="w-7 h-7 rounded-xl border border-slate-200 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          page={dcsPagination.page}
          pageSize={dcsPagination.pageSize}
          totalItems={dcsPagination.totalItems}
          onPageChange={dcsPagination.setPage}
          onPageSizeChange={dcsPagination.setPageSize}
        />
      </div>
      </>
      )}

      {/* ──────────────────────────────────────────────────────────── */}
      {/* PRINT VIEW MODAL                                             */}
      {/* ──────────────────────────────────────────────────────────── */}
      {selectedDcForPrint && (
        <DCPrintView dc={selectedDcForPrint} onClose={() => setSelectedDcForPrint(null)} />
      )}

      {/* ──────────────────────────────────────────────────────────── */}
      {/* CREATE DELIVERY CHALLAN SLIDE-OVER DRAWER                    */}
      {/* ──────────────────────────────────────────────────────────── */}
      <SlideOverDrawer
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingDc ? 'Edit Delivery Challan' : 'Create Delivery Challan'}
        subtitle={editingDc ? 'Update challan items or remarks' : 'Continuous sequential numbering starting from 001'}
        badge={editingDc ? `DC - ${String(editingDc.dcNumber).padStart(3, '0')}` : `DC - ${nextDcNumber ? String(nextDcNumber).padStart(3, '0') : '...'}`}
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="dc-form"
              className="px-5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 active:scale-95 transition-all shadow-2xs whitespace-nowrap"
            >
              {editingDc ? 'Update Delivery Challan' : 'Generate Delivery Challan'}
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

        <form id="dc-form" onSubmit={handleCreateSubmit} className="space-y-5">
          {/* Company & Date Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Company *</label>
              <CustomSelect
                value={formData.companyId}
                onChange={(val) => handleCompanySelectInDC(val)}
                options={companies.map((c) => ({
                  value: c.id,
                  label: c.name,
                  sublabel: c.gstin ? `GSTIN: ${c.gstin}` : undefined,
                }))}
                placeholder="-- Select Company --"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Date *</label>
              <CustomDatePicker
                value={formData.dcDate}
                onChange={(dateStr) => setFormData({ ...formData, dcDate: dateStr })}
                required
              />
            </div>
          </div>

          {/* Selected Company Preview Box */}
          {selectedCompany && (
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
              <div className="font-semibold text-slate-900">Company Address & GST:</div>
              <div>{selectedCompany.address}</div>
              {selectedCompany.gstin && (
                <div className="font-mono text-slate-800">GSTIN: {selectedCompany.gstin}</div>
              )}
            </div>
          )}

          {/* E-Way Bill Number */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">E-Way Bill Number</label>
            <input
              type="text"
              value={formData.ewayBillNumber}
              onChange={(e) => setFormData({ ...formData, ewayBillNumber: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 font-mono outline-none focus:border-slate-300"
            />
          </div>

          {/* Dispatched Items Section */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                Dispatched Items
              </label>
              <button
                type="button"
                onClick={addItemRow}
                className="flex items-center gap-1 text-xs font-semibold text-slate-900 hover:text-slate-700 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Another Item</span>
              </button>
            </div>

            {formData.items.map((item, index) => (
              <div
                key={index}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase">
                    Item #{index + 1}
                  </span>
                  {formData.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItemRow(index)}
                      className="text-rose-500 hover:text-rose-700 text-xs font-semibold whitespace-nowrap"
                    >
                      Remove
                    </button>
                  )}
                </div>

                {/* Part Selector Dropdown (filtered to selected company's materials) */}
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-600">
                    Material *
                  </label>
                  <CustomSelect
                    value={item.materialId || ''}
                    onChange={(val) => handleMaterialSelect(index, val)}
                    options={[
                      ...(formData.companyId
                        ? materials.filter((m) => !m.companyId || m.companyId === formData.companyId)
                        : materials
                      ).map((m) => ({
                        value: m.id,
                        label: m.productName,
                        sublabel: m.partNumber ? `Part Number: ${m.partNumber}` : undefined,
                      })),
                    ]}
                    placeholder="-- Choose Material --"
                  />
                </div>

                {/* Description */}
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-600">
                    Item Description *
                  </label>
                  <input
                    type="text"
                    required
                    value={item.description}
                    onChange={(e) => updateItemField(index, 'description', e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 font-normal outline-none focus:border-slate-300"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600">Quantity *</label>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      required
                      value={item.quantity}
                      onChange={(e) => updateItemField(index, 'quantity', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 font-normal outline-none focus:border-slate-300"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600">Unit *</label>
                    <CustomUnitSelect
                      value={item.uom}
                      onChange={(val) => updateItemField(index, 'uom', val)}
                      placeholder="-- Select Unit --"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600">Remarks</label>
                    <input
                      type="text"
                      value={item.remarks || ''}
                      onChange={(e) => updateItemField(index, 'remarks', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-slate-300"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Live Customer DC Stock Usage Preview */}
          {formData.companyId && companyCustomerDCs.length > 0 && (() => {
            const totalRequested = formData.items.reduce((s, it) => s + (Number(it.quantity) || 0), 0);
            let remNeeded = totalRequested;
            const previewRows = companyCustomerDCs
              .map((rec) => {
                const tot = Number(rec.quantity || 0);
                const used = Number(rec.consumedQty || 0);
                const avail = Math.max(0, Math.round((tot - used) * 1000) / 1000);
                if (avail <= 0) return null;
                const take = remNeeded > 0 ? Math.min(remNeeded, avail) : 0;
                remNeeded = Math.max(0, Math.round((remNeeded - take) * 1000) / 1000);
                return {
                  id: rec.id,
                  dcNo: rec.customerDcNo || rec.challanNumber || '—',
                  date: new Date(rec.receiptDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
                  avail,
                  take,
                  leftAfter: Math.round((avail - take) * 1000) / 1000,
                  uom: rec.uom || '',
                };
              })
              .filter(Boolean) as Array<{ id: string; dcNo: string; date: string; avail: number; take: number; leftAfter: number; uom: string }>;

            if (previewRows.length === 0) return null;

            return (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 text-[11px] uppercase tracking-wider">
                    Customer DC Stock Usage (Oldest Date First)
                  </span>
                </div>
                <div className="space-y-2">
                  {previewRows.map((row) => (
                    <div
                      key={row.id}
                      className={`p-3 rounded-xl border transition-colors ${
                        row.take > 0
                          ? 'bg-white border-emerald-200 shadow-2xs'
                          : 'bg-white/70 border-slate-200/70'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-slate-900 text-xs">
                            Customer DC: {row.dcNo}
                          </span>
                          <span className="text-[11px] text-slate-500">({row.date})</span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] flex-wrap">
                          <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-medium">
                            Available: {row.avail} {row.uom}
                          </span>
                          {row.take > 0 && (
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                              Using: {row.take} {row.uom}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-800 font-semibold">
                            Balance: {row.leftAfter} {row.uom}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {remNeeded > 0 && (
                  <div className="text-[11px] font-semibold text-rose-600 pt-1">
                    Not enough Customer DC stock: {remNeeded} units short.
                  </div>
                )}
              </div>
            );
          })()}

          {/* Overall Remarks */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Remarks</label>
            <input
              type="text"
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-slate-300"
            />
          </div>
        </form>
      </SlideOverDrawer>
    </div>
  );
}
