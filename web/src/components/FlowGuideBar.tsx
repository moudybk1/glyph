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
    subtitle: string;
    done: boolean;
    icon: typeof Wallet;
  }> = [
    {
      num: 1,
      tab: 'pay',
      title: 'Fund Pocket',
      subtitle: 'Deposit tUSD8 (0 gas)',
      done: hasFunds || hasSigned,
      icon: Wallet,
    },
    {
      num: 2,
      tab: 'pay',
      title: 'Sign Offline QR',
      subtitle: 'Buyer · 186B glyph1:',
      done: hasSigned,
      icon: QrCode,
    },
    {
      num: 3,
      tab: 'pos',
      title: 'Verify at POS',
      subtitle: 'Merchant · 0 RPC',
      done: hasPosMerchant && (queuedCount > 0 || settledCount > 0),
      icon: Storefront,
    },
    {
      num: 4,
      tab: queuedCount > 0 ? 'queue' : 'receipts',
      title: queuedCount > 0 ? `Settle Batch (${queuedCount})` : 'Settle & Audit',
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

  const roleHint: Record<TabId, { role: string; text: string }> = {
    pay: {
      role: 'Buyer Mode',
      text: 'Fund your local Pocket Key from any wallet once, then sign 186-byte payment QRs even in Airplane Mode.',
    },
    pos: {
      role: 'Merchant POS',
      text: 'Lock your receiving address, then scan a buyer QR (0 RPC) or generate an invoice QR for them to scan.',
    },
    queue: {
      role: 'Batch Relayer',
      text: 'Offline-verified payments wait safely in IndexedDB. Settle up to 30 per tx once back online.',
    },
    receipts: {
      role: 'Audit & Safety',
      text: 'Inspect QDay Explorer logs, issue merchant refunds, re-open offline QRs, or cancel unused glyphs with 0 gas.',
    },
  };

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: CASH_EASE }}
      className="mb-5 rounded-[22px] bg-white border border-black/[0.075] shadow-[inset_0_1px_0_#fff,0_4px_16px_-10px_rgba(0,0,0,0.08)] p-3 sm:p-4 flex flex-col gap-3"
    >
      {/* 4-Step Interactive Journey Rail */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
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
              className={`text-left rounded-2xl px-2.5 py-2 sm:px-3 sm:py-2.5 border transition-all cursor-pointer flex items-center gap-2 sm:gap-2.5 ${
                isCurrent
                  ? 'bg-black text-white border-black shadow-[0_8px_20px_-10px_rgba(0,0,0,0.45)]'
                  : step.done
                    ? 'bg-[#00E013]/10 text-black border-[#00E013]/35 hover:border-[#00E013]'
                    : 'bg-[#F5F6F7] text-black border-black/[0.05] hover:border-black/20'
              }`}
            >
              <span
                className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  isCurrent
                    ? 'bg-[#00E013] text-black'
                    : step.done
                      ? 'bg-[#00E013] text-black'
                      : 'bg-white text-black border border-black/10'
                }`}
              >
                {step.done && !isCurrent ? (
                  <Check size={13} weight="bold" />
                ) : (
                  <Icon size={13} weight="bold" />
                )}
              </span>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs font-semibold leading-tight truncate">
                  {step.num}. {step.title}
                </div>
                <div
                  className={`hidden sm:block text-[10px] truncate ${
                    isCurrent ? 'text-white/65' : 'text-[#52525B]'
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
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B] px-1">
        <span className="inline-flex items-center rounded-full bg-black text-[#00E013] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0">
          {roleHint[activeTab].role}
        </span>
        <span className="leading-snug">{roleHint[activeTab].text}</span>
      </div>
    </motion.div>
  );
}
