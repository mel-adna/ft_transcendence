import { useState, useRef } from 'react';

export function MessageInput({ onSend, onTyping, onStopTyping, disabled = false, placeholder = 'Message…' }) {
  const [value, setValue] = useState('');
  const textareaRef = useRef(null);

  const handleSubmit = () => {
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setValue('');
    onStopTyping?.();
    textareaRef.current?.focus();
  };

  const handleChange = (e) => {
    setValue(e.target.value);
    if (e.target.value.trim()) onTyping?.();
    else onStopTyping?.();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="flex gap-2 p-3 border-t border-muted/25 bg-sidebar shrink-0">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={() => onStopTyping?.()}
        disabled={disabled}
        placeholder={disabled ? 'Connecting…' : placeholder}
        rows={1}
        className="flex-1 resize-none rounded-xl border border-muted/30 bg-panel px-3 py-2 text-sm text-white outline-none placeholder-muted focus:border-primary/50"
      />
      <button
        onClick={handleSubmit}
        disabled={disabled || !value.trim()}
        className="rounded-xl bg-ink px-4 py-2 text-sm font-bold text-canvas disabled:cursor-not-allowed disabled:opacity-50"
      >
        Send
      </button>
    </div>
  );
}
