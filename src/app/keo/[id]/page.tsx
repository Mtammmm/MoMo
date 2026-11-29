'use client';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { CardAction } from '@/domain/types';
import { useKeo } from '@/store/keo';
import { appScroller } from '@/lib/screen';
import { errorMessage } from '@/mocks/errors';
import {
  atLeast, cancelKeo, chooseOption, lockPlan, proposePoll, quickRepliesFor, renameKeo, retryAgent, sendUserMessage,
} from '@/mocks/flow';
import { AppHeader } from '@/components/AppHeader';
import { ChatBubble, Composer } from '@/components/chat';
import { InviteSheet } from '@/components/InviteSheet';
import { KeoNotFound } from '@/components/KeoShell';
import { Sheet } from '@/components/Sheet';
import { StepTracker } from '@/components/StepTracker';
import { toast } from '@/components/Toast';
import { Avatar, AvatarStack, Button } from '@/components/ui';

/** K02 Kèo chat: the spine of the flow. */
export default function KeoChatPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const outing = useKeo((s) => s.outings[id]);
  const chat = useKeo((s) => s.chats[id]);
  const users = useKeo((s) => s.users);
  const me = useKeo((s) => s.currentUserId);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [prefill, setPrefill] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const messages = chat ?? [];
  const last = messages[messages.length - 1];
  useEffect(() => {
    const el = appScroller();
    if (el) el.scrollTo({ top: el.scrollHeight });
    else endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, last?.text, last?.card]);

  useEffect(() => {
    const hint = new URLSearchParams(window.location.search).get('hint');
    if (hint) {
      setPrefill(hint);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, []);

  if (!outing) return <KeoNotFound />;

  const busy = messages.some((m) => m.streaming || (m.role === 'system' && m.text.endsWith('…')));
  const isOrganiser = me === outing.organiserId;
  const members = outing.memberIds.map((u) => users[u]).filter(Boolean);
  const closed = outing.status === 'cancelled';

  async function run(fn: () => Promise<unknown>) {
    try { await fn(); } catch (e) { toast(errorMessage(e), 'error'); }
  }

  function onAction(a: CardAction) {
    switch (a.type) {
      case 'nav': router.push(a.href); break;
      case 'say': void sendUserMessage(id, a.text); break;
      case 'invite': setInviteOpen(true); break;
      case 'propose': void run(() => proposePoll(id)); break;
      case 'choose':
        if (!isOrganiser) toast('Chỉ người tạo kèo mới chọn được', 'error');
        else void run(() => chooseOption(id, a.slot, a.optionId));
        break;
      case 'lock':
        if (!isOrganiser) toast('Chỉ người tạo kèo mới chốt được', 'error');
        else void run(() => lockPlan(id));
        break;
    }
  }

  async function onSend(text: string) {
    if (/nhắc người chưa vote/i.test(text)) {
      router.push(`/keo/${id}/vote`);
      return;
    }
    await sendUserMessage(id, text);
  }

  return (
    <div className="flex min-h-[var(--app-h)] flex-col">
      <AppHeader
        title={outing.title}
        back="/keo"
        onTitleClick={isOrganiser ? () => { setNewTitle(outing.title); setRenameOpen(true); } : undefined}
        right={
          <button type="button" onClick={() => setMembersOpen(true)} aria-label={`Thành viên (${members.length})`} className="flex min-h-[44px] items-center px-1">
            <AvatarStack users={members} max={3} />
          </button>
        }
        menuItems={[
          ...(isOrganiser ? [{ label: 'Đổi tên', onSelect: () => { setNewTitle(outing.title); setRenameOpen(true); } }] : []),
          { label: 'Thành viên', onSelect: () => setMembersOpen(true) },
          { label: 'Mời bạn bè', onSelect: () => setInviteOpen(true) },
          ...(isOrganiser && !atLeast(outing, 'ongoing') && !closed ? [{ label: 'Huỷ kèo', danger: true, onSelect: () => setCancelOpen(true) }] : []),
        ]}
      />
      <div className="sticky top-14 z-20 border-b border-border">
        <StepTracker outingId={id} status={outing.status} />
      </div>

      <main className="flex-1 space-y-3 px-3 py-4" aria-live="polite" aria-busy={busy}>
        {messages.map((m) => (
          <ChatBubble key={m.id} msg={m} onAction={onAction} onRetry={m.error && m.retryText ? () => void retryAgent(id, m.id, m.retryText!) : undefined} />
        ))}
        {closed && <p className="text-center text-caption text-error-ink">Kèo đã huỷ.</p>}
        <div ref={endRef} />
      </main>

      <Composer quickReplies={closed ? [] : quickRepliesFor(outing)} onSend={onSend} disabled={busy || closed} prefill={prefill} inputRef={inputRef} placeholder={closed ? 'Kèo đã huỷ' : undefined} />

      <InviteSheet outing={outing} open={inviteOpen} onOpenChange={setInviteOpen} />

      <Sheet open={renameOpen} onOpenChange={setRenameOpen} title="Đổi tên kèo">
        <form onSubmit={(e) => { e.preventDefault(); renameKeo(id, newTitle); setRenameOpen(false); }} className="space-y-4">
          <label className="block text-caption text-text-2">Tên kèo
            <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} maxLength={60} autoFocus className="mt-1 h-12 w-full rounded-md border border-border px-3 text-body" />
          </label>
          <Button type="submit" disabled={!newTitle.trim()}>Lưu</Button>
        </form>
      </Sheet>

      <Sheet open={membersOpen} onOpenChange={setMembersOpen} title={`Thành viên (${members.length})`}>
        <ul className="divide-y divide-divider">
          {members.map((u) => (
            <li key={u.id} className="flex items-center gap-3 py-2.5">
              <Avatar user={u} size={40} />
              <span className="flex-1">
                <span className="block text-body-strong">{u.name}{u.id === outing.organiserId && <span className="ml-2 text-micro text-primary">Người tạo kèo</span>}</span>
                <span className="block text-caption text-text-2">{u.hasMoMo ? 'Có MoMo' : 'Vote qua trình duyệt'}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4"><Button variant="secondary" onClick={() => { setMembersOpen(false); setInviteOpen(true); }}>Mời thêm</Button></div>
      </Sheet>

      <Sheet open={cancelOpen} onOpenChange={setCancelOpen} title="Huỷ kèo này?" description="Mọi người sẽ không vote hay đặt chỗ được nữa. Chưa có khoản tiền nào bị trừ.">
        <div className="space-y-2">
          <Button variant="danger" onClick={() => { cancelKeo(id); setCancelOpen(false); }}>Huỷ kèo</Button>
          <Button variant="ghost" onClick={() => setCancelOpen(false)}>Giữ kèo</Button>
        </div>
      </Sheet>
    </div>
  );
}
