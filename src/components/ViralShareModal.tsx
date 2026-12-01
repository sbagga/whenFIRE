import React, { useState, useMemo } from 'react';
import {
  X,
  Share2,
  Eye,
  EyeOff,
  Download,
  Copy,
  Check,
  Sparkles,
  Flame,
  ExternalLink,
  Camera,
  MessageCircle,
  Link2,
  Image as ImageIcon,
} from 'lucide-react';
import { ProfileSimulationResult, PlanAssumptions } from '../types';
import { formatCurrency } from '../simulation';

export const SOCIAL_PROFILES = {
  siteUrl: 'https://whenfire.fyi',
  twitterHandle: '@whenFIREfyi',
  twitterProfileUrl: 'https://twitter.com/whenFIREfyi',
  instagramProfileUrl: 'https://www.instagram.com/whenfire.fyi/',
  facebookPageUrl: 'https://www.facebook.com/whenFIREfyi',
  redditUrl: 'https://www.reddit.com/r/fatFIRE/',
  linkedinUrl: 'https://www.linkedin.com/company/whenfire-fyi',
};

interface ViralShareModalProps {
  results: ProfileSimulationResult[];
  assumptions: PlanAssumptions;
  totalCurrentAssets: number;
  onClose: () => void;
}

type CardTheme = 'cyber' | 'emerald' | 'sunset';
type ViralHookPreset = 'milestone' | 'sanity' | 'challenge';

