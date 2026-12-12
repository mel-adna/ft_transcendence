import { UserPlus } from 'lucide-react';
import { PresenceIndicator } from './PresenceIndicator';

export function MemberList({ members, currentUserId, onlineCount, onInvite }) {
  const sorted = [...members].sort((a, b) => {
    const order = { ONLINE: 0, AWAY: 1, OFFLINE: 2 };
    const diff = (order[a.status] ?? 2) - (order[b.status] ?? 2);
    if (diff !== 0) return diff;
    return (a.username ?? '').localeCompare(b.username ?? '');
  });

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b border-muted/25 shrink-0 flex items-center">
        <span className="text-[10px] font-semibold text-muted uppercase tracking-wider">
          Members
        </span>
        {onlineCount != null && (
          <span className="ml-2 text-[10px] text-success">{onlineCount} online</span>
        )}
        {onInvite && (
          <button
            onClick={onInvite}
            className="ml-auto p-1 rounded-lg text-muted hover:text-white hover:bg-panel cursor-pointer"
            title="Invite people"
          >
            <UserPlus size={14} />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {sorted.length === 0 && (
          <p className="text-xs text-muted px-2 py-4 text-center">No members</p>
        )}
        {sorted.map((member) => (
          <div
            key={member.userId}
            className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-panel"
          >
            <div className="w-7 h-7 rounded-full bg-panel border border-muted/20 flex items-center justify-center text-[10px] font-bold text-muted shrink-0">
              {(member.username ?? '?')[0].toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-xs font-semibold text-body truncate block">
                {member.username ?? 'Unknown'}
                {member.userId === currentUserId && (
                  <span className="text-muted font-normal ml-1">(you)</span>
                )}
              </span>
            </div>
            <PresenceIndicator status={member.status} />
          </div>
        ))}
      </div>
    </div>
  );
}
