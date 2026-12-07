/**
 * The five eras of the original Jableh Heritage timeline (js/data.js), imported verbatim:
 * names, date labels, headings, descriptions and highlights are unchanged.
 *
 * Generated from jableh-heritage/app/seed_legacy.json — edit content in the admin, not here.
 */
export const ERAS = [
  {
    "slug": "bronze",
    "startYear": -2600,
    "endYear": -600,
    "translations": [
      {
        "locale": "ar" as const,
        "name": "العصران البرونزي والحديدي",
        "dateLabel": "نحو 2600 – 600 ق.م",
        "description": "جبعلا والساحل في العصر البرونزي\n\nازدهر الاستيطان في تل تويني كمدينة ساحلية ضمن فلك مملكة أوغاريت، تتاجر عبر شرق المتوسط.\n\nتسلسل استيطاني طويل في تل تويني · مطابقة مرجّحة مع «جبعلا» في نصوص أوغاريت · الاستمرار والتجدد بعد انهيار أواخر العصر البرونزي"
      },
      {
        "locale": "en" as const,
        "name": "Bronze & Iron Ages",
        "dateLabel": "c. 2600 – 600 BC",
        "description": "Gibala and the Bronze Age coast\n\nSettlement at Tell Tweini flourished as a coastal town in the orbit of the kingdom of Ugarit, trading across the eastern Mediterranean.\n\nLong occupation sequence at Tell Tweini · Probable identification with Gibala of the Ugarit texts · Survival and renewal after the Late Bronze Age collapse"
      }
    ]
  },
  {
    "slug": "classical",
    "startYear": -330,
    "endYear": 395,
    "translations": [
      {
        "locale": "ar" as const,
        "name": "الهلنستي والروماني",
        "dateLabel": "نحو 330 ق.م – 395 م",
        "description": "غابالا في العالمين اليوناني والروماني\n\nفي ظل الحكم الهلنستي ثم الروماني، غدت غابالا مدينة ذات مبانٍ عامة — أشهرها مسرحها.\n\nبناء المسرح الروماني · نشاط المرفأ والتجارة الساحلية · مدافن منحوتة في الصخر جنوب المدينة"
      },
      {
        "locale": "en" as const,
        "name": "Hellenistic & Roman",
        "dateLabel": "c. 330 BC – AD 395",
        "description": "Gabala in the Greek and Roman world\n\nUnder Hellenistic and then Roman rule, Gabala became a civic town with public buildings — most famously its theatre.\n\nConstruction of the Roman theatre · Port activity and coastal trade · Rock-cut tombs south of the town"
      }
    ]
  },
  {
    "slug": "islamic",
    "startYear": 395,
    "endYear": 1098,
    "translations": [
      {
        "locale": "ar" as const,
        "name": "البيزنطي والإسلامي المبكر",
        "dateLabel": "395 – 1098 م",
        "description": "من بيزنطة إلى العصر الإسلامي\n\nانتقلت جبلة من الحكم البيزنطي إلى الحكم الإسلامي في القرن السابع، وارتبطت بذكرى إبراهيم بن أدهم.\n\nمدينة ساحلية بيزنطية · العصر الإسلامي منذ القرن السابع · مقام إبراهيم بن أدهم يصبح مزاراً"
      },
      {
        "locale": "en" as const,
        "name": "Byzantine & Early Islamic",
        "dateLabel": "AD 395 – 1098",
        "description": "From Byzantium to the Islamic era\n\nJableh passed from Byzantine to Islamic rule in the 7th century and became linked with the memory of Ibrahim ibn Adham.\n\nByzantine coastal town · Islamic period from the 7th century · Shrine of Ibrahim ibn Adham becomes a place of visitation"
      }
    ]
  },
  {
    "slug": "crusader",
    "startYear": 1098,
    "endYear": 1516,
    "translations": [
      {
        "locale": "ar" as const,
        "name": "الصليبي والمملوكي",
        "dateLabel": "1098 – 1516 م",
        "description": "ساحل متنازع عليه\n\nخلال الحروب الصليبية تبدّلت السيطرة على المدينة مرات عدة قبل أن تعود للحكم الأيوبي ثم المملوكي.\n\nسيطرة صليبية في مطلع القرن الثاني عشر · استعادها صلاح الدين عام 1188 · الإدارة المملوكية للساحل"
      },
      {
        "locale": "en" as const,
        "name": "Crusader & Mamluk",
        "dateLabel": "AD 1098 – 1516",
        "description": "A contested coast\n\nDuring the Crusades the town changed hands several times before returning to Ayyubid and later Mamluk rule.\n\nCrusader control in the early 12th century · Recovered by Saladin in 1188 · Mamluk administration of the coast"
      }
    ]
  },
  {
    "slug": "ottoman",
    "startYear": 1516,
    "endYear": null,
    "translations": [
      {
        "locale": "ar" as const,
        "name": "العثماني والحديث",
        "dateLabel": "1516 م – اليوم",
        "description": "من بلدة عثمانية إلى مدينة حديثة\n\nاتخذت المدينة القديمة معظم شكلها الحالي في العهد العثماني؛ وفي القرن العشرين كشفت التنقيبات عن المسرح ونمت جبلة الحديثة حوله.\n\nالبيوت الحجرية وسوق المدينة القديمة · تنقيب المسرح وترميمه في القرن العشرين · تنقيبات تل تويني منذ 1999"
      },
      {
        "locale": "en" as const,
        "name": "Ottoman & Modern",
        "dateLabel": "AD 1516 – today",
        "description": "Ottoman town to modern city\n\nThe old city took much of its current form under the Ottomans; in the 20th century excavations revealed the theatre and modern Jableh grew around it.\n\nStone houses and souq of the old city · 20th-century excavation and restoration of the theatre · Tell Tweini excavations from 1999"
      }
    ]
  }
];

/** Which era each original landmark belongs to (the era filter of the original site). */
export const LANDMARK_ERAS: Record<string, string> = {
  'roman-theatre': 'classical',
  'ibrahim-ibn-adham-mosque': 'islamic',
  'tell-tweini': 'bronze',
  'ancient-harbour': 'classical',
  'old-city': 'ottoman',
  'rock-cut-necropolis': 'classical',
};
