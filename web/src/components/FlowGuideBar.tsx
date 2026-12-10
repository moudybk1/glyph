import { motion, useReducedMotion } from 'motion/react';
import { Check, QrCode, Receipt, Stack, Storefront, Wallet } from '@phosphor-icons/react';
import type { TabId } from './HeaderBar';
import { CASH_EASE, TACTILE_SPRING } from './MotionPrimitives';

interface FlowGuideBarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  hasFunds: boolean;
  hasSigned: boolean;
  hasPosMerchant: boolean;
  queuedCount: number;
  settledCount: number;
}

export function FlowGuideBar({
  activeTab,
  onSelectTab,
  hasFunds,
  hasSigned,
  hasPosMerchant,
  queuedCount,
  settledCount,
}: FlowGuideBarProps) {
  const reduceMotion = useReducedMotion();

  const steps: Array<{
    num: number;
    tab: TabId;
    title: string;
    shortTitle: string;
    subtitle: string;
    done: boolean;
    icon: typeof Wallet;
  }> = [
    {
      num: 1,
      tab: 'pay',
      title: 'Fund Pocket',
      shortTitle: 'Fund',
      subtitle: 'Deposit tUSD8 (0 gas)',
      done: hasFunds || hasSigned,
      icon: Wallet,
    },
    {
      num: 2,
      tab: 'pay',
      title: 'Sign Offline QR',
      shortTitle: 'Sign QR',
      subtitle: 'Buyer · 186B glyph1:',
      done: hasSigned,
      icon: QrCode,
    },
    {
      num: 3,
      tab: 'pos',
      title: 'Verify at POS',
      shortTitle: 'POS',
      subtitle: 'Merchant · 0 RPC',
      done: hasPosMerchant && (queuedCount > 0 || settledCount > 0),
      icon: Storefront,
    },
    {
      num: 4,
      tab: queuedCount > 0 ? 'queue' : 'receipts',
      title: queuedCount > 0 ? `Settle Batch (${queuedCount})` : 'Settle & Audit',
      shortTitle: queuedCount > 0 ? `Batch ${queuedCount}` : 'Settle',
      subtitle: 'On-chain QDay finality',
      done: settledCount > 0,
      icon: queuedCount > 0 ? Stack : Receipt,
    },
  ];

  const activeStepNum =
    activeTab === 'pay'
      ? hasFunds || hasSigned
        ? 2
        : 1
      : activeTab === 'pos'
        ? 3
        : 4;

  const roleHint: Record<TabId, { role: string; shortText: string; text: string }> = {
    pay: {
      role: 'Buyer',
      shortText: 'Deposit tUSD8 once, then sign 186B QRs offline.',
      text: 'Fund your local Pocket Key from any wallet once, then sign 186-byte payment QRs even in Airplane Mode.',
    },
    pos: {
      role: 'POS',
      shortText: 'Lock address, then scan buyer QRs (0 RPC).',
      text: 'Lock your receiving address, then scan a buyer QR (0 RPC) or generate an invoice QR for them to scan.',
    },
    queue: {
      role: 'Relayer',
      shortText: 'Batch-settle queued glyphs (up to 30 per tx).',
      text: 'Offline-verified payments wait safely in IndexedDB. Settle up to 30 per tx once back online.',
    },
    receipts: {
      role: 'Audit',
      shortText: 'Inspect proofs, refund, re-open QR, or cancel.',
      text: 'Inspect QDay Explorer logs, issue merchant refunds, re-open offline QRs, or cancel unused glyphs with 0 gas.',
    },
  };

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: CASH_EASE }}
      className="mb-4 sm:mb-5 rounded-[20px] sm:rounded-[22px] bg-white border border-black/[0.075] shadow-[inset_0_1px_0_#fff,0_4px_16px_-10px_rgba(0,0,0,0.08)] p-2.5 sm:p-3.5 flex flex-col gap-2.5"
    >
      {/* Mobile (< md): Compact single-row 4-pill journey stepper */}
      <div className="grid grid-cols-4 gap-1 md:hidden">
        {steps.map((step) => {
          const isCurrent = activeStepNum === step.num;
          return (
            <button
              key={step.num}
              type="button"
              onClick={() => onSelectTab(step.tab)}
              className={`rounded-xl px-1.5 py-2 border transition-all cursor-pointer flex items-center justify-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                isCurrent
                  ? 'bg-[#090D16] text-white border-[#090D16] shadow-[0_6px_14px_-8px_rgba(9,13,22,0.45)]'
                  : step.done
                    ? 'bg-[#10B981]/12 text-[#090D16] border-[#10B981]/35'
                    : 'bg-[#F5F6F7] text-[#52525B] border-[#090D16]/[0.05]'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0 ${
                  isCurrent
                    ? 'bg-[#14B8A6] text-[#090D16]'
                    : step.done
                      ? 'bg-[#10B981] text-[#090D16]'
                      : 'bg-white text-[#090D16] border border-[#090D16]/10'
                }`}
              >
                {step.done && !isCurrent ? <Check size={10} weight="bold" /> : step.num}
              </span>
              <span className="text-[11px] font-semibold truncate">{step.shortTitle}</span>
            </button>
          );
        })}
      </div>

      {/* Desktop (md+): Spacious 4-column interactive rail */}
      <div className="hidden md:grid md:grid-cols-4 gap-2">
        {steps.map((step) => {
          const isCurrent = activeStepNum === step.num;
          const Icon = step.icon;
          return (
            <motion.button
              key={step.num}
              type="button"
              whileHover={reduceMotion ? undefined : { y: -1 }}
              whileTap={reduceMotion ? undefined : { scale: 0.985 }}
              transition={TACTILE_SPRING}
              onClick={() => onSelectTab(step.tab)}
              className={`text-left rounded-2xl px-3 py-2.5 border transition-all cursor-pointer flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                isCurrent
                  ? 'bg-[#090D16] text-white border-[#090D16] shadow-[0_8px_20px_-10px_rgba(9,13,22,0.45)]'
                  : step.done
                    ? 'bg-[#10B981]/10 text-[#090D16] border-[#10B981]/35 hover:border-[#10B981]'
                    : 'bg-[#F5F6F7] text-[#090D16] border-[#090D16]/[0.05] hover:border-[#090D16]/20'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  isCurrent
                    ? 'bg-[#14B8A6] text-[#090D16]'
                    : step.done
                      ? 'bg-[#10B981] text-[#090D16]'
                      : 'bg-white text-[#090D16] border border-[#090D16]/10'
                }`}
              >
                {step.done && !isCurrent ? (
                  <Check size={13} weight="bold" />
                ) : (
                  <Icon size={14} weight="bold" />
                )}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold leading-tight truncate">
                  {step.num}. {step.title}
                </div>
                <div
                  className={`text-[10px] truncate mt-0.5 ${
                    isCurrent ? 'text-[#CBD5E1]/80' : 'text-[#52525B]'
                  }`}
                >
                  {step.subtitle}
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Concise Context Hint for Active Role */}
      <div className="flex items-center gap-2 text-[11px] sm:text-xs text-[#52525B] px-1">
        <span className="inline-flex items-center rounded-full bg-[#090D16] text-[#14B8A6] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0">
          {roleHint[activeTab].role}
        </span>
        <span className="sm:hidden truncate leading-snug">{roleHint[activeTab].shortText}</span>
        <span className="hidden sm:inline leading-snug">{roleHint[activeTab].text}</span>
      </div>
    </motion.div>
  );
}
