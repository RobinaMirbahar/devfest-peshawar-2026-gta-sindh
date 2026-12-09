export type VoiceGender = 'male' | 'female';
export type TtsVoiceName = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export interface UrduVoicePrompt {
  id: string;
  /** Authentic Urdu script for Gemini TTS & native ur-PK / ur browser voices */
  urdu: string;
  /** Natural Roman Urdu for 3D speech bubbles & en-IN/en-PK speech synthesis fallback */
  roman: string;
  gender: VoiceGender;
  ttsVoice: TtsVoiceName;
  style: string;
  rate?: number;
}

export const POLICE_VOICE_PROMPTS: Record<
  'pursuit' | 'high_heat' | 'busted' | 'cleared',
  UrduVoicePrompt
> = {
  pursuit: {
    id: 'police_pursuit',
    urdu: 'سندھ پولیس! گاڑی سائیڈ میں روکو، فوراً باہر نکلو!',
    roman: 'Sindh Police! Gaari side mein roko, foran bahar niklo!',
    gender: 'male',
    ttsVoice: 'Fenrir',
    style: 'Authoritative Pakistani male police officer shouting through a patrol car megaphone in Urdu',
    rate: 1.06,
  },
  high_heat: {
    id: 'police_high_heat',
    urdu: 'کنٹرول روم الرٹ! تمام موبائل یونٹس شاہراہِ فیصل پر مشتبہ شخص کو گھیر لیں!',
    roman: 'Control room alert! Tamam mobile units Shahrah-e-Faisal par mushtaba shakhs ko gher lein!',
    gender: 'female',
    ttsVoice: 'Kore',
    style: 'Urgent, crisp Pakistani female police radio dispatcher speaking Urdu over VHF wireless',
    rate: 1.08,
  },
  busted: {
    id: 'police_busted',
    urdu: 'گرفتار! آپ سندھ پولیس کی حراست میں ہیں۔',
    roman: 'Giraftar! Aap Sindh Police ki hirasat mein hain.',
    gender: 'male',
    ttsVoice: 'Charon',
    style: 'Firm, stern Pakistani male police officer speaking Urdu',
    rate: 0.98,
  },
  cleared: {
    id: 'police_cleared',
    urdu: 'الرٹ ختم، علاقہ کلیئر ہے۔',
    roman: 'Alert khatam, ilaqa clear hai.',
    gender: 'female',
    ttsVoice: 'Zephyr',
    style: 'Calm, professional Pakistani female police radio dispatcher speaking Urdu',
    rate: 1.02,
  },
};

export const MISSION_VOICE_PROMPTS: Record<
  'snatcher_chase' | 'bus_route' | 'checkpoint' | 'escape' | 'passed' | 'failed',
  UrduVoicePrompt
