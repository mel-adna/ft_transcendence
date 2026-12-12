export function MessageItem({
  message,
  isOwn,
  onRetry,
  onDiscard,
  showReadStatus = false,
  isRead = false,
}) {
  const failed = !!message._failed;
  const sending = !!message._optimistic;

  const formattedTime = new Date(message.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      className="flex flex-col px-3 py-1"
      style={{
        alignItems: isOwn ? 'flex-end' : 'flex-start',
        opacity: sending ? 0.6 : 1,
      }}
    >
      {!isOwn && (
        <span className="text-[11px] mb-0.5 font-semibold text-body">
          {message.sender?.username ?? 'Unknown'}
        </span>
      )}

      <div
        className="max-w-[85%] sm:max-w-[70%] px-3 py-2 text-sm break-words"
        style={{
          background: isOwn ? 'var(--color-ink)' : 'var(--color-panel)',
          color: isOwn ? 'var(--color-canvas)' : 'var(--color-ink)',
          borderRadius: isOwn ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
          border: failed ? '1px solid var(--color-danger)' : isOwn ? '1px solid transparent' : '1px solid var(--color-card)',
        }}
      >
        <span style={{ whiteSpace: 'pre-wrap' }}>{message.content}</span>
      </div>

      {failed && (
        <div className="flex gap-2 items-center mt-0.5">
          <span className="text-[10px] text-danger">Not sent</span>
          {onRetry && (
            <button onClick={() => onRetry(message.id)} className="text-[10px] text-primary cursor-pointer">
              Retry
            </button>
          )}
          {onDiscard && (
            <button onClick={() => onDiscard(message.id)} className="text-[10px] text-danger cursor-pointer">
              Discard
            </button>
          )}
        </div>
      )}

      {!failed && (
        <div className="flex gap-1.5 items-center mt-0.5">
          <span className="font-mono text-[10px] opacity-50">
            {sending ? 'Sending…' : formattedTime}
          </span>
          {message.isEdited && !sending && (
            <span className="text-[10px] opacity-40">(edited)</span>
          )}
          {isOwn && showReadStatus && !sending && (
            <span
              className="text-[10px]"
              style={{ color: isRead ? 'var(--color-primary)' : 'var(--color-muted)' }}
              title={isRead ? 'Read' : 'Delivered'}
            >
              {isRead ? '✓✓' : '✓'}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
