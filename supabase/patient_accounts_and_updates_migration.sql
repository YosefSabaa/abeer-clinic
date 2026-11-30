-- =====================================================================
-- تحديث قاعدة البيانات: حسابات المريضات + الرقم القومي + متابعة كشف
-- قم بتشغيل هذا الكود مرة واحدة في Supabase SQL Editor
-- =====================================================================

-- 1) إضافة حقول حساب المريضة والرقم القومي وتاريخ الميلاد لجدول patients
ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS national_id TEXT,
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS birth_date DATE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- فهرس فريد للرقم القومي (يسمح بـ NULL للسجلات القديمة قبل إنشاء الحساب)
CREATE UNIQUE INDEX IF NOT EXISTS patients_national_id_unique_idx
  ON public.patients (national_id)
  WHERE national_id IS NOT NULL AND national_id <> '';

-- 2) تحديث مسمى "استشارة" إلى "متابعة كشف" وإضافة الحد الأقصى (14 يومًا) في إعدادات العيادة الحالية
UPDATE public.clinic_settings
SET
  booking_rules = COALESCE(booking_rules, '{}'::jsonb)
    || jsonb_build_object(
      'followup_label_ar', 'متابعة كشف',
      'followup_label_en', 'Follow-up Visit',
      'followup_max_days', 14
    ),
  updated_at = NOW()
WHERE id = 'default'
  AND (
    booking_rules->>'followup_label_ar' IS NULL
    OR booking_rules->>'followup_label_ar' = 'استشارة'
    OR booking_rules->>'followup_max_days' IS NULL
  );

-- 3) تحديث أسئلة الحجز الافتراضية لتتناسب مع الحالة الاجتماعية (فقط إذا كانت ما زالت على الأسئلة القديمة)
UPDATE public.clinic_settings
SET
  booking_questions = '[
    {
      "id": "q-marital",
      "field_key": "maritalStatus",
      "type": "select",
      "label_ar": "الحالة الاجتماعية",
      "label_en": "Marital status",
      "hint_ar": "",
      "hint_en": "",
      "required": true,
      "condition_marital": "all",
      "options": [
        { "id": "opt-1", "value": "single", "label_ar": "آنسة", "label_en": "Single" },
        { "id": "opt-2", "value": "married", "label_ar": "متزوجة", "label_en": "Married" }
      ]
    },
    {
      "id": "q-married-pregnant",
      "field_key": "isPregnant",
      "type": "yes_no",
      "label_ar": "هل يوجد حمل حاليًا؟",
      "label_en": "Are you currently pregnant?",
      "hint_ar": "",
      "hint_en": "",
      "required": true,
      "condition_marital": "married",
      "options": []
    },
    {
      "id": "q-married-reason",
      "field_key": "visitReasonMarried",
      "type": "select",
      "label_ar": "سبب الزيارة",
      "label_en": "Reason for visit",
      "hint_ar": "",
      "hint_en": "",
      "required": true,
      "condition_marital": "married",
      "options": [
        { "id": "mr-1", "value": "متابعة حمل", "label_ar": "متابعة حمل", "label_en": "Pregnancy Follow-up" },
        { "id": "mr-2", "value": "كشف نساء", "label_ar": "كشف نساء", "label_en": "Gynecology Exam" },
        { "id": "mr-3", "value": "تأخر إنجاب / حقن مجهري", "label_ar": "تأخر إنجاب / حقن مجهري", "label_en": "Fertility / IVF" },
        { "id": "mr-4", "value": "تنظيم أسرة", "label_ar": "تنظيم أسرة", "label_en": "Family Planning" }
      ]
    },
    {
      "id": "q-married-births",
      "field_key": "previousBirths",
      "type": "text",
      "label_ar": "عدد مرات الحمل والولادة السابقة",
      "label_en": "Previous pregnancies & deliveries",
      "hint_ar": "مثال: ولادة طبيعية واحدة أو لا يوجد",
      "hint_en": "e.g., 1 normal delivery or none",
      "required": false,
      "condition_marital": "married",
      "options": []
    },
    {
      "id": "q-married-lmp",
      "field_key": "lastPeriodMarried",
      "type": "text",
      "label_ar": "تاريخ أول يوم في آخر دورة شهرية",
      "label_en": "First day of last menstrual period",
      "hint_ar": "مثال: 15/11/2026",
      "hint_en": "e.g., 15/11/2026",
      "required": false,
      "condition_marital": "married",
      "options": []
    },
    {
      "id": "q-single-regular",
      "field_key": "periodRegular",
      "type": "yes_no",
      "label_ar": "هل الدورة الشهرية منتظمة؟",
      "label_en": "Is your menstrual cycle regular?",
      "hint_ar": "",
      "hint_en": "",
      "required": true,
      "condition_marital": "single",
      "options": []
    },
    {
      "id": "q-single-reason",
      "field_key": "visitReasonSingle",
      "type": "select",
      "label_ar": "سبب الزيارة",
      "label_en": "Reason for visit",
      "hint_ar": "",
      "hint_en": "",
      "required": true,
      "condition_marital": "single",
      "options": [
        { "id": "sr-1", "value": "اضطرابات الدورة الشهرية", "label_ar": "اضطرابات الدورة الشهرية", "label_en": "Menstrual Irregularity" },
        { "id": "sr-2", "value": "تكيس مبايض", "label_ar": "تكيس مبايض", "label_en": "PCOS" },
        { "id": "sr-3", "value": "آلام أو التهابات", "label_ar": "آلام أو التهابات", "label_en": "Pain or Infection" },
        { "id": "sr-4", "value": "كشف دوري واطمئنان", "label_ar": "كشف دوري واطمئنان", "label_en": "Routine Checkup" }
      ]
    },
    {
      "id": "q-single-lmp",
      "field_key": "lastPeriodSingle",
      "type": "text",
      "label_ar": "تاريخ آخر دورة شهرية",
      "label_en": "Last menstrual period date",
      "hint_ar": "مثال: 15/11/2026",
      "hint_en": "e.g., 15/11/2026",
      "required": false,
      "condition_marital": "single",
      "options": []
    },
    {
      "id": "q-general-notes",
      "field_key": "medicalHistoryNotes",
      "type": "textarea",
      "label_ar": "أمراض مزمنة أو أدوية حالية (اختياري)",
      "label_en": "Chronic conditions or current medications (optional)",
      "hint_ar": "اذكري أي أمراض مزمنة أو أدوية أو حساسية",
      "hint_en": "List any chronic conditions, medications, or allergies",
      "required": false,
      "condition_marital": "all",
      "options": []
    }
  ]'::jsonb,
  updated_at = NOW()
WHERE id = 'default'
  AND (
    booking_questions IS NULL
    OR jsonb_array_length(booking_questions) <= 2
  );
