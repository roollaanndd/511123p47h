/**
 * Renders the generative part of one Pathy turn (v2.62.0). Lazy-loaded by
 * PathyChat, so the OpenUI renderer only downloads when a turn has a premium
 * card or a Pathy program.
 *
 * Two programs, one renderer:
 *  1. the program Pathy wrote (server-checked in pathy-agent/genui.ts), and
 *  2. a default layout for every drawable card the program did not place.
 * If Pathy's program fails to parse, it is dropped and every card goes through
 * the default layout, so the numbers always reach the user.
 */
import React, { useMemo, useState } from 'react';
import { Renderer } from '@openuidev/react-lang';
import type { PathyCard } from '../../../../services/supabaseService';
import { GenUiContext, pathyGenUiLibrary } from './library';
import { defaultProgram, planCards } from './program';

export interface PathyGenUiProps {
  /** The turn's cards, already carrying ids (withCardIds). */
  cards: PathyCard[];
  /** OpenUI Lang program from pathy-agent, if any. */
  program?: string | null;
  en: boolean;
  onAsk?: (msg: string) => void;
}

const PathyGenUi: React.FC<PathyGenUiProps> = ({ cards, program, en, onAsk }) => {
  const [modelFailed, setModelFailed] = useState(false);
  const plan = useMemo(() => planCards(cards, modelFailed ? null : program), [cards, program, modelFailed]);
  const fallback = modelFailed ? defaultProgram(cards) : plan.fallbackProgram;
  const ctx = useMemo(() => ({ cards, en, onAsk }), [cards, en, onAsk]);

  return (
    <GenUiContext.Provider value={ctx}>
      {plan.program && !modelFailed && (
        <Renderer
          response={plan.program}
          library={pathyGenUiLibrary}
          isStreaming={false}
          onError={(errors) => { if (errors.length > 0) setModelFailed(true); }}
        />
      )}
      {fallback && <Renderer response={fallback} library={pathyGenUiLibrary} isStreaming={false} />}
    </GenUiContext.Provider>
  );
};

export default PathyGenUi;
