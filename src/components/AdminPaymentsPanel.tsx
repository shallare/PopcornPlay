import React, { useEffect, useState } from 'react';
import {
  Check,
  Gift,
  Loader2,
  Mail,
  Receipt,
  Save,
  Settings2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { formatFcfa } from '../data/monetization';
import { auth } from '../lib/firebase';
import { usePopcorn } from '../store/usePopcornStore';
import type { PlanTier } from '../types';

type AdminTab = 'requests' | 'config' | 'promos';

export function AdminPaymentsPanel() {
  const {
    isAdmin,
    paymentConfig,
    paymentRequests,
    promoCodes,
    savePaymentConfig,
    reviewPaymentRequest,
    createPromoCode,
    deletePromoCode,
  } = usePopcorn();

  const [tab, setTab] = useState<AdminTab>('requests');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Payment config form
  const [waveNumber, setWaveNumber] = useState(paymentConfig.waveNumber);
  const [waveLink, setWaveLink] = useState(paymentConfig.waveLink);
  const [orangeMoneyNumber, setOrangeMoneyNumber] = useState(paymentConfig.orangeMoneyNumber);
  const [mtnMomoNumber, setMtnMomoNumber] = useState(paymentConfig.mtnMomoNumber);
  const [moovMoneyNumber, setMoovMoneyNumber] = useState(paymentConfig.moovMoneyNumber);
  const [whatsappNumber, setWhatsappNumber] = useState(paymentConfig.whatsappNumber);
  const [instructions, setInstructions] = useState(paymentConfig.instructions);
  const [savingCfg, setSavingCfg] = useState(false);
  const [cfgSaved, setCfgSaved] = useState(false);

  // Promo code form
  const [promoCode, setPromoCode] = useState('');
  const [promoPlan, setPromoPlan] = useState<PlanTier>('premium');
  const [promoType, setPromoType] = useState<'subscription' | 'pass_24h'>('pass_24h');
  const [promoDays, setPromoDays] = useState(7);
  const [promoMaxUses, setPromoMaxUses] = useState(10);
  const [promoNote, setPromoNote] = useState('');
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);
  const [emailStatus, setEmailStatus] = useState<{
    configured: boolean;
    provider: string;
    adminEmail: string;
  } | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    (async () => {
      try {
        const idToken = await auth.currentUser?.getIdToken().catch(() => null);
        if (!idToken || cancelled) return;
        const r = await fetch('/api/payments/notify/status', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!r.ok || cancelled) return;
        const d = (await r.json()) as {
          configured?: boolean;
          provider?: string;
          adminEmail?: string;
        };
        if (!cancelled && typeof d.configured === 'boolean') {
          setEmailStatus({
            configured: d.configured,
            provider: String(d.provider || 'none'),
            adminEmail: String(d.adminEmail || ''),
          });
        }
      } catch {
        // Ignore status check error
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  useEffect(() => {
    setWaveNumber(paymentConfig.waveNumber);
    setWaveLink(paymentConfig.waveLink);
    setOrangeMoneyNumber(paymentConfig.orangeMoneyNumber);
    setMtnMomoNumber(paymentConfig.mtnMomoNumber);
    setMoovMoneyNumber(paymentConfig.moovMoneyNumber);
    setWhatsappNumber(paymentConfig.whatsappNumber);
    setInstructions(paymentConfig.instructions);
  }, [paymentConfig]);

  if (!isAdmin) return null;

  const pendingCount = paymentRequests.filter((r) => r.status === 'pending').length;

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    setCfgSaved(false);
    try {
      const ok = await savePaymentConfig({
        waveNumber,
        waveLink,
        orangeMoneyNumber,
        mtnMomoNumber,
        moovMoneyNumber,
        whatsappNumber,
        instructions,
      });
      if (ok) {
        setCfgSaved(true);
        window.setTimeout(() => setCfgSaved(false), 2500);
      }
    } finally {
      setSavingCfg(false);
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromoFeedback(null);
    const res = await createPromoCode({
      code: promoCode,
      plan: promoPlan,
      itemType: promoType,
      durationDays: promoDays,
      maxUses: promoMaxUses,
      note: promoNote,
    });
    setPromoFeedback(res.message);
    if (res.ok) {
      setPromoCode('');
      setPromoNote('');
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4" />
          <span>Console Admin · Encaissements sans agrégateur</span>
        </h2>
        {pendingCount > 0 && (
          <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-[#1C1410] text-[11px] font-extrabold tabular-nums">
            {pendingCount} en attente
          </span>
        )}
      </div>

      {emailStatus && (
        <div
          className={`rounded-2xl px-3.5 py-2.5 border text-xs flex flex-wrap items-center gap-2 ${
            emailStatus.configured
              ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
              : 'bg-amber-400/10 border-amber-300/30 text-[#F5DABF]'
          }`}
        >
          <Mail className="w-3.5 h-3.5 shrink-0" />
          <span>
            {emailStatus.configured
              ? `Alertes e-mail actives (${emailStatus.provider.toUpperCase()}) vers ${emailStatus.adminEmail}.`
              : `Alertes auto vers ${emailStatus.adminEmail} prêtes : ajoutez BREVO_API_KEY (expéditeur : mshallare25@gmail.com) dans les variables d’environnement pour activer l’envoi automatique.`}
          </span>
        </div>
      )}

      <div className="liquid-glass-card rounded-[22px] p-4 sm:p-5 space-y-4 ring-1 ring-amber-300/30">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'requests', label: `Demandes (${pendingCount})`, icon: Receipt },
              { id: 'config', label: 'Mes numéros Mobile Money', icon: Settings2 },
              { id: 'promos', label: `Codes Promo (${promoCodes.length})`, icon: Gift },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                  active
                    ? 'bg-amber-400 text-[#1C1410]'
                    : 'glass-clear text-white/80 hover:bg-white/15'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'requests' && (
          <div className="space-y-2.5">
            {paymentRequests.length === 0 ? (
              <p className="text-xs text-white/65 py-4 text-center">
                Aucune demande de paiement enregistrée pour le moment.
              </p>
            ) : (
              paymentRequests.map((req) => (
                <div
                  key={req.id}
                  className="glass-clear rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-white">{req.itemLabel}</p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          req.status === 'approved'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : req.status === 'rejected'
                              ? 'bg-[#E0745E]/20 text-[#E0745E]'
                              : 'bg-amber-400/25 text-amber-200'
                        }`}
                      >
                        {req.status === 'approved'
                          ? 'Validé'
                          : req.status === 'rejected'
                            ? 'Refusé'
                            : 'En attente'}
                      </span>
                    </div>
                    <p className="text-xs text-white/75">
                      @{req.username} · {formatFcfa(req.amountFcfa)} · {req.method.toUpperCase()} · Réf{' '}
                      <span className="font-mono text-[#F5DABF]">{req.referenceCode}</span>
                    </p>
                    <p className="text-[11px] text-white/60">
                      Tél : {req.payerPhone || '—'} · Tx : {req.txReference || '—'}
                    </p>
                  </div>

                  {req.status === 'pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={async () => {
                          setBusyId(req.id);
                          try {
                            await reviewPaymentRequest(req, true, 'Activé par l’admin');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3.5 py-2 rounded-full bg-emerald-500/85 hover:bg-emerald-400 text-[#0B1912] text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        {busyId === req.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        <span>Valider & Activer</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={async () => {
                          setBusyId(req.id);
                          try {
                            await reviewPaymentRequest(req, false, 'Paiement non retrouvé');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-2 rounded-full bg-white/10 hover:bg-[#E0745E]/35 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Refuser</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'config' && (
          <form onSubmit={handleSaveConfig} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-white/75 font-semibold">Numéro Wave</span>
                <input
                  value={waveNumber}
                  onChange={(e) => setWaveNumber(e.target.value)}
                  placeholder="+225 07..."
                  className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-white/75 font-semibold">Lien Wave (optionnel)</span>
                <input
                  value={waveLink}
                  onChange={(e) => setWaveLink(e.target.value)}
                  placeholder="https://pay.wave.com/..."
                  className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-white/75 font-semibold">Orange Money</span>
                <input
                  value={orangeMoneyNumber}
                  onChange={(e) => setOrangeMoneyNumber(e.target.value)}
                  placeholder="+225 07..."
                  className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-white/75 font-semibold">MTN MoMo</span>
                <input
                  value={mtnMomoNumber}
                  onChange={(e) => setMtnMomoNumber(e.target.value)}
                  placeholder="+225 05..."
                  className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-white/75 font-semibold">Moov Money</span>
                <input
                  value={moovMoneyNumber}
                  onChange={(e) => setMoovMoneyNumber(e.target.value)}
                  placeholder="+225 01..."
                  className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-white/75 font-semibold">WhatsApp de confirmation</span>
                <input
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="+2250700000000"
                  className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-white"
                />
              </label>
            </div>
            <label className="space-y-1 block text-xs">
              <span className="text-white/75 font-semibold">Consigne affichée aux clients</span>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-white resize-none"
              />
            </label>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={savingCfg}
                className="px-4 py-2.5 rounded-full bg-white text-[#1C1410] hover:bg-[#F5DABF] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                {savingCfg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Enregistrer mes coordonnées</span>
              </button>
              {cfgSaved && <span className="text-xs font-semibold text-emerald-300">Sauvegardé !</span>}
            </div>
          </form>
        )}

        {tab === 'promos' && (
          <div className="space-y-4">
            <form onSubmit={handleCreatePromo} className="glass-clear rounded-2xl p-3.5 space-y-3 text-xs">
              <p className="font-bold text-white">Créer un code cadeau / revendeur</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <input
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="EX: VIP2026"
                  required
                  className="px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-white font-mono uppercase"
                />
                <select
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as 'subscription' | 'pass_24h')}
                  className="px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-white"
                >
                  <option value="pass_24h">Pass 24h</option>
                  <option value="subscription">Abonnement</option>
                </select>
                <select
                  value={promoPlan}
                  onChange={(e) => setPromoPlan(e.target.value as PlanTier)}
                  className="px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-white"
                >
                  <option value="premium">Fauteuil</option>
                  <option value="loge">Loge</option>
                  <option value="creator">Créateur</option>
                  <option value="studio">Studio</option>
                  <option value="vvip">VVIP à vie</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={promoMaxUses}
                  onChange={(e) => setPromoMaxUses(Number(e.target.value) || 1)}
                  placeholder="Utilisations"
                  className="px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-white"
                />
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={promoDays}
                  onChange={(e) => setPromoDays(Number(e.target.value) || 7)}
                  className="w-24 px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-white"
                  title="Durée en jours"
                />
                <input
                  value={promoNote}
                  onChange={(e) => setPromoNote(e.target.value)}
                  placeholder="Note interne (ex : concours TikTok)"
                  className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-black/35 border border-white/20 text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-full bg-amber-400 text-[#1C1410] font-bold cursor-pointer"
                >
                  Créer le code
                </button>
              </div>
              {promoFeedback && <p className="text-emerald-300 font-semibold">{promoFeedback}</p>}
            </form>

            <div className="space-y-2">
              {promoCodes.map((p) => (
                <div key={p.code} className="glass-clear rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono font-bold text-[#F5DABF]">
                      {p.code}{' '}
                      <span className="font-sans text-white/75 font-normal">
                        · {p.itemType === 'pass_24h' ? 'Pass 24h' : p.plan.toUpperCase()} · {p.usedCount}/{p.maxUses} utilisés
                      </span>
                    </p>
                    {p.note && <p className="text-[11px] text-white/55 truncate">{p.note}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => deletePromoCode(p.code)}
                    className="p-2 rounded-full hover:bg-[#E0745E]/20 text-[#E0745E] cursor-pointer"
                    aria-label="Supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
