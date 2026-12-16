// AgentCodeChip — chip kode agen di Portal Insurer.
// Penanggung hanya boleh tahu kode agen, tidak pernah nama atau kontaknya.
import React from 'react';
import { agentCodeLabel, type AgentCodeFields } from '../../services/insurerAgentCode';

const STYLE: Record<'code' | 'mitra' | 'direct', string> = {
  code: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20 dark:bg-emerald-950/40 dark:text-emerald-300 font-mono',
  mitra: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20 dark:bg-emerald-950/40 dark:text-emerald-300',
  direct: 'bg-ds-card2 text-ds-ink2 ring-ds-border',
};

const AgentCodeChip: React.FC<{ order: AgentCodeFields; className?: string }> = ({ order, className = '' }) => {
  const { text, hint, kind } = agentCodeLabel(order);
  return (
    <span
      title={hint}
      aria-label={hint}
      data-testid="agent-code-chip"
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-bold ring-1 ring-inset whitespace-nowrap ${STYLE[kind]} ${className}`}
    >
      {text}
    </span>
  );
};

export default AgentCodeChip;
