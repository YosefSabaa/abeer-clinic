export const DEFAULT_CLINIC_SETTINGS = {
  doctor_profile: {
    name_ar: 'دكتورة عبير الدالي',
    name_en: 'Dr. Abeer El-Dali',
    badge_ar: 'استشاري',
    badge_en: 'Consultant',
    title_ar: 'استشاري و رئيس قسم نساء وتوليد MSH',
    title_en: 'Consultant & Head of OB/GYN, MSH',
    bio_ar:
      'استشاري ورئيس أقسام النساء والتوليد بمستشفى MSH المتخصصة. استشاري المناظير والحقن المجهري. حاصلة على الدبلومة الأمريكية في التجميل النسائي وجراحات التجميل.',
    bio_en:
      'Consultant & Head of OB/GYN Departments at MSH Specialized Hospital. Consultant in Laparoscopy & IVF. American Diploma in Aesthetic Gynecology.',
    image: '/doctor.jpg',
    available_for_booking: true,
  },

  clinic_contact: {
    clinic_name_ar: 'عيادة دكتورة عبير الدالي',
    clinic_name_en: 'Dr. Abeer El-Dali Clinic',
    address_ar: 'برج الفاروق 2 حي الجامعة - بجوار الراتب الشامي مقابل وكالة أبو ريا',
    address_en: 'Al-Farouk Tower 2, University District, beside Al-Rateb Al-Shami',
    phone: '+201000000000',
    whatsapp: '201000000000',
    map_url: 'https://maps.google.com',
    facebook_url: 'https://facebook.com',
    instagram_url: '',
  },

  theme_settings: {
    preset: 'burgundy',
    default_mode: 'dark',
    accent_primary: '#EC4899',
    accent_secondary: '#A855F7',
  },

  reviews: [
    {
      id: 'rev-1',
      name: 'Reham H.',
      date: 'مارس 2025',
      text: 'الدكتورة كويسة جدًا ومستمعة جيدة وبتشرح كل حاجة بهدوء.',
      rating: 5,
      visible: true,
    },
    {
      id: 'rev-2',
      name: 'ريان ز.',
      date: 'أبريل 2025',
      text: 'أسلوب علمي ومهنية عالية واهتمام كبير بالتفاصيل.',
      rating: 5,
      visible: true,
    },
    {
      id: 'rev-3',
      name: 'أحمد م.',
      date: 'مايو 2025',
      text: 'الدكتورة متمكنة جدًا ومتابعة ممتازة في كل زيارة.',
      rating: 5,
      visible: true,
    },
  ],

  working_hours: [
    { dayIndex: 6, day_ar: 'السبت', day_en: 'Saturday', start: '19:00', end: '23:00', closed: false },
    { dayIndex: 0, day_ar: 'الأحد', day_en: 'Sunday', start: '19:00', end: '23:00', closed: false },
    { dayIndex: 1, day_ar: 'الاثنين', day_en: 'Monday', start: '19:00', end: '23:00', closed: false },
    { dayIndex: 2, day_ar: 'الثلاثاء', day_en: 'Tuesday', start: '19:00', end: '23:00', closed: false },
    { dayIndex: 3, day_ar: 'الأربعاء', day_en: 'Wednesday', start: '19:00', end: '23:00', closed: false },
    { dayIndex: 4, day_ar: 'الخميس', day_en: 'Thursday', start: '19:00', end: '23:00', closed: false },
    { dayIndex: 5, day_ar: 'الجمعة', day_en: 'Friday', start: '19:00', end: '23:00', closed: true },
  ],

  holidays: [],

  booking_rules: {
    consultation_label_ar: 'كشف',
    consultation_label_en: 'Consultation',
    followup_label_ar: 'متابعة كشف',
    followup_label_en: 'Follow-up Visit',
    followup_max_days: 14,
    consultation_price: 360,
    followup_price: 150,
    currency_ar: 'ج.م',
    currency_en: 'EGP',
    avg_minutes_per_patient: 15,
    max_daily_bookings: 20,
    max_advance_days: 30,
    allow_same_day: true,
    booking_notice_ar: 'الحجز بأسبقية الدور — متابعة الكشف متاحة بحد أقصى أسبوعين (14 يومًا) من آخر كشف.',
    booking_notice_en: 'Queue-based booking — follow-up visits are available within 14 days of your last examination.',
  },

  booking_questions: [
    {
      id: 'q-marital',
      field_key: 'maritalStatus',
      type: 'select',
      label_ar: 'الحالة الاجتماعية',
      label_en: 'Marital status',
      hint_ar: '',
      hint_en: '',
      required: true,
      condition_marital: 'all',
      options: [
        { id: 'opt-1', value: 'single', label_ar: 'آنسة', label_en: 'Single' },
        { id: 'opt-2', value: 'married', label_ar: 'متزوجة', label_en: 'Married' },
      ],
    },
    {
      id: 'q-married-pregnant',
      field_key: 'isPregnant',
      type: 'yes_no',
      label_ar: 'هل يوجد حمل حاليًا؟',
      label_en: 'Are you currently pregnant?',
      hint_ar: '',
      hint_en: '',
      required: true,
      condition_marital: 'married',
      options: [],
    },
    {
      id: 'q-married-reason',
      field_key: 'visitReasonMarried',
      type: 'select',
      label_ar: 'سبب الزيارة',
      label_en: 'Reason for visit',
      hint_ar: '',
      hint_en: '',
      required: true,
      condition_marital: 'married',
      options: [
        { id: 'mr-1', value: 'متابعة حمل', label_ar: 'متابعة حمل', label_en: 'Pregnancy Follow-up' },
        { id: 'mr-2', value: 'كشف نساء', label_ar: 'كشف نساء', label_en: 'Gynecology Exam' },
        { id: 'mr-3', value: 'تأخر إنجاب / حقن مجهري', label_ar: 'تأخر إنجاب / حقن مجهري', label_en: 'Fertility / IVF' },
        { id: 'mr-4', value: 'تنظيم أسرة', label_ar: 'تنظيم أسرة', label_en: 'Family Planning' },
      ],
    },
    {
      id: 'q-married-births',
      field_key: 'previousBirths',
      type: 'text',
      label_ar: 'عدد مرات الحمل والولادة السابقة',
      label_en: 'Previous pregnancies & deliveries',
      hint_ar: 'مثال: ولادة طبيعية واحدة أو لا يوجد',
      hint_en: 'e.g., 1 normal delivery or none',
      required: false,
      condition_marital: 'married',
      options: [],
    },
    {
      id: 'q-married-lmp',
      field_key: 'lastPeriodMarried',
      type: 'text',
      label_ar: 'تاريخ أول يوم في آخر دورة شهرية',
      label_en: 'First day of last menstrual period',
      hint_ar: 'مثال: 15/11/2026',
      hint_en: 'e.g., 15/11/2026',
      required: false,
      condition_marital: 'married',
      options: [],
    },
    {
      id: 'q-single-regular',
      field_key: 'periodRegular',
      type: 'yes_no',
      label_ar: 'هل الدورة الشهرية منتظمة؟',
      label_en: 'Is your menstrual cycle regular?',
      hint_ar: '',
      hint_en: '',
      required: true,
      condition_marital: 'single',
      options: [],
    },
    {
      id: 'q-single-reason',
      field_key: 'visitReasonSingle',
      type: 'select',
      label_ar: 'سبب الزيارة',
      label_en: 'Reason for visit',
      hint_ar: '',
      hint_en: '',
      required: true,
      condition_marital: 'single',
      options: [
        { id: 'sr-1', value: 'اضطرابات الدورة الشهرية', label_ar: 'اضطرابات الدورة الشهرية', label_en: 'Menstrual Irregularity' },
        { id: 'sr-2', value: 'تكيس مبايض', label_ar: 'تكيس مبايض', label_en: 'PCOS' },
        { id: 'sr-3', value: 'آلام أو التهابات', label_ar: 'آلام أو التهابات', label_en: 'Pain or Infection' },
        { id: 'sr-4', value: 'كشف دوري واطمئنان', label_ar: 'كشف دوري واطمئنان', label_en: 'Routine Checkup' },
      ],
    },
    {
      id: 'q-single-lmp',
      field_key: 'lastPeriodSingle',
      type: 'text',
      label_ar: 'تاريخ آخر دورة شهرية',
      label_en: 'Last menstrual period date',
      hint_ar: 'مثال: 15/11/2026',
      hint_en: 'e.g., 15/11/2026',
      required: false,
      condition_marital: 'single',
      options: [],
    },
    {
      id: 'q-general-notes',
      field_key: 'medicalHistoryNotes',
      type: 'textarea',
      label_ar: 'أمراض مزمنة أو أدوية حالية (اختياري)',
      label_en: 'Chronic conditions or current medications (optional)',
      hint_ar: 'اذكري أي أمراض مزمنة أو أدوية أو حساسية',
      hint_en: 'List any chronic conditions, medications, or allergies',
      required: false,
      condition_marital: 'all',
      options: [],
    },
  ],

  reception_staff: [
    {
      id: 'staff-1',
      name: 'الاستقبال الرئيسي',
      role: 'reception',
      phone: '',
      password: '',
      active: true,
      permissions: {
        viewToday: true,
        manageCalendar: true,
        managePatients: true,
        viewMedicalRecords: false,
        manageSettings: false,
        manageWhatsapp: true,
      },
    },
  ],

  security_settings: {
    admin_phone: '01000000000',
    admin_password: '',
    session_hours: 8,
  },

  whatsapp_settings: {
    auto_confirmation_enabled: true,
    template_name: 'appointment_confirmation_ar',
    reminder_hours_before: 24,
    clinic_signature_ar: 'د. عبير الدالي',
  },
}

