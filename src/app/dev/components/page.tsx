'use client';
import { useState, type ReactNode } from 'react';
import type { ChatMsg, ItineraryItem as Item, PlaceOption, User } from '@/domain/types';
import { AppHeader } from '@/components/AppHeader';
import { AgentActionCard, ChatBubble, Composer } from '@/components/chat';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { ItineraryItem } from '@/components/ItineraryItem';
import { StepTracker } from '@/components/StepTracker';
import { toast } from '@/components/Toast';
import { AvailabilityGrid, PollOption } from '@/components/vote';
import {
  Avatar, AvatarStack, BudgetBar, Button, Card, Chip, EmptyState, IconButton, MoneyRow, StatusPill,
} from '@/components/ui';
import { Bell, Plus } from '@/components/icons';

const U: User[] = [
  { id: 'vy', name: 'Vy', hasMoMo: true }, { id: 'khoa', name: 'Khoa', hasMoMo: true }, { id: 'ha', name: 'Hà', hasMoMo: false },
  { id: 'minh', name: 'Minh', hasMoMo: true }, { id: 'lan', name: 'Lan', hasMoMo: true }, { id: 'tu', name: 'Tú', hasMoMo: false },
];
const place: PlaceOption = { id: 'p', name: 'Săn mây Cầu Đất', imageUrl: '', category: 'tour', estCostPerPerson: 450000, distanceKm: 25 };
const item: Item = { id: 'i', day: '2026-12-28', start: '05:00', title: 'Săn mây Cầu Đất', category: 'tour', estCostPerPerson: 450000, bookable: true };
const m = (p: Partial<ChatMsg>): ChatMsg => ({ id: Math.random().toString(), role: 'agent', text: '', at: '', ...p });

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-b border-border px-4 py-5">
      <h2 className="text-micro font-semibold uppercase tracking-wide text-text-2">{title}</h2>
      {children}
    </section>
  );
}

