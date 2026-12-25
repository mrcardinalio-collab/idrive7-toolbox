'use strict';
/**
 * texts.js - the app's words in Romanian, English and Russian, switched at run time by the "language" setting.
 *
 *   const T = require('./texts');
 *   T.tr('ro', 'Feels like')           -> 'Se simte ca'
 *   T.weather('en', 61)                -> 'Light rain'
 *   T.day('ro', 0), T.dayShort('ro', 0) -> 'Duminică', 'Dum'
 *
 * Every string the app draws goes through here; the kit's own i18n (fixed at build time) stays English,
 * so the canvas is told to draw these as they are ({ literal: true }).
 */

const RO = {
    'Now': 'Acum',
    'Hourly': 'Pe ore',
    '7 days': '7 zile',
    'Feels like': 'Se simte ca',
    'Feels': 'Se simte',   // short, for the widget's merged cell row
    'Feel': 'Se simte',
    'Humidity': 'Umiditate',
    'Wind': 'Vânt',
    'Gusts': 'Rafale',
    'Precipitation': 'Precipitații',
    'Pressure': 'Presiune',
    'UV index': 'Indice UV',
    'Sunrise': 'Răsărit',
    'Sunset': 'Apus',
    'Cloud cover': 'Nori',
    'Today': 'Azi',
    'Tomorrow': 'Mâine',
    'Updated': 'Actualizat',
    'Updating...': 'Se actualizează...',
    'Waiting for internet...': 'Se așteaptă internetul...',
    'No internet: showing the last forecast': 'Fără internet: ultima prognoză salvată',
    'No internet yet': 'Încă nu există internet',
    'No forecast yet': 'Încă nu există prognoză',
    'Install mgu-uplink and connect the car to the internet': 'Instalează mgu-uplink și conectează mașina la internet',
    'Car GPS': 'GPS mașină',
    'NO INTERNET': 'FĂRĂ INTERNET',
    'Weather': 'Погода',
    'no internet': 'fără internet',
    'Last GPS position': 'Ultima poziție GPS',
    'Fixed city': 'Oraș fix',
    'Searching for GPS...': 'Se caută GPS...',
    'no GPS fix, using': 'fără GPS, folosesc',
    'Refresh': 'Actualizează',
    'Next page': 'Pagina următoare',
    'Settings': 'Setări',
    'Report': 'Raport',
    'Temperature': 'Temperatură',
    'Chance of rain': 'Șanse de ploaie',
    'Next 24 hours': 'Următoarele 24 de ore',
    'min': 'min',
    'max': 'max',
    'Outside (car)': 'Afară (mașină)',
    'Data: Open-Meteo.com (CC BY 4.0)': 'Date: Open-Meteo.com (CC BY 4.0)',
    'Place names: OpenStreetMap': 'Nume locuri: OpenStreetMap',
    'ago': 'în urmă',
    'just now': 'chiar acum',
    'Demo data': 'Date demo',
};

