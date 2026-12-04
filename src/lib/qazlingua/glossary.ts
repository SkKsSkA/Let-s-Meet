/**
 * QazLingua · терминологическая база Let's meet! (RU → KK → EN).
 *
 * enforce: true — термин проверяется в каждом ключе перевода: если в русской строке
 * встретилась основа из `ruStems`, в казахской должна быть одна из `kkStems`.
 * Основа совпадает с началом слова; окончание «$» означает «слово целиком».
 * `forbidden` — варианты, которые нельзя использовать в казахской версии.
 * status: "review" — вариант ждёт подтверждения носителем языка.
 */

export type TermStatus = "approved" | "review";

export type TermCategory =
  | "core"
  | "rsvp"
  | "money"
  | "account"
  | "ui"
  | "kinds"
  | "venues"
  | "items"
  | "time"
  | "ai";

export const CATEGORY_TITLES: Record<TermCategory, Record<"ru" | "kk" | "en", string>> = {
  core: { ru: "Основные понятия", kk: "Негізгі ұғымдар", en: "Core terms" },
  rsvp: { ru: "Ответы гостей", kk: "Қонақтардың жауаптары", en: "Guest replies" },
  money: { ru: "Деньги и Kaspi", kk: "Ақша және Kaspi", en: "Money and Kaspi" },
  account: { ru: "Аккаунт", kk: "Аккаунт", en: "Account" },
  ui: { ru: "Интерфейс", kk: "Интерфейс", en: "Interface" },
  kinds: { ru: "Форматы встреч", kk: "Кездесу түрлері", en: "Event types" },
  venues: { ru: "Площадки", kk: "Өтетін орындар", en: "Venues" },
  items: { ru: "Что принести", kk: "Не әкелу керек", en: "What to bring" },
  time: { ru: "Дата и время", kk: "Күн мен уақыт", en: "Date and time" },
  ai: { ru: "ИИ-агент", kk: "ЖИ агенті", en: "AI agent" },
};

export interface GlossaryTerm {
  id: string;
  category: TermCategory;
  ru: string;
  kk: string;
  en: string;
  status: TermStatus;
  enforce?: boolean;
  ruStems?: string[];
  kkStems?: string[];
  forbidden?: string[];
  /** Заимствование: совпадение казахской строки с русской не считается ошибкой. */
  loanword?: boolean;
  note?: string;
}

type Extra = Partial<Omit<GlossaryTerm, "id" | "category" | "ru" | "kk" | "en">>;

