import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { formatFcfa, generatePaymentRef, PAYMENT_METHODS } from '../data/monetization';
import { usePopcorn } from '../store/usePopcornStore';
import type { BillingCycle, PaymentItemType, PaymentMethodId, PlanTier } from '../types';

export interface CheckoutTarget {
  plan: PlanTier;
  itemType: PaymentItemType;
  itemId: string;
  itemLabel: string;
  billingCycle: BillingCycle;
  amountFcfa: number;
}

export function PaymentCheckoutModal({
  target,
  onClose,
}: {
  target: CheckoutTarget;
  onClose: () => void;
}) {
  const { paymentConfig, submitPaymentRequest, profile } = usePopcorn();
  const [method, setMethod] = useState<Exclude<PaymentMethodId, 'promo_code'>>('wave');
  const [payerPhone, setPayerPhone] = useState('');
  const [txReference, setTxReference] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const referenceCode = useMemo(() => generatePaymentRef(), []);

  const receiverNumber = useMemo(() => {
    switch (method) {
      case 'wave':
        return paymentConfig.waveNumber;
      case 'orange_money':
        return paymentConfig.orangeMoneyNumber;
      case 'mtn_momo':
        return paymentConfig.mtnMomoNumber;
      case 'moov_money':
        return paymentConfig.moovMoneyNumber;
      case 'whatsapp':
        return paymentConfig.whatsappNumber;
      default:
        return '';
    }
  }, [method, paymentConfig]);

  const copyValue = async (key: string, val: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
    } catch {
      // ignore clipboard errors
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const safeWaveLink =
    method === 'wave' &&
    paymentConfig.waveLink &&
    /^https?:\/\//i.test(paymentConfig.waveLink.trim())
      ? paymentConfig.waveLink.trim()
      : null;

  const whatsappClean = paymentConfig.whatsappNumber.replace(/[^\d]/g, '');
  const whatsappHref =
    whatsappClean.length >= 8
      ? `https://wa.me/${whatsappClean}?text=${encodeURIComponent(
          `Bonjour PopcornPlay ! Je viens d’envoyer ${formatFcfa(target.amountFcfa)} via ${method.toUpperCase()} pour "${target.itemLabel}".\nPseudo : @${profile?.username ?? ''}\nRéf commande : ${referenceCode}\nNuméro émetteur : ${payerPhone || 'à préciser'}\nID Transaction : ${txReference || 'en pièce jointe'}`
        )}`
      : null;

  const mailtoHref = `mailto:shallare19@gmail.com?subject=${encodeURIComponent(
    `[PopcornPlay] Paiement ${referenceCode} - ${formatFcfa(target.amountFcfa)}`
  )}&body=${encodeURIComponent(
    `Bonjour,\n\nJe viens d'effectuer un paiement pour "${target.itemLabel}".\nPseudo : @${profile?.username ?? ''}\nMontant : ${formatFcfa(target.amountFcfa)}\nMoyen : ${method.toUpperCase()}\nRéférence commande : ${referenceCode}\nNuméro émetteur : ${payerPhone || 'à préciser'}\nID Transaction : ${txReference || 'à préciser'}\n\nMerci d'activer mon accès !`
  )}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!payerPhone.trim() && !txReference.trim()) {
      setFeedback({
        ok: false,
        msg: 'Indiquez votre numéro de paiement ou la référence SMS de la transaction.',
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await submitPaymentRequest({
        plan: target.plan,
        itemType: target.itemType,
        itemId: target.itemId,
        itemLabel: target.itemLabel,
        billingCycle: target.billingCycle,
        amountFcfa: target.amountFcfa,
        method,
        referenceCode,
        payerPhone,
        txReference,
      });
      setFeedback({ ok: res.ok, msg: res.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass rounded-t-[26px] sm:rounded-[24px] w-full max-w-lg p-5 sm:p-6 pb-safe space-y-4 bg-[#110C0E]/95 max-h-[90dvh] overflow-y-auto border border-white/15"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#F5DABF]">
              Paiement direct · Sans carte ni KYC
            </p>
            <h3 className="font-display font-bold text-lg text-white">{target.itemLabel}</h3>
            <p className="text-sm font-bold text-white tabular-nums">
              Montant exact : <span className="text-[#F5DABF]">{formatFcfa(target.amountFcfa)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Method Picker */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-white/75">1. Choisissez votre moyen de paiement</p>
          <div className="flex flex-wrap gap-1.5">
            {PAYMENT_METHODS.map((m) => {
              const active = method === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethod(m.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                    active
                      ? `${m.color} ring-1 ring-white/40`
                      : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/12'
                  }`}
                >
                  {m.short}
                </button>
              );
            })}
          </div>
        </div>

        {/* Receiver Instructions */}
        <div className="rounded-2xl bg-black/35 border border-white/12 p-4 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#F5DABF] font-semibold">
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>2. Effectuez le transfert puis copiez la référence</span>
          </div>

          {receiverNumber ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-white/8 px-3 py-2">
              <div className="min-w-0">
                <p className="text-[10px] text-white/55 uppercase">Numéro à créditer</p>
                <p className="font-mono font-bold text-sm text-white truncate">{receiverNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => copyValue('num', receiverNumber)}
                className="px-2.5 py-1.5 rounded-full bg-white/12 hover:bg-white/20 text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedKey === 'num' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'num' ? 'Copié' : 'Copier'}</span>
              </button>
            </div>
          ) : (
            <p className="text-white/65 leading-relaxed">
              Le numéro de ce réseau n’est pas encore renseigné par l’administrateur. Utilisez un autre réseau ou
              contactez le support sur WhatsApp.
            </p>
          )}

          {safeWaveLink && (
            <a
              href={safeWaveLink}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2 px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-100 font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <span>Ouvrir le lien de paiement Wave</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          <div className="flex items-center justify-between gap-2 rounded-xl bg-white/8 px-3 py-2">
            <div className="min-w-0">
              <p className="text-[10px] text-white/55 uppercase">Référence commande</p>
              <p className="font-mono font-bold text-sm text-[#F5DABF]">{referenceCode}</p>
            </div>
            <button
              type="button"
              onClick={() => copyValue('ref', referenceCode)}
              className="px-2.5 py-1.5 rounded-full bg-white/12 hover:bg-white/20 text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              {copiedKey === 'ref' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'ref' ? 'Copié' : 'Copier'}</span>
            </button>
          </div>

          {paymentConfig.instructions && (
            <p className="text-[11px] text-white/65 leading-relaxed">{paymentConfig.instructions}</p>
          )}
        </div>

        {/* Submission Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-white/75">Votre numéro émetteur</label>
              <input
                type="tel"
                value={payerPhone}
                onChange={(e) => setPayerPhone(e.target.value)}
                placeholder="Ex : +225 07 00 00 00 00"
                className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#F5DABF]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-white/75">ID / Référence SMS</label>
              <input
                type="text"
                value={txReference}
                onChange={(e) => setTxReference(e.target.value)}
                placeholder="Ex : TXN849201"
                className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#F5DABF]"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="submit"
              disabled={submitting || Boolean(feedback?.ok)}
              className="flex-1 py-2.5 px-4 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] disabled:opacity-55 font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              <span>{feedback?.ok ? 'Demande envoyée' : 'J’ai envoyé le paiement'}</span>
            </button>

            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 px-4 rounded-full bg-emerald-600/85 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            )}

            <a
              href={mailtoHref}
              className="py-2.5 px-4 rounded-full bg-white/12 hover:bg-white/20 text-[#F5DABF] font-bold text-xs inline-flex items-center justify-center gap-1.5"
              title="Envoyer un e-mail de confirmation à shallare19@gmail.com"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>E-mail</span>
            </a>
          </div>

          {feedback && (
            <p className={`text-xs font-semibold ${feedback.ok ? 'text-emerald-300' : 'text-[#E0745E]'}`}>
              {feedback.msg}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
