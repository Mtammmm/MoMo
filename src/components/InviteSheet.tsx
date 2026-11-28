'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Outing } from '@/domain/types';
import { t } from '@/i18n/vi';
import { useKeo, nameOf } from '@/store/keo';
import { addMember } from '@/mocks/flow';
import { Sheet } from './Sheet';
import { Avatar, Button } from './ui';
import { Copy } from './icons';
import { toast } from './Toast';

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done, 'success');
  } catch {
    toast('Không sao chép được, bạn copy tay giúp mình nhé', 'error');
  }
}

/** K03 Invite. Zalo / Messenger are mocked: they copy the invite text. */
export function InviteSheet({ outing, open, onOpenChange }: { outing: Outing; open: boolean; onOpenChange: (v: boolean) => void }) {
  const users = useKeo((s) => s.users);
  const [origin, setOrigin] = useState('');
  const [showContacts, setShowContacts] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);

  const link = `${origin}/j/${outing.id}`;
  const message = t('invite.message', { organiser: nameOf(outing.organiserId), title: outing.title, link });
  const contacts = Object.values(users).filter((u) => !outing.memberIds.includes(u.id) && !u.id.startsWith('guest'));

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Mời bạn bè" description="Bạn bè vote bằng link, không cần đăng nhập.">
      <div className="space-y-4">
        <div className="flex items-center gap-2 rounded-md bg-bg px-3 py-2">
          <span className="min-w-0 flex-1 truncate text-caption text-text-2">{link}</span>
          <Button size="md" variant="ghost" full={false} onClick={() => copy(link, 'Đã sao chép link')}><Copy size={18} />Sao chép link</Button>
        </div>
        <p className="rounded-md border border-border p-3 text-caption text-text-2">{message}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button size="md" variant="secondary" onClick={() => copy(message, 'Đã sao chép lời mời, dán vào Zalo nha')}>Chia sẻ qua Zalo</Button>
          <Button size="md" variant="secondary" onClick={() => copy(message, 'Đã sao chép lời mời, dán vào Messenger nha')}>Chia sẻ qua Messenger</Button>
        </div>
        <Button variant="ghost" onClick={() => setShowContacts((v) => !v)} aria-expanded={showContacts}>Chọn từ danh bạ MoMo</Button>
        {showContacts && (
          contacts.length ? (
            <ul className="divide-y divide-divider">
              {contacts.map((u) => (
                <li key={u.id} className="flex items-center gap-3 py-2">
                  <Avatar user={u} size={40} />
                  <span className="flex-1 text-body-strong">{u.name}</span>
                  <Button size="md" full={false} onClick={() => { addMember(outing.id, u.id); toast(`Đã mời ${u.name}`, 'success'); }}>Mời</Button>
                </li>
              ))}
            </ul>
          ) : <p className="text-center text-caption text-text-2">Cả danh bạ đã ở trong kèo rồi.</p>
        )}
        <Link href={`/j/${outing.id}`} className="block text-center text-caption text-primary underline">Xem trang mời như một người bạn (demo)</Link>
      </div>
    </Sheet>
  );
}