export const THEME_PRESETS = [
  {
    id: 'burgundy',
    name_ar: 'عنابي ملكي (الافتراضي)',
    name_en: 'Royal Burgundy',
    dark: {
      bgMain: '#1A050A',
      bgCard: '#2A0A14',
      bgSurface: '#3A0D1A',
      bgBorder: '#5A1D2E',
    },
    light: {
      bgMain: '#FDF7F9',
      bgCard: '#FFFFFF',
      bgSurface: '#F9EAF0',
      bgBorder: '#E9C8D5',
    },
    accentPrimary: '#EC4899',
    accentSecondary: '#A855F7',
  },
  {
    id: 'emerald',
    name_ar: 'أخضر طبي هادئ',
    name_en: 'Medical Emerald',
    dark: {
      bgMain: '#061512',
      bgCard: '#0B231E',
      bgSurface: '#12332C',
      bgBorder: '#1E5247',
    },
    light: {
      bgMain: '#F4FBF8',
      bgCard: '#FFFFFF',
      bgSurface: '#E6F5EE',
      bgBorder: '#BCE0D0',
    },
    accentPrimary: '#10B981',
    accentSecondary: '#06B6D4',
  },
  {
    id: 'navy',
    name_ar: 'أزرق كحلي احترافي',
    name_en: 'Clinical Navy',
    dark: {
      bgMain: '#070E1C',
      bgCard: '#0E1A30',
      bgSurface: '#162644',
      bgBorder: '#27406E',
    },
    light: {
      bgMain: '#F5F8FD',
      bgCard: '#FFFFFF',
      bgSurface: '#E9F0FB',
      bgBorder: '#C7D8F2',
    },
    accentPrimary: '#3B82F6',
    accentSecondary: '#6366F1',
  },
  {
    id: 'plum',
    name_ar: 'بنفسجي ناعم',
    name_en: 'Soft Plum',
    dark: {
      bgMain: '#13081C',
      bgCard: '#200F2E',
      bgSurface: '#2F1742',
      bgBorder: '#4E2A6B',
    },
    light: {
      bgMain: '#FAF6FD',
      bgCard: '#FFFFFF',
      bgSurface: '#F2E8FA',
      bgBorder: '#DAC4EE',
    },
    accentPrimary: '#A855F7',
    accentSecondary: '#EC4899',
  },
  {
    id: 'rose_gold',
    name_ar: 'وردي ذهبي دافئ',
    name_en: 'Warm Rose Gold',
    dark: {
      bgMain: '#190B0E',
      bgCard: '#271217',
      bgSurface: '#381B22',
      bgBorder: '#592D38',
    },
    light: {
      bgMain: '#FFF8F8',
      bgCard: '#FFFFFF',
      bgSurface: '#FCEEEE',
      bgBorder: '#F0D1D3',
    },
    accentPrimary: '#F43F5E',
    accentSecondary: '#FB923C',
  },
  {
    id: 'teal_ocean',
    name_ar: 'تركواز بحري نقي',
    name_en: 'Oceanic Teal',
    dark: {
      bgMain: '#051418',
      bgCard: '#0A2128',
      bgSurface: '#10313B',
      bgBorder: '#1C505E',
    },
    light: {
      bgMain: '#F3FAFC',
      bgCard: '#FFFFFF',
      bgSurface: '#E3F4F8',
      bgBorder: '#BCE0EA',
    },
    accentPrimary: '#06B6D4',
    accentSecondary: '#3B82F6',
  },
  {
    id: 'champagne_gold',
    name_ar: 'ذهبي شامبين فاخر',
    name_en: 'Luxury Champagne',
    dark: {
      bgMain: '#141008',
      bgCard: '#211B0E',
      bgSurface: '#312816',
      bgBorder: '#524426',
    },
    light: {
      bgMain: '#FDFBF6',
      bgCard: '#FFFFFF',
      bgSurface: '#F7F1E3',
      bgBorder: '#E6D9BC',
    },
    accentPrimary: '#D97706',
    accentSecondary: '#F59E0B',
  },
  {
    id: 'lavender_mist',
    name_ar: 'لافندر هادئ',
    name_en: 'Soft Lavender',
    dark: {
      bgMain: '#0F0B1A',
      bgCard: '#1A142B',
      bgSurface: '#271E40',
      bgBorder: '#42346B',
    },
    light: {
      bgMain: '#F8F7FD',
      bgCard: '#FFFFFF',
      bgSurface: '#EFEBFB',
      bgBorder: '#D6CCF2',
    },
    accentPrimary: '#8B5CF6',
    accentSecondary: '#6366F1',
  },
  {
    id: 'coral_peach',
    name_ar: 'مرجاني خوخي ناعم',
    name_en: 'Soft Coral',
    dark: {
      bgMain: '#1A0C0A',
      bgCard: '#291411',
      bgSurface: '#3B1E19',
      bgBorder: '#5E322A',
    },
    light: {
      bgMain: '#FFF8F6',
      bgCard: '#FFFFFF',
      bgSurface: '#FDECE7',
      bgBorder: '#F3CEC3',
    },
    accentPrimary: '#F97316',
    accentSecondary: '#EC4899',
  },
  {
    id: 'sage_olive',
    name_ar: 'أخضر مريمي نباتي',
    name_en: 'Botanical Sage',
    dark: {
      bgMain: '#0C140E',
      bgCard: '#142117',
      bgSurface: '#1E3122',
      bgBorder: '#325038',
    },
    light: {
      bgMain: '#F6FAF7',
      bgCard: '#FFFFFF',
      bgSurface: '#EAF3EC',
      bgBorder: '#C7DEC9',
    },
    accentPrimary: '#22C55E',
    accentSecondary: '#14B8A6',
  },
  {
    id: 'slate_minimal',
    name_ar: 'رمادي عصري بسيط',
    name_en: 'Minimal Slate',
    dark: {
      bgMain: '#0B0F17',
      bgCard: '#141B29',
      bgSurface: '#1E293B',
      bgBorder: '#334155',
    },
    light: {
      bgMain: '#F8FAFC',
      bgCard: '#FFFFFF',
      bgSurface: '#F1F5F9',
      bgBorder: '#CBD5E1',
    },
    accentPrimary: '#0EA5E9',
    accentSecondary: '#64748B',
  },
  {
    id: 'crimson_velvet',
    name_ar: 'مخملي قرمزي',
    name_en: 'Velvet Crimson',
    dark: {
      bgMain: '#170609',
      bgCard: '#260B10',
      bgSurface: '#381118',
      bgBorder: '#5C1E29',
    },
    light: {
      bgMain: '#FDF6F7',
      bgCard: '#FFFFFF',
      bgSurface: '#FAE8EB',
      bgBorder: '#E8C1C8',
    },
    accentPrimary: '#E11D48',
    accentSecondary: '#BE185D',
  },
]

