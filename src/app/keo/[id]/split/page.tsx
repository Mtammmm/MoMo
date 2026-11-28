'use client';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Expense, Outing } from '@/domain/types';
import { useKeo, nameOf } from '@/store/keo';
import { formatVND } from '@/domain/format';
import { FUND_ID } from '@/domain/split';
import { guessExpenseCategory, parseAmount } from '@/domain/parse';
import { t } from '@/i18n/vi';
import { cx } from '@/lib/util';
import {
  addExpense, addSampleExpenses, atLeast, finishOuting, outingSplit, payExpenseFromFund, payRequest, sendPaymentRequests,
  updateExpense,
} from '@/mocks/flow';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { KeoShell } from '@/components/KeoShell';
import { Avatar, Button, ButtonLink, Chip, EmptyState, SectionTitle, StatusPill } from '@/components/ui';
import { ChevronRight } from '@/components/icons';
import { toast } from '@/components/Toast';

type Mode = 'equal' | 'item' | 'custom';

function ExpenseRow({ e, o, editable, mode }: { e: Expense; o: Outing; editable: boolean; mode: Mode }) {
  const users = useKeo((s) => s.users);
  const shared = e.sharedBy === 'all' ? o.memberIds : e.sharedBy;
  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-body-strong">{e.label}</p>
          <p className="text-caption text-text-2">{nameOf(e.paidBy)} trả · chia {shared.length} người</p>
        </div>
        <span className="text-amount tabular">{formatVND(e.amount)}</span>
      </div>
      {mode === 'item' && editable && (
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label={`Ai dùng ${e.label}`}>
          {o.memberIds.map((u) => {
            const on = shared.includes(u);
            return (
              <Chip key={u} selected={on} onClick={() => {
                const next = on ? shared.filter((x) => x !== u) : [...shared, u];
                if (!next.length) return toast('Phải có ít nhất 1 người dùng khoản này', 'error');
                updateExpense(o.id, e.id, { sharedBy: next.length === o.memberIds.length ? 'all' : next });
              }}>{users[u]?.name}</Chip>
            );
          })}
        </div>
      )}
    </li>
  );
}

function AddExpense({ o, hasFund, isOwner }: { o: Outing; hasFund: boolean; isOwner: boolean }) {
  const me = useKeo((s) => s.currentUserId);
  const users = useKeo((s) => s.users);
  const [label, setLabel] = useState('');
  const [amountText, setAmountText] = useState('');
  const [payer, setPayer] = useState(me);
  const [fundOpen, setFundOpen] = useState(false);
  const amount = parseAmount(amountText);
  const valid = label.trim() && amount && amount > 0;

  function reset() { setLabel(''); setAmountText(''); }

  return (
    <form className="space-y-2 rounded-lg bg-surface p-4 shadow-card" onSubmit={(ev) => {
      ev.preventDefault();
      if (!valid || !amount) return;
      if (payer === FUND_ID) { setFundOpen(true); return; }
      addExpense(o.id, { label: label.trim(), amount, paidBy: payer, sharedBy: 'all', category: guessExpenseCategory(label) });
      toast('Đã thêm khoản chi', 'success');
      reset();
    }}>
      <p className="text-body-strong">Thêm khoản chi</p>
      <div className="grid grid-cols-[1fr_120px] gap-2">
        <label className="sr-only" htmlFor="ex-label">Nội dung</label>
        <input id="ex-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ăn tối, Grab…" className="h-11 rounded-md border border-border px-3 text-body" />
        <label className="sr-only" htmlFor="ex-amount">Số tiền</label>
        <input id="ex-amount" value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="1tr2" inputMode="text" className="h-11 rounded-md border border-border px-3 text-body tabular" />
      </div>
      <label className="block text-caption text-text-2">Ai trả
        <select value={payer} onChange={(e) => setPayer(e.target.value)} className="mt-1 h-11 w-full rounded-md border border-border bg-surface px-3 text-body text-text">
          {o.memberIds.map((u) => <option key={u} value={u}>{users[u]?.name}</option>)}
          {hasFund && isOwner && <option value={FUND_ID}>Quỹ nhóm (cần xác nhận)</option>}
        </select>
      </label>
      {amountText && !amount && <p className="text-caption text-error-ink">Số tiền chưa đúng, thử “350k” hoặc “1tr2”.</p>}
      <Button size="md" type="submit" disabled={!valid}>Thêm</Button>
      <p className="text-micro text-text-2">Hoặc nhắn trợ lý: “ăn tối 1tr2, Hà trả”.</p>
      {users[me] && amount && (
        <ConfirmSheet open={fundOpen} onOpenChange={setFundOpen} title="Thanh toán bằng quỹ" payer={users[me]} amount={amount}
          rows={[{ label: 'Nội dung', value: label }, { label: 'Nguồn tiền', value: 'Quỹ Nhóm' }]}
          onConfirm={() => payExpenseFromFund(o.id, { label: label.trim(), amount })} onDone={reset} successText="Đã thanh toán bằng quỹ" />
      )}
    </form>
  );
}

