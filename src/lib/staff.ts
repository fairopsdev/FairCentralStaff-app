import { useQuery } from '@tanstack/react-query';

import { call } from './api';

// For people who work at a fair: staff chat (Fair Central's staffChat
// function) and the fair office inbox (fairMessages, with Messages access).
// Open screens poll so new messages show within a few seconds.

export type Access = { ticketing: boolean; entries: boolean; check_in: boolean; messages: boolean; announce: boolean; reserve?: boolean; reserve_edit?: boolean };
export type StaffFair = { id: string; name: string; logo_url: string; primary_color: string; admin: boolean; access: Access; chat_unread: number; inbox_unread: number };

export type Today = {
  day: string;
  access: Access;
  gate?: { admitted: number; refused: number; gates: { name: string; admitted: number; refused: number }[] };
  sales?: { count: number; total: number; cash: number; card: number; comps: number; windows: { name: string; count: number; total: number; cash: number; card: number }[] };
  shows?: { id: string; name: string; status: string; expected: number; checked_in: number; scratched: number; weighed: number; total: number }[];
  rings: { id: string; name: string; status: string; current: string; current_entries: number; started_at: string; next: string; left: number }[];
  messages?: { waiting: number; unread: number; latest: { id: string; subject: string; requester_name: string; location: string; last_activity_at: string }[] };
  reserve?: { arriving: number; leaving: number; pending: number; maintenance_open: number; maintenance_urgent: number };
};

export type LookupEntry = {
  id: string; entry_number: string | number; exhibitor_name: string; animal_name: string; class_name: string; department_name: string; show_name: string;
  status: string; weight: number | null; weight_status: string; can_check_in: boolean; can_scratch: boolean;
};
export type LookupPass = {
  id: string; code: string; person_name: string; ticket_type_name: string; event_name: string; active: boolean; voided: boolean; void_reason: string;
  scans_used: number; max_scans: number | null; last_scan_at: string; last_scan_gate_name: string;
  scans: { at: string; ok: boolean; gate: string; reason: string }[];
};
export type LookupExhibitor = { id: string; name: string; exhibitor_number: string; club: string; phone: string; guardian_name: string };
export type Lookup = { query: string; passes: LookupPass[]; entries: LookupEntry[]; exhibitors: LookupExhibitor[] };

export type AnnounceShow = { id: string; name: string; status: string; departments: { id: string; name: string }[] };

export type ChatThread = {
  id: string;
  kind: 'announcements' | 'channel' | 'direct';
  name: string;
  description: string;
  audience: 'all' | 'members';
  posting: 'everyone' | 'admins';
  allow_tablets: boolean;
  last_message_at: string;
  last_preview: string;
  last_author_name: string;
  unread: number;
  muted: boolean;
  can_post: boolean;
};

export type ChatMessage = {
  id: string;
  author_id: string;
  author_name: string;
  author_kind: 'staff' | 'tablet' | 'system';
  body: string;
  urgent: boolean;
  deleted: boolean;
  mine: boolean;
  created_date: string;
};

export type StaffPerson = { user_id: string; name: string; job: string; admin: boolean };

export type OfficeConversation = {
  id: string;
  subject: string;
  category: string;
  status: 'open' | 'answered' | 'resolved' | 'closed';
  source: string;
  requester_name: string;
  requester_email?: string;
  requester_phone?: string;
  location: string;
  assigned_to?: string;
  assigned_name?: string;
  last_message_preview: string;
  last_activity_at: string;
  unread: boolean;
  show_name?: string;
};

export type OfficeMessage = { id: string; author_type: 'requester' | 'staff' | 'system'; author_name: string; body: string; is_internal: boolean; channel: string; created_date: string };

export const staffKeys = {
  fairs: ['staff-fairs'] as const,
  threads: (orgId: string) => ['staff-chat-threads', orgId] as const,
  thread: (id: string) => ['staff-chat-thread', id] as const,
  directory: (orgId: string) => ['staff-directory', orgId] as const,
  inbox: (orgId: string, filter: string) => ['office-inbox', orgId, filter] as const,
  office: (id: string) => ['office-conversation', id] as const,
};

export const useStaffFairs = (enabled = true) =>
  useQuery({
    queryKey: staffKeys.fairs,
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => (await call<{ fairs: StaffFair[] }>('staffApp', { action: 'myFairs' })).fairs || [],
  });

export const useToday = (orgId: string) =>
  useQuery({
    queryKey: ['today', orgId],
    enabled: !!orgId,
    refetchInterval: 30_000,
    queryFn: () => call<Today>('staffApp', { action: 'today', organization_id: orgId }),
  });

export const lookup = (orgId: string, q: string) => call<Lookup>('staffApp', { action: 'lookup', organization_id: orgId, q });

export const useAnnounceOptions = (orgId: string) =>
  useQuery({
    queryKey: ['announce-options', orgId],
    enabled: !!orgId,
    staleTime: 5 * 60_000,
    queryFn: async () => (await call<{ shows: AnnounceShow[] }>('fairBroadcast', { action: 'options', organization_id: orgId })).shows || [],
  });

export const useChatThreads = (orgId: string) =>
  useQuery({
    queryKey: staffKeys.threads(orgId),
    enabled: !!orgId,
    refetchInterval: 15_000,
    queryFn: () => call<{ me: { id: string; name: string; admin: boolean }; threads: ChatThread[]; unread_total: number }>('staffChat', { action: 'threads', organization_id: orgId }),
  });

export const useChatThread = (orgId: string, id: string) =>
  useQuery({
    queryKey: staffKeys.thread(id),
    enabled: !!orgId && !!id,
    refetchInterval: 4_000,
    queryFn: () => call<{ thread: ChatThread; messages: ChatMessage[] }>('staffChat', { action: 'thread', organization_id: orgId, id }),
  });

export const useStaffDirectory = (orgId: string) =>
  useQuery({
    queryKey: staffKeys.directory(orgId),
    enabled: !!orgId,
    staleTime: 60_000,
    queryFn: async () => (await call<{ people: StaffPerson[] }>('staffChat', { action: 'directory', organization_id: orgId })).people || [],
  });

export const useOfficeInbox = (orgId: string, filter: string) =>
  useQuery({
    queryKey: staffKeys.inbox(orgId, filter),
    enabled: !!orgId,
    refetchInterval: 10_000,
    queryFn: () => call<{ conversations: OfficeConversation[]; counts: { waiting: number; unread: number } }>('fairMessages', { action: 'inbox', organization_id: orgId, filter }),
  });

export const useOfficeConversation = (orgId: string, id: string) =>
  useQuery({
    queryKey: staffKeys.office(id),
    enabled: !!orgId && !!id,
    refetchInterval: 8_000,
    queryFn: () => call<{ conversation: OfficeConversation; messages: OfficeMessage[] }>('fairMessages', { action: 'thread', organization_id: orgId, id }),
  });

export const threadIcon = (t: Pick<ChatThread, 'kind' | 'audience'>) =>
  t.kind === 'announcements' ? 'megaphone' : t.kind === 'direct' ? 'chatbubble-ellipses' : t.audience === 'members' ? 'lock-closed' : 'chatbubbles';
