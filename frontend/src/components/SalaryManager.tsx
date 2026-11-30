import { API_BASE_URL } from '../config';
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Clock,
  Printer,
  CheckCircle2,
  XCircle,
  Plus,
  RefreshCw,
  Trash2,
  Edit2,
  X,
  AlertCircle,
  IndianRupee,
  TrendingUp,
  Calendar,
  Download,
  Wallet
} from 'lucide-react';
import { UserSession } from '../types';
import PayslipPrintView, { PayslipData } from './PayslipPrintView';
import SlideOverDrawer from './common/SlideOverDrawer';
import CustomSelect from './common/CustomSelect';
import CustomDatePicker from './common/CustomDatePicker';
import TablePagination, { usePagination } from './common/TablePagination';

interface MonthlyAttendanceItem {
  id: string;
  workerId: string;
  monthYear: string;
  standardDays: number;
  presentDays: number;
  absentDays: number;
  paidLeaves: number;
  unpaidLeaves: number;
  status: string;
  approvedBy?: string | null;
  worker: {
    id: string;
    employeeId: string;
    monthlySalary: string | number;
    user: {
      fullName: string;
    };
  };
}

interface DailyAttendanceItem {
  id: string;
  workerId: string;
  date: string;
  status: string;
  shiftType?: string;
  overtimeHours?: string | number;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  remarks?: string | null;
  approvedBy?: string | null;
  worker: {
    employeeId: string;
    user: {
      fullName: string;
    };
  };
}

interface SalaryRecordItem {
  id: string;
  workerId: string;
  monthYear: string;
  baseSalary: string | number;
  leaveDays?: string | number;
  absenceDeduct: string | number;
  totalOtHours?: string | number;
  approvedOtAmt: string | number;
  approvedShiftAmt: string | number;
  foodAllowance?: string | number;
  totalSalary?: string | number;
  advanceDeduct?: string | number;
  foodExpenses?: string | number;
  netSalary: string | number;
  roundOffSalary?: string | number;
  isPaid: boolean;
  worker: {
    id: string;
    employeeId: string;
    phoneNumber?: string | null;
    monthlySalary: string | number;
    staffType?: string;
    hasFoodAllowance?: boolean;
    user: {
      fullName: string;
      username: string;
    };
  };
}

interface AdvanceItem {
  id: string;
  workerId: string;
  advanceDate: string;
  monthYear: string;
  amount: string | number;
  remarks?: string | null;
  worker: {
    id: string;
    employeeId: string;
    staffType?: string;
    user: { fullName: string };
  };
}

interface OvertimeItem {
  id: string;
  workerId: string;
  otDate: string;
  hours: string | number;
  calculatedAmt: string | number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  remarks?: string | null;
  worker: {
    id: string;
    employeeId: string;
    user: {
      fullName: string;
    };
  };
}

interface ExtraShiftItem {
  id: string;
  workerId: string;
  shiftDate: string;
  shiftType?: string | null;
  calculatedAmt: string | number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  remarks?: string | null;
  worker: {
    id?: string;
    employeeId: string;
    user: {
      fullName: string;
    };
  };
}

interface WorkerOption {
  id: string;
  employeeId: string;
  monthlySalary: string | number;
  overtimeRate: string | number;
  extraShiftRate: string | number;
  user: {
    fullName: string;
  };
}

interface SalaryManagerProps {
  session: UserSession;
}