> = {
  snatcher_chase: {
    id: 'mission_snatcher',
    urdu: 'توجہ! کراچی میں سی ڈی ستر موبائل اسنیچرز بھاگ رہے ہیں، فوراً انہیں پکڑیں!',
    roman: 'Tawajjoh! Karachi mein CD-70 mobile snatchers bhaag rahe hain, foran unhein pakrein!',
    gender: 'female',
    ttsVoice: 'Kore',
    style: 'Urgent Pakistani female emergency dispatch officer giving an Urdu mission briefing',
    rate: 1.06,
  },
  bus_route: {
    id: 'mission_bus_route',
    urdu: 'نیا روٹ شروع! ڈبلیو گیارہ بس لے کر تمام اسٹاپس پر سواری اتاریں!',
    roman: 'Naya route shuru! W-11 bus lekar tamam stops par sawari utarein!',
    gender: 'male',
    ttsVoice: 'Puck',
    style: 'Lively, enthusiastic Karachi male bus route boss speaking Urdu',
    rate: 1.04,
  },
  checkpoint: {
    id: 'mission_checkpoint',
    urdu: 'نیا مشن شروع! تیز گاڑی پکڑیں اور مقررہ وقت میں نشان پر پہنچیں!',
    roman: 'Naya mission shuru! Tez gaari pakrein aur waqt par nishaan par pohanchein!',
    gender: 'male',
    ttsVoice: 'Charon',
    style: 'Confident, street-smart Pakistani male mission fixer giving an Urdu briefing',
    rate: 1.02,
  },
  escape: {
    id: 'mission_escape',
    urdu: 'خبردار! سندھ پولیس پیچھے لگ گئی ہے، استاد ورکشاپ تک بچ کر نکلیں!',
    roman: 'Khabardaar! Sindh Police peeche lag gayi hai, Ustad Workshop tak bach kar niklein!',
    gender: 'female',
    ttsVoice: 'Zephyr',
    style: 'Tense, urgent Pakistani female radio informant warning the driver in Urdu',
    rate: 1.08,
  },
  passed: {
    id: 'mission_passed',
    urdu: 'شاباش استاد! مشن مکمل ہو گیا، انعام مل گیا ہے!',
    roman: 'Shabash ustaad! Mission mukammal ho gaya, inaam mil gaya hai!',
    gender: 'male',
    ttsVoice: 'Puck',
    style: 'Celebratory, warm Pakistani male voice congratulating a friend in Urdu',
    rate: 1.04,
  },
  failed: {
    id: 'mission_failed',
    urdu: 'وقت ختم ہو گیا! مشن رہ گیا، دوبارہ کوشش کریں۔',
    roman: 'Waqt khatam ho gaya! Mission reh gaya, dobara koshish karein.',
    gender: 'male',
    ttsVoice: 'Charon',
    style: 'Serious, encouraging Pakistani male voice speaking Urdu',
    rate: 0.98,
  },
};

export const RADIO_VOICE_PROMPTS: Record<'sindh_beats' | 'karachi_nights', UrduVoicePrompt> = {
  sindh_beats: {
    id: 'radio_sindh_beats',
    urdu: 'السلام علیکم کراچی! ایف ایم ایک سو ایک سندھ بیٹس لائیو ہے۔',
    roman: 'Assalam-o-Alaikum Karachi! FM 101 Sindh Beats live hai!',
    gender: 'male',
    ttsVoice: 'Puck',
    style: 'Warm, energetic Pakistani male FM radio host speaking natural Urdu',
    rate: 1.02,
  },
  karachi_nights: {
    id: 'radio_karachi_nights',
    urdu: 'خوش آمدید! کراچی نائٹ ایف ایم، شاہراہِ فیصل سے لائیو۔',
    roman: 'Khush amdeed! Karachi Night FM, Shahrah-e-Faisal se live!',
    gender: 'female',
    ttsVoice: 'Zephyr',
    style: 'Smooth, warm Pakistani female late-night FM radio host speaking natural Urdu',
    rate: 1.0,
  },
};

export interface PedReactionLine {
  urdu: string;
  roman: string;
}

export const PED_URDU_LINES: Record<
  'gunfire' | 'vehicle' | 'horn',
  Record<VoiceGender, PedReactionLine[]>
