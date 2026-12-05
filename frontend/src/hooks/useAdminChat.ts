import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchMyAdminChatMessages,
  sendAdminChatMessage,
  SendChatMessagePayload,
} from '../api/admin-chat.api';
import { getChatSocket } from '../lib/socket';

export function useMyAdminChatMessages() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let active = true;
    getChatSocket().then((socket) => {
      if (!active) return;
      const handleNewMsg = () => {
        queryClient.invalidateQueries({ queryKey: ['adminChatMessages'] });
      };
      socket.on('admin_chat_message', handleNewMsg);
      return () => {
        socket.off('admin_chat_message', handleNewMsg);
      };
    });
    return () => {
      active = false;
    };
  }, [queryClient]);

  return useQuery({
    queryKey: ['adminChatMessages'],
    queryFn: fetchMyAdminChatMessages,
    refetchInterval: 30_000,
  });
}

export function useSendAdminChatMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SendChatMessagePayload) => sendAdminChatMessage(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminChatMessages'] });
    },
  });
}
