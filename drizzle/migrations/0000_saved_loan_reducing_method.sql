ALTER TABLE public.saved_calculations
  ADD COLUMN IF NOT EXISTS reducing_method text NOT NULL DEFAULT 'monthly';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'saved_calculations_reducing_method_check'
      AND conrelid = 'public.saved_calculations'::regclass
  ) THEN
    ALTER TABLE public.saved_calculations
      ADD CONSTRAINT saved_calculations_reducing_method_check
      CHECK (reducing_method IN ('monthly', 'daily'));
  END IF;
END $$;