/** Every component in every state (spec section 3), for review. */
export default function ComponentsPage() {
  const [sheet, setSheet] = useState(false);
  return (
    <>
      <AppHeader title="Components" back="/" showBadge />
      <Block title="Button">
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <div className="flex gap-2"><Button size="md" variant="ghost">Ghost</Button><Button size="md" variant="danger">Danger</Button></div>
        <div className="flex gap-2"><Button size="md" disabled>Disabled</Button><Button size="md" loading>Loading</Button></div>
      </Block>
      <Block title="IconButton">
        <div className="flex gap-2"><IconButton label="Thông báo"><Bell /></IconButton><IconButton label="Thêm" disabled><Plus /></IconButton></div>
      </Block>
      <Block title="Chip">
        <div className="flex flex-wrap gap-2"><Chip>Mặc định</Chip><Chip selected>Đã chọn</Chip><Chip disabled>Tắt</Chip><Chip onRemove={() => toast('Bỏ')}>Bỏ được</Chip></div>
      </Block>
      <Block title="Card">
        <Card>Plain card</Card>
        <Card hero><p className="text-caption opacity-90">Hero (banknote)</p><p className="text-display">1.250.000đ</p></Card>
        <Card onClick={() => toast('Pressed')}>Tappable card</Card>
      </Block>
      <Block title="Avatar / AvatarStack">
        <div className="flex items-center gap-3">
          <Avatar user={U[0]} size={24} /><Avatar user={U[1]} size={32} status="done" /><Avatar user={U[2]} size={40} status="pending" /><Avatar size={40} status="error" />
          <AvatarStack users={U} size={32} statusOf={(u) => (u.hasMoMo ? 'done' : 'pending')} />
        </div>
      </Block>
      <Block title="StatusPill">
        <div className="flex flex-wrap gap-2">
          {(['contributed', 'notContributed', 'paid', 'unpaid', 'overdue', 'booked', 'voted', 'notVoted'] as const).map((k) => <StatusPill key={k} kind={k} />)}
        </div>
      </Block>
      <Block title="StepTracker">
        <StepTracker status="voting" /><StepTracker status="booked" /><StepTracker status="done" /><StepTracker status="settling" mini />
      </Block>
      <Block title="ChatBubble">
        <ChatBubble msg={m({ text: 'Chào Vy! Hội mình định đi đâu?' })} />
        <ChatBubble msg={m({ role: 'user', text: 'Đà Lạt, 6 đứa, 2 triệu/người' })} />
        <ChatBubble msg={m({ role: 'system', text: 'Đang tìm suất chiếu…' })} />
        <ChatBubble msg={m({ streaming: true })} />
        <ChatBubble msg={m({ text: 'Mình gặp chút trục trặc. Thử lại nhé?', error: true })} onRetry={() => toast('Retry')} />
      </Block>
      <Block title="AgentActionCard">
        {(['default', 'awaiting', 'confirmed', 'failed'] as const).map((st) => (
          <AgentActionCard key={st} onAction={() => toast(st)}
            card={{ kind: 'poll', title: `Chốt kèo? (${st})`, body: 'Sáng CN, 27/12 · Săn mây Cầu Đất', state: st, primary: { label: 'Chốt kèo', action: { type: 'lock' } }, secondary: { label: 'Xem phiếu', action: { type: 'nav', href: '#' } } }} />
        ))}
      </Block>
      <Block title="PollOption">
        <PollOption place={place} count={0} total={6} voters={[]} />
        <PollOption place={place} count={3} total={6} voters={U.slice(0, 3)} selected leading />
        <PollOption place={place} count={3} total={6} voters={U.slice(0, 3)} locked chosen />
      </Block>
      <Block title="AvailabilityGrid">
        <AvailabilityGrid days={['2026-12-27', '2026-12-28']} total={6} mine={new Set(['2026-12-27|sang'])}
          heat={new Map([['2026-12-27|sang', 5], ['2026-12-27|toi', 2], ['2026-12-28|chieu', 3]])} onToggle={() => {}} />
      </Block>
      <Block title="ItineraryItem">
        <ItineraryItem item={item} editable />
        <ItineraryItem item={{ ...item, bookingId: 'x' }} />
        <ItineraryItem item={{ ...item, bookable: false, category: 'food', title: 'Lẩu gà lá é' }} />
        <ItineraryItem item={item} editing onCancel={() => {}} onSave={() => {}} />
      </Block>
      <Block title="BudgetBar">
        <BudgetBar est={1_200_000} budget={2_000_000} /><BudgetBar est={1_850_000} budget={2_000_000} /><BudgetBar est={2_300_000} budget={2_000_000} />
      </Block>
      <Block title="MoneyRow">
        <MoneyRow user={U[0]} amount={356000} pill="paid" note="Đã trả" />
        <MoneyRow user={U[1]} amount={206000} pill="unpaid" note="Chưa trả" />
        <MoneyRow user={U[3]} amount={176000} pill="overdue" note="Quá hạn 2 ngày" />
      </Block>
      <Block title="ConfirmSheet / Toast">
        <Button onClick={() => setSheet(true)}>Mở ConfirmSheet</Button>
        <div className="flex gap-2">
          <Button size="md" variant="secondary" onClick={() => toast('Thông tin')}>Info</Button>
          <Button size="md" variant="secondary" onClick={() => toast('Thành công', 'success')}>Success</Button>
          <Button size="md" variant="secondary" onClick={() => toast('Có lỗi', 'error')}>Error</Button>
        </div>
        <ConfirmSheet open={sheet} onOpenChange={setSheet} title="Xác nhận đặt" payer={U[0]} amount={1_920_000}
          rows={[{ label: 'Dịch vụ', value: 'Săn mây Cầu Đất' }, { label: 'Số người', value: 6 }]}
          sources={[{ value: 'wallet', label: 'Ví MoMo' }, { value: 'fund', label: 'Quỹ Nhóm "Đà Lạt"', hint: 'Số dư 0đ', disabled: true }]}
          onConfirm={async () => { await new Promise((r) => setTimeout(r, 800)); if (Math.random() < 0.3) throw new Error('x'); }} />
      </Block>
      <Block title="EmptyState">
        <EmptyState title="Chưa có kèo nào" body="Rủ hội bạn đi chơi, phần còn lại để MoMo lo." action={<Button>Lên kèo đầu tiên</Button>} />
      </Block>
      <Block title="Composer">
        <Composer quickReplies={['Rẻ hơn', 'Thêm quán cà phê', 'Đổi ngày']} onSend={(x) => toast(x)} />
        <Composer quickReplies={[]} onSend={() => {}} disabled />
      </Block>
    </>
  );
}
