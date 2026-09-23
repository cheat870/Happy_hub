import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../context/AuthContext';
import { api, errMessage } from '../services/api';
import type { VipPlanKey, VipOrderResponse, VipStatusResponse } from '../types';

interface VipModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultPlan?: VipPlanKey;
}

const PLANS: { key: VipPlanKey; title: string; price: string; period: string; badge?: string; desc: string }[] = [
  {
    key: 'MONTHLY',
    title: '1 Month VIP',
    price: '$1.00',
    period: '/ 30 Days',
    desc: 'Full VIP access, 1080p downloads, and exclusive videos for 1 month.',
  },
  {
    key: 'YEARLY',
    title: '1 Year VIP',
    price: '$5.00',
    period: '/ 12 Months',
    badge: 'Popular • Save 58%',
    desc: 'Our most popular plan. Save more than half price for a whole year.',
  },
  {
    key: 'LIFETIME',
    title: 'Lifetime VIP',
    price: '$10.00',
    period: '/ Forever',
    badge: '👑 Best Value',
    desc: 'Pay once, keep VIP status forever. Never worry about renewal.',
  },
];

export function VipModal({ isOpen, onClose, defaultPlan = 'YEARLY' }: VipModalProps) {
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

  useEffect(() => {
    if (isOpen && user) {
      setError(null);
      setSuccessMsg(null);
      setReceiptFile(null);
      setReceiptPreview(null);
      setTransactionId('');
      setTelegramContact('');
      setApprovalStatus('IDLE');
      setSubmittedOrderId(null);
      api
        .get<VipStatusResponse>('/vip/status')
        .then((res) => setVipStatus(res.data))
        .catch(() => {});
    }
  }, [isOpen, user]);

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
      <div className="relative w-full max-w-xl bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        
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

          {/* Active VIP Banner if user already has VIP and idle */}
          {isVip && !orderData && approvalStatus === 'IDLE' && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-start gap-3">
              <span className="text-2xl">👑</span>
              <div className="text-sm">
                <p className="font-semibold text-amber-200">You are an active VIP Member!</p>
                <p className="text-xs text-amber-300/80 mt-0.5">
                  {vipStatus?.isLifetime || !user?.vipExpiresAt
                    ? 'Permanent Lifetime VIP status activated.'
                    : `Your membership expires on ${new Date(user?.vipExpiresAt || '').toLocaleDateString('km-KH', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}. You can extend it anytime below.`}
                </p>
              </div>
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {PLANS.map((plan) => {
                  const isSelected = selectedPlan === plan.key;
                  return (
                    <button
                      key={plan.key}
                      type="button"
                      onClick={() => setSelectedPlan(plan.key)}
                      className={`relative p-4 rounded-xl border text-left transition flex flex-col justify-between ${
                        isSelected
                          ? 'border-amber-400 bg-amber-500/10 shadow-lg shadow-amber-500/10 ring-1 ring-amber-400'
                          : 'border-neutral-800 bg-neutral-800/40 hover:border-neutral-700'
                      }`}
                    >
                      {plan.badge && (
                        <span className="absolute -top-2.5 right-3 px-2 py-0.5 bg-gradient-to-r from-amber-500 to-yellow-400 text-black text-[10px] font-black rounded-full uppercase shadow">
                          {plan.badge}
                        </span>
                      )}
                      <div>
                        <div className="font-semibold text-white text-sm">{plan.title}</div>
                        <div className="mt-2 flex items-baseline gap-1">
                          <span className="text-2xl font-black text-amber-400">{plan.price}</span>
                          <span className="text-xs text-neutral-400">{plan.period}</span>
                        </div>
                        <p className="text-[11px] text-neutral-400 mt-2 leading-relaxed">{plan.desc}</p>
                      </div>

                      <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-amber-400">
                        <span>{isSelected ? '✓ Selected' : 'Select'}</span>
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
                    <span className="text-amber-400">🎬</span> Unlimited access to VIP Exclusive videos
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
            <div className="space-y-5 animate-fade-in">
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

              {/* Real ABA KHQR Card Display */}
              <div className="max-w-sm mx-auto bg-white text-neutral-900 rounded-2xl shadow-2xl overflow-hidden border border-neutral-200">
                {/* Red KHQR Top Header */}
                <div className="bg-[#E1251B] px-5 py-3 flex items-center justify-between text-white">
                  <div className="flex items-center gap-2 font-black text-base tracking-wider">
                    <span>KHQR</span>
                    <span className="text-[10px] bg-white/20 font-semibold px-2 py-0.5 rounded uppercase">
                      ABA PAY
                    </span>
                  </div>
                  <span className="text-xs font-semibold bg-white/25 px-2.5 py-0.5 rounded tracking-wide">
                    BAKONG
                  </span>
                </div>

                {/* Recipient Details */}
                <div className="px-5 pt-3.5 pb-2 text-center border-b border-neutral-100 bg-neutral-50/50">
                  <div className="text-[11px] text-neutral-500 uppercase tracking-widest font-bold">
                    Official Merchant
                  </div>
                  <div className="text-lg font-black text-neutral-900 uppercase tracking-wide mt-0.5">
                    SOPHEAP SOCHEAT
                  </div>
                  <div className="flex items-center justify-center gap-1.5 text-xs text-neutral-600 mt-1 font-mono">
                    <span className="font-semibold text-neutral-800">ABA Bank:</span>
                    <span>126 031 609 261 070</span>
                  </div>
                </div>

                {/* Real QR Image Display */}
                <div className="p-3.5 flex flex-col items-center justify-center bg-white">
                  <div className="relative p-1.5 bg-white rounded-xl shadow-md border border-neutral-200/80">
                    <img
                      src="/real_aba_qr.png"
                      alt="ABA KHQR SOPHEAP SOCHEAT"
                      className="w-44 h-auto max-h-[185px] mx-auto object-contain rounded-lg"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>

                  {/* Price & Plan Tag */}
                  <div className="mt-2.5 flex flex-col items-center text-center">
                    <div className="text-[11px] font-semibold text-neutral-500">Upgrade Amount:</div>
                    <div className="text-xl font-black text-[#E1251B] mt-0.5">
                      ${orderData.amount.toFixed(2)} USD
                      <span className="text-xs font-normal text-neutral-500 ml-1.5">
                        (~{(orderData.amount * 4100).toLocaleString()} KHR)
                      </span>
                    </div>
                    <div className="text-[11px] font-medium text-neutral-700 mt-1 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200/60">
                      Plan: <span className="font-bold text-amber-900">{orderData.planName}</span>
                    </div>
                  </div>
                </div>

                {/* Action buttons under card: Download & Instructions */}
                <div className="bg-neutral-50 px-4 py-2.5 border-t border-neutral-200 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-neutral-600">
                    Scan with ABA, Wing, or Bakong
                  </span>
                  <a
                    href="/real_aba_card.png"
                    download="ABA_KHQR_SopheapSocheat.png"
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-neutral-200 hover:bg-neutral-300 text-neutral-800 rounded-lg transition"
                  >
                    <span>📥</span>
                    <span>Save QR</span>
                  </a>
                </div>
              </div>

              {/* Account Quick Copy Details */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-neutral-800/70 border border-neutral-700/60 flex flex-col justify-between">
                  <div className="text-neutral-400 text-[10px]">Account Name:</div>
                  <div className="font-bold text-amber-300 mt-0.5 truncate text-xs">SOPHEAP SOCHEAT</div>
                  <button
                    type="button"
                    onClick={() => handleCopy('SOPHEAP SOCHEAT')}
                    className="mt-1.5 py-1 px-2 rounded bg-neutral-700 hover:bg-neutral-600 text-white text-[10px] font-medium transition text-center"
                  >
                    {copied ? '✓ Copied' : 'Copy Name'}
                  </button>
                </div>

                <div className="p-2.5 rounded-xl bg-neutral-800/70 border border-neutral-700/60 flex flex-col justify-between">
                  <div className="text-neutral-400 text-[10px]">ABA Account Number:</div>
                  <div className="font-mono font-bold text-emerald-400 mt-0.5 truncate text-xs">126 031 609 261 070</div>
                  <button
                    type="button"
                    onClick={() => handleCopy('126031609261070')}
                    className="mt-1.5 py-1 px-2 rounded bg-neutral-700 hover:bg-neutral-600 text-white text-[10px] font-medium transition text-center"
                  >
                    {copied ? '✓ Copied' : 'Copy Account'}
                  </button>
                </div>
              </div>

              {/* Proof of Payment (Receipt Upload & Transaction ID) */}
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

                {/* Optional Transaction ID Input */}
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    លេខកូដប្រតិបត្តិការ / Transaction ID (ប្រសិនបើមាន)៖
                  </label>
                  <input
                    type="text"
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="ឧ. 032181623 (Optional)"
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400 transition"
                  />
                </div>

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
                  ១. ស្កេន QR កូដ ឬផ្ទេរប្រាក់ទៅកាន់កុង ABA ខាងលើ
                </p>
                <p className="text-[11px] text-neutral-300">
                  ២. ភ្ជាប់រូបថតវិក្កយបត្រ (Payment Slip) ឬវាយលេខ Transaction ID (បើមាន)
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
