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

  useEffect(() => {
    if (isOpen && user) {
      setError(null);
      setSuccessMsg(null);
      api
        .get<VipStatusResponse>('/vip/status')
        .then((res) => setVipStatus(res.data))
        .catch(() => {});
    }
  }, [isOpen, user]);

  if (!isOpen) return null;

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

  const handleConfirmPayment = async () => {
    if (!orderData) return;
    setConfirming(true);
    setError(null);
    try {
      const res = await api.post(`/vip/orders/${orderData.order.id}/confirm`);
      setSuccessMsg(res.data.message || 'VIP membership activated successfully!');
      await refreshUser();
      const statusRes = await api.get<VipStatusResponse>('/vip/status');
      setVipStatus(statusRes.data);
      setOrderData(null);
    } catch (err) {
      setError(errMessage(err, 'Payment verification failed. Please try again.'));
    } finally {
      setConfirming(false);
    }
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
            onClick={onClose}
            className="p-2 text-neutral-400 hover:text-white rounded-lg hover:bg-neutral-800 transition"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6">

          {/* Active VIP Banner if user already has VIP */}
          {isVip && !orderData && (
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

          {/* Success Message */}
          {successMsg && (
            <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-sm flex items-center gap-3 animate-fade-in">
              <span className="text-2xl">🎉</span>
              <div>
                <p className="font-bold text-emerald-200">{successMsg}</p>
                <p className="text-xs text-emerald-400/90 mt-0.5">Your VIP privileges are now active on your account.</p>
              </div>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
              {error}
            </div>
          )}

          {/* Step 1: Plan Selection */}
          {!orderData && (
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
          {orderData && (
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
                  ២. ចុចប៊ូតុងពណ៌បៃតង <strong>«✓ ខ្ញុំបានបង់ប្រាក់រួចហើយ / Activate VIP»</strong> ខាងក្រោម ដើម្បីបើក VIP ភ្លាមៗ!
                </p>
              </div>
            </div>
          )}

        </div>

        {/* Sticky Bottom Verification Footer */}
        {orderData && (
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
                  <span>កំពុងផ្ទៀងផ្ទាត់ និងបើក VIP...</span>
                </>
              ) : (
                <>
                  <span className="text-lg">✓</span>
                  <span>ខ្ញុំបានបង់ប្រាក់រួចហើយ / Activate VIP Now</span>
                </>
              )}
            </button>
            <p className="text-[10px] text-center text-neutral-400">
              ចុចប៊ូតុងខាងលើនេះ បន្ទាប់ពីផ្ទេរប្រាក់រួច ដើម្បី Unlock VIP ភ្លាមៗ
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
