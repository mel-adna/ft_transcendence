import { useState } from 'react';
import { MessageCircle, Check, X } from 'lucide-react';

export function DMRequestsPanel({ requests, onRespond }) {
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);

  if (!requests || requests.length === 0) return null;

  const handleRespond = async (roomId, action) => {
    setBusyId(roomId);
    try {
      await onRespond(roomId, action);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="border-b border-muted/25 shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-2 px-3 py-2.5 text-xs font-semibold text-white hover:bg-panel cursor-pointer"
      >
        <MessageCircle size={14} className="shrink-0 text-primary" />
        <span className="flex-1 text-left">Message requests</span>
        <span className="shrink-0 min-w-[18px] h-[18px] px-1.5 flex items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">
          {requests.length}
        </span>
      </button>

      {open && (
        <ul className="max-h-48 overflow-y-auto divide-y divide-muted/10">
          {requests.map((req) => (
            <li key={req.id} className="flex items-center gap-2 px-3 py-2">
              <span className="w-7 h-7 rounded-full bg-panel border border-muted/20 flex items-center justify-center text-[10px] font-bold text-muted shrink-0">
                {(req.requester?.username ?? '?')[0].toUpperCase()}
              </span>
              <span className="flex-1 min-w-0 truncate text-xs text-body">
                {req.requester?.username ?? 'Someone'}
              </span>
              <button
                type="button"
                disabled={busyId === req.id}
                onClick={() => handleRespond(req.id, 'ACCEPT')}
                aria-label={`Accept request from ${req.requester?.username ?? 'user'}`}
                className="p-1 rounded-lg text-success hover:bg-success/10 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Check size={14} />
              </button>
              <button
                type="button"
                disabled={busyId === req.id}
                onClick={() => handleRespond(req.id, 'REJECT')}
                aria-label={`Reject request from ${req.requester?.username ?? 'user'}`}
                className="p-1 rounded-lg text-danger hover:bg-danger/10 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
