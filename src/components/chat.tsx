'use client';
import { useEffect, useState, type Ref } from 'react';
import type { AgentCard, CardAction, ChatMsg } from '@/domain/types';
import { cx } from '@/lib/util';
import { formatVND } from '@/domain/format';
import { Button, CheckBadge, Chip, IconButton, Spinner } from './ui';
import { Mic, Send } from './icons';
import { toast } from './Toast';

const KIND_ICON: Record<AgentCard['kind'], string> = {
  poll: '🗳️', invite: '💌', itinerary: '🗺️', booking: '🎟️', fund: '💰', split: '🧮', recap: '🎉', transport: '✈️', hotel: '🏨',
};

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1" role="status" aria-label="Trợ lý đang trả lời">
      {[0, 1, 2].map((i) => (
        <span key={i} className="h-2 w-2 animate-dot rounded-pill bg-text-3" style={{ animationDelay: `${i * 160}ms` }} />
      ))}
    </span>
  );
}

/** Spec AgentActionCard: default, awaiting-confirm, confirmed (green check), failed. */
export function AgentActionCard({ card, onAction }: { card: AgentCard; onAction: (a: CardAction) => void }) {
  const done = card.state === 'confirmed';
  const show = (a?: { action: CardAction }) => a && (!done || a.action.type === 'nav' || a.action.type === 'invite');
  return (
    <div className={cx('mt-2 rounded-lg border bg-surface p-3', card.state === 'awaiting' ? 'border-primary' : card.state === 'failed' ? 'border-error' : 'border-border')}>
      {card.state === 'awaiting' && <p className="mb-1 text-micro font-semibold uppercase tracking-wide text-primary">Cần bạn xác nhận</p>}
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary-soft text-xl" aria-hidden>{KIND_ICON[card.kind]}</span>
        <div className="min-w-0 flex-1">
          <p className="text-body-strong">{card.title}</p>
          <p className="whitespace-pre-line text-caption text-text-2">{card.body}</p>
        </div>
        {done && !card.options && <CheckBadge />}
      </div>
      {card.options && (
        <ul className="mt-3 space-y-2" aria-label={card.title}>
          {card.options.map((opt) => {
            const chosen = card.chosenId === opt.id;
            const decided = Boolean(card.chosenId);
            return (
              <li key={opt.id}
                className={cx('flex items-center gap-3 rounded-md border px-3 py-2.5 transition-colors duration-fast',
                  chosen ? 'border-success bg-success-soft' : 'border-border', decided && !chosen && 'opacity-45')}>
                <div className="min-w-0 flex-1">
                  <p className="text-body-strong leading-snug">
                    {opt.title}
                    {opt.badge && <span className="ml-1.5 inline-flex rounded-pill bg-primary-soft px-1.5 align-middle text-micro text-primary">{opt.badge}</span>}
                  </p>
                  <p className="text-caption text-text-2">{opt.detail}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {opt.price !== undefined && <span className="text-body-strong tabular">{formatVND(opt.price)}</span>}
                  {chosen ? (
                    <span className="inline-flex h-8 items-center gap-1 text-caption font-semibold text-success-ink">✓ Đã chọn</span>
                  ) : !decided ? (
                    <Button size="md" full={false} variant="secondary" className="!h-8 !px-3 !text-[13px]" onClick={() => onAction(opt.action)}>Chọn</Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {card.state === 'failed' && <p className="mt-2 text-caption text-error-ink">Không thực hiện được. Thử lại nhé.</p>}
      {(show(card.primary) || show(card.secondary)) && (
        <div className="mt-3 flex gap-2">
          {show(card.secondary) && card.secondary && (
            <Button size="md" variant="secondary" className="flex-1" onClick={() => onAction(card.secondary!.action)}>{card.secondary.label}</Button>
          )}
          {show(card.primary) && card.primary && (
            <Button size="md" variant={done ? 'secondary' : 'primary'} className="flex-1" onClick={() => onAction(card.primary!.action)}>{card.primary.label}</Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Spec ChatBubble: agent / user / system; streaming (typing dots); error (retry). */
export function ChatBubble({ msg, onAction, onRetry }: { msg: ChatMsg; onAction?: (a: CardAction) => void; onRetry?: () => void }) {
  if (msg.role === 'system') {
    const running = msg.text.endsWith('…');
    return (
      <div className="flex justify-center py-1">
        <span className="inline-flex max-w-[90%] items-center gap-2 rounded-pill bg-black/[.05] px-3 py-1 text-caption text-text-2">
          {running && <Spinner className="h-3 w-3 text-primary" />}
          {msg.text}
        </span>
      </div>
    );
  }
  const mine = msg.role === 'user';
  return (
    <div className={cx('flex', mine ? 'justify-end' : 'justify-start')}>
      <div className={cx('max-w-[86%]', mine ? 'items-end' : 'items-start')}>
        {!mine && <p className="mb-1 ml-1 text-micro text-text-2">Trợ lý Lên Kèo</p>}
        <div className={cx('rounded-lg px-3.5 py-2.5 text-body',
          mine ? 'rounded-br-sm bg-user-bubble text-white' : 'rounded-bl-sm bg-agent-bubble shadow-card',
          msg.error && 'border border-error/40 bg-error-soft')}>
          {msg.streaming && !msg.text ? <TypingDots /> : <p className="whitespace-pre-line">{msg.text}</p>}
          {msg.error && onRetry && (
            <button type="button" onClick={onRetry} className="mt-1 min-h-[32px] text-caption font-semibold text-primary underline">Thử lại</button>
          )}
        </div>
        {msg.sources && msg.sources.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-1">
            <span className="text-micro text-text-2">Nguồn tham khảo:</span>
            {msg.sources.map((src, i) => (
              <a key={src.url} href={src.url} target="_blank" rel="noopener noreferrer"
                className="inline-flex min-h-[28px] max-w-[160px] items-center truncate rounded-pill border border-border bg-surface px-2.5 text-micro text-info-ink hover:bg-info-soft">
                {i + 1}. {src.title}
              </a>
            ))}
          </div>
        )}
        {msg.card && onAction && <AgentActionCard card={msg.card} onAction={onAction} />}
      </div>
    </div>
  );
}

/** Spec Composer: quick-reply chips + input + mic + send. */
export function Composer({ quickReplies, onSend, disabled, prefill, inputRef, placeholder }: {
  quickReplies: string[]; onSend: (text: string) => Promise<void> | void; disabled?: boolean; prefill?: string;
  inputRef?: Ref<HTMLInputElement>; placeholder?: string;
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  useEffect(() => { if (prefill) setText(prefill); }, [prefill]);

  async function send(value: string) {
    const v = value.trim();
    if (!v || disabled || sending) return;
    setSending(true);
    setText('');
    try { await onSend(v); } finally { setSending(false); }
  }

  const busy = disabled || sending;
  return (
    <div className="sticky bottom-0 z-20 border-t border-border bg-surface px-3 pb-[max(10px,var(--sab))] pt-2">
      {quickReplies.length > 0 && (
        <div className="no-scrollbar -mx-3 mb-2 flex gap-2 overflow-x-auto px-3">
          {quickReplies.map((q) => <Chip key={q} disabled={busy} onClick={() => send(q)}>{q}</Chip>)}
        </div>
      )}
      <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <label htmlFor="composer" className="sr-only">Nhắn cho trợ lý Lên Kèo</label>
        <input id="composer" ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} disabled={disabled}
          placeholder={placeholder ?? (disabled ? 'Trợ lý đang trả lời…' : 'Nhắn cho trợ lý Lên Kèo…')} autoComplete="off"
          className="h-11 min-w-0 flex-1 rounded-pill bg-bg px-4 text-body outline-none placeholder:text-text-2 focus:ring-2 focus:ring-primary/40 disabled:opacity-60" />
        {text.trim() ? (
          <IconButton type="submit" label="Gửi" disabled={busy} className="h-11 w-11 bg-primary text-white hover:bg-primary-hover">
            {sending ? <Spinner /> : <Send size={20} />}
          </IconButton>
        ) : (
          <IconButton label="Nói" disabled={disabled} className="h-11 w-11 text-text-2"
            onClick={() => toast('Nhập bằng giọng nói chưa có trong bản thử nghiệm')}>
            <Mic size={22} />
          </IconButton>
        )}
      </form>
    </div>
  );
}
