import { router } from 'expo-router';

// Where a notification opens in the app (data.screen comes from Fair Central).
export function openFromNotification(data: Record<string, string>, setFairId?: (id: string) => void) {
  if (data.organization_id && setFairId) setFairId(data.organization_id);
  switch (data.screen) {
    case 'team_chat':
      if (data.thread_id) return router.push({ pathname: '/thread/[id]', params: { org: data.organization_id || '', id: data.thread_id } });
      return router.navigate('/chat');
    case 'office_conversation':
      if (data.conversation_id) return router.push({ pathname: '/office/[id]', params: { org: data.organization_id || '', id: data.conversation_id } });
      return router.navigate('/inbox');
  }
  router.navigate('/');
}