function SplitBody({ o }: { o: Outing }) {
  const s = useKeo();
  const me = s.currentUserId;
  const users = s.users;
  const [mode, setMode] = useState<Mode>(o.expenses.some((e) => e.sharedBy !== 'all') ? 'item' : 'equal');
  const [sendOpen, setSendOpen] = useState(false);
  const [payId, setPayId] = useState<string | null>(null);

  if (!atLeast(o, 'booked') && !(o.status === 'planned' && o.expenses.length)) {
    return <EmptyState title="Chưa có gì để chia" body="Sau khi đặt chỗ và đi chơi, các khoản chi sẽ được chia ở đây."
      action={<ButtonLink href={`/keo/${o.id}/plan`}>Xem lịch trình</ButtonLink>} />;
  }

  const isOrganiser = me === o.organiserId;
  const requests = s.requests.filter((r) => r.outingId === o.id);
  const debts = requests.filter((r) => r.kind === 'debt');
  const refunds = requests.filter((r) => r.kind === 'refund');
  const sent = requests.length > 0;
  const editable = !sent && o.status !== 'done';
  const split = outingSplit(o, s);
  const fund = o.fundId ? s.funds[o.fundId] : undefined;
  const myDebts = debts.filter((r) => r.from === me && r.status !== 'paid');
  const paying = debts.find((r) => r.requestId === payId);

  return (
    <div className="space-y-4">
      {myDebts.map((r) => (
        <div key={r.requestId} className={cx('rounded-lg p-4 shadow-card', r.status === 'overdue' ? 'bg-error-soft' : 'bg-primary-soft')}>
          <p className="text-body">Bạn cần trả <b className="tabular">{formatVND(r.amount)}</b> cho <b>{nameOf(r.to)}</b></p>
          {r.status === 'overdue' && <p className="text-caption text-error-ink">Đã quá hạn</p>}
          <div className="mt-3"><Button size="md" onClick={() => setPayId(r.requestId)}>{t('cta.payNow')}</Button></div>
        </div>
      ))}

      <div className="rounded-lg bg-surface p-4 shadow-card">
        <p className="text-caption text-text-2">Tổng chi</p>
        <p className="text-display tabular">{formatVND(split.total)}</p>
        <p className="text-caption text-text-2">Trung bình {formatVND(Math.round(split.total / o.memberIds.length))}/người{fund ? ` · Quỹ đã thu ${formatVND(Object.values(split.contributed).reduce((a, b) => a + b, 0))}` : ''}</p>
      </div>

      <div className="no-scrollbar flex gap-2 overflow-x-auto" role="group" aria-label="Cách chia">
        <Chip selected={mode === 'equal'} disabled={!editable} onClick={() => {
          setMode('equal');
          o.expenses.forEach((e) => e.sharedBy !== 'all' && updateExpense(o.id, e.id, { sharedBy: 'all' }));
        }}>Chia đều</Chip>
        <Chip selected={mode === 'item'} disabled={!editable} onClick={() => setMode('item')}>Theo món</Chip>
        <Chip selected={mode === 'custom'} disabled onClick={() => setMode('custom')}>Tuỳ chỉnh (sắp có)</Chip>
      </div>

      <SectionTitle right={editable && <button type="button" className="min-h-[44px] text-caption font-semibold text-primary" onClick={() => { addSampleExpenses(o.id); toast('Đã thêm chi tiêu mẫu của chuyến đi'); }}>+ Chi tiêu mẫu</button>}>
        Khoản chi ({o.expenses.length})
      </SectionTitle>
      {o.expenses.length ? (
        <ul className="divide-y divide-divider rounded-lg bg-surface px-4 shadow-card">
          {o.expenses.map((e) => <ExpenseRow key={e.id} e={e} o={o} editable={editable} mode={mode} />)}
        </ul>
      ) : <p className="text-caption text-text-2">Chưa có khoản chi nào.</p>}

      {editable && <AddExpense o={o} hasFund={Boolean(fund?.open)} isOwner={fund?.ownerId === me} />}

      <SectionTitle>Ai trả ai</SectionTitle>
      <div className="rounded-lg bg-surface px-4 py-1 shadow-card">
        {(sent ? refunds : Object.entries(split.refunds).filter(([, v]) => v > 0).map(([to, amount]) => ({ requestId: `r-${to}`, to, amount, status: 'pending' as const }))).map((r) => (
          <div key={r.requestId} className="flex min-h-[52px] items-center gap-2 border-b border-divider py-2 last:border-0">
            <span className="text-body">💰 Hoàn quỹ dư → <b>{nameOf(r.to)}</b></span>
            <span className="ml-auto text-amount tabular">{formatVND(r.amount)}</span>
            {sent && <StatusPill kind="paid" />}
          </div>
        ))}
        {(sent ? debts : split.transfers.map((tr, i) => ({ requestId: `t-${i}`, ...tr, status: 'pending' as const }))).map((r) => (
          <div key={r.requestId} className="flex min-h-[56px] items-center gap-2 border-b border-divider py-2 last:border-0">
            <Avatar user={users[r.from]} size={32} />
            <ChevronRight size={16} className="text-text-3" />
            <Avatar user={users[r.to]} size={32} />
            <span className="min-w-0 flex-1 truncate text-caption">{nameOf(r.from)} trả {nameOf(r.to)}</span>
            <span className="flex flex-col items-end gap-1">
              <span className="text-amount tabular">{formatVND(r.amount)}</span>
              {sent && <StatusPill kind={r.status === 'paid' ? 'paid' : r.status === 'overdue' ? 'overdue' : 'unpaid'} />}
            </span>
            {sent && r.status !== 'paid' && r.from !== me && (
              <button type="button" className="min-h-[44px] pl-1 text-micro font-semibold text-primary" onClick={() => { useKeo.getState().setCurrentUser(r.from); toast(`Đang xem với vai ${nameOf(r.from)}`); }}>
                Xem vai {nameOf(r.from)}
              </button>
            )}
          </div>
        ))}
        {!split.transfers.length && !split.leftover && <p className="py-3 text-caption text-text-2">Chưa ai nợ ai.</p>}
      </div>
      <p className="text-caption text-text-2">Mình tính sao cho số lượt chuyển ít nhất. Tổng các phần luôn khớp đúng tổng chi.</p>

      {isOrganiser && s.users[me] && (
        <ConfirmSheet open={sendOpen} onOpenChange={setSendOpen} title="Gửi yêu cầu thanh toán" payer={s.users[me]} amount={split.leftover}
          rows={[
            { label: 'Số yêu cầu', value: `${split.transfers.length} người` },
            { label: 'Hoàn quỹ dư', value: formatVND(split.leftover) },
            { label: 'Nguồn tiền hoàn', value: fund ? `Quỹ Nhóm "${fund.name}"` : '—' },
          ]}
          note={split.leftover ? 'Tiền dư trong quỹ sẽ được hoàn cho người đã góp, theo tỉ lệ đã góp.' : 'Mỗi người sẽ nhận yêu cầu thanh toán trong MoMo.'}
          confirmLabel={split.leftover ? `Xác nhận hoàn ${formatVND(split.leftover)} và gửi yêu cầu` : 'Xác nhận gửi yêu cầu'}
          successText="Đã gửi yêu cầu"
          onConfirm={() => sendPaymentRequests(o.id)} />
      )}
      {paying && s.users[me] && (
        <ConfirmSheet open={Boolean(payId)} onOpenChange={(v) => !v && setPayId(null)} title="Trả tiền chia" payer={s.users[me]} amount={paying.amount}
          rows={[{ label: 'Trả cho', value: nameOf(paying.to) }, { label: 'Nội dung', value: paying.memo }, { label: 'Nguồn tiền', value: 'Ví MoMo' }]}
          successText={t('status.paid')} onConfirm={() => payRequest(paying.requestId)} />
      )}
      <SplitFooter o={o} sent={sent} onSend={() => setSendOpen(true)} isOrganiser={isOrganiser} />
    </div>
  );
}

function SplitFooter({ o, sent, onSend, isOrganiser }: { o: Outing; sent: boolean; onSend: () => void; isOrganiser: boolean }) {
  const router = useRouter();
  let content: React.ReactNode = null;
  if (o.status === 'done') content = <Button onClick={() => router.push(`/keo/${o.id}/recap`)}>Xem tổng kết</Button>;
  else if (isOrganiser && o.status === 'ongoing') content = <Button onClick={() => finishOuting(o.id)}>Kết thúc & chia tiền</Button>;
  else if (isOrganiser && o.status === 'settling' && !sent) content = <Button disabled={!o.expenses.length} onClick={onSend}>{t('cta.sendRequests')}</Button>;
  if (!content) return null;
  return <div className="sticky bottom-0 -mx-4 border-t border-border bg-surface px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">{content}</div>;
}

/** K08 Split. */
export default function SplitPage() {
  const { id } = useParams<{ id: string }>();
  return <KeoShell id={id} title="Chia tiền">{(o) => <SplitBody o={o} />}</KeoShell>;
}