const list: GlossaryTerm[] = [];
/** Стабильный id из английского варианта: на него ссылаются исключения в qazlingua.config.json. */
export function termId(en: string) {
  return en.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
function term(category: TermCategory, ru: string, kk: string, en: string, extra: Extra = {}) {
  list.push({ id: termId(en), category, ru, kk, en, status: "approved", ...extra });
}
const enforce = (ruStems: string[], kkStems: string[], extra: Extra = {}): Extra => ({ enforce: true, ruStems, kkStems, ...extra });

// ── Ядро продукта ──────────────────────────────────────────────────────────
term("core", "встреча", "кездесу", "event", enforce(["встреч"], ["кездес"]));
term("core", "гость", "қонақ", "guest", enforce(["гост"], ["қонақ"]));
term("core", "организатор", "ұйымдастырушы", "organizer", enforce(["организатор"], ["ұйымдастырушы"]));
term("core", "приглашение", "шақыру", "invitation", enforce(["приглаш"], ["шақыр"]));
term("core", "ссылка", "сілтеме", "link", enforce(["ссылк", "ссылок"], ["сілтеме"]));
term("core", "страница встречи", "кездесу беті", "event page", enforce(["страниц"], ["бет"]));
term("core", "название", "атау", "title", enforce(["названи"], ["атау"]));
term("core", "описание", "сипаттама", "description", enforce(["описани"], ["сипатта"]));
term("core", "место", "орын", "place", { note: "Склоняется: орны, орнын, орынға." });
term("core", "адрес", "мекенжай", "address", enforce(["адрес"], ["мекенжай"]));
term("core", "дата", "күні", "date", enforce(["дата$", "дату$", "даты$"], ["күн"]));
term("core", "время", "уақыт", "time", enforce(["время$", "времени$"], ["уақыт"]));
term("core", "список", "тізім", "list", enforce(["список", "списк"], ["тізім"]));
term("core", "имя", "есім", "name", enforce(["имя$", "имени$", "имена$"], ["есім"]));
term("core", "напоминание", "еске салу", "reminder", enforce(["напомин"], ["еске сал"]));
term("core", "календарь", "күнтізбе", "calendar", enforce(["календар"], ["күнтізбе"]));
term("core", "обложка", "мұқаба", "cover", enforce(["обложк"], ["мұқаба"]));
term("core", "публичная встреча", "барлығына ашық", "public", enforce(["публичн"], ["ашық"]));
term("core", "по ссылке", "сілтеме арқылы", "link only");
term("core", "дресс-код", "дресс-код", "dress code", enforce(["дресс-код"], ["дресс-код"], {
  loanword: true,
  forbidden: ["киім үлгісі", "киім үлгісін"],
  note: "«Киім үлгісі» означает «фасон, модель одежды», а не правила внешнего вида. В интерфейсе — только «дресс-код».",
}));
term("core", "что принести", "не әкелу керек", "what to bring");
term("core", "кто что принесёт", "кім не әкеледі", "who brings what");
term("core", "пункт списка", "зат", "item");
term("core", "демо", "демо", "demo", { loanword: true });
term("core", "пример", "үлгі", "example", enforce(["пример$", "примера$", "примеры$", "примеров$"], ["үлгі", "мысал"], { note: "Не путать с «примерный» (шамамен)." }));

// ── Ответы гостей ──────────────────────────────────────────────────────────
term("rsvp", "ответ", "жауап", "reply", enforce(["ответ"], ["жауап"], { note: "п → б перед гласной: жауабың, жауабыңды." }));
term("rsvp", "придут", "келеді", "going", enforce(["придут$", "придёт$", "приду$"], ["кел"]));
term("rsvp", "не придут", "келмейді", "not going");
term("rsvp", "думают (статус)", "ойлануда", "maybe", enforce(["думают$", "думает$"], ["ойлан"]));
term("rsvp", "Думаю (мой ответ)", "Ойланып жүрмін", "Maybe (my reply)", enforce(["думаю$", "думаешь$"], ["ойлан"], {
  forbidden: ["Ойланудамын"],
  note: "Один вариант для кнопки ответа и для иллюстрации на главной.",
}));
term("rsvp", "Я приду", "Келемін", "I'm going");
term("rsvp", "Не смогу", "Келе алмаймын", "Can't make it");
term("rsvp", "Ты придёшь?", "Келесің бе?", "Are you coming?");
term("rsvp", "гости, которые придут", "келетіндер", "going (filter)");
term("rsvp", "будь первым", "бірінші болып жауап бер", "be the first");
term("rsvp", "подтвердить участие", "қатысуды растау", "confirm attendance");

// ── Деньги и Kaspi ─────────────────────────────────────────────────────────
term("money", "взнос", "жарна", "contribution", enforce(["взнос"], ["жарна"]));
term("money", "общий сбор", "ортақ жинақ", "group fund", enforce(["сбор$", "сбора$", "сбору$", "сборе$"], ["жина"]));
term("money", "собрать деньги", "ақша жинау", "collect money");
term("money", "собрано", "жиналды", "raised");
term("money", "перевод", "аударым", "transfer", enforce(["перевод", "перевед", "переводить"], ["аудар", "түскен"]));
term("money", "личный перевод", "жеке аударым", "personal transfer");
term("money", "реквизиты", "төлем деректері", "payment details", enforce(["реквизит"], ["төлем дерек", "деректер"]));
term("money", "оплата", "төлем", "payment", enforce(["оплат"], ["төле", "төлем"]));
term("money", "получатель", "алушы", "recipient", enforce(["получател"], ["алушы"]));
term("money", "сумма", "сома", "amount", enforce(["сумм"], ["сома", "сомас", "соман"]));
term("money", "номер телефона", "телефон нөмірі", "phone number", enforce(["номер"], ["нөмір"]));
term("money", "подарок", "сыйлық", "gift", enforce(["подар"], ["сыйлық"]));
term("money", "подтверждено", "расталды", "confirmed", enforce(["подтвер"], ["раста"]));
term("money", "ждёт подтверждения", "растауды күтіп тұр", "pending");
term("money", "отклонить", "қабылдамау", "reject", enforce(["отклон"], ["қабылдама"]));
term("money", "наличные", "қолма-қол ақша", "cash");
term("money", "доля", "үлес", "share of the cost");
term("money", "оплата картой", "картамен төлеу", "card payment");
term("money", "тестовая оплата", "тест төлем", "test payment");
term("money", "деньги не списываются", "ақша шешілмейді", "you won't be charged");
term("money", "пробный взнос", "сынақ жарнасы", "trial contribution", enforce(["пробн"], ["сынақ"]));
term("money", "бюджет на человека", "бір адамға шамамен", "per person");
term("money", "тенге", "теңге", "tenge", { note: "Символ ₸ ставится после числа через пробел: 5 000 ₸." });

// ── Аккаунт ────────────────────────────────────────────────────────────────
term("account", "пароль", "құпиясөз", "password", enforce(["пароль", "пароля"], ["құпиясөз"], { forbidden: ["пароль"] }));
term("account", "почта", "электрондық пошта", "email", enforce(["почт"], ["пошта"]));
term("account", "войти", "кіру", "sign in", enforce(["войти$", "войди$", "вход$", "входа$"], ["кір"]));
term("account", "выйти", "шығу", "sign out");
term("account", "регистрация", "тіркелу", "sign up", enforce(["регистрац", "зарегистр"], ["тіркел"]));
term("account", "аккаунт", "аккаунт", "account", { loanword: true });
term("account", "база данных", "дерекқор", "database");
term("account", "ключ", "кілт", "key");
term("account", "миграция", "миграция", "migration", { loanword: true });
term("account", "письмо", "хат", "e-mail message", enforce(["письм", "писем"], ["хат"]));
term("account", "вход по ссылке", "сілтемемен кіру", "sign in with link");

// ── Интерфейс ──────────────────────────────────────────────────────────────
term("ui", "сохранить", "сақтау", "save", enforce(["сохран"], ["сақта"]));
term("ui", "скопировать", "көшіру", "copy", enforce(["скопир", "копир"], ["көшір"]));
term("ui", "удалить", "өшіру", "delete", enforce(["удалить$", "удалил$", "удалите$"], ["өшір"]));
term("ui", "отменить", "болдырмау", "cancel", enforce(["отмен"], ["болдырма", "бас тарт"]));
term("ui", "поделиться", "бөлісу", "share", enforce(["подели"], ["бөліс"]));
term("ui", "добавить", "қосу", "add");
term("ui", "назад", "артқа", "back");
term("ui", "продолжить", "жалғастыру", "continue");
term("ui", "готово", "дайын", "done");
term("ui", "главная", "басты бет", "home");
term("ui", "меню", "мәзір", "menu");
term("ui", "поле формы", "өріс", "field");
term("ui", "форма", "форма", "form", { loanword: true });
term("ui", "кнопка", "түйме", "button");
term("ui", "фильтр", "сүзгі", "filter");
term("ui", "язык сайта", "сайт тілі", "site language");
term("ui", "показать", "көрсету", "show");
term("ui", "скрыть", "жасыру", "hide");
term("ui", "обновить страницу", "бетті жаңарту", "refresh the page");
term("ui", "попробуй ещё раз", "қайталап көр", "try again");
term("ui", "не получилось", "мүмкін болмады", "couldn't", { note: "Для ошибок: «… мүмкін болмады»." });
term("ui", "необязательно", "міндетті емес", "optional");
term("ui", "через запятую", "үтір арқылы", "comma-separated");
term("ui", "статистика", "статистика", "statistics", { loanword: true });
term("ui", "иллюстрация", "сурет", "illustration", enforce(["иллюстрац"], ["сурет"]));
term("ui", "приложение", "қолданба", "app", enforce(["приложени"], ["қолданба"]));
term("ui", "мессенджер", "мессенджер", "messenger", { loanword: true });
term("ui", "интернет", "интернет", "internet", { loanword: true });
term("ui", "глоссарий", "глоссарий", "glossary", { loanword: true });
term("ui", "код", "код", "code", { loanword: true });
term("ui", "карта (на карте)", "карта", "map", { loanword: true });
term("ui", "Сделано в Let's meet!", "Let's meet! арқылы жасалған", "Made with Let's meet!", {
  note: "Казахский — язык с послелогами: название сервиса стоит перед «арқылы».",
});

// ── Форматы встреч ─────────────────────────────────────────────────────────
term("kinds", "день рождения", "туған күн", "birthday", enforce(["рождени"], ["туған күн"]));
term("kinds", "вечеринка", "кеш", "party", enforce(["вечеринк"], ["кеш"]));
term("kinds", "выезд на природу", "табиғатқа шығу", "outdoor trip", enforce(["природ"], ["табиғат"]));
term("kinds", "книжный клуб", "кітап клубы", "book club", enforce(["книжн"], ["кітап"]));
term("kinds", "пробежка", "жүгіру", "run", enforce(["пробежк"], ["жүгіру"]));
term("kinds", "настольные игры", "үстел ойындары", "board games", enforce(["настольн"], ["үстел ойын"]));
term("kinds", "тимбилдинг", "тимбилдинг", "team building", {
  loanword: true,
  status: "review",
  note: "Альтернатива: «командалық іс-шара». Нужен выбор носителя языка.",
});
term("kinds", "формат встречи", "кездесу түрі", "event type");

// ── Площадки ───────────────────────────────────────────────────────────────
term("venues", "площадка", "орын", "venue", enforce(["площадк"], ["орын", "орн", "алаң"]));
term("venues", "коворкинг", "коворкинг", "coworking", { loanword: true });
term("venues", "лофт", "лофт", "loft", { loanword: true });
term("venues", "библиотека", "кітапхана", "library", enforce(["библиотек"], ["кітапхана"]));
term("venues", "кафе", "кафе", "cafe", { loanword: true });
term("venues", "ресторан", "мейрамхана", "restaurant", enforce(["ресторан"], ["мейрамхана"]));
term("venues", "парк", "саябақ", "park", enforce(["парк$", "парке$", "парка$"], ["саябақ"]));
term("venues", "набережная", "жағалау", "embankment", enforce(["набережн"], ["жағалау"]));
term("venues", "антикафе", "антикафе", "anti-café", { loanword: true });
term("venues", "боулинг", "боулинг", "bowling alley", { loanword: true });
term("venues", "кинотеатр", "кинотеатр", "cinema", { loanword: true });
term("venues", "театр", "театр", "theatre", { loanword: true });
term("venues", "стадион", "стадион", "stadium", { loanword: true });
term("venues", "бассейн", "бассейн", "swimming pool", { loanword: true });
term("venues", "скалодром", "скалодром", "climbing gym", { loanword: true });
term("venues", "вокзал", "вокзал", "train station", { loanword: true });
term("venues", "пикник-зона", "пикник аймағы", "picnic area");
term("venues", "спортивная площадка", "спорт алаңы", "sports ground");
term("venues", "улица", "көшесі", "street", { note: "Порядок: «Абай көшесі, 10», не «ул. Абая»." });

// ── Что принести ───────────────────────────────────────────────────────────
term("items", "торт", "торт", "cake", { loanword: true });
term("items", "свечи", "шамдар", "candles");
term("items", "воздушные шары", "әуе шарлары", "balloons");
term("items", "гирлянды", "гирляндалар", "garlands");
term("items", "напитки", "сусындар", "drinks");
term("items", "колонка", "дыбыс зорайтқыш", "speaker", {
  status: "review",
  note: "Разговорное «колонка» тоже понятно. Проверить у носителя языка.",
});
term("items", "палатка", "шатыр", "tent");
term("items", "мангал", "мангал", "grill", { loanword: true });
term("items", "костёр", "алау", "campfire");
term("items", "плед", "жамылғы", "blanket");
term("items", "вода", "су", "water");
term("items", "перекус", "тіскебасар", "snacks");
term("items", "лёд", "мұз", "ice");
term("items", "открытка", "құттықтау ашықхаты", "greeting card");
term("items", "закладки", "бетбелгілер", "bookmarks");
term("items", "удобная обувь", "ыңғайлы аяқ киім", "comfortable shoes");
term("items", "яркая одежда", "ашық түсті киім", "bright clothes");

// ── Время ──────────────────────────────────────────────────────────────────
term("time", "сегодня", "бүгін", "today");
term("time", "завтра", "ертең", "tomorrow");
term("time", "через N дней", "N күннен кейін", "in N days");
term("time", "уже прошла", "өтіп кетті", "past");
term("time", "понедельник · Пн", "дүйсенбі · Дс", "Monday · Mon");
term("time", "вторник · Вт", "сейсенбі · Сс", "Tuesday · Tue");
term("time", "среда · Ср", "сәрсенбі · Ср", "Wednesday · Wed");
term("time", "четверг · Чт", "бейсенбі · Бс", "Thursday · Thu");
term("time", "пятница · Пт", "жұма · Жм", "Friday · Fri");
term("time", "суббота · Сб", "сенбі · Сн", "Saturday · Sat");
term("time", "воскресенье · Вс", "жексенбі · Жс", "Sunday · Sun");
term("time", "январь", "қаңтар", "January");
term("time", "февраль", "ақпан", "February");
term("time", "март", "наурыз", "March");
term("time", "апрель", "сәуір", "April");
term("time", "май", "мамыр", "May");
term("time", "июнь", "маусым", "June");
term("time", "июль", "шілде", "July");
term("time", "август", "тамыз", "August");
term("time", "сентябрь", "қыркүйек", "September");
term("time", "октябрь", "қазан", "October");
term("time", "ноябрь", "қараша", "November");
term("time", "декабрь", "желтоқсан", "December");
term("time", "по времени Алматы", "Алматы уақытымен", "Almaty time");

// ── ИИ ─────────────────────────────────────────────────────────────────────
term("ai", "ИИ", "ЖИ", "AI", enforce(["ии$"], ["жи$"], {
  forbidden: ["ИИ"],
  note: "ЖИ — жасанды интеллект.",
}));
term("ai", "ИИ-агент", "ЖИ агенті", "AI agent", enforce(["агент"], ["агент"]));
term("ai", "план", "жоспар", "plan", enforce(["план$", "плана$", "планом$"], ["жоспар"]));
term("ai", "шаблон", "үлгі", "template", enforce(["шаблон"], ["үлгі"]));
term("ai", "прогноз", "болжам", "forecast", enforce(["прогноз"], ["болжам"]));
term("ai", "запрос", "сұрау", "request", enforce(["запрос"], ["сұра"]));
term("ai", "ориентир", "шамамен", "estimate");
term("ai", "предложение", "ұсыныс", "suggestion");
term("ai", "участник", "қатысушы", "participant");
term("ai", "сотрудники офиса", "кеңсе қызметкерлері", "office staff");

export const GLOSSARY: readonly GlossaryTerm[] = list;

export const LOANWORDS: readonly string[] = list
  .filter(t => t.loanword)
  .map(t => t.kk.toLowerCase());
