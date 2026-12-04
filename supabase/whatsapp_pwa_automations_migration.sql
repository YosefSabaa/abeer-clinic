-- ============================================================================
-- WhatsApp Full Integration, Pricing, Statuses, Reminders & Post-Visit Survey
-- Run this SQL in Supabase SQL Editor
-- ============================================================================

-- 1. Enhance whatsapp_messages with pricing, template, media, and error tracking
ALTER TABLE IF EXISTS public.whatsapp_messages
  ADD COLUMN IF NOT EXISTS error_code TEXT,
  ADD COLUMN IF NOT EXISTS error_title TEXT,
  ADD COLUMN IF NOT EXISTS error_message TEXT,
  ADD COLUMN IF NOT EXISTS error_details TEXT,
  ADD COLUMN IF NOT EXISTS raw_status JSONB,
  ADD COLUMN IF NOT EXISTS status_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS pricing_category TEXT DEFAULT 'service',
  ADD COLUMN IF NOT EXISTS is_free BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS estimated_cost_usd NUMERIC(10, 6) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS billable BOOLEAN,
  ADD COLUMN IF NOT EXISTS pricing_model TEXT,
  ADD COLUMN IF NOT EXISTS template_name TEXT,
  ADD COLUMN IF NOT EXISTS media_url TEXT;

CREATE INDEX IF NOT EXISTS idx_wa_messages_wa_id
  ON public.whatsapp_messages (wa_message_id);

CREATE INDEX IF NOT EXISTS idx_wa_messages_conv_created
  ON public.whatsapp_messages (conversation_id, created_at DESC);

-- 2. Webhook diagnostics log table
CREATE TABLE IF NOT EXISTS public.whatsapp_webhook_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  http_status INTEGER NOT NULL,
  messages_count INTEGER DEFAULT 0,
  statuses_count INTEGER DEFAULT 0,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wa_webhook_logs_created
  ON public.whatsapp_webhook_logs (created_at DESC);

-- 3. Enhance appointments with completion timestamp and automation tracking
ALTER TABLE IF EXISTS public.appointments
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reminder_1h_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS survey_2h_sent_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_appointments_reminder_lookup
  ON public.appointments (appointment_date, status)
  WHERE reminder_1h_sent_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_appointments_survey_lookup
  ON public.appointments (status, completed_at)
  WHERE survey_2h_sent_at IS NULL;

-- 4. Create patient_feedback table for the 2-hour post-visit survey
CREATE TABLE IF NOT EXISTS public.patient_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id BIGINT REFERENCES public.appointments(id) ON DELETE SET NULL,
  booking_code TEXT NOT NULL,
  patient_name TEXT,
  patient_phone TEXT,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  doctor_care_rating INTEGER CHECK (doctor_care_rating BETWEEN 1 AND 5),
  waiting_time_rating INTEGER CHECK (waiting_time_rating BETWEEN 1 AND 5),
  cleanliness_rating INTEGER CHECK (cleanliness_rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (booking_code)
);

CREATE INDEX IF NOT EXISTS idx_patient_feedback_created
  ON public.patient_feedback (created_at DESC);