> = {
  gunfire: {
    male: [
      { urdu: 'ارے فائرنگ ہو رہی ہے! بھاگو بھائی!', roman: 'Arey firing ho rahi hai! Bhaago bhai!' },
      { urdu: 'بچاؤ! گولی چل گئی، نیچے جھکو!', roman: 'Bachao! Goli chal gayi, neeche jhuko!' },
      { urdu: 'یا اللہ! سڑک پر فائرنگ، بھاگو!', roman: 'Ya Allah! Sarak par firing, bhaago!' },
    ],
    female: [
      { urdu: 'یا اللہ، فائرنگ ہو رہی ہے! بچاؤ!', roman: 'Ya Allah, firing ho rahi hai! Bachao!' },
      { urdu: 'ہائے اللہ، گولیاں چل رہی ہیں، جلدی بھاگو!', roman: 'Haye Allah, goliyan chal rahi hain, bhaago!' },
      { urdu: 'بچاؤ! کوئی پولیس کو بلاؤ!', roman: 'Bachao! Koi police ko bulao!' },
    ],
  },
  vehicle: {
    male: [
      { urdu: 'اوئے بھائی! آرام سے گاڑی چلاؤ!', roman: 'Oye bhai! Aaram se gaari chalao!' },
      { urdu: 'استاد بریک لگاؤ، فٹ پاتھ ہے!', roman: 'Ustaad brake lagao, footpath hai!' },
      { urdu: 'ارے دیکھ کر چلاؤ یار!', roman: 'Arey dekh kar chalao yaar!' },
    ],
    female: [
      { urdu: 'ارے دیکھ کر چلاؤ! ابھی ٹکر لگ جاتی!', roman: 'Arey dekh kar chalao! Abhi takkar lag jaati!' },
      { urdu: 'یا اللہ، گاڑی آہستہ چلاؤ!', roman: 'Ya Allah, gaari ahista chalao!' },
      { urdu: 'بھائی سڑک پر چلاؤ، یہاں لوگ چل رہے ہیں!', roman: 'Bhai sarak par chalao, yahan log chal rahe hain!' },
    ],
  },
  horn: {
    male: [
      { urdu: 'ہاں بھائی، سائیڈ دے رہا ہوں!', roman: 'Haan bhai, side de raha hoon!' },
      { urdu: 'کیا ہارن بجایا ہے استاد!', roman: 'Kya horn bajaya hai ustaad!' },
      { urdu: 'اچھا اچھا، راستہ دے رہا ہوں!', roman: 'Acha acha, rasta de raha hoon!' },
    ],
    female: [
      { urdu: 'جی بھائی، راستہ دے رہی ہوں!', roman: 'Ji bhai, rasta de rahi hoon!' },
      { urdu: 'اتنا تیز ہارن مت بجاؤ بھائی!', roman: 'Itna tez horn mat bajao bhai!' },
    ],
  },
};

export const PED_CANONICAL_TTS: Record<
  'gunfire' | 'vehicle' | 'horn',
  Record<VoiceGender, UrduVoicePrompt>
> = {
  gunfire: {
    male: {
      id: 'ped_gunfire_male',
      urdu: 'ارے فائرنگ ہو رہی ہے! بھاگو بھائی!',
      roman: 'Arey firing ho rahi hai! Bhaago bhai!',
      gender: 'male',
      ttsVoice: 'Puck',
      style: 'Panicked Pakistani male street bystander shouting loudly in Urdu',
      rate: 1.14,
    },
    female: {
      id: 'ped_gunfire_female',
      urdu: 'یا اللہ، فائرنگ ہو رہی ہے! بچاؤ!',
      roman: 'Ya Allah, firing ho rahi hai! Bachao!',
      gender: 'female',
      ttsVoice: 'Kore',
      style: 'Frightened Pakistani female street pedestrian shouting in Urdu',
      rate: 1.14,
    },
  },
  vehicle: {
    male: {
      id: 'ped_vehicle_male',
      urdu: 'اوئے بھائی! آرام سے گاڑی چلاؤ!',
      roman: 'Oye bhai! Aaram se gaari chalao!',
      gender: 'male',
      ttsVoice: 'Fenrir',
      style: 'Startled Karachi male pedestrian yelling at a speeding driver in Urdu',
      rate: 1.08,
    },
    female: {
      id: 'ped_vehicle_female',
      urdu: 'ارے دیکھ کر چلاؤ! ابھی ٹکر لگ جاتی!',
      roman: 'Arey dekh kar chalao! Abhi takkar lag jaati!',
      gender: 'female',
      ttsVoice: 'Zephyr',
      style: 'Startled Pakistani female pedestrian calling out to a reckless driver in Urdu',
      rate: 1.08,
    },
  },
  horn: {
    male: {
      id: 'ped_horn_male',
      urdu: 'ہاں بھائی، سائیڈ دے رہا ہوں!',
      roman: 'Haan bhai, side de raha hoon!',
      gender: 'male',
      ttsVoice: 'Charon',
      style: 'Lively Karachi male pedestrian reacting to a loud truck horn in Urdu',
      rate: 1.04,
    },
    female: {
      id: 'ped_horn_female',
      urdu: 'جی بھائی، راستہ دے رہی ہوں!',
      roman: 'Ji bhai, rasta de rahi hoon!',
      gender: 'female',
      ttsVoice: 'Zephyr',
      style: 'Polite but startled Pakistani female pedestrian reacting to a loud horn in Urdu',
      rate: 1.04,
    },
  },
};
