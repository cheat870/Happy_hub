import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../context/AuthContext';
import { api, errMessage } from '../services/api';
import { getVipRemainingTime } from '../utils/format';
import type { VipPlanKey, VipOrderResponse, VipStatusResponse } from '../types';

interface VipModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultPlan?: VipPlanKey;
}

const PLANS: {
  key: VipPlanKey;
  title: string;
  price: string;
  period: string;
  badge?: string;
  desc: string;
  qrThumb: string;
  qrStandee: string;
  downloadName: string;
}[] = [
  {
    key: 'PLAN_15D',
    title: 'VIP 20 ថ្ងៃ',
    price: '$1.00',
    period: '/ 20 ថ្ងៃ',
    badge: '⚡ FLASH SALE',
    qrThumb: '/aba_qr_1usd.png',
    qrStandee: '/aba_qr_1usd.png',
    downloadName: 'ABA_KHQR_1USD.png',
    desc: 'ប្រូម៉ូសិនពិសេស៖ ចំណាយត្រឹមតែ $1.00 ទទួលបាន VIP ២០ ថ្ងៃពេញ!',
  },
  {
    key: 'PLAN_1_5USD',
    title: 'VIP 40 ថ្ងៃ',
    price: '$1.50',
    period: '/ 40 ថ្ងៃ',
    badge: '🔥 តម្លៃសមរម្យ',
    qrThumb: '/aba_qr_1_5usd.png',
    qrStandee: '/aba_qr_1_5usd.png',
    downloadName: 'ABA_KHQR_1.5USD.png',
    desc: 'ចំណាយត្រឹមតែ $1.50 ទទួលបាន VIP រហូតដល់ ៤០ ថ្ងៃពេញ!',
  },
  {
    key: 'PLAN_2USD',
    title: 'VIP 60 ថ្ងៃ (2 ខែ)',
    price: '$2.00',
    period: '/ 60 ថ្ងៃ',
    badge: 'ពេញនិយម • Popular',
    qrThumb: '/aba_qr_2usd.png',
    qrStandee: '/aba_qr_2usd.png',
    downloadName: 'ABA_KHQR_2USD.png',
    desc: 'ចំណាយត្រឹមតែ $2.00 ទទួលបាន VIP ដល់ទៅ ៦០ ថ្ងៃ (២ ខែពេញ)!',
  },
  {
    key: 'PLAN_3USD',
    title: 'VIP 80 ថ្ងៃ',
    price: '$3.00',
    period: '/ 80 ថ្ងៃ',
    badge: 'ចំណេញច្រើន',
    qrThumb: '/aba_qr_3usd.png',
    qrStandee: '/aba_qr_3usd.png',
    downloadName: 'ABA_KHQR_3USD.png',
    desc: 'ចំណាយត្រឹមតែ $3.00 ទទួលបាន VIP រហូតដល់ ៨០ ថ្ងៃពេញ!',
  },
  {
    key: 'PLAN_5USD',
    title: 'VIP គ្មានដែនកំណត់',
    price: '$5.00',
    period: '/ មួយជីវិត (Lifetime)',
    badge: '👑 តម្លៃល្អបំផុត • Lifetime',
    qrThumb: '/aba_qr_5usd.png',
    qrStandee: '/aba_qr_5usd.png',
    downloadName: 'ABA_KHQR_5USD.png',
    desc: 'កញ្ចប់ពិសេសបំផុត៖ ចំណាយ $5.00 ទទួលបាន VIP គ្មានដែនកំណត់ មួយជីវិត!',
  },
];

