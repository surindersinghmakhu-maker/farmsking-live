// @ts-ignore
import { io as ioFunc, Socket } from 'socket.io-client/dist/socket.io.js';
import * as Storage from './storage';
import { apiClient, TOKEN_KEY } from '../api/client';
import { getActiveApiUrl } from '../constants/config';

let socket: Socket | null = null;
let socketToken: string | null = null;

/**
 * Lazily connects (or reuses) the shared chat WebSocket, authenticated with the current session token.
 * Reconnects whenever the stored token differs from the one the live socket was opened with — otherwise
 * a socket left open from a previous account (e.g. across logout/login) would keep sending/receiving
 * under the old account's identity, since socket.io auth is only read once at connect time.
 */
export async function getChatSocket(): Promise<Socket> {
  const apiUrl = apiClient.defaults.baseURL || (await getActiveApiUrl());
  const serverUrl = apiUrl.replace(/\/api\/v1\/?$/, '');
  const token = await Storage.getItemAsync(TOKEN_KEY);

  if (socket && (socket.connected || socket.active) && token === socketToken) return socket;

  if (socket) {
    socket.disconnect();
    socket = null;
  }

  socketToken = token;
  socket = ioFunc(`${serverUrl}/chat`, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    timeout: 10000,
  });

  return socket;
}

let voiceSocket: Socket | null = null;
let voiceSocketToken: string | null = null;

export async function getVoiceCallSocket(): Promise<Socket> {
  const apiUrl = apiClient.defaults.baseURL || (await getActiveApiUrl());
  const serverUrl = apiUrl.replace(/\/api\/v1\/?$/, '');
  const token = await Storage.getItemAsync(TOKEN_KEY);

  if (voiceSocket && (voiceSocket.connected || voiceSocket.active) && token === voiceSocketToken) return voiceSocket;

  if (voiceSocket) {
    voiceSocket.disconnect();
    voiceSocket = null;
  }

  voiceSocketToken = token;
  voiceSocket = ioFunc(`${serverUrl}/voice-call`, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    timeout: 10000,
  });

  return voiceSocket;
}

export function disconnectChatSocket() {
  socket?.disconnect();
  socket = null;
  socketToken = null;

  voiceSocket?.disconnect();
  voiceSocket = null;
  voiceSocketToken = null;
}

