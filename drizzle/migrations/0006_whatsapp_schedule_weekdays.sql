ALTER TABLE public.whatsapp_schedules
  ADD COLUMN weekdays smallint[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}'
  CHECK (cardinality(weekdays) BETWEEN 1 AND 7 AND weekdays <@ ARRAY[0,1,2,3,4,5,6]::smallint[]);