export function mergeClinicSettings(row) {
  if (!row || typeof row !== 'object') {
    return structuredClone(DEFAULT_CLINIC_SETTINGS)
  }

  const mergedBookingRules = {
    ...DEFAULT_CLINIC_SETTINGS.booking_rules,
    ...(row.booking_rules || {}),
  }

  // توحيد المسمى القديم "استشارة" تلقائيًا إلى "متابعة كشف"
  if (!mergedBookingRules.followup_label_ar || mergedBookingRules.followup_label_ar === 'استشارة') {
    mergedBookingRules.followup_label_ar = 'متابعة كشف'
  }
  if (!mergedBookingRules.followup_max_days) {
    mergedBookingRules.followup_max_days = 14
  }

  return {
    doctor_profile: {
      ...DEFAULT_CLINIC_SETTINGS.doctor_profile,
      ...(row.doctor_profile || {}),
    },
    clinic_contact: {
      ...DEFAULT_CLINIC_SETTINGS.clinic_contact,
      ...(row.clinic_contact || {}),
    },
    theme_settings: {
      ...DEFAULT_CLINIC_SETTINGS.theme_settings,
      ...(row.theme_settings || {}),
    },
    reviews:
      Array.isArray(row.reviews) && row.reviews.length > 0
        ? row.reviews
        : DEFAULT_CLINIC_SETTINGS.reviews,
    working_hours:
      Array.isArray(row.working_hours) && row.working_hours.length === 7
        ? row.working_hours
        : DEFAULT_CLINIC_SETTINGS.working_hours,
    holidays: Array.isArray(row.holidays) ? row.holidays : [],
    booking_rules: mergedBookingRules,
    booking_questions:
      Array.isArray(row.booking_questions) && row.booking_questions.length > 0
        ? row.booking_questions
        : DEFAULT_CLINIC_SETTINGS.booking_questions,
    reception_staff:
      Array.isArray(row.reception_staff) && row.reception_staff.length > 0
        ? row.reception_staff
        : DEFAULT_CLINIC_SETTINGS.reception_staff,
    security_settings: {
      ...DEFAULT_CLINIC_SETTINGS.security_settings,
      ...(row.security_settings || {}),
    },
    whatsapp_settings: {
      ...DEFAULT_CLINIC_SETTINGS.whatsapp_settings,
      ...(row.whatsapp_settings || {}),
    },
  }
}

export function stripPrivateSettings(settings) {
  return {
    doctor_profile: settings.doctor_profile,
    clinic_contact: settings.clinic_contact,
    theme_settings: settings.theme_settings,
    reviews: settings.reviews,
    working_hours: settings.working_hours,
    holidays: settings.holidays,
    booking_rules: settings.booking_rules,
    booking_questions: settings.booking_questions,
  }
}
