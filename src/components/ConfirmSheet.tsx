'use client';
import * as RadioGroup from '@radix-ui/react-radio-group';
import { useEffect, useState, type ReactNode } from 'react';
import type { User, VND } from '@/domain/types';
import { formatVND } from '@/domain/format';
import { t } from '@/i18n/vi';
import { cx } from '@/lib/util';
import { errorMessage } from '@/mocks/errors';
import { Sheet } from './Sheet';
import { Button } from './ui';
import { Check } from './icons';
import { toast } from './Toast';

export interface ConfirmRow { label: string; value: ReactNode; }
export interface SourceOption { value: string; label: string; hint?: string; disabled?: boolean; }

type Phase = 'default' | 'processing' | 'success' | 'error';

/**
 * The only place money moves (spec 0.5, 8.3): what, amount, source, who pays, one explicit button.
 */
export function ConfirmSheet({
  open, onOpenChange, title = 'Xác nhận thanh toán', rows, amount, payer, sources, defaultSource,
  note = t('confirm.note'), confirmLabel, successText = 'Thành công', extra, onConfirm, onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title?: string;
  rows: ConfirmRow[];
  amount: VND;
  payer: User;
  sources?: SourceOption[];
  defaultSource?: string;
  note?: string;
  confirmLabel?: string;
  successText?: string;
  /** Extra inputs shown above the rows (e.g. amount for "Nạp quỹ"). */
  extra?: ReactNode;
  onConfirm: (source: string) => Promise<unknown>;
  onDone?: () => void;
}) {
  const [phase, setPhase] = useState<Phase>('default');
  const [error, setError] = useState('');
  const [source, setSource] = useState(defaultSource ?? sources?.[0]?.value ?? 'wallet');
  const [momoOpened, setMomoOpened] = useState(false);

  useEffect(() => {
    if (open) {
      setPhase('default');
      setError('');
      setMomoOpened(false);
      setSource(defaultSource ?? sources?.find((s) => !s.disabled)?.value ?? 'wallet');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const needsMoMo = !payer.hasMoMo && !momoOpened;

  async function run() {
    setPhase('processing');
    setError('');
    try {
      await onConfirm(source);
      setPhase('success');
    } catch (e) {
      setError(errorMessage(e));
      setPhase('error');
    }
  }

  function change(v: boolean) {
    if (phase === 'processing') return; // never close mid-payment
    onOpenChange(v);
    if (!v && phase === 'success') onDone?.();
  }

  return (
    <Sheet open={open} onOpenChange={change} title={phase === 'success' ? successText : title}>
      {phase === 'success' ? (
        <div className="flex flex-col items-center pb-2 pt-2 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-pill bg-success text-white"><Check size={32} strokeWidth={3} /></span>
          <p className="mt-3 text-display tabular">{formatVND(amount)}</p>
          <div className="mt-6 w-full"><Button onClick={() => change(false)}>Xong</Button></div>
        </div>
      ) : (
        <div className="space-y-4">
          {extra}
          <dl className="divide-y divide-divider rounded-lg border border-border">
            {rows.map((r) => (
              <div key={r.label} className="flex items-start justify-between gap-4 px-4 py-3">
                <dt className="text-caption text-text-2">{r.label}</dt>
                <dd className="text-right text-body-strong">{r.value}</dd>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <dt className="text-caption text-text-2">Người trả</dt>
              <dd className="text-body-strong">{payer.name}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <dt className="text-caption text-text-2">Tổng tiền</dt>
              <dd className="text-amount tabular text-primary">{formatVND(amount)}</dd>
            </div>
          </dl>

          {sources && sources.length > 0 && (
            <fieldset>
              <legend className="mb-2 text-body-strong">Nguồn tiền</legend>
              <RadioGroup.Root value={source} onValueChange={setSource} aria-label="Nguồn tiền" className="space-y-2">
                {sources.map((s) => (
                  <label key={s.value}
                    className={cx('flex min-h-[52px] cursor-pointer items-center gap-3 rounded-md border px-3 py-2 transition-colors duration-fast',
                      source === s.value ? 'border-primary bg-primary-soft' : 'border-border', s.disabled && 'cursor-not-allowed opacity-50')}>
                    <RadioGroup.Item value={s.value} disabled={s.disabled}
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-pill border-2 border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                      <RadioGroup.Indicator className="h-2.5 w-2.5 rounded-pill bg-primary" />
                    </RadioGroup.Item>
                    <span className="flex-1">
                      <span className="block text-body-strong">{s.label}</span>
                      {s.hint && <span className="block text-caption text-text-2">{s.hint}</span>}
                    </span>
                  </label>
                ))}
              </RadioGroup.Root>
            </fieldset>
          )}

          {note && <p className="text-caption text-text-2">{note}</p>}
          {phase === 'error' && <p role="alert" className="rounded-md bg-error-soft px-3 py-2 text-caption text-error-ink">{error}</p>}

          {needsMoMo ? (
            <div className="space-y-3">
              <p className="rounded-md bg-info-soft px-3 py-2 text-caption text-info-ink">
                {payer.name} đang mở bằng trình duyệt. Cần ứng dụng MoMo để trả tiền.
              </p>
              <Button onClick={() => { setMomoOpened(true); toast('Đã mở MoMo (mô phỏng)'); }}>Mở MoMo để trả</Button>
            </div>
          ) : (
            <Button onClick={run} loading={phase === 'processing'}>
              {phase === 'error' ? 'Thử lại' : confirmLabel ?? t('cta.confirmPay', { amount: formatVND(amount) })}
            </Button>
          )}
        </div>
      )}
    </Sheet>
  );
}
