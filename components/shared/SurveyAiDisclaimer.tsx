// SurveyAiDisclaimer — catatan wajib di setiap tampilan hasil analisa foto:
// hasil dibuat AI dan bisa keliru; keputusan akhir di underwriter asuransi.
import React from 'react';
import { Info } from 'lucide-react';
import {
  SURVEY_AI_DISCLAIMER,
  SURVEY_AI_DISCLAIMER_TITLE,
} from '../../supabase/functions/_shared/surveyPhotoRules';

const SurveyAiDisclaimer: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    role="note"
    className={`flex items-start gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 dark:border-white/10 dark:bg-white/5 ${className}`}
  >
    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" aria-hidden="true" />
    <p className="text-2xs leading-relaxed text-neutral-600 dark:text-neutral-300">
      <span className="font-bold text-neutral-800 dark:text-neutral-100">{SURVEY_AI_DISCLAIMER_TITLE}. </span>
      {SURVEY_AI_DISCLAIMER}
    </p>
  </div>
);

export default SurveyAiDisclaimer;
