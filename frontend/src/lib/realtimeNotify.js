import { CHAT_API_BASE, getTokenExpiry } from './api';
import { socketClient } from '../infrastructure/socket/SocketClient';

function postNotify(path, body) {
  if (!getTokenExpiry()) return null;

  return fetch(`${CHAT_API_BASE}/chat/${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

function buildBody(resource, userIds, workspaceId) {
  const targets = userIds === null ? null : (userIds ?? []).filter(Boolean);
  if (targets !== null && !targets.length) return null;
  if (!workspaceId) return null;
  return { resource, ...(targets === null ? {} : { userIds: targets }), workspaceId };
}

export function notifyDataChanged(resource, userIds, { workspaceId } = {}) {
  const body = buildBody(resource, userIds, workspaceId);
  if (!body) return;
  const socketId = socketClient.isConnected() ? socketClient.getSocket().id : undefined;
  postNotify('notify', { ...body, socketId })?.catch(() => {});
}