export default function SalaryManager({ session }: SalaryManagerProps) {
  const [activeTab, setActiveTab] = useState<'attendance' | 'payroll' | 'overtime' | 'shifts' | 'advances'>('attendance');
  const [attendanceSubTab, setAttendanceSubTab] = useState<'daily' | 'monthly'>('daily');
  const [monthYear, setMonthYear] = useState('11-2026');
  const [records, setRecords] = useState<SalaryRecordItem[]>([]);
  const [advances, setAdvances] = useState<AdvanceItem[]>([]);
  const [monthlyAttendance, setMonthlyAttendance] = useState<MonthlyAttendanceItem[]>([]);
  const [dailyAttendance, setDailyAttendance] = useState<DailyAttendanceItem[]>([]);
  const [otEntries, setOtEntries] = useState<OvertimeItem[]>([]);
  const [shiftEntries, setShiftEntries] = useState<ExtraShiftItem[]>([]);
  const [workers, setWorkers] = useState<WorkerOption[]>([]);

  const dailyAttPagination = usePagination(dailyAttendance, 10);
  const monthlyAttPagination = usePagination(monthlyAttendance, 10);
  const payrollPagination = usePagination(records, 10);
  const otPagination = usePagination(otEntries, 10);
  const shiftsPagination = usePagination(shiftEntries, 10);
  const advancesPagination = usePagination(advances, 10);

  const [summary, setSummary] = useState({
    totalWorkers: 0,
    totalPayout: 0,
    paidWorkers: 0,
    pendingWorkers: 0,
  });

  const [loading, setLoading] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Payslip Print State
  const [selectedPayslipData, setSelectedPayslipData] = useState<PayslipData | null>(null);

  // Modals & Editing states
  const [attendanceModal, setAttendanceModal] = useState(false);
  const [otModal, setOtModal] = useState(false);
  const [shiftModal, setShiftModal] = useState(false);
  const [advanceModal, setAdvanceModal] = useState(false);
  const [editSalaryModal, setEditSalaryModal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Editing items
  const [editingSalaryRecord, setEditingSalaryRecord] = useState<SalaryRecordItem | null>(null);
  const [editSalBase, setEditSalBase] = useState<number | ''>('');
  const [editSalAbsence, setEditSalAbsence] = useState<number | ''>('');
  const [editSalOt, setEditSalOt] = useState<number | ''>('');
  const [editSalShift, setEditSalShift] = useState<number | ''>('');
  const [editSalFood, setEditSalFood] = useState<number | ''>('');
  const [editSalAdvance, setEditSalAdvance] = useState<number | ''>('');
  const [editSalFoodExp, setEditSalFoodExp] = useState<number | ''>('');
  const [editSalIsPaid, setEditSalIsPaid] = useState(false);

  // Advance Form
  const [advWorkerId, setAdvWorkerId] = useState('');
  const [advDate, setAdvDate] = useState(new Date().toISOString().split('T')[0]);
  const [advAmount, setAdvAmount] = useState<number | ''>('');
  const [advRemarks, setAdvRemarks] = useState('');

  const [editingOt, setEditingOt] = useState<OvertimeItem | null>(null);
  const [editingShift, setEditingShift] = useState<ExtraShiftItem | null>(null);

  // Attendance Form
  const [attLogMode, setAttLogMode] = useState<'daily' | 'monthly'>('daily');
  const [attWorkerId, setAttWorkerId] = useState('');
  const [attDate, setAttDate] = useState(new Date().toISOString().split('T')[0]);
  const [attDailyStatus, setAttDailyStatus] = useState<'PRESENT' | 'HALF_DAY' | 'ON_LEAVE'>('PRESENT');
  const [attShiftType, setAttShiftType] = useState<'NORMAL' | 'DOUBLE'>('NORMAL');
  const [attOvertimeHours, setAttOvertimeHours] = useState<number | ''>('');
  const [attRemarks, setAttRemarks] = useState('');
  const [attPresent, setAttPresent] = useState<number | ''>('');
  const [attAbsent, setAttAbsent] = useState<number | ''>('');

  // Overtime Form
  const [otWorkerId, setOtWorkerId] = useState('');
  const [otDate, setOtDate] = useState(new Date().toISOString().split('T')[0]);
  const [otHours, setOtHours] = useState<number | ''>('');
  const [otRate, setOtRate] = useState<number | ''>('');
  const [otRemarks, setOtRemarks] = useState('');

  // Extra Shift Form
  const [shiftWorkerId, setShiftWorkerId] = useState('');
  const [shiftDate, setShiftDate] = useState(new Date().toISOString().split('T')[0]);
  const [shiftType, setShiftType] = useState('Night Shift');
  const [shiftAmount, setShiftAmount] = useState<number | ''>('');
  const [shiftRemarks, setShiftRemarks] = useState('');

  const openAddOt = () => {
    setEditingOt(null);
    setOtWorkerId('');
    setOtDate(new Date().toISOString().split('T')[0]);
    setOtHours('');
    setOtRate('');
    setOtRemarks('');
    setFormError(null);
    setOtModal(true);
  };

  const openEditOt = (ot: OvertimeItem) => {
    setEditingOt(ot);
    setOtWorkerId(ot.workerId);
    setOtDate(ot.otDate ? ot.otDate.split('T')[0] : new Date().toISOString().split('T')[0]);
    setOtHours(Number(ot.hours));
    const calculatedRate = Number(ot.hours) > 0 ? Number(ot.calculatedAmt) / Number(ot.hours) : 100;
    setOtRate(calculatedRate);
    setOtRemarks(ot.remarks || '');
    setFormError(null);
    setOtModal(true);
  };

  const openAddShift = () => {
    setEditingShift(null);
    setShiftWorkerId('');
    setShiftDate(new Date().toISOString().split('T')[0]);
    setShiftType('Night Shift');
    setShiftAmount('');
    setShiftRemarks('');
    setFormError(null);
    setShiftModal(true);
  };

  const openEditShift = (shift: ExtraShiftItem) => {
    setEditingShift(shift);
    setShiftWorkerId(shift.workerId);
    setShiftDate(shift.shiftDate ? shift.shiftDate.split('T')[0] : new Date().toISOString().split('T')[0]);
    setShiftType(shift.shiftType || 'Night Shift');
    setShiftAmount(Number(shift.calculatedAmt));
    setShiftRemarks(shift.remarks || '');
    setFormError(null);
    setShiftModal(true);
  };

  const openEditSalaryRecord = (r: SalaryRecordItem) => {
    setEditingSalaryRecord(r);
    setEditSalBase(Number(r.baseSalary));
    setEditSalAbsence(Number(r.absenceDeduct));
    setEditSalOt(Number(r.approvedOtAmt));
    setEditSalShift(Number(r.approvedShiftAmt));
    setEditSalFood(Number(r.foodAllowance || 0));
    setEditSalAdvance(Number(r.advanceDeduct || 0));
    setEditSalFoodExp(Number(r.foodExpenses || 0));
    setEditSalIsPaid(r.isPaid);
    setFormError(null);
    setEditSalaryModal(true);
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const [salRes, otRes, shiftRes, advRes, workerRes, attMonthlyRes, attDailyRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/salary/records?monthYear=${monthYear}`, {
          headers: { Authorization: `Bearer ${session.token}` },
        }),
        fetch(`${API_BASE_URL}/api/salary/overtime`, {
          headers: { Authorization: `Bearer ${session.token}` },
        }),
        fetch(`${API_BASE_URL}/api/salary/extra-shifts`, {
          headers: { Authorization: `Bearer ${session.token}` },
        }),
        fetch(`${API_BASE_URL}/api/salary/advances?monthYear=${monthYear}`, {
          headers: { Authorization: `Bearer ${session.token}` },
        }),
        fetch(`${API_BASE_URL}/api/worker/profiles`, {
          headers: { Authorization: `Bearer ${session.token}` },
        }),
        fetch(`${API_BASE_URL}/api/salary/attendance?monthYear=${monthYear}`, {
          headers: { Authorization: `Bearer ${session.token}` },
        }),
        fetch(`${API_BASE_URL}/api/worker/attendance?month=${monthYear}`, {
          headers: { Authorization: `Bearer ${session.token}` },
        }),
      ]);

      if (salRes.ok) {
        const data = await salRes.json();
        setRecords(data.records || []);
        if (data.summary) {
          setSummary(data.summary);
        }
      }
      if (otRes.ok) {
        const data = await otRes.json();
        setOtEntries(data.entries || []);
      }
      if (shiftRes.ok) {
        const data = await shiftRes.json();
        setShiftEntries(data.entries || []);
      }
      if (advRes.ok) {
        const data = await advRes.json();
        setAdvances(data.advances || []);
      }
      if (workerRes.ok) {
        const data = await workerRes.json();
        setWorkers(data.workers || []);
      }
      if (attMonthlyRes.ok) {
        const data = await attMonthlyRes.json();
        setMonthlyAttendance(data.records || []);
      }
      if (attDailyRes.ok) {
        const data = await attDailyRes.json();
        setDailyAttendance(data.attendance || []);
      }
    } catch (err) {
      console.error('Failed to load salary data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleApproveDailyAttendance = async (id: string) => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/approvals/attendance/${id}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to approve attendance');
      setNotification({
        type: 'success',
        message: 'Daily attendance approved! Monthly 26-day register updated automatically.',
      });
      fetchData();
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message || 'Approval failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleRejectDailyAttendance = async (id: string) => {
    const reason = prompt('Please enter rejection reason:');
    if (reason === null) return;
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/approvals/attendance/${id}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ reason: reason || 'Rejected by admin' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reject attendance');
      setNotification({ type: 'success', message: 'Daily attendance rejected' });
      fetchData();
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message || 'Rejection failed' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [session.token, monthYear]);

  // Generate All Monthly Salaries
  const handleGenerateSalaries = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/salary/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ monthYear }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate salaries');
      }

      setNotification({
        type: 'success',
        message: data.message || `26-day salaries generated for ${monthYear}`,
      });
      fetchData();
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err.message || 'Failed to generate salaries',
      });
    } finally {
      setLoading(false);
    }
  };

  // Mark Salary as Paid
  const handleMarkPaid = async (id: string) => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/salary/records/${id}/pay`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${session.token}` },
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update payment status');
      }

      setNotification({
        type: 'success',
        message: data.message || 'Salary marked as PAID',
      });
      fetchData();
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err.message || 'Failed to update status',
      });
    } finally {
      setLoading(false);
    }
  };

  // View & Print Payslip
  const handleViewPayslip = async (id: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/salary/records/${id}/payslip`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSelectedPayslipData(data);
      }
    } catch (err) {
      console.error('Failed to load payslip:', err);
    }
  };

  // Submit Attendance (Daily or Monthly)
  const handleAttendanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!attWorkerId) {
      setFormError('Select worker');
      return;
    }

    try {
      setLoading(true);
      if (attLogMode === 'daily') {
        const res = await fetch(`${API_BASE_URL}/api/worker/attendance`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({
            workerId: attWorkerId,
            date: attDate,
            status: attDailyStatus,
            shiftType: attShiftType,
            overtimeHours: Number(attOvertimeHours) || 0,
            remarks: attRemarks || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save daily attendance');
        setNotification({
          type: 'success',
          message: data.message || 'Daily attendance recorded and approved',
        });
        setAttOvertimeHours('');
        setAttRemarks('');
        setAttendanceModal(false);
        handleGenerateSalaries();
      } else {
        const res = await fetch(`${API_BASE_URL}/api/salary/attendance`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({
            workerId: attWorkerId,
            monthYear,
            standardDays: 26,
            presentDays: Number(attPresent),
            absentDays: Number(attAbsent),
            unpaidLeaves: Number(attAbsent),
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to save attendance');
        }

        setNotification({
          type: 'success',
          message: data.message || 'Attendance logged successfully',
        });
        setAttendanceModal(false);
        handleGenerateSalaries();
      }
    } catch (err: any) {
      setFormError(err.message || 'Failed to save attendance');
    } finally {
      setLoading(false);
    }
  };

  // Submit Overtime (Create or Update)
  const handleOtSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!otWorkerId || !otHours || Number(otHours) <= 0) {
      setFormError('Please select operator and enter valid OT hours');
      return;
    }

    try {
      setLoading(true);
      const url = editingOt
        ? `${API_BASE_URL}/api/salary/overtime/${editingOt.id}`
        : `${API_BASE_URL}/api/salary/overtime`;
      const method = editingOt ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          workerId: otWorkerId,
          otDate,
          hours: Number(otHours),
          ratePerHour: Number(otRate) || 100,
          remarks: otRemarks || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to log overtime');
      }

      setNotification({
        type: 'success',
        message: data.message || (editingOt ? 'Overtime updated successfully' : 'Overtime recorded successfully'),
      });
      setOtModal(false);
      setEditingOt(null);
      setOtRemarks('');
      fetchData();
    } catch (err: any) {
      setFormError(err.message || 'Failed to log overtime');
    } finally {
      setLoading(false);
    }
  };

  // Approve Overtime
  const handleApproveOt = async (id: string) => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/salary/overtime/${id}/approve`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (res.ok) {
        setNotification({ type: 'success', message: 'Overtime entry approved' });
        fetchData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Reject Overtime
  const handleRejectOt = async (id: string) => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/salary/overtime/${id}/reject`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ reason: 'Admin rejected' }),
      });
      if (res.ok) {
        setNotification({ type: 'success', message: 'Overtime entry rejected' });
        fetchData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Submit Extra Shift (Create or Update)
  const handleShiftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!shiftWorkerId || !shiftAmount || Number(shiftAmount) <= 0) {
      setFormError('Please select operator and enter shift allowance');
      return;
    }

    try {
      setLoading(true);
      const url = editingShift
        ? `${API_BASE_URL}/api/salary/extra-shifts/${editingShift.id}`
        : `${API_BASE_URL}/api/salary/extra-shifts`;
      const method = editingShift ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          workerId: shiftWorkerId,
          shiftDate,
          shiftType,
          amount: Number(shiftAmount),
          remarks: shiftRemarks || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to log extra shift');
      }

      setNotification({
        type: 'success',
        message: data.message || (editingShift ? 'Extra shift updated successfully' : 'Extra shift recorded successfully'),
      });
      setShiftModal(false);
      setEditingShift(null);
      setShiftRemarks('');
      fetchData();
    } catch (err: any) {
      setFormError(err.message || 'Failed to log extra shift');
    } finally {
      setLoading(false);
    }
  };

  // Approve Extra Shift
  const handleApproveShift = async (id: string) => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/salary/extra-shifts/${id}/approve`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (res.ok) {
        setNotification({ type: 'success', message: 'Extra shift approved' });
        fetchData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteOt = async (id: string) => {
    if (!confirm('Are you sure you want to delete this overtime entry?')) return;
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/salary/overtime/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete overtime');
      setNotification({ type: 'success', message: data.message });
      fetchData();
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteShift = async (id: string) => {
    if (!confirm('Are you sure you want to delete this extra shift entry?')) return;
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/salary/extra-shifts/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete extra shift');
      setNotification({ type: 'success', message: data.message });
      fetchData();
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateSalaryRecordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSalaryRecord) return;
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/salary/records/${editingSalaryRecord.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          baseSalary: editSalBase !== '' ? Number(editSalBase) : 0,
          absenceDeduct: editSalAbsence !== '' ? Number(editSalAbsence) : 0,
          approvedOtAmt: editSalOt !== '' ? Number(editSalOt) : 0,
          approvedShiftAmt: editSalShift !== '' ? Number(editSalShift) : 0,
          foodAllowance: editSalFood !== '' ? Number(editSalFood) : 0,
          advanceDeduct: editSalAdvance !== '' ? Number(editSalAdvance) : 0,
          foodExpenses: editSalFoodExp !== '' ? Number(editSalFoodExp) : 0,
          isPaid: editSalIsPaid,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update salary record');
      setNotification({ type: 'success', message: 'Salary record updated successfully' });
      setEditSalaryModal(false);
      setEditingSalaryRecord(null);
      fetchData();
    } catch (err: any) {
      setFormError(err.message || 'Failed to update salary record');
    } finally {
      setLoading(false);
    }
  };

  const handleRecordAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advWorkerId || !advAmount || Number(advAmount) <= 0) {
      setFormError('Please select a worker and enter a valid advance amount');
      return;
    }
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/salary/advances`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          workerId: advWorkerId,
          advanceDate: advDate,
          amount: Number(advAmount),
          remarks: advRemarks || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to record advance');
      setNotification({ type: 'success', message: data.message || 'Advance recorded' });
      setAdvanceModal(false);
      setAdvAmount('');
      setAdvRemarks('');
      fetchData();
    } catch (err: any) {
      setFormError(err.message || 'Failed to record advance');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAdvance = async (id: string) => {
    if (!confirm('Delete this advance entry?')) return;
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/salary/advances/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (res.ok) {
        setNotification({ type: 'success', message: 'Advance deleted' });
        fetchData();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadSalarySheetPDF = () => {
    const [mStr, yStr] = monthYear.split('-');
    const monthNames = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
    const monthName = monthNames[Math.max(0, parseInt(mStr, 10) - 1)] || mStr;

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(`SALARY   |   MONTH - ${monthName}   |   YEAR - ${yStr}`, 148, 14, { align: 'center' });

    const fmt = (n: number) => (n > 0 ? n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-');

    const mapRow = (r: SalaryRecordItem, idx: number) => {
      const basic = Number(r.baseSalary || 0);
      const leave = Number(r.leaveDays || 0);
      const salaryAfterLeave = Math.max(0, basic - Number(r.absenceDeduct || 0));
      const otHrs = Number(r.totalOtHours || 0);
      const otSal = Number(r.approvedOtAmt || 0);
      const extraSal = Number(r.approvedShiftAmt || 0);
      const foodAllow = Number(r.foodAllowance || 0);
      const totSal = Number(r.totalSalary || salaryAfterLeave + otSal + extraSal + foodAllow);
      const adv = Number(r.advanceDeduct || 0);
      const foodExp = Number(r.foodExpenses || 0);
      const net = Number(r.netSalary || Math.max(0, totSal - adv - foodExp));
      const roundOff = Number(r.roundOffSalary || Math.ceil(net / 10) * 10);
      return [
        idx + 1,
        r.worker.user.fullName,
        fmt(basic),
        leave.toFixed(2),
        fmt(salaryAfterLeave),
        otHrs.toFixed(2),
        fmt(otSal),
        fmt(extraSal),
        fmt(foodAllow),
        fmt(totSal),
        fmt(adv),
        fmt(foodExp),
        fmt(net),
        fmt(roundOff),
      ];
    };

    const operators = records.filter(r => r.worker.staffType !== 'STAFF');
    const staff = records.filter(r => r.worker.staffType === 'STAFF');

    const head = [[
      'S.NO', 'NAME', 'BASIC SALARY', 'LEAVE', 'SALARY', 'TOTAL OT HOURS',
      'OVER TIME SALARY', 'EXTRA WORK SALARY', 'FOOD ALLOWANCE', 'TOTAL SALARY',
      'ADVANCE', 'FOOD EXPENSES', 'NET SALARY', 'ROUND OFF'
    ]];

    const opRows = operators.map((r, i) => mapRow(r, i));
    const opTotRound = operators.reduce((s, r) => s + Number(r.roundOffSalary || Math.ceil(Number(r.netSalary) / 10) * 10), 0);
    const opTotBasic = operators.reduce((s, r) => s + Number(r.baseSalary || 0), 0);

    autoTable(doc, {
      startY: 19,
      head,
      body: opRows,
      foot: [['', 'TOTAL', fmt(opTotBasic), '', '', '', '', '', '', '', '', '', '', fmt(opTotRound)]],
      theme: 'grid',
      styles: { fontSize: 7, cellPadding: 1.5, halign: 'right' },
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center' },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
      columnStyles: { 0: { halign: 'center', cellWidth: 9 }, 1: { halign: 'left', cellWidth: 30 } },
    });

    let nextY = (doc as any).lastAutoTable.finalY + 5;

    if (staff.length > 0) {
      const staffRows = staff.map((r, i) => mapRow(r, i));
      const staffTotBasic = staff.reduce((s, r) => s + Number(r.baseSalary || 0), 0);
      const staffTotRound = staff.reduce((s, r) => s + Number(r.roundOffSalary || Math.ceil(Number(r.netSalary) / 10) * 10), 0);
      autoTable(doc, {
        startY: nextY,
        body: staffRows,
        foot: [['', 'TOTAL (STAFF)', fmt(staffTotBasic), '', '', '', '', '', '', '', '', '', '', fmt(staffTotRound)]],
        theme: 'grid',
        styles: { fontSize: 7, cellPadding: 1.5, halign: 'right' },
        footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
        columnStyles: { 0: { halign: 'center', cellWidth: 9 }, 1: { halign: 'left', cellWidth: 30 } },
      });
      nextY = (doc as any).lastAutoTable.finalY + 6;
    }

    // Bottom Left Summary: SALARY FOR THE MONTH
    const summaryRows = records.map((r, i) => [
      i + 1,
      r.worker.user.fullName,
      fmt(Number(r.roundOffSalary || Math.ceil(Number(r.netSalary) / 10) * 10)),
    ]);
    const grandTotalRound = records.reduce((s, r) => s + Number(r.roundOffSalary || Math.ceil(Number(r.netSalary) / 10) * 10), 0);

    autoTable(doc, {
      startY: nextY,
      margin: { left: 14, right: 170 },
      head: [[{ content: `SALARY FOR THE MONTH OF ${monthName} ${yStr}`, colSpan: 3, styles: { halign: 'center' } }], ['S.NO', 'NAME', 'SALARY']],
      body: summaryRows,
      foot: [['', 'TOTAL', fmt(grandTotalRound)]],
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 1.5 },
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
      columnStyles: { 0: { halign: 'center', cellWidth: 12 }, 2: { halign: 'right' } },
    });

    // Bottom Right: ADVANCE Breakdown
    const advByWorker = records.map((r) => {
      const wAdvs = advances.filter(a => a.workerId === r.workerId);
      const tot = wAdvs.reduce((s, a) => s + Number(a.amount || 0), 0);
      const datesAndAmts = wAdvs.slice(0, 3).map(a => `${new Date(a.advanceDate).toLocaleDateString('en-IN')}: Rs.${Number(a.amount).toLocaleString('en-IN')}`).join(' | ');
      return [r.worker.user.fullName, datesAndAmts || '-', fmt(tot)];
    });
    const totAdvances = advances.reduce((s, a) => s + Number(a.amount || 0), 0);

    autoTable(doc, {
      startY: nextY,
      margin: { left: 135, right: 14 },
      head: [[{ content: 'ADVANCE', colSpan: 3, styles: { halign: 'center' } }], ['NAME', 'DATE & AMOUNT DETAILS', 'TOTAL']],
      body: advByWorker,
      foot: [['', 'TOTAL ADVANCE', fmt(totAdvances)]],
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 1.5 },
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
      columnStyles: { 2: { halign: 'right' } },
    });

    doc.save(`SVT_Salary_Sheet_${monthName}_${yStr}.pdf`);
  };

  const handleDeleteSalaryRecord = async (id: string) => {
    if (!confirm('Are you sure you want to delete this salary record?')) return;
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/salary/records/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete salary record');
      setNotification({ type: 'success', message: data.message || 'Salary record deleted' });
      fetchData();
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  // Aggregate metrics
  const totalOtPayout = otEntries
    .filter(o => o.status === 'APPROVED')
    .reduce((sum, o) => sum + parseFloat(o.calculatedAmt.toString()), 0);

  const totalShiftPayout = shiftEntries
    .filter(s => s.status === 'APPROVED')
    .reduce((sum, s) => sum + parseFloat(s.calculatedAmt.toString()), 0);

  const totalAbsenceDeductions = records.reduce(
    (sum, r) => sum + parseFloat(r.absenceDeduct.toString()),
    0
  );

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`p-4 rounded-2xl flex items-center justify-between border ${notification.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
          >
            <div className="flex items-center gap-2 text-sm font-medium">
              {notification.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600" />
              )}
              <span>{notification.message}</span>
            </div>
            <button
              onClick={() => setNotification(null)}
              className="p-1 hover:bg-slate-200/50 rounded-lg whitespace-nowrap"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-3.5 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-xs font-medium text-slate-500 uppercase tracking-wider truncate">
              Total Salary Payout
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white border border-slate-300 text-slate-900 flex items-center justify-center shrink-0">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3">
            <span className="text-lg sm:text-2xl font-semibold text-slate-900 tracking-tight">
              ₹{summary.totalPayout.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </span>
            <span className="text-[10px] sm:text-xs text-slate-500 ml-1.5 sm:ml-2">26-day basis</span>
          </div>
        </div>

        <div className="p-3.5 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-xs font-medium text-slate-500 uppercase tracking-wider truncate">
              Approved Overtime
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3">
            <span className="text-lg sm:text-2xl font-semibold text-slate-900 tracking-tight">
              ₹{totalOtPayout.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </span>
            <span className="text-[10px] sm:text-xs text-emerald-700 font-medium ml-1.5 sm:ml-2">approved</span>
          </div>
        </div>

        <div className="p-3.5 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-xs font-medium text-slate-500 uppercase tracking-wider truncate">
              Extra Shifts Allowance
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-800 shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3">
            <span className="text-lg sm:text-2xl font-semibold text-slate-900 tracking-tight">
              ₹{totalShiftPayout.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </span>
            <span className="text-[10px] sm:text-xs text-slate-500 ml-1.5 sm:ml-2">night & special</span>
          </div>
        </div>

        <div className="p-3.5 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-xs font-medium text-slate-500 uppercase tracking-wider truncate">
              Absence Deductions
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-rose-50 flex items-center justify-center text-rose-600 shrink-0">
              <XCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3">
            <span className="text-lg sm:text-2xl font-semibold text-slate-900 tracking-tight">
              -₹{totalAbsenceDeductions.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </span>
            <span className="text-[10px] sm:text-xs text-rose-700 font-medium ml-1.5 sm:ml-2">unpaid leave</span>
          </div>
        </div>
      </div>

      {/* Sub-Tabs Switcher & Controls (Single Clean Row on Desktop) */}
      <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
        {/* Module Switcher Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-100 border border-slate-200/80 overflow-x-auto xl:overflow-visible shrink-0">
          <button
            onClick={() => setActiveTab('attendance')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all shrink-0 ${activeTab === 'attendance'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
              } whitespace-nowrap`}
          >
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span>Attendance</span>
          </button>
          <button
            onClick={() => setActiveTab('payroll')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all shrink-0 ${activeTab === 'payroll'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
              } whitespace-nowrap`}
          >
            <IndianRupee className="w-3.5 h-3.5 shrink-0" />
            <span>Salary</span>
          </button>
          <button
            onClick={() => setActiveTab('overtime')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all shrink-0 ${activeTab === 'overtime'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
              } whitespace-nowrap`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Overtime</span>
          </button>
          <button
            onClick={() => setActiveTab('shifts')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all shrink-0 ${activeTab === 'shifts'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
              } whitespace-nowrap`}
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>Extra Shifts</span>
          </button>
          <button
            onClick={() => setActiveTab('advances')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all shrink-0 ${activeTab === 'advances'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
              } whitespace-nowrap`}
          >
            <Wallet className="w-3.5 h-3.5 shrink-0" />
            <span>Advances</span>
          </button>
        </div>

        {/* Action Bar (Single Row) */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-end">
          {/* Month Selector */}
          <div className="w-44 shrink-0">
            <CustomSelect
              value={monthYear}
              onChange={setMonthYear}
              options={[
                { value: '11-2026', label: 'November 2026' },
                { value: '10-2026', label: 'October 2026' },
                { value: '09-2026', label: 'September 2026' },
                { value: '08-2026', label: 'August 2026' },
                { value: '12-2026', label: 'December 2026' },
              ]}
            />
          </div>

          {activeTab === 'attendance' ? (
            <button
              onClick={() => {
                setFormError(null);
                setAttendanceModal(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 transition-all shadow-2xs whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Attendance</span>
            </button>
          ) : activeTab === 'payroll' ? (
            <>
              <button
                onClick={handleDownloadSalarySheetPDF}
                disabled={records.length === 0}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 disabled:opacity-50 transition-all shadow-2xs whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
              <button
                onClick={handleGenerateSalaries}
                disabled={loading}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 disabled:opacity-50 transition-all shadow-2xs whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Calculate</span>
              </button>
            </>
          ) : activeTab === 'overtime' ? (
            <button
              onClick={openAddOt}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 transition-all shadow-2xs whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Overtime</span>
            </button>
          ) : activeTab === 'advances' ? (
            <button
              onClick={() => {
                setFormError(null);
                setAdvWorkerId('');
                setAdvAmount('');
                setAdvRemarks('');
                setAdvanceModal(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 transition-all shadow-2xs whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Advance</span>
            </button>
          ) : (
            <button
              onClick={openAddShift}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 transition-all shadow-2xs whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Extra Shift</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-View 0: Attendance Register & Daily Submissions (Split through buttons) */}
      {activeTab === 'attendance' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-100 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setAttendanceSubTab('daily')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all whitespace-nowrap ${
                  attendanceSubTab === 'daily'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Daily Attendance
              </button>
              <button
                type="button"
                onClick={() => setAttendanceSubTab('monthly')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all whitespace-nowrap ${
                  attendanceSubTab === 'monthly'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monthly Register
              </button>
            </div>
          </div>

          {attendanceSubTab === 'daily' ? (
          <div className="bg-white border border-slate-200/80 rounded-3xl shadow-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Date</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Worker</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Shift</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Overtime</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Notes</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Approval</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">Loading...</td>
                    </tr>
                  ) : dailyAttendance.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        No daily attendance entries found.
                      </td>
                    </tr>
                  ) : (
                    dailyAttPagination.paginatedItems.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                          {new Date(d.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{d.worker?.user?.fullName || 'Worker'}</div>
                          <div className="text-[10px] text-slate-500 font-mono">ID: {d.worker?.employeeId || '—'}</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                              d.status === 'PRESENT'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : d.status === 'HALF_DAY'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {d.status === 'PRESENT' ? 'Present' : d.status === 'HALF_DAY' ? 'Half Day' : 'Leave'}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-700 font-medium">
                          {d.shiftType === 'DOUBLE' ? 'Double Shift' : 'Normal Shift'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-800">
                          {Number(d.overtimeHours || 0) > 0 ? `${Number(d.overtimeHours)} hrs` : '—'}
                        </td>
                        <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                          {d.remarks || '—'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium border ${
                              d.approvalStatus === 'APPROVED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : d.approvalStatus === 'PENDING'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {d.approvalStatus === 'APPROVED'
                              ? 'Approved'
                              : d.approvalStatus === 'PENDING'
                              ? 'Pending'
                              : 'Rejected'}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {d.approvalStatus === 'PENDING' ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => handleApproveDailyAttendance(d.id)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-semibold transition-colors"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => handleRejectDailyAttendance(d.id)}
                                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-rose-600 hover:bg-rose-50 text-[10px] font-semibold transition-colors"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px]">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={dailyAttPagination.page}
              pageSize={dailyAttPagination.pageSize}
              totalItems={dailyAttPagination.totalItems}
              onPageChange={dailyAttPagination.setPage}
              onPageSizeChange={dailyAttPagination.setPageSize}
            />
          </div>
          ) : (
          <div className="bg-white border border-slate-200/80 rounded-3xl shadow-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Worker Name</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Employee ID</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Monthly Base</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Standard Days</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Present Days</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Absent Days</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Deduction (₹)</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyAttendance.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-400">
                        No monthly attendance records for {monthYear}.
                      </td>
                    </tr>
                  ) : (
                    monthlyAttPagination.paginatedItems.map((m) => {
                      const dailyRate = Number(m.worker.monthlySalary) / (m.standardDays || 26);
                      const estDeduction = Number(m.absentDays) * dailyRate;
                      return (
                        <tr key={m.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                            {m.worker.user.fullName}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                            {m.worker.employeeId}
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap font-medium">
                            ₹{Number(m.worker.monthlySalary).toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                            {m.standardDays} Days
                          </td>
                          <td className="py-3 px-4 font-semibold text-emerald-700 whitespace-nowrap">
                            {m.presentDays} Days
                          </td>
                          <td className="py-3 px-4 font-semibold text-rose-600 whitespace-nowrap">
                            {m.absentDays} Days
                          </td>
                          <td className="py-3 px-4 font-semibold text-rose-700 whitespace-nowrap">
                            {estDeduction > 0 ? `-₹${estDeduction.toFixed(0)}` : '₹0'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Synced
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <button
                              onClick={() => {
                                setAttWorkerId(m.workerId);
                                setAttPresent(m.presentDays);
                                setAttAbsent(m.absentDays);
                                setAttendanceModal(true);
                              }}
                              className="px-2.5 py-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 text-[11px] font-medium transition-colors"
                            >
                              Edit
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={monthlyAttPagination.page}
              pageSize={monthlyAttPagination.pageSize}
              totalItems={monthlyAttPagination.totalItems}
              onPageChange={monthlyAttPagination.setPage}
              onPageSizeChange={monthlyAttPagination.setPageSize}
            />
          </div>
          )}
        </div>
      ) : activeTab === 'payroll' ? (
        <div className="bg-white border border-slate-200/80 rounded-3xl shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-4 whitespace-nowrap text-left">Name</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Basic</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Leave</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Salary</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">OT Hrs</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">OT Salary</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Extra Work</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Food Allow.</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Total Salary</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Advance</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Food Exp.</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Net Salary</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Round Off</th>
                  <th className="py-3.5 px-3 text-left whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-4 text-left whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={15} className="py-12 text-center text-slate-400 whitespace-nowrap">
                      Calculating payroll...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={15} className="py-12 text-center text-slate-400 whitespace-nowrap">
                      <IndianRupee className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                      No salary records generated for this cycle yet.
                    </td>
                  </tr>
                ) : (
                  payrollPagination.paginatedItems.map(r => {
                    const basic = Number(r.baseSalary || 0);
                    const leave = Number(r.leaveDays || 0);
                    const salaryAfterLeave = Math.max(0, basic - Number(r.absenceDeduct || 0));
                    const otHrs = Number(r.totalOtHours || 0);
                    const otSal = Number(r.approvedOtAmt || 0);
                    const extraSal = Number(r.approvedShiftAmt || 0);
                    const foodAllow = Number(r.foodAllowance || 0);
                    const totSal = Number(r.totalSalary || salaryAfterLeave + otSal + extraSal + foodAllow);
                    const adv = Number(r.advanceDeduct || 0);
                    const foodExp = Number(r.foodExpenses || 0);
                    const net = Number(r.netSalary || Math.max(0, totSal - adv - foodExp));
                    const roundOff = Number(r.roundOffSalary || Math.ceil(net / 10) * 10);
                    return (
                    <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{r.worker.user.fullName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{r.worker.employeeId}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-800 whitespace-nowrap">
                        ₹{basic.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600 whitespace-nowrap">
                        {leave.toFixed(1)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-medium text-slate-900 whitespace-nowrap">
                        ₹{salaryAfterLeave.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600 whitespace-nowrap">
                        {otHrs.toFixed(1)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-700 whitespace-nowrap">
                        {otSal > 0 ? `₹${otSal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-700 whitespace-nowrap">
                        {extraSal > 0 ? `₹${extraSal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-700 whitespace-nowrap">
                        {foodAllow > 0 ? `₹${foodAllow.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                        ₹{totSal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-rose-600 whitespace-nowrap">
                        {adv > 0 ? `-₹${adv.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-rose-600 whitespace-nowrap">
                        {foodExp > 0 ? `-₹${foodExp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-800 whitespace-nowrap">
                        ₹{net.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-950 whitespace-nowrap">
                        ₹{roundOff.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-3 text-left whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-medium border ${r.isPaid
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                        >
                          {r.isPaid ? 'Paid' : 'Unpaid'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-left whitespace-nowrap">
                        <div className="flex items-center justify-start gap-1.5">
                          <button
                            onClick={() => handleViewPayslip(r.id)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium transition-colors whitespace-nowrap"
                            title="Print Payslip"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Payslip</span>
                          </button>
                          {!r.isPaid && (
                            <button
                              onClick={() => handleMarkPaid(r.id)}
                              className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium transition-colors whitespace-nowrap"
                              title="Mark as Paid"
                            >
                              Mark Paid
                            </button>
                          )}
                          {session.role === 'ADMIN' && (
                            <>
                              <button
                                onClick={() => openEditSalaryRecord(r)}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
                                title="Edit Salary / Food Expenses"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteSalaryRecord(r.id)}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors whitespace-nowrap"
                                title="Delete Salary Record"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={payrollPagination.page}
            pageSize={payrollPagination.pageSize}
            totalItems={payrollPagination.totalItems}
            onPageChange={payrollPagination.setPage}
            onPageSizeChange={payrollPagination.setPageSize}
          />
        </div>
      ) : activeTab === 'overtime' ? (
        /* Sub-View 2: Overtime Table */
        <div className="bg-white border border-slate-200/80 rounded-3xl shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-4 whitespace-nowrap text-left">Date</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-left">Operator</th>
                  <th className="py-3.5 px-4 text-left whitespace-nowrap">OT Hours</th>
                  <th className="py-3.5 px-4 text-left whitespace-nowrap">Calculated Amount (₹)</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-left">Remarks / Purpose</th>
                  <th className="py-3.5 px-4 text-left whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-4 text-left whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {otEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 whitespace-nowrap">
                      No overtime entries recorded yet. Click "+ Log Overtime Entry" to add overtime shifts.
                    </td>
                  </tr>
                ) : (
                  otPagination.paginatedItems.map(ot => (
                    <tr key={ot.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 text-slate-600 font-medium whitespace-nowrap">
                        {new Date(ot.otDate).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {ot.worker.user.fullName}
                      </td>
                      <td className="py-3 px-4 text-left font-medium text-slate-900 whitespace-nowrap">
                        {parseFloat(ot.hours.toString())} hrs
                      </td>
                      <td className="py-3 px-4 text-left font-semibold text-emerald-700 whitespace-nowrap">
                        ₹{parseFloat(ot.calculatedAmt.toString()).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {ot.remarks || '—'}
                      </td>
                      <td className="py-3 px-4 text-left whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-medium border ${ot.status === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : ot.status === 'REJECTED'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                        >
                          {ot.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-left whitespace-nowrap">
                        <div className="flex items-center justify-start gap-1.5">
                          {ot.status === 'PENDING' && session.role === 'ADMIN' && (
                            <>
                              <button
                                onClick={() => handleApproveOt(ot.id)}
                                className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-medium whitespace-nowrap"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => handleRejectOt(ot.id)}
                                className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-medium whitespace-nowrap"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {session.role === 'ADMIN' ? (
                            <>
                              <button
                                onClick={() => openEditOt(ot)}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
                                title="Edit Overtime Entry"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteOt(ot.id)}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors whitespace-nowrap"
                                title="Delete Overtime Entry"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-400 text-[11px] italic">View Only</span>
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
            page={otPagination.page}
            pageSize={otPagination.pageSize}
            totalItems={otPagination.totalItems}
            onPageChange={otPagination.setPage}
            onPageSizeChange={otPagination.setPageSize}
          />
        </div>
      ) : activeTab === 'shifts' ? (
        /* Sub-View 3: Extra Shifts Table */
        <div className="bg-white border border-slate-200/80 rounded-3xl shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-4 whitespace-nowrap text-left">Date</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-left">Operator</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-left">Shift Type</th>
                  <th className="py-3.5 px-4 text-left whitespace-nowrap">Allowance Amount (₹)</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-left">Remarks</th>
                  <th className="py-3.5 px-4 text-left whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-4 text-left whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shiftEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 whitespace-nowrap">
                      No extra shifts logged yet. Click "+ Record Extra Shift" to add night or holiday special shifts.
                    </td>
                  </tr>
                ) : (
                  shiftsPagination.paginatedItems.map(s => (
                    <tr key={s.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 text-slate-600 font-medium whitespace-nowrap">
                        {new Date(s.shiftDate).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {s.worker.user.fullName}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-800">
                          {s.shiftType || 'Night Shift'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-left font-semibold text-emerald-700 whitespace-nowrap">
                        ₹{parseFloat(s.calculatedAmt.toString()).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {s.remarks || '—'}
                      </td>
                      <td className="py-3 px-4 text-left whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-medium border ${s.status === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-left whitespace-nowrap">
                        <div className="flex items-center justify-start gap-1.5">
                          {s.status === 'PENDING' && session.role === 'ADMIN' && (
                            <button
                              onClick={() => handleApproveShift(s.id)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-medium whitespace-nowrap"
                            >
                              Approve
                            </button>
                          )}
                          {session.role === 'ADMIN' ? (
                            <>
                              <button
                                onClick={() => openEditShift(s)}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
                                title="Edit Extra Shift"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteShift(s.id)}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors whitespace-nowrap"
                                title="Delete Extra Shift"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-400 text-[11px] italic">View Only</span>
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
            page={shiftsPagination.page}
            pageSize={shiftsPagination.pageSize}
            totalItems={shiftsPagination.totalItems}
            onPageChange={shiftsPagination.setPage}
            onPageSizeChange={shiftsPagination.setPageSize}
          />
        </div>
      ) : (
        /* Sub-View 5: Worker Advances Table */
        <div className="bg-white border border-slate-200/80 rounded-3xl shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-4 whitespace-nowrap text-left">Date</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-left">Name</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-left">Employee ID</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">Advance Amount (₹)</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-left">Remarks</th>
                  <th className="py-3.5 px-4 text-left whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {advances.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 whitespace-nowrap">
                      No advances recorded for this month yet.
                    </td>
                  </tr>
                ) : (
                  advancesPagination.paginatedItems.map((adv) => (
                    <tr key={adv.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {new Date(adv.advanceDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {adv.worker?.user?.fullName || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {adv.worker?.employeeId || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-rose-700 whitespace-nowrap">
                        ₹{Number(adv.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {adv.remarks || '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {session.role === 'ADMIN' ? (
                          <button
                            onClick={() => handleDeleteAdvance(adv.id)}
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Delete Advance"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span className="text-slate-400 text-[11px] italic">View Only</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={advancesPagination.page}
            pageSize={advancesPagination.pageSize}
            totalItems={advancesPagination.totalItems}
            onPageChange={advancesPagination.setPage}
            onPageSizeChange={advancesPagination.setPageSize}
          />
        </div>
      )}

      {/* Drawer: Log Attendance (Daily or Monthly) */}
      <SlideOverDrawer
        isOpen={attendanceModal}
        onClose={() => setAttendanceModal(false)}
        title={attLogMode === 'daily' ? 'Log Daily Attendance' : 'Log Monthly Attendance'}
        subtitle={attLogMode === 'daily' ? 'Record daily status, shift, and overtime' : `26-Day Standard Basis for ${monthYear}`}
        widthClass="sm:max-w-xl"
        footer={
          <div className="flex items-center gap-3 w-full">
            <button
              type="button"
              onClick={() => setAttendanceModal(false)}
              className="flex-1 px-4 py-2.5 rounded-2xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="attendance-form"
              disabled={loading}
              className="flex-1 px-5 py-2.5 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 disabled:opacity-50 transition-all shadow-2xs whitespace-nowrap"
            >
              {loading ? 'Saving...' : 'Save & Recalculate'}
            </button>
          </div>
        }
      >
        <form id="attendance-form" onSubmit={handleAttendanceSubmit} className="space-y-4 text-xs">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {formError}
            </div>
          )}

          {/* Mode Switcher: Daily vs Monthly */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 border border-slate-200/80">
            <button
              type="button"
              onClick={() => setAttLogMode('daily')}
              className={`py-2 rounded-xl text-xs font-semibold transition-all ${
                attLogMode === 'daily'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daily Attendance
            </button>
            <button
              type="button"
              onClick={() => setAttLogMode('monthly')}
              className={`py-2 rounded-xl text-xs font-semibold transition-all ${
                attLogMode === 'monthly'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monthly Register
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
              Worker Name *
            </label>
            <CustomSelect
              value={attWorkerId}
              onChange={setAttWorkerId}
              placeholder="-- Select Worker --"
              options={workers.map(w => ({
                value: w.id,
                label: `${w.user.fullName} (${w.employeeId})`
              }))}
            />
          </div>

          {attLogMode === 'daily' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Date *
                  </label>
                  <CustomDatePicker
                    value={attDate}
                    onChange={setAttDate}
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Attendance Status *
                  </label>
                  <CustomSelect
                    value={attDailyStatus}
                    onChange={(val) => setAttDailyStatus(val as any)}
                    options={[
                      { value: 'PRESENT', label: 'Full Day Present' },
                      { value: 'HALF_DAY', label: 'Half Day' },
                      { value: 'ON_LEAVE', label: 'On Leave' },
                    ]}
                    searchable={false}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Shift Type *
                  </label>
                  <CustomSelect
                    value={attShiftType}
                    onChange={(val) => setAttShiftType(val as any)}
                    options={[
                      { value: 'NORMAL', label: 'Normal Shift' },
                      { value: 'DOUBLE', label: 'Double Shift' },
                    ]}
                    searchable={false}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Overtime Hours
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={attOvertimeHours}
                    onChange={(e) => setAttOvertimeHours(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Remarks
                </label>
                <input
                  type="text"
                  value={attRemarks}
                  onChange={(e) => setAttRemarks(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-slate-300"
                />
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Present Days *
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="31"
                  required
                  value={attPresent}
                  onChange={e => {
                    const val = parseFloat(e.target.value) || 0;
                    setAttPresent(val);
                    setAttAbsent(Math.max(0, 26 - val));
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-300"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Absent Days *
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="31"
                  required
                  value={attAbsent}
                  onChange={e => setAttAbsent(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-rose-600 focus:outline-none focus:border-slate-300"
                />
              </div>
            </div>
          )}
        </form>
      </SlideOverDrawer>

      {/* Drawer: Log Overtime */}
      <SlideOverDrawer
        isOpen={otModal}
        onClose={() => setOtModal(false)}
        title={editingOt ? 'Edit Overtime' : 'Add Overtime'}
        subtitle={editingOt ? 'Update overtime hours and rate' : 'Optional extra hours with admin approval'}
        badge="Overtime"
        widthClass="sm:max-w-xl"
        footer={
          <div className="flex items-center gap-3 w-full">
            <button
              type="button"
              onClick={() => setOtModal(false)}
              className="flex-1 px-4 py-2.5 rounded-2xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="ot-form"
              disabled={loading}
              className="flex-1 px-5 py-2.5 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 disabled:opacity-50 transition-all shadow-2xs whitespace-nowrap"
            >
              {loading ? 'Saving...' : editingOt ? 'Save Changes' : 'Record Overtime'}
            </button>
          </div>
        }
      >
        <form id="ot-form" onSubmit={handleOtSubmit} className="space-y-4 text-xs">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
              Worker Name *
            </label>
            <CustomSelect
              value={otWorkerId}
              onChange={setOtWorkerId}
              placeholder="-- Select Worker --"
              options={
                editingOt && editingOt.worker && !workers.some(w => w.id === (editingOt.worker.id || editingOt.workerId))
                  ? [
                      {
                        value: editingOt.worker.id || editingOt.workerId,
                        label: `${editingOt.worker.user.fullName} (${editingOt.worker.employeeId})`
                      },
                      ...workers.map(w => ({
                        value: w.id,
                        label: `${w.user.fullName} (${w.employeeId})`
                      }))
                    ]
                  : workers.map(w => ({
                      value: w.id,
                      label: `${w.user.fullName} (${w.employeeId})`
                    }))
              }
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Overtime Date *
              </label>
              <CustomDatePicker
                value={otDate}
                onChange={setOtDate}
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Overtime Hours *
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                required
                value={otHours}
                onChange={e => setOtHours(parseFloat(e.target.value) || '')}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-300"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Hourly Rate (₹)
              </label>
              <input
                type="number"
                step="10"
                min="0"
                value={otRate}
                onChange={e => setOtRate(parseFloat(e.target.value) || '')}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-300"
              />
            </div>
          </div>

          {otHours && otRate ? (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between font-medium">
              <span className="text-slate-600">Calculated Overtime Amount:</span>
              <span className="font-semibold text-emerald-700">
                ₹{(Number(otHours) * Number(otRate)).toFixed(2)}
              </span>
            </div>
          ) : null}

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
              Remarks
            </label>
            <input
              type="text"
              value={otRemarks}
              onChange={e => setOtRemarks(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-slate-300"
            />
          </div>
        </form>
      </SlideOverDrawer>

      {/* Drawer: Record Extra Shift */}
      <SlideOverDrawer
        isOpen={shiftModal}
        onClose={() => setShiftModal(false)}
        title={editingShift ? 'Edit Extra Shift' : 'Record Extra Shift'}
        subtitle={editingShift ? 'Update shift allowance details' : 'Log night shift or special holiday allowance'}
        badge="Extra Shift"
        widthClass="sm:max-w-xl"
        footer={
          <div className="flex items-center gap-3 w-full">
            <button
              type="button"
              onClick={() => setShiftModal(false)}
              className="flex-1 px-4 py-2.5 rounded-2xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="shift-form"
              disabled={loading}
              className="flex-1 px-5 py-2.5 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 disabled:opacity-50 transition-all shadow-2xs whitespace-nowrap"
            >
              {loading ? 'Saving...' : editingShift ? 'Save Changes' : 'Log Extra Shift'}
            </button>
          </div>
        }
      >
        <form id="shift-form" onSubmit={handleShiftSubmit} className="space-y-4 text-xs">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
              Worker Name *
            </label>
            <CustomSelect
              value={shiftWorkerId}
              onChange={setShiftWorkerId}
              placeholder="-- Select Worker --"
              options={
                editingShift && editingShift.worker && !workers.some(w => w.id === (editingShift.worker.id || editingShift.workerId))
                  ? [
                      {
                        value: editingShift.worker.id || editingShift.workerId,
                        label: `${editingShift.worker.user.fullName} (${editingShift.worker.employeeId})`
                      },
                      ...workers.map(w => ({
                        value: w.id,
                        label: `${w.user.fullName} (${w.employeeId})`
                      }))
                    ]
                  : workers.map(w => ({
                      value: w.id,
                      label: `${w.user.fullName} (${w.employeeId})`
                    }))
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Shift Date *
              </label>
              <CustomDatePicker
                value={shiftDate}
                onChange={setShiftDate}
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Shift Type
              </label>
              <CustomSelect
                value={shiftType}
                onChange={setShiftType}
                options={[
                  { value: 'Night Shift', label: 'Night Shift' },
                  { value: 'Holiday Shift', label: 'Holiday Shift' },
                  { value: 'Double Shift', label: 'Double Shift' }
                ]}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
              Allowance Amount (₹) *
            </label>
            <input
              type="number"
              step="50"
              min="100"
              required
              value={shiftAmount}
              onChange={e => setShiftAmount(parseFloat(e.target.value) || '')}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-300"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
              Remarks
            </label>
            <input
              type="text"
              value={shiftRemarks}
              onChange={e => setShiftRemarks(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-slate-300"
            />
          </div>
        </form>
      </SlideOverDrawer>

      {/* Drawer: Edit Payroll Record */}
      <SlideOverDrawer
        isOpen={editSalaryModal}
        onClose={() => setEditSalaryModal(false)}
        title="Edit Salary Record"
        subtitle={`Update monthly salary figures for ${editingSalaryRecord?.worker?.user?.fullName || 'Worker'}`}
        badge="Salary"
        widthClass="sm:max-w-xl"
        footer={
          <div className="flex items-center gap-3 w-full">
            <button
              type="button"
              onClick={() => setEditSalaryModal(false)}
              className="flex-1 px-4 py-2.5 rounded-2xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-salary-form"
              disabled={loading}
              className="flex-1 px-5 py-2.5 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 disabled:opacity-50 transition-all shadow-2xs whitespace-nowrap"
            >
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        }
      >
        <form id="edit-salary-form" onSubmit={handleUpdateSalaryRecordSubmit} className="space-y-4 text-xs">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
              Operator
            </label>
            <input
              type="text"
              disabled
              value={`${editingSalaryRecord?.worker?.user?.fullName || ''} (${editingSalaryRecord?.worker?.employeeId || ''})`}
              className="w-full px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs font-medium text-slate-600 cursor-not-allowed"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Base Salary (₹) *
              </label>
              <input
                type="number"
                step="100"
                required
                value={editSalBase}
                onChange={e => setEditSalBase(parseFloat(e.target.value) || '')}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-300"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Absence Deduction (₹)
              </label>
              <input
                type="number"
                step="50"
                min="0"
                value={editSalAbsence}
                onChange={e => setEditSalAbsence(parseFloat(e.target.value) || '')}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-300"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Approved OT Amount (₹)
              </label>
              <input
                type="number"
                step="50"
                min="0"
                value={editSalOt}
                onChange={e => setEditSalOt(parseFloat(e.target.value) || '')}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-300"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Approved Extra Shift (₹)
              </label>
              <input
                type="number"
                step="50"
                min="0"
                value={editSalShift}
                onChange={e => setEditSalShift(parseFloat(e.target.value) || '')}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-300"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Food Allowance (₹)
              </label>
              <input
                type="number"
                step="10"
                min="0"
                value={editSalFood}
                onChange={e => setEditSalFood(parseFloat(e.target.value) || '')}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-300"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Advance (₹)
              </label>
              <input
                type="number"
                step="50"
                min="0"
                value={editSalAdvance}
                onChange={e => setEditSalAdvance(parseFloat(e.target.value) || '')}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-300"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Food Expenses (₹)
              </label>
              <input
                type="number"
                step="10"
                min="0"
                value={editSalFoodExp}
                onChange={e => setEditSalFoodExp(parseFloat(e.target.value) || '')}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-300"
              />
            </div>
          </div>

          {(() => {
            const net = Math.max(
              0,
              Math.max(0, (Number(editSalBase) || 0) - (Number(editSalAbsence) || 0)) +
                (Number(editSalOt) || 0) +
                (Number(editSalShift) || 0) +
                (Number(editSalFood) || 0) -
                (Number(editSalAdvance) || 0) -
                (Number(editSalFoodExp) || 0)
            );
            const roundOff = Math.ceil(net / 10) * 10;
            return (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex justify-between items-center font-medium">
                  <span className="text-slate-600">Net Salary:</span>
                  <span className="font-semibold text-slate-900 text-xs">
                    ₹{net.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between items-center font-semibold">
                  <span className="text-slate-700">Round Off Payable:</span>
                  <span className="font-bold text-slate-950 text-sm">
                    ₹{roundOff.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            );
          })()}

          <div>
            <label className="flex items-center gap-2 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={editSalIsPaid}
                onChange={e => setEditSalIsPaid(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
              />
              <span className="text-xs font-semibold text-slate-800">
                Mark as Paid in Full
              </span>
            </label>
          </div>
        </form>
      </SlideOverDrawer>

      {/* Drawer: Record Worker Advance */}
      <SlideOverDrawer
        isOpen={advanceModal}
        onClose={() => setAdvanceModal(false)}
        title="Record Salary Advance"
        subtitle="Log date-wise salary advance given to a worker or staff"
        badge="Advance"
        widthClass="sm:max-w-md"
        footer={
          <div className="flex items-center gap-3 w-full">
            <button
              type="button"
              onClick={() => setAdvanceModal(false)}
              className="flex-1 px-4 py-2.5 rounded-2xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="advance-form"
              disabled={loading}
              className="flex-1 px-5 py-2.5 rounded-2xl bg-white border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 hover:border-slate-400 disabled:opacity-50 transition-all shadow-2xs whitespace-nowrap"
            >
              {loading ? 'Saving...' : 'Save Advance'}
            </button>
          </div>
        }
      >
        <form id="advance-form" onSubmit={handleRecordAdvance} className="space-y-4 text-xs">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
              Worker / Staff *
            </label>
            <CustomSelect
              value={advWorkerId}
              onChange={setAdvWorkerId}
              placeholder="-- Select Worker --"
              options={workers.map(w => ({
                value: w.id,
                label: `${w.user.fullName} (${w.employeeId})`
              }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Date *
              </label>
              <CustomDatePicker value={advDate} onChange={setAdvDate} required />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                Amount (₹) *
              </label>
              <input
                type="number"
                min="1"
                step="50"
                required
                value={advAmount}
                onChange={e => setAdvAmount(parseFloat(e.target.value) || '')}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-300"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
              Remarks
            </label>
            <input
              type="text"
              value={advRemarks}
              onChange={e => setAdvRemarks(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-slate-300"
            />
          </div>
        </form>
      </SlideOverDrawer>

      {/* Printable Payslip Modal */}
      {selectedPayslipData && (
        <PayslipPrintView
          data={selectedPayslipData}
          onClose={() => setSelectedPayslipData(null)}
        />
      )}
    </div>
  );
}

