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

              {/* KHQR Card */}
              <div className="max-w-sm mx-auto bg-white text-neutral-900 rounded-2xl shadow-xl overflow-hidden border border-neutral-200">
                {/* Red KHQR Top Header */}
                <div className="bg-[#E1251B] px-4 py-2.5 flex items-center justify-between text-white">
                  <div className="flex items-center gap-1.5 font-black text-sm tracking-wider">
                    <span>KHQR</span>
                  </div>
                  <span className="text-[11px] font-semibold bg-white/20 px-2 py-0.5 rounded">
                    BAKONG
                  </span>
                </div>

                {/* Recipient Details */}
                <div className="px-5 pt-4 pb-2 text-center border-b border-neutral-100">
                  <div className="text-xs text-neutral-500 uppercase tracking-wider font-semibold">
                    Merchant Name
                  </div>
                  <div className="text-lg font-black text-neutral-900 capitalize tracking-wide mt-0.5">
                    {orderData.merchantName}
                  </div>
                  <div className="text-xs text-neutral-500 mt-0.5 font-mono">
                    {orderData.bakongAccount}
                  </div>
                </div>

                {/* QR Code Container */}
                <div className="p-6 flex flex-col items-center justify-center bg-white">
                  <div className="p-3 bg-white border-2 border-neutral-200 rounded-xl shadow-inner">
                    <QRCodeSVG
                      value={orderData.qrPayload}
                      size={200}
                      level="M"
                      includeMargin={false}
                    />
                  </div>

                  {/* Price Tag */}
                  <div className="mt-4 flex items-baseline gap-1 text-neutral-900">
                    <span className="text-xs font-semibold text-neutral-500">Amount:</span>
                    <span className="text-2xl font-black text-[#E1251B]">
                      ${orderData.amount.toFixed(2)} USD
                    </span>
                  </div>

                  <p className="text-[11px] text-neutral-500 mt-1">
                    Plan: <span className="font-semibold text-neutral-800">{orderData.planName}</span>
                  </p>
                </div>

                {/* Bottom Instruction */}
                <div className="bg-neutral-50 px-4 py-3 border-t border-neutral-200 text-center">
                  <p className="text-[11px] text-neutral-600">
                    Scan with any KHQR banking app in Cambodia
                  </p>
                </div>
              </div>

              {/* Copy Account Details */}
              <div className="p-3 rounded-xl bg-neutral-800/60 border border-neutral-700/60 flex items-center justify-between text-xs">
                <div>
                  <div className="text-neutral-400">Recipient Account:</div>
                  <div className="font-mono text-amber-300 font-semibold">{orderData.merchantName}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(orderData.merchantName)}
                  className="px-3 py-1.5 rounded-lg bg-neutral-700 hover:bg-neutral-600 text-white font-medium transition"
                >
                  {copied ? '✓ Copied' : 'Copy Name'}
                </button>
              </div>

              {/* Confirm Paid Button */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleConfirmPayment}
                  disabled={confirming}
                  className="w-full py-3.5 px-4 rounded-xl font-bold text-black bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500 hover:from-emerald-300 hover:to-teal-300 active:scale-[0.99] transition shadow-lg shadow-emerald-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {confirming ? (
                    <>
                      <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                      Activating VIP Membership...
                    </>
                  ) : (
                    <>
                      <span>✓ I Have Paid / Activate VIP</span>
                    </>
                  )}
                </button>
                <p className="text-[11px] text-center text-neutral-400">
                  After completing the transfer in your bank app, tap above to unlock VIP instantly.
                </p>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