// РУССКИЙ (added)
const RU = {
        "Now": "Сейчас",
        "Hourly": "По часам",
        "7 days": "7 дней",
        "Feels like": "Ощущается как",
        "Feels": "Ощущ. как",   // short, for the widget's merged cell row; «Ощ.» on frost (see main.js)
        "Feel": "Ощ. как",
        "Humidity": "Влажность",
        "Wind": "Ветер",
        "Gusts": "Порывы",
        "Precipitation": "Осадки",
        "Pressure": "Давление",
        "UV index": "УФ-индекс",
        "Sunrise": "Восход",
        "Sunset": "Закат",
        "Cloud cover": "Облачность",
        "Today": "Сегодня",
        "Tomorrow": "Завтра",
        "Updated": "Обновлено",
        "Updating...": "Обновление...",
        "Waiting for internet...": "Ждём интернет...",
        "No internet: showing the last forecast": "Нет интернета: показан последний прогноз",
        "No internet yet": "Интернета пока нет",
        "No forecast yet": "Прогноза пока нет",
        "Install mgu-uplink and connect the car to the internet": "Установите mgu-uplink и подключите машину к интернету",
        "Car GPS": "GPS машины",
        "NO INTERNET": "НЕТ ИНТЕРНЕТА",
        "Weather": "Погода",
        "no internet": "нет интернета",
        "Last GPS position": "Последняя позиция GPS",
        "Fixed city": "Выбранный город",
        "Searching for GPS...": "Ищем GPS...",
        "no GPS fix, using": "нет GPS, беру",
        "Refresh": "Обновить",
        "Next page": "Следующая страница",
        "Settings": "Настройки",
        "Report": "Отчёт",
        "Temperature": "Температура",
        "Chance of rain": "Вероятность дождя",
        "Next 24 hours": "Ближайшие 24 часа",
        "min": "мин",
        "max": "макс",
        "Outside (car)": "Снаружи (машина)",
        "Data: Open-Meteo.com (CC BY 4.0)": "Данные: Open-Meteo.com (CC BY 4.0)",
        "Place names: OpenStreetMap": "Названия мест: OpenStreetMap",
        "ago": "назад",
        "just now": "только что",
        "Demo data": "Демо-данные"
    };

// WMO weather interpretation codes (Open-Meteo "weather_code")
const WMO = {
    0: ['Clear sky', 'Senin', 'Ясно'],
    1: ['Mainly clear', 'Predominant senin', 'В основном ясно'],
    2: ['Partly cloudy', 'Parțial înnorat', 'Переменная облачность'],
    3: ['Overcast', 'Înnorat', 'Пасмурно'],
    45: ['Fog', 'Ceață', 'Туман'],
    48: ['Freezing fog', 'Ceață cu chiciură', 'Туман с изморозью'],
    51: ['Light drizzle', 'Burniță slabă', 'Морось слабая'],
    53: ['Drizzle', 'Burniță', 'Морось'],
    55: ['Heavy drizzle', 'Burniță densă', 'Морось сильная'],
    56: ['Freezing drizzle', 'Burniță care îngheață', 'Ледяная морось'],
    57: ['Freezing drizzle', 'Burniță care îngheață', 'Ледяная морось'],
    61: ['Light rain', 'Ploaie slabă', 'Слабый дождь'],
    63: ['Rain', 'Ploaie', 'Дождь'],
    65: ['Heavy rain', 'Ploaie puternică', 'Сильный дождь'],
    66: ['Freezing rain', 'Ploaie care îngheață', 'Ледяной дождь'],
    67: ['Freezing rain', 'Ploaie care îngheață', 'Ледяной дождь'],
    71: ['Light snow', 'Ninsoare slabă', 'Слабый снег'],
    73: ['Snow', 'Ninsoare', 'Снег'],
    75: ['Heavy snow', 'Ninsoare abundentă', 'Сильный снег'],
    77: ['Snow grains', 'Grăunțe de zăpadă', 'Снежные зёрна'],
    80: ['Light showers', 'Averse slabe', 'Слабые ливни'],
    81: ['Showers', 'Averse', 'Ливни'],
    82: ['Violent showers', 'Averse violente', 'Сильные ливни'],
    85: ['Snow showers', 'Averse de ninsoare', 'Снежные ливни'],
    86: ['Heavy snow showers', 'Averse puternice de ninsoare', 'Сильные снежные ливни'],
    95: ['Thunderstorm', 'Furtună', 'Гроза'],
    96: ['Thunderstorm, hail', 'Furtună cu grindină', 'Гроза с градом'],
    99: ['Thunderstorm, hail', 'Furtună cu grindină', 'Гроза с градом'],
};

