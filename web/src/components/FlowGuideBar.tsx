import { motion, useReducedMotion } from 'motion/react';
import { CaretRight, Check } from '@phosphor-icons/react';
import type { TabId } from './HeaderBar';
import { CASH_EASE } from './MotionPrimitives';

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
    done: boolean;
  }> = [
    {
      num: 1,
      tab: 'pay',
      title: 'Fund Pocket',
      shortTitle: 'Fund',
      done: hasFunds || hasSigned,
    },
    {
      num: 2,
      tab: 'pay',
      title: 'Sign Offline QR',
      shortTitle: 'Sign',
      done: hasSigned,
    },
    {
      num: 3,
      tab: 'pos',
      title: 'Verify at POS',
      shortTitle: 'POS',
      done: hasPosMerchant && (queuedCount > 0 || settledCount > 0),
    },
    {
      num: 4,
      tab: queuedCount > 0 ? 'queue' : 'receipts',
      title: queuedCount > 0 ? `Settle (${queuedCount})` : 'Settle & Audit',
      shortTitle: queuedCount > 0 ? `Settle (${queuedCount})` : 'Settle',
      done: settledCount > 0,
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
      role: 'Buyer',
      text: 'Deposit tUSD8 once (0 gas), then sign 186-byte payment QRs offline.',
    },
    pos: {
      role: 'Merchant POS',
      text: 'Lock your address, then scan buyer QRs with 0 RPC or create an invoice QR.',
    },
    queue: {
      role: 'Batch Relayer',
      text: 'Offline-verified glyphs wait safely in IndexedDB. Settle up to 30 per tx when online.',
    },
    receipts: {
      role: 'Audit Log',
      text: 'Inspect on-chain QDay proofs, refund buyers, re-open QRs, or cancel unused glyphs.',
    },
  };

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: CASH_EASE }}
      className="mb-5 pb-3.5 border-b border-[#090D16]/[0.07] flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {/* Clean flat inline step rail */}
        <ol className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar min-w-0">
          {steps.map((step, idx) => {
            const isCurrent = activeStepNum === step.num;
            return (
              <li key={step.num} className="inline-flex items-center gap-1 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectTab(step.tab)}
                  className={`inline-flex items-center gap-1.5 py-1 px-1.5 rounded-lg text-xs transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                    isCurrent
                      ? 'text-[#090D16] font-semibold'
                      : step.done
                        ? 'text-[#0F766E] font-medium hover:text-[#090D16]'
                        : 'text-[#64748B] font-medium hover:text-[#090D16]'
                  }`}
                >
                  <span
                    className={`w-[18px] h-[18px] rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                      isCurrent
                        ? 'bg-[#090D16] text-[#14B8A6]'
                        : step.done
                          ? 'bg-[#10B981]/18 text-[#0F766E]'
                          : 'bg-[#090D16]/[0.06] text-[#64748B]'
                    }`}
                  >
                    {step.done && !isCurrent ? <Check size={10} weight="bold" /> : step.num}
                  </span>
                  <span className="sm:hidden">{step.shortTitle}</span>
                  <span className="hidden sm:inline">{step.title}</span>
                </button>
                {idx < steps.length - 1 && (
                  <CaretRight size={11} weight="bold" className="text-[#090D16]/20 shrink-0" />
                )}
              </li>
            );
          })}
        </ol>

        {/* Quiet 1-line role context */}
        <p className="text-xs text-[#64748B] leading-snug truncate">
          <span className="font-semibold text-[#090D16]">{roleHint[activeTab].role}</span>
          <span className="mx-1.5 text-[#090D16]/25">·</span>
          <span>{roleHint[activeTab].text}</span>
        </p>
      </div>
    </motion.div>
  );
}