export const ViralShareModal: React.FC<ViralShareModalProps> = ({
  results,
  assumptions,
  totalCurrentAssets,
  onClose,
}) => {
  const [hideDollarAmounts, setHideDollarAmounts] = useState<boolean>(false);
  const [cardTheme, setCardTheme] = useState<CardTheme>('cyber');
  const [hookPreset, setHookPreset] = useState<ViralHookPreset>('milestone');
  const [copiedState, setCopiedState] = useState<string | null>(null);

  // Build a compact shareable URL with encoded summary params so recipients see a comparison banner
  const shareableUrl = useMemo(() => {
    const base =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : SOCIAL_PROFILES.siteUrl;
    const summaryPayload = {
      ca: assumptions.currentAge,
      ra: assumptions.retirementAge,
      swr: assumptions.safeWithdrawalRate,
      p: results.slice(0, 4).map((r) => ({
        n: r.profile.name,
        fa: r.fireAgeReached,
        pct: Math.round(
          (totalCurrentAssets / Math.max(1, r.fireTargetNumber)) * 100
        ),
      })),
    };
    const encoded = btoa(encodeURIComponent(JSON.stringify(summaryPayload)));
    return `${base}/?share=${encoded}`;
  }, [results, assumptions, totalCurrentAssets]);

  const profileLinesText = useMemo(() => {
    return results
      .map((r) => {
        const pctNow = Math.min(
          999,
          Math.round(
            (totalCurrentAssets / Math.max(1, r.fireTargetNumber)) * 100
          )
        );
        const ageStr =
          r.fireAgeReached !== null ? `Age ${r.fireAgeReached}` : 'Building';
        const spendStr = hideDollarAmounts
          ? `${pctNow}% of target`
          : `${formatCurrency(r.monthlyExpenseToday)}/mo → FIRE @ ${ageStr}`;
        return `• ${r.profile.name}: ${
          hideDollarAmounts ? `FIRE @ ${ageStr} (${pctNow}% funded)` : spendStr
        }`;
      })
      .join('\n');
  }, [results, totalCurrentAssets, hideDollarAmounts]);

  const shareCaption = useMemo(() => {
    const header =
      hookPreset === 'milestone'
        ? `Just mapped out my multi-profile retirement drawdown on whenFIRE.fyi 🔥`
        : hookPreset === 'sanity'
        ? `Sanity-checking my Lean vs. Mod vs. FatFIRE numbers on whenFIRE.fyi 📊`
        : `At what age does your portfolio outlast your lifestyle? Here's my whenFIRE.fyi scorecard 🚀`;

    return `${header}\n\n${profileLinesText}\nTarget SWR: ${assumptions.safeWithdrawalRate}% | Plan to Age ${assumptions.lifeExpectancy}\n\nCalculate & compare your exact FIRE age (100% Free Forever): https://whenfire.fyi via ${SOCIAL_PROFILES.twitterHandle} #FatFIRE #FIRE #FinancialIndependence`;
  }, [hookPreset, profileLinesText, assumptions]);

  const triggerCopiedToast = (label: string) => {
    setCopiedState(label);
    setTimeout(() => setCopiedState(null), 3200);
  };

  /**
   * Renders a high-resolution viral scorecard onto an HTML5 Canvas (for Instagram, X/Twitter, Discord, iMessage)
   */
  const renderScorecardCanvas = (
    aspect: 'landscape' | 'instagram-story' = 'landscape'
  ): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    const width = aspect === 'instagram-story' ? 1080 : 1200;
    const height = aspect === 'instagram-story' ? 1350 : 675;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;

    // Background Gradient
    const grad = ctx.createLinearGradient(0, 0, width, height);
    if (cardTheme === 'cyber') {
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.5, '#0f172a');
      grad.addColorStop(1, '#1e1b4b');
    } else if (cardTheme === 'emerald') {
      grad.addColorStop(0, '#022c22');
      grad.addColorStop(0.5, '#0f172a');
      grad.addColorStop(1, '#064e3b');
    } else {
      grad.addColorStop(0, '#1f122b');
      grad.addColorStop(0.5, '#0f172a');
      grad.addColorStop(1, '#4c0519');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle border frame
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 32, width - 64, height - 64);

    // Brand Header
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
    ctx.fillText('🔥 whenFIRE.fyi', 72, 110);

    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      'FREE FOREVER MULTI-PROFILE FIRE & FATFIRE SCORECARD',
      76,
      148
    );

    // Assumptions Pill
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 22px system-ui, -apple-system, sans-serif';
    const metaLine = `Current Age: ${assumptions.currentAge}   •   Target Retire Age: ${assumptions.retirementAge}   •   SWR: ${assumptions.safeWithdrawalRate}%   •   Horizon: Age ${assumptions.lifeExpectancy}`;
    ctx.fillText(metaLine, 76, 195);

    // Draw Profile Cards
    const startY = 235;
    const maxProfiles = Math.min(4, results.length);
    const cardGap = 22;
    const availHeight = height - startY - 125;
    const rowHeight = Math.min(
      140,
      Math.floor((availHeight - cardGap * (maxProfiles - 1)) / maxProfiles)
    );

    results.slice(0, maxProfiles).forEach((res, idx) => {
      const y = startY + idx * (rowHeight + cardGap);
      const pctNow = Math.min(
        999,
        Math.round(
          (totalCurrentAssets / Math.max(1, res.fireTargetNumber)) * 100
        )
      );

      // Card Box
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(72, y, width - 144, rowHeight);
      ctx.strokeStyle = res.profile.color || '#6366f1';
      ctx.lineWidth = 4;
      ctx.strokeRect(72, y, width - 144, rowHeight);

      // Profile Name
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
      ctx.fillText(res.profile.name, 102, y + 48);

      // Monthly / Annual Spend or Privacy Mode
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 22px monospace';
      if (hideDollarAmounts) {
        ctx.fillText(
          `Progress Today: ${pctNow}% of FIRE Target`,
          102,
          y + 88
        );
      } else {
        ctx.fillText(
          `${formatCurrency(res.monthlyExpenseToday)}/mo  (${formatCurrency(
            res.annualExpenseToday
          )}/yr)  •  Target: ${formatCurrency(res.fireTargetNumber)}`,
          102,
          y + 88
        );
      }

      // Right Side: FIRE Age Badge
      const fireAgeText =
        res.fireAgeReached !== null
          ? `FIRE @ AGE ${res.fireAgeReached}`
          : `PEAK ${pctNow}%`;
      ctx.fillStyle = res.fireAgeReached !== null ? '#34d399' : '#fbbf24';
      ctx.font = 'bold 32px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(fireAgeText, width - 102, y + 52);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 19px system-ui, -apple-system, sans-serif';
      const statusText =
        res.depletionAge === null
          ? `✓ Funded to Age ${assumptions.lifeExpectancy}+`
          : `Depletes Age ${res.depletionAge}`;
      ctx.fillText(statusText, width - 102, y + 88);
      ctx.textAlign = 'left';
    });

    // Footer Watermark
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      'Build & compare your own retirement plan free forever at whenFIRE.fyi',
      72,
      height - 58
    );

    return canvas;
  };

  const handleDownloadScorecard = (
    aspect: 'landscape' | 'instagram-story' = 'landscape'
  ) => {
    const canvas = renderScorecardCanvas(aspect);
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download =
      aspect === 'instagram-story'
        ? 'whenFIRE-fyi-instagram-story.png'
        : 'whenFIRE-fyi-scorecard.png';
    a.click();
    triggerCopiedToast(
      aspect === 'instagram-story'
        ? 'Downloaded Instagram Story PNG + Copied Caption!'
        : 'Downloaded whenFIRE.fyi Scorecard PNG!'
    );
  };

  const handleCopyImageToClipboard = async () => {
    try {
      const canvas = renderScorecardCanvas('landscape');
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        if (navigator.clipboard && 'write' in navigator.clipboard) {
          await navigator.clipboard.write([
            new ClipboardItem({ 'image/png': blob }),
          ]);
          triggerCopiedToast('Scorecard Image copied! Paste (Cmd+V) anywhere.');
        } else {
          handleDownloadScorecard('landscape');
        }
      }, 'image/png');
    } catch {
      handleDownloadScorecard('landscape');
    }
  };

  const handleShareTwitter = () => {
    const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
      shareCaption
    )}&url=${encodeURIComponent(shareableUrl)}`;
    window.open(tweetUrl, '_blank', 'noopener,noreferrer');
  };

  const handleShareFacebook = () => {
    navigator.clipboard?.writeText(shareCaption).catch(() => {});
    const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
      shareableUrl
    )}&quote=${encodeURIComponent(shareCaption)}`;
    window.open(fbUrl, '_blank', 'noopener,noreferrer');
    triggerCopiedToast('Caption copied & opened Facebook Share!');
  };

  const handleShareInstagram = () => {
    navigator.clipboard?.writeText(shareCaption).catch(() => {});
    handleDownloadScorecard('instagram-story');
    window.open(
      SOCIAL_PROFILES.instagramProfileUrl,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handleShareReddit = () => {
    const title = `My Multi-Profile FIRE & FatFIRE Drawdown Scorecard (${results
      .map((r) => `${r.profile.name}: Age ${r.fireAgeReached ?? 'N/A'}`)
      .join(' | ')}) — via whenFIRE.fyi`;
    navigator.clipboard?.writeText(shareCaption).catch(() => {});
    const redditSubmit = `https://www.reddit.com/submit?url=${encodeURIComponent(
      shareableUrl
    )}&title=${encodeURIComponent(title)}`;
    window.open(redditSubmit, '_blank', 'noopener,noreferrer');
    triggerCopiedToast('Copied details & opened Reddit Submit!');
  };

  const handleShareWhatsApp = () => {
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(
      `${shareCaption}\n\nInteractive link: ${shareableUrl}`
    )}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleShareLinkedIn = () => {
    navigator.clipboard?.writeText(shareCaption).catch(() => {});
    const liUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
      shareableUrl
    )}`;
    window.open(liUrl, '_blank', 'noopener,noreferrer');
    triggerCopiedToast('Caption copied & opened LinkedIn Share!');
  };

  const handleCopyShareLink = () => {
    navigator.clipboard?.writeText(shareableUrl).catch(() => {});
    triggerCopiedToast('Copied viral comparison link to clipboard!');
  };

  const handleCopyCaption = () => {
    navigator.clipboard?.writeText(shareCaption).catch(() => {});
    triggerCopiedToast('Copied viral post text to clipboard!');
  };

  const themeClasses: Record<CardTheme, string> = {
    cyber:
      'from-slate-950 via-indigo-950/90 to-slate-900 border-indigo-500/50',
    emerald:
      'from-emerald-950 via-slate-950 to-teal-950/90 border-emerald-500/50',
    sunset: 'from-rose-950 via-slate-950 to-amber-950/80 border-rose-500/50',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-6 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 flex items-center justify-center text-slate-950 font-bold shadow-lg">
              <Share2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <span>whenFIRE.fyi — Viral Scorecard & Social Share Studio</span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
                  Free Forever
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Generate a brag-worthy FIRE Scorecard for Twitter/X, Instagram, Facebook, Reddit & WhatsApp — with optional Privacy Mode to hide exact dollar balances.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {copiedState && (
          <div className="p-3 rounded-xl bg-emerald-950/90 border border-emerald-500/50 text-emerald-200 text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{copiedState}</span>
          </div>
        )}

        {/* Controls Bar: Privacy Toggle, Theme, and Viral Hook */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950/90 border border-slate-800">
          <button
            type="button"
            onClick={() => setHideDollarAmounts(!hideDollarAmounts)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              hideDollarAmounts
                ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            {hideDollarAmounts ? (
              <>
                <EyeOff className="w-4 h-4 text-emerald-400" />
                Stealth Privacy Mode ON ($ Hidden — Ages & % Only)
              </>
            ) : (
              <>
                <Eye className="w-4 h-4 text-sky-400" />
                Showing Full $ Amounts (Click to Hide $ for Public Sharing)
              </>
            )}
          </button>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Card Theme:</span>
            {(['cyber', 'emerald', 'sunset'] as CardTheme[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setCardTheme(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition cursor-pointer ${
                  cardTheme === t
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Viral Hook:</span>
            <select
              value={hookPreset}
              onChange={(e) => setHookPreset(e.target.value as ViralHookPreset)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="milestone">🔥 Milestone Brag</option>
              <option value="sanity">📊 r/fatFIRE Sanity Check</option>
              <option value="challenge">🚀 Challenge Friends</option>
            </select>
          </div>
        </div>

        {/* Live Visual Preview of the Shareable Scorecard */}
        <div
          data-keep-dark="true"
          className={`rounded-2xl bg-gradient-to-br ${themeClasses[cardTheme]} border-2 p-6 shadow-2xl space-y-5`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <img
                src={`${import.meta.env.BASE_URL}logo-whenfire.svg`}
                alt="whenFIRE.fyi"
                className="w-11 h-11 rounded-xl shadow-md"
              />
              <div>
                <div className="text-xl font-extrabold tracking-tight text-white">
                  whenFIRE<span className="text-orange-400">.fyi</span>
                </div>
                <div className="text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">
                  My Multi-Profile Retirement & FatFIRE Scorecard
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="px-2.5 py-1 rounded-lg bg-slate-950/70 border border-white/10 text-slate-300">
                Current Age: <strong className="text-white">{assumptions.currentAge}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-950/70 border border-white/10 text-amber-300">
                Target Retire: <strong>Age {assumptions.retirementAge}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-950/70 border border-white/10 text-indigo-300">
                SWR: <strong>{assumptions.safeWithdrawalRate}%</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {results.map((res) => {
              const pctNow = Math.min(
                999,
                Math.round(
                  (totalCurrentAssets / Math.max(1, res.fireTargetNumber)) * 100
                )
              );
              return (
                <div
                  key={res.profile.id}
                  className="rounded-xl bg-slate-950/85 border border-white/10 p-4 flex flex-col justify-between"
                  style={{
                    borderTopWidth: '4px',
                    borderTopColor: res.profile.color,
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white text-sm">
                        {res.profile.name}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold"
                        style={{
                          backgroundColor: `${res.profile.color}22`,
                          color: res.profile.color,
                        }}
                      >
                        {res.fireAgeReached !== null
                          ? `FIRE @ Age ${res.fireAgeReached}`
                          : `Peak ${pctNow}%`}
                      </span>
                    </div>

                    <div className="mt-3">
                      {hideDollarAmounts ? (
                        <div className="text-lg font-bold font-mono text-emerald-300">
                          {pctNow}% of Target Today
                        </div>
                      ) : (
                        <>
                          <div className="text-lg font-bold font-mono text-white">
                            {formatCurrency(res.monthlyExpenseToday)}
                            <span className="text-xs font-normal text-slate-400">
                              /mo
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            FIRE Target: {formatCurrency(res.fireTargetNumber)}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Longevity:</span>
                    <span className="font-semibold text-emerald-400">
                      {res.depletionAge === null
                        ? `Funded to Age ${assumptions.lifeExpectancy}+`
                        : `Depletes Age ${res.depletionAge}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[11px] text-slate-300">
            <span className="flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              Simulated with sequential tax-aware asset bucket drawdowns & 30-year US inflation history
            </span>
            <span className="font-mono font-bold text-white">
              whenFIRE.fyi • Free Forever
            </span>
          </div>
        </div>

        {/* Social Platform Share Buttons + Image Export */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: 1-Click Social Share */}
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              1. Share Directly to Social Networks
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={handleShareTwitter}
                className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs transition cursor-pointer shadow-md"
              >
                <span>𝕏 / Twitter</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleShareFacebook}
                className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition cursor-pointer shadow-md"
              >
                <span>Facebook</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleShareInstagram}
                className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 via-rose-500 to-amber-500 hover:opacity-95 text-white font-bold text-xs transition cursor-pointer shadow-md"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Instagram Story</span>
              </button>

              <button
                type="button"
                onClick={handleShareReddit}
                className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs transition cursor-pointer shadow-md"
              >
                <span>Reddit r/fatFIRE</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition cursor-pointer shadow-md"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={handleShareLinkedIn}
                className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-600 text-white font-bold text-xs transition cursor-pointer shadow-md"
              >
                <span>LinkedIn</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="pt-2 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                2. Download or Copy High-Res Scorecard Image
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => handleDownloadScorecard('landscape')}
                  className="flex-1 flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-400" />
                  Download PNG (Twitter/FB)
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadScorecard('instagram-story')}
                  className="flex-1 flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-pink-400" />
                  Download IG Story (1080×1350)
                </button>
                <button
                  type="button"
                  onClick={handleCopyImageToClipboard}
                  className="flex-1 flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-emerald-400" />
                  Copy Image to Clipboard
                </button>
              </div>
            </div>
          </div>

          {/* Right: Pre-written Viral Post & Shareable Comparison Link */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                3. Pre-Written Viral Caption & Share Link
              </span>
              <button
                type="button"
                onClick={handleCopyCaption}
                className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                Copy Caption
              </button>
            </div>
            <textarea
              readOnly
              rows={5}
              value={shareCaption}
              className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 font-mono focus:outline-none"
            />

            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareableUrl}
                className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-cyan-300 font-mono focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer shrink-0"
              >
                <Link2 className="w-3.5 h-3.5" />
                Copy Link
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
