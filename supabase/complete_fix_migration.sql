-- =====================================================================
-- ملف الإصلاح الشامل لقاعدة البيانات (آمن للتشغيل أكثر من مرة)
-- يضمن وجود جميع الجداول والأعمدة المطلوبة للكشف والحجوزات والمرضى وواتساب
-- قم بتشغيله في Supabase SQL Editor
-- =====================================================================

-- 1) جدول المرضى patients
CREATE TABLE IF NOT EXISTS public.patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  age INTEGER,
  age_unit TEXT DEFAULT 'years',
  marital_status TEXT,
  chronic_notes TEXT,
  national_id TEXT,
  password_hash TEXT,
  birth_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS age INTEGER,
  ADD COLUMN IF NOT EXISTS age_unit TEXT DEFAULT 'years',
  ADD COLUMN IF NOT EXISTS marital_status TEXT,
  ADD COLUMN IF NOT EXISTS chronic_notes TEXT,
  ADD COLUMN IF NOT EXISTS national_id TEXT,
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS birth_date DATE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS patients_national_id_unique_idx
  ON public.patients (national_id)
  WHERE national_id IS NOT NULL AND national_id <> '';

-- 2) جدول الحجوزات appointments
CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
  patient_name TEXT NOT NULL,
  patient_phone TEXT NOT NULL,
  appointment_date DATE NOT NULL,
  appointment_time TEXT NOT NULL,
  status TEXT DEFAULT 'confirmed',
  slot_type TEXT DEFAULT 'كشف',
  queue_number INTEGER,
  booking_code TEXT,
  custom_answers JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS patient_name TEXT,
  ADD COLUMN IF NOT EXISTS patient_phone TEXT,
  ADD COLUMN IF NOT EXISTS appointment_date DATE,
  ADD COLUMN IF NOT EXISTS appointment_time TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'confirmed',
  ADD COLUMN IF NOT EXISTS slot_type TEXT DEFAULT 'كشف',
  ADD COLUMN IF NOT EXISTS queue_number INTEGER,
  ADD COLUMN IF NOT EXISTS booking_code TEXT,
  ADD COLUMN IF NOT EXISTS custom_answers JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS appointments_date_idx ON public.appointments (appointment_date);
CREATE INDEX IF NOT EXISTS appointments_phone_idx ON public.appointments (patient_phone);

-- 3) جدول السجلات الطبية والكشوفات والروشتات medical_records
CREATE TABLE IF NOT EXISTS public.medical_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
  patient_phone TEXT NOT NULL,
  patient_name TEXT,
  visit_date DATE NOT NULL DEFAULT CURRENT_DATE,
  symptoms TEXT,
  diagnosis TEXT NOT NULL,
  prescription TEXT,
  notes TEXT,
  next_visit TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.medical_records
  ADD COLUMN IF NOT EXISTS patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS patient_phone TEXT,
  ADD COLUMN IF NOT EXISTS patient_name TEXT,
  ADD COLUMN IF NOT EXISTS visit_date DATE DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS symptoms TEXT,
  ADD COLUMN IF NOT EXISTS diagnosis TEXT,
  ADD COLUMN IF NOT EXISTS prescription TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS next_visit TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS medical_records_phone_idx ON public.medical_records (patient_phone);
CREATE INDEX IF NOT EXISTS medical_records_visit_date_idx ON public.medical_records (visit_date DESC);

-- 4) توحيد أرقام الهواتف المخزنة بصيغة +20 أو 20 إلى 01XXXXXXXXX لضمان تطابق السجلات وظهورها
UPDATE public.patients
SET phone = '0' || RIGHT(regexp_replace(phone, '\D', '', 'g'), 10)
WHERE length(regexp_replace(phone, '\D', '', 'g')) = 12
  AND regexp_replace(phone, '\D', '', 'g') LIKE '201%';

UPDATE public.appointments
SET patient_phone = '0' || RIGHT(regexp_replace(patient_phone, '\D', '', 'g'), 10)
WHERE length(regexp_replace(patient_phone, '\D', '', 'g')) = 12
  AND regexp_replace(patient_phone, '\D', '', 'g') LIKE '201%';

UPDATE public.medical_records
SET patient_phone = '0' || RIGHT(regexp_replace(patient_phone, '\D', '', 'g'), 10)
WHERE length(regexp_replace(patient_phone, '\D', '', 'g')) = 12
  AND regexp_replace(patient_phone, '\D', '', 'g') LIKE '201%';
