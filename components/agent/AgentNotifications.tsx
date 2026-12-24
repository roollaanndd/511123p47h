import React from 'react';
import { Language } from '../../types';
import NotificationDrawer from '../shared/NotificationDrawer';
import { getNotifications, type SpNotification } from '../../services/supabaseService';
import { AgEmpty, AgLoadError } from './ui/kit';

/* Agent notifications — the shared portal drawer with the agent's own empty
   and load-error blocks. The implementation lives in
   `shared/NotificationDrawer` so every portal stays in sync. */

const EmptyBlock: React.FC<{ title: string; desc: string }> = ({ title, desc }) => (
  <AgEmpty icon="bell" title={title} body={desc} />
);

const ErrorBlock: React.FC<{ title: string; desc: string; onRetry: () => void }> = ({ title, desc, onRetry }) => (
  <div className="p-4"><AgLoadError title={title} body={desc} onRetry={onRetry} /></div>
);

interface Props {
  agentId: string;
  lang: Language;
  onClose: () => void;
  onNavigate: (tab: string) => void;
}

const AgentNotifications: React.FC<Props> = ({ agentId, lang, onClose, onNavigate }) => (
  <NotificationDrawer
    userId={agentId}
    lang={lang}
    onClose={onClose}
    onNavigate={onNavigate}
    emptyArt={EmptyBlock}
    errorArt={ErrorBlock}
  />
);

export { AgentNotifications };
export type { SpNotification };
export { getNotifications };
