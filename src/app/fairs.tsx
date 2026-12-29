import { router } from 'expo-router';

import { ChoiceList, Screen } from '@/components/ui';
import { useFair } from '@/lib/fair';

export default function Fairs() {
  const { fairs, fair, setFairId } = useFair();
  return (
    <Screen>
      <ChoiceList
        items={fairs}
        selected={fair?.id}
        keyOf={(f) => f.id}
        label={(f) => f.name}
        sub={(f) => [f.admin ? 'Fair admin' : 'Staff', f.chat_unread ? `${f.chat_unread} unread in chat` : '', f.inbox_unread ? `${f.inbox_unread} unread in the inbox` : ''].filter(Boolean).join(' · ')}
        onSelect={(f) => { setFairId(f.id); router.back(); }}
      />
    </Screen>
  );
}