export function VipModal({ isOpen, onClose, defaultPlan = 'PLAN_15D' }: VipModalProps) {
  const { user, isVip, refreshUser } = useAuth();
  const [selectedPlan, setSelectedPlan] = useState<VipPlanKey>(defaultPlan);
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [orderData, setOrderData] = useState<VipOrderResponse | null>(null);
  const [vipStatus, setVipStatus] = useState<VipStatusResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [transactionId, setTransactionId] = useState<string>('');
  const [telegramContact, setTelegramContact] = useState<string>('');

  // Admin Telegram verification state
  const [submittedOrderId, setSubmittedOrderId] = useState<string | null>(null);
  const [approvalStatus, setApprovalStatus] = useState<'IDLE' | 'PENDING' | 'APPROVED' | 'REJECTED'>('IDLE');
  const [lastSubmittedPlan, setLastSubmittedPlan] = useState<string>('');
  const [lastSubmittedAmount, setLastSubmittedAmount] = useState<number>(0);

  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    const interval = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(interval);
  }, [isOpen]);

  const vipCountdown = getVipRemainingTime(user?.vipExpiresAt);

  const currentPlanConfig =
    PLANS.find((p) => p.key === (orderData?.order?.plan || selectedPlan)) ||
    (orderData?.order?.plan === 'PLAN_1USD' || selectedPlan === 'PLAN_1USD' || orderData?.order?.plan === 'MONTHLY' || selectedPlan === 'MONTHLY' ? PLANS[0] : null) ||
    (orderData?.order?.plan === 'PLAN_2M' || selectedPlan === 'PLAN_2M' || orderData?.order?.plan === 'YEARLY' || selectedPlan === 'YEARLY' ? PLANS[2] : null) ||
    (orderData?.order?.plan === 'PLAN_6M' || selectedPlan === 'PLAN_6M' || orderData?.order?.plan === 'LIFETIME' || selectedPlan === 'LIFETIME' ? PLANS[4] : null) ||
    PLANS[0];

  useEffect(() => {
    if (isOpen) {
      setSelectedPlan(defaultPlan);
      setError(null);
      setSuccessMsg(null);
      setReceiptFile(null);
      setReceiptPreview(null);
      setTransactionId('');
      setTelegramContact('');
      setApprovalStatus('IDLE');
      setSubmittedOrderId(null);
      if (user) {
        api
          .get<VipStatusResponse>('/vip/status')
          .then((res) => setVipStatus(res.data))
          .catch(() => {});
      }
    }
  }, [isOpen, defaultPlan, user]);

  // Real-time polling when waiting for Admin Telegram approval
  useEffect(() => {
    if (!isOpen || approvalStatus !== 'PENDING' || !submittedOrderId) return;

    let isSubscribed = true;
    const interval = setInterval(async () => {
      try {
        const res = await api.get<{
          orderId: string;
          status: string;
          isVip: boolean;
        }>(`/vip/orders/${submittedOrderId}/status`);

        if (!isSubscribed) return;

        if (res.data.status === 'COMPLETED' || res.data.isVip) {
          setApprovalStatus('APPROVED');
          setSuccessMsg('VIP ត្រូវបានអនុម័តដោយ Admin ជោគជ័យ! សូមស្វាគមន៍មកកាន់ HappyHub VIP 👑');
          await refreshUser();
          const statusRes = await api.get<VipStatusResponse>('/vip/status');
          setVipStatus(statusRes.data);
          clearInterval(interval);
        } else if (res.data.status === 'REJECTED') {
          setApprovalStatus('REJECTED');
          setError('វិក្កយបត្រត្រូវបានបដិសេធដោយ Admin។ សូមពិនិត្យការផ្ទេរប្រាក់ឡើងវិញ ឬទាក់ទងមកកាន់ Admin។');
          clearInterval(interval);
        }
      } catch {
        // Silently continue polling
      }
    }, 3000);

    return () => {
      isSubscribed = false;
      clearInterval(interval);
    };
  }, [isOpen, approvalStatus, submittedOrderId, refreshUser]);

  if (!isOpen) return null;

  const handleReceiptSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setError('រូបភាពធំពេក (ទំហំអតិបរមា 5 MB)');
        return;
      }
      setReceiptFile(file);
      const reader = new FileReader();
      reader.onload = () => setReceiptPreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleGenerateQR = async () => {
    if (!user) {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.post<VipOrderResponse>('/vip/orders', { plan: selectedPlan });
      setOrderData(res.data);
    } catch (err) {
      setError(errMessage(err, 'Failed to generate KHQR order.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchPlan = async (newPlan: VipPlanKey) => {
    if (newPlan === selectedPlan && orderData) return;
    setSelectedPlan(newPlan);
    setLoading(true);
    setError(null);
    try {
      const res = await api.post<VipOrderResponse>('/vip/orders', { plan: newPlan });
      setOrderData(res.data);
    } catch (err) {
      setError(errMessage(err, 'Failed to update plan.'));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckStatusNow = async () => {
    if (!submittedOrderId) return;
    try {
      const res = await api.get<{
        orderId: string;
        status: string;
        isVip: boolean;
      }>(`/vip/orders/${submittedOrderId}/status`);

      if (res.data.status === 'COMPLETED' || res.data.isVip) {
        setApprovalStatus('APPROVED');
        setSuccessMsg('VIP ត្រូវបានអនុម័តដោយ Admin ជោគជ័យ! សូមស្វាគមន៍មកកាន់ HappyHub VIP 👑');
        await refreshUser();
        const statusRes = await api.get<VipStatusResponse>('/vip/status');
        setVipStatus(statusRes.data);
      } else if (res.data.status === 'REJECTED') {
        setApprovalStatus('REJECTED');
        setError('វិក្កយបត្រត្រូវបានបដិសេធដោយ Admin។ សូមពិនិត្យការផ្ទេរប្រាក់ឡើងវិញ ឬទាក់ទងមកកាន់ Admin។');
      }
    } catch {
      // Continue polling
    }
  };

  const handleConfirmPayment = async () => {
    if (!orderData) return;
    setConfirming(true);
    setError(null);

    let uploadedReceiptUrl: string | undefined = undefined;

    try {
      // 1. If user selected a receipt image, upload it via presigned URL
      if (receiptFile) {
        try {
          const presignRes = await api.post<{ uploadUrl: string; publicUrl: string }>('/upload/presigned-url', {
            kind: 'receipt',
            fileName: receiptFile.name,
            fileType: receiptFile.type || 'image/jpeg',
            fileSize: receiptFile.size,
          });

          await fetch(presignRes.data.uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': receiptFile.type || 'image/jpeg' },
            body: receiptFile,
          });

          uploadedReceiptUrl = presignRes.data.publicUrl;
        } catch (uploadErr) {
          console.warn('[Receipt upload fallback]', uploadErr);
        }
      }

      // 2. Submit order for Admin verification
      const res = await api.post<{
        success: boolean;
        status: string;
        message: string;
        order?: { id: string; status: string; plan: string; amount: number };
      }>(`/vip/orders/${orderData.order.id}/confirm`, {
        receiptUrl: uploadedReceiptUrl,
        transactionId: transactionId.trim() || undefined,
        telegramContact: telegramContact.trim() || undefined,
      });

      const currentOrderId = orderData.order.id;
      setSubmittedOrderId(currentOrderId);
      setLastSubmittedPlan(orderData.planName);
      setLastSubmittedAmount(orderData.amount);

      if (res.data.status === 'COMPLETED') {
        setApprovalStatus('APPROVED');
        setSuccessMsg(res.data.message || 'VIP membership activated successfully! Welcome to VIP 👑');
        await refreshUser();
        const statusRes = await api.get<VipStatusResponse>('/vip/status');
        setVipStatus(statusRes.data);
      } else {
        // Order submitted, waiting for Admin on Telegram
        setApprovalStatus('PENDING');
      }
    } catch (err) {
      setError(errMessage(err, 'Payment verification failed. Please try again.'));
    } finally {
      setConfirming(false);
    }
  };

  const handleReset = () => {
    setOrderData(null);
    setReceiptFile(null);
    setReceiptPreview(null);
    setTransactionId('');
    setTelegramContact('');
    setApprovalStatus('IDLE');
    setSubmittedOrderId(null);
    setError(null);
  };

  const handleClose = () => {
    handleReset();
    onClose();
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-2xl bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header with Golden Gradient */}
        <div className="relative px-6 py-5 bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-transparent border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-3xl animate-bounce">👑</span>
            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                HappyHub <span className="text-amber-400">VIP Club</span>
              </h2>
              <p className="text-xs text-neutral-400">Unlock 1080p Direct Downloads & Exclusive Content</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-2 text-neutral-400 hover:text-white rounded-lg hover:bg-neutral-800 transition"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6">

          {/* Active VIP Banner with Live Days Countdown */}
          {isVip && !orderData && approvalStatus === 'IDLE' && (
            <div className="rounded-2xl bg-gradient-to-br from-amber-500/15 via-yellow-500/10 to-neutral-900 border border-amber-500/30 p-5 text-amber-300 shadow-lg">
              <div className="flex items-center justify-between gap-3 mb-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl animate-bounce">👑</span>
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <span>អ្នកជាសមាជិក VIP សកម្ម</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-extrabold uppercase">
                        {user?.role === 'ADMIN' ? 'Admin VIP' : vipCountdown.badgeText}
                      </span>
                    </h3>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      {user?.role === 'ADMIN'
                        ? 'គណនី Admin មានសិទ្ធិ VIP ពេញលេញជាអចិន្ត្រៃយ៍ (Permanent VIP)'
                        : `ផុតកំណត់នៅថ្ងៃ: ${vipCountdown.formattedDate}`}
                    </p>
                  </div>
                </div>
              </div>

              {/* Countdown Digits Grid */}
              {user?.role !== 'ADMIN' && user?.vipExpiresAt && !vipCountdown.isExpired && (
                <div className="mt-3 pt-3 border-t border-amber-500/20">
                  <div className="text-[11px] font-semibold text-amber-200 mb-2 flex items-center gap-1.5">
                    <span>⏳</span>
                    <span>រយៈពេលនៅសល់រាប់ថយក្រោយ (Countdown):</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-xl bg-black/50 border border-amber-500/25 p-2 shadow-inner">
                      <div className="text-xl font-black text-amber-400 font-mono">{vipCountdown.days}</div>
                      <div className="text-[10px] text-neutral-400 font-medium">ថ្ងៃ (Days)</div>
                    </div>
                    <div className="rounded-xl bg-black/50 border border-amber-500/25 p-2 shadow-inner">
                      <div className="text-xl font-black text-amber-400 font-mono">
                        {String(vipCountdown.hours).padStart(2, '0')}
                      </div>
                      <div className="text-[10px] text-neutral-400 font-medium">ម៉ោង (Hours)</div>
                    </div>
                    <div className="rounded-xl bg-black/50 border border-amber-500/25 p-2 shadow-inner">
                      <div className="text-xl font-black text-amber-400 font-mono">
                        {String(vipCountdown.minutes).padStart(2, '0')}
                      </div>
                      <div className="text-[10px] text-neutral-400 font-medium">នាទី (Mins)</div>
                    </div>
                    <div className="rounded-xl bg-black/50 border border-amber-500/25 p-2 shadow-inner">
                      <div className="text-xl font-black text-amber-400 font-mono">
                        {String(vipCountdown.seconds).padStart(2, '0')}
                      </div>
                      <div className="text-[10px] text-neutral-400 font-medium">វិនាទី (Secs)</div>
                    </div>
                  </div>
                  <p className="text-[11px] text-neutral-400 mt-2.5 text-center">
                    💡 អ្នកអាចបន្តសុពលភាព VIP បន្ថែម (Extend Plan) បានគ្រប់ពេលខាងក្រោម
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
              {error}
            </div>
          )}

          {/* ═════════════════════════════════════════════ */}
          {/* STATE 1: PENDING ADMIN APPROVAL (Telegram)   */}
          {/* ═════════════════════════════════════════════ */}
          {approvalStatus === 'PENDING' && (
            <div className="py-5 px-3 flex flex-col items-center text-center space-y-5 animate-fade-in">
              {/* Animated Radar Pulse */}
              <div className="relative flex items-center justify-center w-24 h-24">
                <div className="absolute inset-0 rounded-full bg-amber-500/20 animate-ping opacity-75" />
                <div className="absolute inset-2 rounded-full bg-amber-500/30 animate-pulse" />
                <div className="relative w-16 h-16 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center text-3xl shadow-xl shadow-amber-500/30">
                  ⏳
                </div>
              </div>

              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                  <span>កំពុងរង់ចាំការពិនិត្យពី Admin តាម Telegram</span>
                </div>
                <h3 className="text-xl font-bold text-white">
                  វិក្កយបត្រត្រូវបានផ្ញើជូន Admin រួចរាល់!
                </h3>
                <p className="text-xs text-neutral-300 max-w-md mx-auto leading-relaxed">
                  ប្រព័ន្ធបានផ្ញើវិក្កយបត្រ និងព័ត៌មានទៅកាន់ <span className="text-amber-400 font-semibold">Telegram របស់ Admin</span> រួចហើយ។ នៅពេល Admin ចុចប៊ូតុង <strong>[Approve VIP]</strong> នោះគណនីរបស់អ្នកនឹងឡើង VIP ភ្លាមៗ (ប្រហែល ១-៣ នាទី)។
                </p>
              </div>

              {/* Order Info Card */}
              <div className="w-full max-w-md bg-neutral-800/60 rounded-xl p-4 border border-neutral-700/60 text-left space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-400">លេខសម្គាល់ Order:</span>
                  <span className="font-mono text-white font-semibold">
                    {submittedOrderId ? `${submittedOrderId.slice(0, 16)}...` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-400">កញ្ចប់ VIP:</span>
                  <span className="text-amber-400 font-bold">{lastSubmittedPlan}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-400">ទឹកប្រាក់ (Amount):</span>
                  <span className="text-emerald-400 font-bold">${lastSubmittedAmount.toFixed(2)} USD</span>
                </div>
                {receiptPreview && (
                  <div className="pt-2 border-t border-neutral-700/50 flex items-center gap-3">
                    <img
                      src={receiptPreview}
                      alt="Submitted Slip"
                      className="w-12 h-12 rounded-lg object-cover border border-neutral-600"
                    />
                    <div className="text-[11px] text-neutral-400">
                      <div className="text-neutral-300 font-medium">វិក្កយបត្រដែលបានភ្ជាប់</div>
                      <div className="text-emerald-400">បានផ្ញើចូល Telegram Admin រួចរាល់ ✓</div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-neutral-400 animate-pulse">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>ប្រព័ន្ធកំពុងស្វ័យប្រវត្តិចាប់យកការអនុម័តពី Telegram (Live Listening)...</span>
              </div>

              <div className="pt-2 flex items-center justify-center gap-3 w-full max-w-md">
                <button
                  type="button"
                  onClick={handleCheckStatusNow}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold border border-neutral-700 transition flex items-center justify-center gap-1.5"
                >
                  <span>🔄</span>
                  <span>ពិនិត្យស្ថានភាពឥឡូវ (Check Now)</span>
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="py-2.5 px-4 rounded-xl bg-neutral-800/40 hover:bg-neutral-800 text-neutral-400 hover:text-white text-xs transition"
                >
                  បិទផ្ទាំង
                </button>
              </div>
            </div>
          )}

          {/* ═════════════════════════════════════════════ */}
          {/* STATE 2: APPROVED CELEBRATION               */}
          {/* ═════════════════════════════════════════════ */}
          {approvalStatus === 'APPROVED' && (
            <div className="py-8 px-4 flex flex-col items-center text-center space-y-5 animate-fade-in">
              <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center text-4xl shadow-xl shadow-amber-500/40 animate-bounce">
                👑
              </div>
              <div className="space-y-1.5">
                <h3 className="text-2xl font-black text-amber-400">
                  VIP ត្រូវបានអនុម័តជោគជ័យ!
                </h3>
                <p className="text-sm font-semibold text-white">
                  Admin បានពិនិត្យវិក្កយបត្រ និងអនុម័តកញ្ចប់ VIP ជូនអ្នកតាម Telegram រួចរាល់!
                </p>
                <p className="text-xs text-neutral-400 max-w-sm mx-auto">
                  អ្នកអាចទស្សនាវីដេអូគ្រប់កម្រិត និង Download Full HD 1080p ដោយឥតដែនកំណត់។
                </p>
              </div>

              <button
                type="button"
                onClick={handleClose}
                className="py-3 px-8 rounded-xl font-bold text-black bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-400 transition shadow-lg shadow-amber-500/25"
              >
                ✓ រួចរាល់ (បិទផ្ទាំង)
              </button>
            </div>
          )}

          {/* ═════════════════════════════════════════════ */}
          {/* STATE 3: REJECTED                           */}
          {/* ═════════════════════════════════════════════ */}
          {approvalStatus === 'REJECTED' && (
            <div className="py-8 px-4 flex flex-col items-center text-center space-y-5 animate-fade-in">
              <div className="w-20 h-20 rounded-full bg-red-500/20 border border-red-500/40 flex items-center justify-center text-4xl shadow-xl">
                ❌
              </div>
              <div className="space-y-1.5">
                <h3 className="text-xl font-bold text-red-400">
                  ការស្នើសុំ VIP ត្រូវបានបដិសេធ (Rejected)
                </h3>
                <p className="text-xs text-neutral-300 max-w-md mx-auto">
                  Admin មិនបានរកឃើញទឹកប្រាក់ចូលក្នុងកុង ABA ឬព័ត៌មានវិក្កយបត្រមិនត្រឹមត្រូវ។
                </p>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleReset}
                  className="py-2.5 px-6 rounded-xl font-bold text-white bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-xs transition"
                >
                  🔄 សាកល្បងម្ដងទៀត
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="py-2.5 px-6 rounded-xl text-neutral-400 hover:text-white text-xs transition"
                >
                  បិទផ្ទាំង
                </button>
              </div>
            </div>
          )}

          {/* ═════════════════════════════════════════════ */}
          {/* STATE 4: NORMAL FLOW (Plan selection & KHQR) */}
          {/* ═════════════════════════════════════════════ */}
          {approvalStatus === 'IDLE' && !orderData && (
            <div className="space-y-4">
              <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400">
                Choose Your VIP Plan
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {PLANS.map((plan) => {
                  const isSelected = selectedPlan === plan.key;
                  const isLifetime = plan.key === 'PLAN_5USD';
                  return (
                    <button
                      key={plan.key}
                      type="button"
                      onClick={() => setSelectedPlan(plan.key)}
                      className={`relative p-3.5 rounded-xl border text-left transition flex flex-col justify-between group ${
                        isLifetime ? 'sm:col-span-2 lg:col-span-2' : ''
                      } ${
                        isSelected
                          ? 'border-amber-400 bg-amber-500/10 shadow-lg shadow-amber-500/10 ring-1 ring-amber-400'
                          : isLifetime
                          ? 'border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-neutral-800/60 to-neutral-800/40 hover:border-amber-500/60'
                          : 'border-neutral-800 bg-neutral-800/40 hover:border-neutral-700 hover:bg-neutral-800/70'
                      }`}
                    >
                      {plan.badge && (
                        <span className="absolute -top-2.5 right-3 px-2 py-0.5 bg-gradient-to-r from-amber-500 to-yellow-400 text-black text-[10px] font-black rounded-full uppercase shadow">
                          {plan.badge}
                        </span>
                      )}
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <div className="font-semibold text-white text-sm">{plan.title}</div>
                          <span className="text-[10px] bg-red-600/20 text-red-400 border border-red-500/30 px-1.5 py-0.5 rounded font-mono font-bold">
                            KHQR
                          </span>
                        </div>
                        <div className="mt-2 flex items-baseline gap-1">
                          <span className="text-2xl font-black text-amber-400">{plan.price}</span>
                          <span className="text-xs text-neutral-400">{plan.period}</span>
                        </div>
                        <p className="text-[11px] text-neutral-400 mt-2 leading-relaxed">{plan.desc}</p>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-neutral-800/60 flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-amber-400">
                          <span
                            className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center text-[9px] ${
                              isSelected ? 'border-amber-400 bg-amber-400 text-black font-bold' : 'border-neutral-600'
                            }`}
                          >
                            {isSelected ? '✓' : ''}
                          </span>
                          <span>{isSelected ? 'Selected' : 'Select'}</span>
                        </div>
                        <div className="text-[10px] text-neutral-400 group-hover:text-amber-300 transition flex items-center gap-1">
                          <span>🔍 View QR</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* VIP Perks Checklist */}
              <div className="p-4 rounded-xl bg-neutral-800/30 border border-neutral-800 space-y-2">
                <div className="text-xs font-semibold text-neutral-300">VIP Membership Perks:</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-neutral-400">
                  <div className="flex items-center gap-2">
                    <span className="text-amber-400">⚡</span> Direct 1080p MP4 High-Speed Downloads
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-amber-400">👑</span> Golden VIP Crown Badge on profile & comments
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-amber-400">🎬</span> Unlimited access to VIP Exclusive & Pornhub videos
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-amber-400">✨</span> Ad-free experience & prioritized streaming
                  </div>
                </div>
              </div>

              {/* Action Button */}
              <button
                type="button"
                onClick={handleGenerateQR}
                disabled={loading}
                className="w-full py-3.5 px-4 rounded-xl font-bold text-black bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-400 active:scale-[0.99] transition shadow-lg shadow-amber-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                    Generating KHQR Payment...
                  </>
                ) : (
                  <>
                    <span>Generate KHQR Code</span>
                    <span className="text-base">→</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Step 2: KHQR / Bakong Payment Display */}
          {approvalStatus === 'IDLE' && orderData && (
            <div className="space-y-4 animate-fade-in">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-white text-base">Scan to Upgrade with KHQR</h3>
                  <p className="text-xs text-neutral-400">
                    Works with ABA Mobile, Wing, ACLEDA, Canadia, or any Bakong App
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOrderData(null)}
                  className="text-xs text-neutral-400 hover:text-white underline"
                >
                  Change Plan
                </button>
              </div>

              {/* Quick Plan Switcher Pills Bar */}
              <div className="flex items-center gap-1.5 p-1 bg-neutral-800/90 rounded-xl border border-neutral-700/60 overflow-x-auto">
                {PLANS.map((p) => {
                  const isCurrent = (orderData?.order?.plan || selectedPlan) === p.key;
                  return (
                    <button
                      key={p.key}
                      type="button"
                      disabled={loading}
                      onClick={() => handleSwitchPlan(p.key)}
                      className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold transition whitespace-nowrap flex items-center justify-center gap-1 ${
                        isCurrent
                          ? 'bg-gradient-to-r from-amber-400 to-yellow-400 text-black shadow-md font-bold'
                          : 'text-neutral-400 hover:text-white hover:bg-neutral-700/50'
                      }`}
                    >
                      <span>{p.title}</span>
                      <span className={isCurrent ? 'text-black font-extrabold' : 'text-amber-400 font-bold'}>
                        ({p.price})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Clean Square QR Code Display for Selected Plan */}
              <div className="max-w-[280px] mx-auto bg-neutral-900 rounded-2xl shadow-2xl p-3.5 border border-neutral-700/60 flex flex-col items-center">
                <div className="text-center mb-2.5">
                  <div className="text-xs font-bold text-amber-400">{currentPlanConfig.title}</div>
                  <div className="text-xl font-black text-white">{currentPlanConfig.price} <span className="text-xs font-normal text-neutral-400">USD</span></div>
                </div>

                <div className="relative p-2.5 rounded-2xl overflow-hidden shadow-xl bg-white border border-neutral-200">
                  <img
                    src={currentPlanConfig.qrStandee}
                    alt={`ABA KHQR ${currentPlanConfig.title} - ${currentPlanConfig.price}`}
                    className="w-56 h-56 object-contain mx-auto"
                  />
                </div>

                {/* Action buttons under card: Download & Instructions */}
                <div className="w-full mt-3 pt-2.5 border-t border-neutral-800 flex items-center justify-between px-1">
                  <div className="text-[11px] text-neutral-400 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="font-semibold text-neutral-300">ស្កេនបានគ្រប់ធនាគារ</span>
                  </div>
                  <a
                    href={currentPlanConfig.qrStandee}
                    download={currentPlanConfig.downloadName}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black rounded-lg transition shadow active:scale-95"
                  >
                    <span>📥</span>
                    <span>Save QR</span>
                  </a>
                </div>
              </div>

              {/* Proof of Payment (Receipt Upload) */}
              <div className="p-3.5 rounded-xl bg-neutral-800/80 border border-neutral-700/70 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>🧾</span>
                    <span>ភ្ជាប់វិក្កយបត្រផ្ទេរប្រាក់ (Payment Proof)</span>
                  </label>
                  <span className="text-[10px] text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full font-medium">
                    ABA / Wing / Bakong
                  </span>
                </div>

                {/* File Upload Box */}
                {!receiptPreview ? (
                  <label className="flex flex-col items-center justify-center p-3.5 border-2 border-dashed border-neutral-600 hover:border-amber-400 rounded-xl cursor-pointer bg-neutral-900/50 hover:bg-neutral-900/80 transition group">
                    <span className="text-2xl group-hover:scale-110 transition">📸</span>
                    <span className="text-xs font-semibold text-neutral-300 mt-1">
                      ចុចភ្ជាប់រូប Screenshot វិក្កយបត្រ
                    </span>
                    <span className="text-[10px] text-neutral-500 mt-0.5">
                      JPG, PNG, WEBP (Max 5MB)
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleReceiptSelect}
                      className="hidden"
                    />
                  </label>
                ) : (
                  <div className="relative flex items-center gap-3 p-2 bg-neutral-900 rounded-xl border border-neutral-700">
                    <img
                      src={receiptPreview}
                      alt="Receipt Preview"
                      className="w-14 h-14 object-cover rounded-lg border border-neutral-600"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                        <span>✓</span> <span>បានជ្រើសរើសវិក្កយបត្រ</span>
                      </p>
                      <p className="text-[10px] text-neutral-400 truncate mt-0.5">
                        {receiptFile?.name || 'receipt.jpg'}
                      </p>
                      <p className="text-[10px] text-neutral-500">
                        {receiptFile ? `${(receiptFile.size / 1024).toFixed(1)} KB` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptFile(null);
                        setReceiptPreview(null);
                      }}
                      className="p-1.5 text-neutral-400 hover:text-red-400 rounded-lg hover:bg-neutral-800 transition"
                      title="Remove image"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* Optional Telegram Username Input */}
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1 flex items-center justify-between">
                    <span>Telegram Username ឬ Phone (ដើម្បីឱ្យ Bot ផ្ញើដំណឹងប្រាប់)៖</span>
                    <span className="text-[10px] text-amber-400">Optional</span>
                  </label>
                  <input
                    type="text"
                    value={telegramContact}
                    onChange={(e) => setTelegramContact(e.target.value)}
                    placeholder="ឧ. @myusername ឬ 012345678"
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400 transition"
                  />
                </div>
              </div>

              {/* Step instructions */}
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200/90 space-y-1">
                <div className="font-bold text-amber-300 flex items-center gap-1.5">
                  <span>💡</span>
                  <span>របៀប Verify បើកដំណើរការ VIP៖</span>
                </div>
                <p className="text-[11px] text-neutral-300">
                  ១. ស្កេន QR កូដ ខាងលើ
                </p>
                <p className="text-[11px] text-neutral-300">
                  ២. ភ្ជាប់រូបថតវិក្កយបត្រ (Payment Slip)
                </p>
                <p className="text-[11px] text-neutral-300">
                  ៣. ចុចប៊ូតុងពណ៌បៃតង <strong>«✓ ផ្ញើវិក្កយបត្រជូន Admin ពិនិត្យ»</strong> ខាងក្រោម។ Admin នឹងពិនិត្យលើ Telegram ហើយចុច Approve បើក VIP ជូនអ្នកភ្លាមៗ!
                </p>
              </div>
            </div>
          )}

        </div>

        {/* Sticky Bottom Verification Footer */}
        {approvalStatus === 'IDLE' && orderData && (
          <div className="p-4 bg-neutral-900 border-t border-neutral-800 flex flex-col gap-1.5 shadow-2xl">
            <button
              type="button"
              onClick={handleConfirmPayment}
              disabled={confirming}
              className="w-full py-3.5 px-4 rounded-xl font-bold text-black bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500 hover:from-emerald-300 hover:to-teal-300 active:scale-[0.99] transition shadow-lg shadow-emerald-500/25 disabled:opacity-50 flex items-center justify-center gap-2 text-sm sm:text-base ring-2 ring-emerald-400/40"
            >
              {confirming ? (
                <>
                  <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  <span>កំពុងបញ្ជូនវិក្កយបត្រទៅកាន់ Telegram Admin...</span>
                </>
              ) : (
                <>
                  <span className="text-lg">✓</span>
                  <span>ផ្ញើវិក្កយបត្រជូន Admin ពិនិត្យ / Submit Slip for Admin Approval</span>
                </>
              )}
            </button>
            <p className="text-[10px] text-center text-neutral-400">
              💡 វិក្កយបត្រនឹងត្រូវផ្ញើទៅ Telegram Admin ភ្លាមៗ ដើម្បីចុចប៊ូតុង Approve បើក VIP ជូនអ្នក!
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
