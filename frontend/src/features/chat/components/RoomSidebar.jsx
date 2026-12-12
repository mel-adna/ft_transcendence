import { useState, useEffect } from 'react';
import { Plus, Hash, MessageCircle } from 'lucide-react';
import { chatApi } from '../services/chatApi';
import { UserSearchSelect } from './UserSearchSelect';
import { DMRequestsPanel } from './DMRequestsPanel';

export function CreateRoomModal({ open, onClose, onCreated, createGroup, createDM }) {
  const [tab, setTab] = useState('group');
  const [name, setName] = useState('');
  const [users, setUsers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [invitees, setInvitees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    function load() {
      if (!open) return;
      setError(null);
      chatApi
        .listUsers()
        .then(({ users: fetched }) => setUsers(fetched))
        .catch((err) => setError(err.message));
    }
    load();
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const room =
        tab === 'group'
          ? await createGroup(name.trim(), invitees.map((u) => u.id))
          : await createDM(selectedUserId);
      onCreated(room);
      setName('');
      setSelectedUserId('');
      setInvitees([]);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md bg-sidebar border border-muted/25 rounded-xl shadow-xl">
        <div className="px-4 py-3 border-b border-muted/25 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">New conversation</h3>
          <button
            onClick={onClose}
            className="text-muted hover:text-white text-lg leading-none cursor-pointer"
          >
            ×
          </button>
        </div>

        <div className="flex border-b border-muted/25">
          {[
            { id: 'group', label: 'Channel', icon: <Hash size={14} /> },
            { id: 'dm', label: 'Direct', icon: <MessageCircle size={14} /> },
          ].map(({ id, label, icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold cursor-pointer ${
                tab === id
                  ? 'text-primary border-b-2 border-primary'
                  : 'text-muted hover:text-body'
              }`}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          {tab === 'group' ? (
            <>
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Channel name…"
                className="w-full rounded-xl border border-muted/30 bg-panel px-3 py-2 text-sm text-white outline-none placeholder-muted focus:border-primary/50"
              />
              <div>
                <label className="text-[10px] font-semibold text-muted uppercase tracking-wider">
                  Invite people (optional)
                </label>
                <div className="mt-1">
                  <UserSearchSelect selected={invitees} onChange={setInvitees} />
                </div>
              </div>
            </>
          ) : (
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="w-full rounded-xl border border-muted/30 bg-panel px-3 py-2 text-sm text-white outline-none focus:border-primary/50"
            >
              <option value="">Select a user…</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.username}
                </option>
              ))}
            </select>
          )}

          {error && <p className="text-xs text-danger">{error}</p>}

          <button
            type="submit"
            disabled={loading || (tab === 'group' ? !name.trim() : !selectedUserId)}
            className="w-full rounded-xl bg-ink py-2 text-sm font-bold text-canvas disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            {loading ? 'Creating…' : 'Create'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function RoomSidebar({
  rooms,
  selectedRoomId,
  onSelect,
  displayName,
  onCreateClick,
  isLoading,
  pendingRequests = [],
  onRespondToDM,
}) {
  return (
    <aside className="w-56 shrink-0 flex flex-col border-r border-muted/25 bg-sidebar">
      <div className="px-3 py-3 border-b border-muted/25 flex items-center justify-between shrink-0">
        <span className="text-xs font-bold text-white">Channels</span>
        <button
          onClick={onCreateClick}
          className="p-1 rounded-lg text-muted hover:text-white hover:bg-panel cursor-pointer"
          title="New channel or DM"
        >
          <Plus size={16} />
        </button>
      </div>

      <DMRequestsPanel requests={pendingRequests} onRespond={onRespondToDM} />

      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {isLoading && (
          <p className="text-xs text-muted px-2 py-4 text-center">Loading…</p>
        )}
        {!isLoading && rooms.length === 0 && (
          <p className="text-xs text-muted px-2 py-4 text-center">No rooms yet</p>
        )}
        {rooms.map((room) => {
          const isActive = room.id === selectedRoomId;
          const Icon = room.type === 'DIRECT' ? MessageCircle : Hash;
          const unread = !isActive ? room.unreadCount ?? 0 : 0;
          return (
            <button
              key={room.id}
              onClick={() => onSelect(room)}
              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs font-semibold cursor-pointer transition-colors ${
                isActive
                  ? 'bg-primary/15 text-primary'
                  : unread > 0
                    ? 'text-white hover:bg-panel'
                    : 'text-muted hover:text-body hover:bg-panel'
              }`}
            >
              <Icon size={14} className="shrink-0" />
              <span className="truncate flex-1">{displayName(room)}</span>
              {unread > 0 && (
                <span className="shrink-0 min-w-[18px] h-[18px] px-1.5 flex items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </aside>
  );
}
