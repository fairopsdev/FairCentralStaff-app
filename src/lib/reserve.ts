import { useQuery } from '@tanstack/react-query';

import { call } from './api';

// Reserve and maintenance at the fair (Fair Central's staffApp function;
// approving and declining requests goes through reserveAdmin, as on the web).

export type Guest = {
  id: string; resource_id: string; spot: string; type: string; name: string; phone: string; email: string;
  start_date: string; end_date: string; quantity: number; status: string; paid: boolean; owed: number; total: number;
  event_name: string; notes: string; arrived_at: string; arrived_by_name: string;
};
export type Spot = { id: string; name: string; type: string; group_id: string; capacity: number; used: number; state: 'free' | 'some' | 'taken' | 'arriving' | 'closed'; out_of_service: boolean };
export type ReserveDay = {
  day: string; can_edit: boolean; arriving: Guest[]; leaving: Guest[]; pending: Guest[]; spots: Spot[];
  counts: { arriving: number; leaving: number; pending: number; free: number; open_maintenance: number };
};
export type Maint = {
  id: string; title: string; description: string; category: string; resource_id: string; resource_name: string; area: string;
  priority: string; urgent: boolean; status: 'open' | 'in_progress' | 'resolved' | 'closed'; photo_url: string;
  reported_by_name: string; assigned_to_name: string; assigned_to_email: string; started_at: string; resolved_at: string; created_date: string; notes: string;
};
export type MaintList = { can_edit: boolean; me: string; open: Maint[]; done_today: Maint[]; categories: string[] };

export const reserveKeys = {
  day: (org: string) => ['reserve-day', org] as const,
  maint: (org: string) => ['maintenance', org] as const,
};

export const useReserveDay = (org?: string, enabled = true) =>
  useQuery({ queryKey: reserveKeys.day(org || ''), enabled: enabled && !!org, refetchInterval: 60_000, queryFn: () => call<ReserveDay>('staffApp', { action: 'reserveDay', organization_id: org }) });

export const useMaintenance = (org?: string, enabled = true) =>
  useQuery({ queryKey: reserveKeys.maint(org || ''), enabled: enabled && !!org, refetchInterval: 30_000, queryFn: () => call<MaintList>('staffApp', { action: 'maintenance', organization_id: org }) });

export const setArrived = (org: string, reservation_id: string, undo = false) => call('staffApp', { action: 'setArrived', organization_id: org, reservation_id, undo });
export const decide = (reservation_id: string, action: 'approve' | 'decline') => call('reserveAdmin', { reservation_id, action });
export const updateMaintenance = (org: string, request_id: string, step: 'assign' | 'start' | 'done' | 'reopen') => call('staffApp', { action: 'updateMaintenance', organization_id: org, request_id, step });
export const reportProblem = (org: string, body: Record<string, unknown>) => call<{ closed_resource: boolean }>('staffApp', { action: 'reportProblem', organization_id: org, ...body });

export type FreeSpot = { id: string; name: string; type: string; same_kind: boolean; price: number };
export const useFreeSpots = (org: string, reservationId: string | null) =>
  useQuery({
    queryKey: ['free-spots', org, reservationId],
    enabled: !!org && !!reservationId,
    queryFn: () => call<{ spots: FreeSpot[] }>('staffApp', { action: 'freeSpots', organization_id: org, reservation_id: reservationId }),
  });
export const moveGuest = (org: string, reservation_id: string, resource_id: string) => call('staffApp', { action: 'moveGuest', organization_id: org, reservation_id, resource_id });
