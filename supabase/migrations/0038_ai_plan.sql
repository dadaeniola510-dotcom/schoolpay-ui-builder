-- AI tiers: every school gets the free-model assistant; schools that pay the
-- optional AI add-on switch to the paid model. 'ai_choice' lets a premium
-- school prefer Google Gemini instead.
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS ai_plan text NOT NULL DEFAULT 'free' CHECK (ai_plan IN ('free','premium')),
  ADD COLUMN IF NOT EXISTS ai_choice text NOT NULL DEFAULT 'auto' CHECK (ai_choice IN ('auto','gemini')),
  ADD COLUMN IF NOT EXISTS ai_premium_until timestamptz;