const DAYS = {
    en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    ro: ['Duminică', 'Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă'],
    ru: ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"],
}
const DAYS_SHORT = {
    en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    ro: ['Dum', 'Lun', 'Mar', 'Mie', 'Joi', 'Vin', 'Sâm'],
    ru: ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"],
}
const MONTHS_SHORT = {
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    ro: ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'nov', 'dec'],
    ru: ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
}
// WMO codes, SHORT forms for the widget's native cells: the cell clips a long line
// (measured on the car: ~31 glyphs fit), so condition words are kept to ~10 glyphs
// and the «макс … мин …» tail always fits.
const WMO_SHORT = {
    0: ['Clear', 'Senin', 'Ясно'],
    1: ['Mostly clear', 'Pred. senin', 'Малооблачно'],
    2: ['Partly sunny', 'Nori răzleți', 'Облачно'],
    3: ['Overcast', 'Înnorat', 'Пасмурно'],
    45: ['Fog', 'Ceață', 'Туман'],
    48: ['Freezing fog', 'Chiciură', 'Туман'],
    51: ['Drizzle', 'Burniță', 'Морось'],
    53: ['Drizzle', 'Burniță', 'Морось'],
    55: ['Drizzle', 'Burniță', 'Морось'],
    56: ['Ice drizzle', 'Lapoviță', 'Гололёд'],
    57: ['Ice drizzle', 'Lapoviță', 'Гололёд'],
    61: ['Light rain', 'Ploaie', 'Дождь'],
    63: ['Rain', 'Ploaie', 'Дождь'],
    65: ['Heavy rain', 'Torenți', 'Ливень'],
    66: ['Ice rain', 'Gheață', 'Гололёд'],
    67: ['Ice rain', 'Gheață', 'Гололёд'],
    71: ['Light snow', 'Ninsoare', 'Снег'],
    73: ['Snow', 'Ninsoare', 'Снег'],
    75: ['Heavy snow', 'Ninsoare', 'Снегопад'],
    77: ['Snow grains', 'Zăpadă', 'Снег'],
    80: ['Light showers', 'Averse', 'Ливни'],
    81: ['Showers', 'Averse', 'Ливни'],
    82: ['Showers', 'Averse', 'Ливень'],
    85: ['Snow showers', 'Ninsoare', 'Снегопад'],
    86: ['Snow showers', 'Ninsoare', 'Снегопад'],
    95: ['Thunderstorm', 'Furtună', 'Гроза'],
    96: ['Thunderstorm', 'Furtună', 'Гроза'],
    99: ['Thunderstorm', 'Furtună', 'Гроза'],
};

// compass points, from north clockwise
const COMPASS = {
    en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
    ro: ['N', 'NE', 'E', 'SE', 'S', 'SV', 'V', 'NV'],
    ru: ["С", "СВ", "В", "ЮВ", "Ю", "ЮЗ", "З", "СЗ"],
}

const lang = (l) => (l === 'en' ? 'en' : l === 'ru' ? 'ru' : 'ro');

function tr(l, s) { const d = lang(l) === 'ru' ? RU : RO;
    return lang(l) !== 'en' && Object.prototype.hasOwnProperty.call(d, s) ? d[s] : s; }
function weather(l, code) {
    const w = WMO[code];
    if (!w) return code == null ? '--' : (lang(l) === 'ru' ? 'Код ' : lang(l) === 'ro' ? 'Cod ' : 'Code ') + code;
    return w[lang(l) === 'en' ? 0 : lang(l) === 'ru' ? 2 : 1];
}
function weatherShort(l, code) {
    const w = WMO_SHORT[code] || WMO[code];
    if (!w) return code == null ? '--' : (lang(l) === 'ru' ? 'Код ' : lang(l) === 'ro' ? 'Cod ' : 'Code ') + code;
    return w[lang(l) === 'en' ? 0 : lang(l) === 'ru' ? 2 : 1];
}
function day(l, i) { return DAYS[lang(l)][i]; }
function dayShort(l, i) { return DAYS_SHORT[lang(l)][i]; }
function monthShort(l, i) { return MONTHS_SHORT[lang(l)][i]; }
function compass(l, deg) {
    if (deg == null || !isFinite(deg)) return '';
    return COMPASS[lang(l)][Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

module.exports = { tr, weather, weatherShort, day, dayShort, monthShort, compass, RO, WMO, WMO_SHORT };
