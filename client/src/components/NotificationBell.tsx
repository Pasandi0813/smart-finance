import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import clsx from 'clsx';
import { useNotificationActions, useNotifications } from '../hooks/queries';
import { SeverityIcon } from './ui';
import { timeAgo } from '../lib/format';

export function NotificationBell({ align = 'right' }: { align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false);
  const { data } = useNotifications();
  const { markRead, markAll, remove } = useNotificationActions();
  const ref = useRef<HTMLDivElement>(null);
  const unread = data?.unreadCount ?? 0;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        className="relative rounded-lg p-2 text-muted hover:bg-forest-50 hover:text-ink"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="num absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[10px] font-semibold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className={clsx('absolute z-40 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-xl border border-line bg-white shadow-xl', align === 'right' ? 'right-0' : 'left-0')}>
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-base font-semibold">Alerts</h2>
            {unread > 0 && (
              <button className="inline-flex items-center gap-1 text-sm text-forest-700 hover:underline" onClick={() => markAll.mutate()}>
                <CheckCheck size={15} /> Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-[60vh] overflow-y-auto">
            {!data?.notifications.length && <li className="px-4 py-10 text-center text-sm text-muted">You're all caught up. Budget and goal alerts will appear here.</li>}
            {data?.notifications.map((n) => (
              <li
                key={n.id}
                className={clsx('group flex gap-3 border-b border-line px-4 py-3 last:border-0', !n.isRead && 'bg-saffron-soft/50')}
                onMouseEnter={() => !n.isRead && markRead.mutate(n.id)}
              >
                <SeverityIcon severity={n.severity} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{n.title}</p>
                  <p className="text-sm text-muted">{n.message}</p>
                  <p className="mt-1 text-xs text-muted">{timeAgo(n.createdAt)}</p>
                </div>
                <button className="self-start rounded p-1 text-muted opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-ink" onClick={() => remove.mutate(n.id)} aria-label="Dismiss alert">
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
