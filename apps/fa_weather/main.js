'use strict';
/**
 * Погода / Weather - the forecast where the car is, on the central display and as a home-screen widget.
 *
 *   Now      the weather now: symbol, temperature, feels like, today's high and low, humidity, wind and gusts,
 *            precipitation, pressure, cloud cover, UV index, sunrise and sunset, and the car's own outside
 *            temperature next to it
 *   Hourly   the next 24 hours: every second hour with its symbol, temperature and chance of rain, under them
 *            the temperature as a line and the chance of rain as bars, hour by hour
 *   7 days   each day's symbol, high and low, chance and amount of rain, strongest wind
 *   Widget   (home screen) place, symbol, temperature, words, high / low, the next hours
 *
 * Where: the car's GPS (navigation.positioning.Positioning, gps.js), else the last position it had, else the city
 * chosen in Settings; or always a fixed city. Romanian, English or Russian (Settings, switched at once).
 * Data: Open-Meteo (CC BY 4.0, free, no key) and OpenStreetMap Nominatim for the place's name by
 * default; with keys in apps/fa_weather/keys.js - the Yandex Weather API and the Yandex Geocoder
 * instead (weather.js), over the internet
 * the MGU Store's mgu-uplink gives the app. Without it the last forecast stays on screen, with its age.
 */
const mgu = require('./kit/mgu');
const G = require('./kit/gauges');
const { ScaledCanvas, withAlpha } = require('./kit/canvas');
const T = require('./texts');
const icons = require('./icons');
const W8 = require('./weather');
const { Gps } = require('./gps');
const sample = require('./sample');
let KEYS = {};                               // the Yandex API keys, apps/fa_weather/keys.js
try { KEYS = require('./keys'); } catch (e) { KEYS = {}; }

const W = 1600, H = 520, TOP = 44;
const PAGES = ['Now', 'Hourly', '7 days'];
const L = { literal: true };
const LB = { literal: true, font: 'bold' };
const RETRY_MS = [60e3, 120e3, 300e3, 600e3];     // after a failed update: try again after 1, 2, 5, then every 10 min
const MOVED_KM = 8;                              // the forecast follows the car once it is this far from where it was for
const CITIES = {
    yalta: ['Ялта', 44.4987, 34.1663], simferopol: ['Симферополь', 44.9521, 34.1029], sevastopol: ['Севастополь', 44.6175, 33.5257],
    alushta: ['Алушта', 44.6791, 34.4106], sudak: ['Судак', 44.8468, 34.9747], feodosia: ['Феодосия', 45.028, 35.3817],
    evpatoria: ['Евпатория', 45.1902, 33.3625], kerch: ['Керчь', 45.356, 36.4673], bakhchisaray: ['Бахчисарай', 44.7513, 33.8598],
    // Центральный ФО
    'Москва': ['Москва', 55.752, 37.6178], 'Балашиха': ['Балашиха', 55.7948, 37.9479], 'Химки': ['Химки', 55.9001, 37.4285],
    'Подольск': ['Подольск', 55.4242, 37.5547], 'Королёв': ['Королёв', 55.9142, 37.8256], 'Мытищи': ['Мытищи', 55.911, 37.7296],
    'Люберцы': ['Люберцы', 55.6772, 37.8932], 'Красногорск': ['Красногорск', 55.819, 37.3298], 'Одинцово': ['Одинцово', 55.6698, 37.2772],
    'Сергиев Посад': ['Сергиев Посад', 56.312, 38.1387], 'Раменское': ['Раменское', 55.5634, 38.2415], 'Домодедово': ['Домодедово', 55.4422, 37.7537],
    'Электросталь': ['Электросталь', 55.7865, 38.4571], 'Щёлково': ['Щёлково', 55.925, 37.9722], 'Серпухов': ['Серпухов', 54.9198, 37.4162],
    'Коломна': ['Коломна', 55.0711, 38.784], 'Долгопрудный': ['Долгопрудный', 55.9496, 37.5018], 'Реутов': ['Реутов', 55.7627, 37.863],
    'Пушкино': ['Пушкино', 55.9946, 37.829], 'Жуковский': ['Жуковский', 55.5953, 38.1203], 'Орехово-Зуево': ['Орехово-Зуево', 55.8124, 38.9915],
    'Видное': ['Видное', 55.5523, 37.7088], 'Ногинск': ['Ногинск', 55.8649, 38.4485], 'Тверь': ['Тверь', 56.8584, 35.9006],
    'Калязин': ['Калязин', 57.2398, 37.8329], 'Ржев': ['Ржев', 56.2629, 34.3289], 'Вышний Волочёк': ['Вышний Волочёк', 57.5888, 34.5685],
    'Торжок': ['Торжок', 57.0436, 34.9622], 'Ярославль': ['Ярославль', 57.6299, 39.8737], 'Рыбинск': ['Рыбинск', 58.0456, 38.8381],
    'Тутаев': ['Тутаев', 57.8729, 39.5297], 'Переславль-Залесский': ['Переславль-Залесский', 56.7391, 38.8597], 'Владимир': ['Владимир', 56.1385, 40.3998],
    'Муром': ['Муром', 55.5685, 42.0239], 'Ковров': ['Ковров', 56.3575, 41.3189], 'Рязань': ['Рязань', 54.627, 39.7041],
    'Касимов': ['Касимов', 54.9438, 41.4034], 'Скопин': ['Скопин', 53.825, 39.5531], 'Белгород': ['Белгород', 50.6034, 36.5809],
    'Старый Оскол': ['Старый Оскол', 51.3025, 37.8461], 'Губкин': ['Губкин', 51.2837, 37.5351], 'Брянск': ['Брянск', 53.271, 34.3214],
    'Клинцы': ['Клинцы', 52.7603, 32.239], 'Новозыбков': ['Новозыбков', 52.5371, 31.9366], 'Воронеж': ['Воронеж', 51.6683, 39.192],
    'Борисоглебск': ['Борисоглебск', 51.3689, 42.098], 'Россошь': ['Россошь', 51.1209, 38.5116], 'Лиски': ['Лиски', 50.9824, 39.504],
    'Иваново': ['Иваново', 56.9999, 40.9726], 'Кинешма': ['Кинешма', 57.4367, 42.1277], 'Шуя': ['Шуя', 56.8486, 41.3869],
    'Калуга': ['Калуга', 54.5306, 36.27], 'Обнинск': ['Обнинск', 55.1099, 36.6124], 'Людиново': ['Людиново', 53.8664, 34.4478],
    'Кострома': ['Кострома', 57.7664, 40.9283], 'Буй': ['Буй', 58.4796, 41.5359], 'Курск': ['Курск', 51.7269, 36.1846],
    'Железногорск (Курская область)': ['Железногорск', 52.342, 35.3592], 'Курчатов': ['Курчатов', 51.6536, 35.6865], 'Липецк': ['Липецк', 52.5876, 39.5515],
    'Елец': ['Елец', 52.6144, 38.5093], 'Орёл': ['Орёл', 52.9688, 36.0791], 'Ливны': ['Ливны', 52.4243, 37.5996],
    'Смоленск': ['Смоленск', 54.7783, 32.0509], 'Вязьма': ['Вязьма', 55.21, 34.297], 'Рославль': ['Рославль', 53.9539, 32.8641],
    'Тамбов': ['Тамбов', 52.7363, 41.441], 'Мичуринск': ['Мичуринск', 52.9076, 40.4823], 'Моршанск': ['Моршанск', 53.4432, 41.8106],
    'Тула': ['Тула', 54.1961, 37.6182], 'Новомосковск': ['Новомосковск', 54.011, 38.2908], 'Алексин': ['Алексин', 54.5048, 37.067],
    'Узловая': ['Узловая', 53.9839, 38.1598],
    // Северо-Западный ФО
    'Санкт-Петербург': ['Санкт-Петербург', 59.9386, 30.3141], 'Выборг': ['Выборг', 60.7076, 28.7528], 'Гатчина': ['Гатчина', 59.5764, 30.1283],
    'Всеволожск': ['Всеволожск', 60.0151, 30.6731], 'Тихвин': ['Тихвин', 59.6392, 33.5256], 'Волхов': ['Волхов', 59.9233, 32.3397],
    'Колпино': ['Колпино', 59.7507, 30.5886], 'Пушкин': ['Пушкин', 59.7142, 30.3964], 'Павловск': ['Павловск', 59.6833, 30.4347],
    'Калининград': ['Калининград', 54.7064, 20.511], 'Советск': ['Советск', 55.0839, 21.8785], 'Черняховск': ['Черняховск', 54.6335, 21.8156],
    'Архангельск': ['Архангельск', 64.5461, 40.5518], 'Северодвинск': ['Северодвинск', 64.5583, 39.8297], 'Новодвинск': ['Новодвинск', 64.4164, 40.8167],
    'Котлас': ['Котлас', 61.2566, 46.6537], 'Вологда': ['Вологда', 59.2239, 39.884], 'Череповец': ['Череповец', 59.1333, 37.9],
    'Сокол': ['Сокол', 59.4617, 40.1206], 'Мурманск': ['Мурманск', 68.9707, 33.075], 'Апатиты': ['Апатиты', 67.5827, 33.4134],
    'Североморск': ['Североморск', 69.0694, 33.4081], 'Мончегорск': ['Мончегорск', 67.9397, 32.8739], 'Великий Новгород': ['Великий Новгород', 58.5213, 31.271],
    'Старая Русса': ['Старая Русса', 57.9962, 31.36], 'Боровичи': ['Боровичи', 58.3942, 33.9186], 'Псков': ['Псков', 57.8192, 28.3318],
    'Великие Луки': ['Великие Луки', 56.3406, 30.5438], 'Петрозаводск': ['Петрозаводск', 61.7849, 34.3469], 'Сортавала': ['Сортавала', 61.7123, 30.7095],
    'Костомукша': ['Костомукша', 64.571, 30.5767], 'Сыктывкар': ['Сыктывкар', 61.6639, 50.8163], 'Ухта': ['Ухта', 63.569, 53.6914],
    'Воркута': ['Воркута', 67.5087, 64.0667], 'Усинск': ['Усинск', 66.0087, 57.5305],
    // Южный ФО
    'Ростов-на-Дону': ['Ростов-на-Дону', 47.22, 39.7077], 'Таганрог': ['Таганрог', 47.2363, 38.9053], 'Новочеркасск': ['Новочеркасск', 47.4222, 40.0937],
    'Батайск': ['Батайск', 47.1375, 39.7571], 'Шахты': ['Шахты', 47.7192, 40.216], 'Волгодонск': ['Волгодонск', 47.5114, 42.1527],
    'Новошахтинск': ['Новошахтинск', 47.7604, 39.9333], 'Краснодар': ['Краснодар', 45.0453, 38.9818], 'Сочи': ['Сочи', 43.597, 39.7248],
    'Новороссийск': ['Новороссийск', 44.7319, 37.7618], 'Армавир': ['Армавир', 44.9985, 41.1147], 'Анапа': ['Анапа', 44.895, 37.3162],
    'Геленджик': ['Геленджик', 44.5801, 38.0665], 'Волгоград': ['Волгоград', 48.7138, 44.4976], 'Волжский': ['Волжский', 48.7858, 44.7797],
    'Камышин': ['Камышин', 50.0885, 45.4128], 'Михайловка': ['Михайловка', 50.0619, 43.2334], 'Фролово': ['Фролово', 49.7688, 43.6542],
    'Урюпинск': ['Урюпинск', 50.806, 42.0092], 'Астрахань': ['Астрахань', 46.3497, 48.0408], 'Ахтубинск': ['Ахтубинск', 48.2834, 46.1652],
    'Знаменск': ['Знаменск', 48.5842, 45.7338], 'Элиста': ['Элиста', 46.3079, 44.2554], 'Лагань': ['Лагань', 45.3918, 47.3645],
    // Северо-Кавказский ФО
    'Ставрополь': ['Ставрополь', 45.0344, 41.9642], 'Пятигорск': ['Пятигорск', 44.05, 43.0504], 'Кисловодск': ['Кисловодск', 43.9133, 42.7208],
    'Ессентуки': ['Ессентуки', 44.0483, 42.8564], 'Невинномысск': ['Невинномысск', 44.6333, 41.9444], 'Михайловск': ['Михайловск', 45.131, 42.027],
    'Минеральные Воды': ['Минеральные Воды', 44.2103, 43.1353], 'Георгиевск': ['Георгиевск', 44.1494, 43.4702], 'Грозный': ['Грозный', 43.312, 45.6889],
    'Аргун': ['Аргун', 43.2929, 45.8669], 'Гудермес': ['Гудермес', 43.3508, 46.1009], 'Урус-Мартан': ['Урус-Мартан', 43.1305, 45.5379],
    'Шали': ['Шали', 43.1481, 45.9019], 'Махачкала': ['Махачкала', 42.9778, 47.5003], 'Хасавюрт': ['Хасавюрт', 43.2487, 46.5857],
    'Дербент': ['Дербент', 42.0662, 48.2876], 'Каспийск': ['Каспийск', 42.8817, 47.6392], 'Буйнакск': ['Буйнакск', 42.818, 47.1268],
    'Кизляр': ['Кизляр', 43.8469, 46.7098], 'Нальчик': ['Нальчик', 43.4981, 43.6189], 'Прохладный': ['Прохладный', 43.7574, 44.0297],
    'Баксан': ['Баксан', 43.6837, 43.5351], 'Нарткала': ['Нарткала', 43.5544, 43.855], 'Владикавказ': ['Владикавказ', 43.041, 44.6699],
    'Моздок': ['Моздок', 43.7398, 44.6516], 'Беслан': ['Беслан', 43.1928, 44.5327], 'Черкесск': ['Черкесск', 44.2238, 42.0462],
    'Усть-Джегута': ['Усть-Джегута', 44.0834, 41.9763], 'Карачаевск': ['Карачаевск', 43.7723, 41.9137], 'Магас': ['Магас', 43.2226, 44.7726],
    'Назрань': ['Назрань', 43.226, 44.7732], 'Малгобек': ['Малгобек', 43.5112, 44.5905], 'Карабулак': ['Карабулак', 43.3051, 44.8995],
    // Приволжский ФО
    'Казань': ['Казань', 55.7887, 49.1221], 'Набережные Челны': ['Набережные Челны', 55.7372, 52.4196], 'Нижнекамск': ['Нижнекамск', 55.6379, 51.815],
    'Альметьевск': ['Альметьевск', 54.904, 52.3179], 'Зеленодольск': ['Зеленодольск', 55.8438, 48.5178], 'Елабуга': ['Елабуга', 55.7623, 52.0442],
    'Бугульма': ['Бугульма', 54.5378, 52.7985], 'Уфа': ['Уфа', 54.7431, 55.9678], 'Стерлитамак': ['Стерлитамак', 53.6379, 55.9533],
    'Салават': ['Салават', 53.3828, 55.9109], 'Нефтекамск': ['Нефтекамск', 56.0888, 54.2638], 'Октябрьский': ['Октябрьский', 54.4815, 53.471],
    'Туймазы': ['Туймазы', 54.6064, 53.7118], 'Ишимбай': ['Ишимбай', 53.4477, 56.0387], 'Сибай': ['Сибай', 52.7179, 58.6667],
    'Самара': ['Самара', 53.2077, 50.1355], 'Тольятти': ['Тольятти', 53.5303, 49.3461], 'Сызрань': ['Сызрань', 53.1585, 48.4681],
    'Новокуйбышевск': ['Новокуйбышевск', 53.0971, 49.94], 'Чапаевск': ['Чапаевск', 52.9771, 49.7086], 'Жигулёвск': ['Жигулёвск', 53.4033, 49.5106],
    'Пермь': ['Пермь', 58.0105, 56.2502], 'Березники': ['Березники', 59.4091, 56.8204], 'Соликамск': ['Соликамск', 59.6669, 56.7427],
    'Чайковский': ['Чайковский', 56.7632, 54.1126], 'Лысьва': ['Лысьва', 58.1074, 57.8106], 'Кунгур': ['Кунгур', 57.4143, 56.9716],
    'Нижний Новгород': ['Нижний Новгород', 56.3287, 44.002], 'Дзержинск': ['Дзержинск', 56.2442, 43.4554], 'Арзамас': ['Арзамас', 55.3956, 43.8381],
    'Саров': ['Саров', 54.948, 43.3152], 'Бор': ['Бор', 56.3594, 44.073], 'Кстово': ['Кстово', 56.1475, 44.1987],
    'Саратов': ['Саратов', 51.5405, 45.9901], 'Энгельс': ['Энгельс', 51.4839, 46.1053], 'Балаково': ['Балаково', 52.0264, 47.7967],
    'Вольск': ['Вольск', 52.0417, 47.3827], 'Балашов': ['Балашов', 51.551, 43.1707], 'Ижевск': ['Ижевск', 56.8522, 53.1986],
    'Сарапул': ['Сарапул', 56.4763, 53.7978], 'Можга': ['Можга', 56.4458, 52.2156], 'Глазов': ['Глазов', 58.14, 52.6562],
    'Ульяновск': ['Ульяновск', 54.3282, 48.3866], 'Димитровград': ['Димитровград', 54.2139, 49.6184], 'Оренбург': ['Оренбург', 51.7671, 55.0988],
    'Орск': ['Орск', 51.2321, 58.488], 'Новотроицк': ['Новотроицк', 51.201, 58.3132], 'Бузулук': ['Бузулук', 52.7782, 52.2585],
    'Киров': ['Киров', 58.5981, 49.6578], 'Кирово-Чепецк': ['Кирово-Чепецк', 58.5509, 50.031], 'Слободской': ['Слободской', 58.7313, 50.1712],
    'Йошкар-Ола': ['Йошкар-Ола', 56.6388, 47.8908], 'Волжск': ['Волжск', 55.8666, 48.3593], 'Чебоксары': ['Чебоксары', 56.1322, 47.246],
    'Новочебоксарск': ['Новочебоксарск', 56.111, 47.4776], 'Канаш': ['Канаш', 55.5096, 47.4913], 'Пенза': ['Пенза', 53.1957, 45.0108],
    'Кузнецк': ['Кузнецк', 53.1168, 46.6004], 'Саранск': ['Саранск', 54.1848, 45.1717], 'Рузаевка': ['Рузаевка', 54.06, 44.949],
    // Уральский ФО
    'Екатеринбург': ['Екатеринбург', 56.8573, 60.6153], 'Нижний Тагил': ['Нижний Тагил', 57.9194, 59.965], 'Каменск-Уральский': ['Каменск-Уральский', 56.4063, 61.9335],
    'Первоуральск': ['Первоуральск', 56.9053, 59.9436], 'Серов': ['Серов', 59.5974, 60.5861], 'Асбест': ['Асбест', 57.0082, 61.4634],
    'Ревда': ['Ревда', 56.8024, 59.9377], 'Челябинск': ['Челябинск', 55.1611, 61.4288], 'Магнитогорск': ['Магнитогорск', 53.3981, 59.0066],
    'Златоуст': ['Златоуст', 55.1718, 59.6547], 'Миасс': ['Миасс', 55.0455, 60.1076], 'Копейск': ['Копейск', 55.1169, 61.6181],
    'Озёрск': ['Озёрск', 55.7556, 60.7028], 'Троицк': ['Троицк', 54.0922, 61.5676], 'Тюмень': ['Тюмень', 57.1522, 65.5272],
    'Тобольск': ['Тобольск', 58.1981, 68.2546], 'Ишим': ['Ишим', 56.1125, 69.4872], 'Заводоуковск': ['Заводоуковск', 56.5033, 66.5467],
    'Сургут': ['Сургут', 61.2576, 73.4177], 'Нижневартовск': ['Нижневартовск', 60.9344, 76.5531], 'Нефтеюганск': ['Нефтеюганск', 61.0998, 72.6035],
    'Ханты-Мансийск': ['Ханты-Мансийск', 61.0019, 69.0273], 'Нягань': ['Нягань', 62.1406, 65.3936], 'Новый Уренгой': ['Новый Уренгой', 66.0833, 76.6333],
    'Ноябрьск': ['Ноябрьск', 63.1931, 75.4373], 'Салехард': ['Салехард', 66.5337, 66.6095], 'Муравленко': ['Муравленко', 63.7898, 74.523],
    'Курган': ['Курган', 55.449, 65.3434], 'Шадринск': ['Шадринск', 56.0862, 63.6382],
    // Сибирский ФО
    'Новосибирск': ['Новосибирск', 55.0226, 82.9317], 'Бердск': ['Бердск', 54.7535, 83.0962], 'Искитим': ['Искитим', 54.6426, 83.3035],
    'Куйбышев': ['Куйбышев', 55.4478, 78.3191], 'Обь': ['Обь', 54.9888, 82.7134], 'Красноярск': ['Красноярск', 56.0374, 92.9314],
    'Норильск': ['Норильск', 69.3535, 88.2027], 'Ачинск': ['Ачинск', 56.2679, 90.5015], 'Канск': ['Канск', 56.2022, 95.7185],
    'Железногорск (Красноярский край)': ['Железногорск', 56.2511, 93.5314], 'Минусинск': ['Минусинск', 53.7012, 91.708], 'Зеленогорск': ['Зеленогорск', 56.1092, 94.587],
    'Кемерово': ['Кемерово', 55.3542, 86.1043], 'Новокузнецк': ['Новокузнецк', 53.7575, 87.136], 'Прокопьевск': ['Прокопьевск', 53.9152, 86.7189],
    'Междуреченск': ['Междуреченск', 53.6899, 88.0622], 'Ленинск-Кузнецкий': ['Ленинск-Кузнецкий', 54.6567, 86.1737], 'Киселёвск': ['Киселёвск', 53.99, 86.6621],
    'Юрга': ['Юрга', 55.7136, 84.9348], 'Анжеро-Судженск': ['Анжеро-Судженск', 56.0757, 86.0243], 'Иркутск': ['Иркутск', 52.2957, 104.2908],
    'Братск': ['Братск', 56.1325, 101.6142], 'Ангарск': ['Ангарск', 52.5597, 103.9141], 'Усолье-Сибирское': ['Усолье-Сибирское', 52.7519, 103.6453],
    'Усть-Илимск': ['Усть-Илимск', 58.0006, 102.6619], 'Шелехов': ['Шелехов', 52.2159, 104.0993], 'Томск': ['Томск', 56.5005, 84.9822],
    'Северск': ['Северск', 56.6006, 84.8864], 'Стрежевой': ['Стрежевой', 60.7333, 77.5889], 'Барнаул': ['Барнаул', 53.362, 83.7279],
    'Бийск': ['Бийск', 52.5342, 85.1966], 'Рубцовск': ['Рубцовск', 51.5147, 81.2061], 'Новоалтайск': ['Новоалтайск', 53.4143, 83.9411],
    'Заринск': ['Заринск', 53.7082, 84.9431], 'Горно-Алтайск': ['Горно-Алтайск', 51.9606, 85.9189], 'Абакан': ['Абакан', 53.7154, 91.4259],
    'Черногорск': ['Черногорск', 53.8288, 91.3095], 'Саяногорск': ['Саяногорск', 53.0998, 91.4074], 'Кызыл': ['Кызыл', 51.7111, 94.4378],
    'Ак-Довурак': ['Ак-Довурак', 51.1752, 90.5978], 'Улан-Удэ': ['Улан-Удэ', 51.8265, 107.5998], 'Северобайкальск': ['Северобайкальск', 55.6383, 109.3271],
    'Чита': ['Чита', 52.0431, 113.4917], 'Краснокаменск': ['Краснокаменск', 50.0928, 118.0322], 'Борзя': ['Борзя', 50.3914, 116.5336],
    // Дальневосточный ФО
    'Якутск': ['Якутск', 62.0311, 129.7229], 'Нерюнгри': ['Нерюнгри', 56.6584, 124.725], 'Мирный': ['Мирный', 62.5353, 113.9611],
    'Владивосток': ['Владивосток', 43.1056, 131.8735], 'Уссурийск': ['Уссурийск', 43.8047, 131.9573], 'Находка': ['Находка', 42.8436, 132.9183],
    'Артём': ['Артём', 43.3576, 132.1914], 'Спасск-Дальний': ['Спасск-Дальний', 44.6006, 132.8204], 'Хабаровск': ['Хабаровск', 48.462, 135.0971],
    'Комсомольск-на-Амуре': ['Комсомольск-на-Амуре', 50.5503, 137.01], 'Советская Гавань': ['Советская Гавань', 48.9721, 140.2888], 'Благовещенск': ['Благовещенск', 50.2759, 127.5264],
    'Белогорск': ['Белогорск', 50.9124, 128.5124], 'Свободный': ['Свободный', 51.375, 128.1401], 'Тында': ['Тында', 55.1494, 124.7368],
    'Южно-Сахалинск': ['Южно-Сахалинск', 46.9543, 142.7356], 'Корсаков': ['Корсаков', 46.6341, 142.7829], 'Холмск': ['Холмск', 47.0461, 142.0494],
    'Оха': ['Оха', 53.5949, 142.9528], 'Петропавловск-Камчатский': ['Петропавловск-Камчатский', 53.0639, 158.6275], 'Елизово': ['Елизово', 53.1894, 158.3828],
    'Магадан': ['Магадан', 59.5627, 150.8021], 'Биробиджан': ['Биробиджан', 48.793, 132.9203], 'Анадырь': ['Анадырь', 64.7342, 177.5103],
};

const isNum = (v) => typeof v === 'number' && isFinite(v);
const deg = (v) => (isNum(v) ? Math.round(v) + '°' : '--');
/** Local time of a Unix time at the forecast's place: a Date read with getUTC*(). */
const local = (unix, offset) => new Date((unix + (offset || 0)) * 1000);
const hhmm = (d) => ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2);

/** str cut (with "..") to fit maxW px. */
function fit(cv, str, maxW, size, opts) {
    str = String(str || '');
    if (cv.textWidth(str, size, opts) <= maxW) return str;
    let lo = 0, hi = str.length;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (cv.textWidth(str.slice(0, m) + '..', size, opts) <= maxW) lo = m; else hi = m - 1; }
    return str.slice(0, lo).replace(/\s+$/, '') + '..';
}

/** The small line under the "Now" panel: who gave the numbers. */
function attribution(fc) {
    return fc && fc.src === 'yandex' ? 'Yandex Weather · Yandex Geocoder' : 'Open-Meteo.com (CC BY 4.0) · OpenStreetMap';
}

mgu.run({
    async start(ctx) {
        const { ui, settings, log } = ctx;
        const lang = () => (settings.get('language') === 'en' ? 'en' : settings.get('language') === 'ru' ? 'ru' : 'ro');
        const tr = (s) => T.tr(lang(), s);
        const cache = new W8.Cache(ctx.dataDir, log);
        const gps = new Gps(ctx.signals, log, ctx.dataDir);
        const onCar = !!(ctx.signals && ctx.signals.hasNative && ctx.signals.hasNative());
        // on a computer (preview, emulator) there is no car and usually no uplink: sample data, marked as such
        const demo = !onCar && !process.env.WEATHER_LIVE;

        let page = 0;
        const st = {
            fc: cache.forecast, place: null, busy: false, error: null, failures: 0, nextTry: 0,
            outside: null, outsideAt: 0, forPos: null, source: null,
        };
        if (st.fc && st.fc.where) { st.place = W8.cleanPlace(st.fc.where.name) || st.fc.where.name; st.forPos = st.fc.where; st.source = st.fc.where.source; }   // the cached forecast may carry the old «город …» prefix
        if (demo) { st.fc = sample.forecast(); st.place = 'Ялта'; st.source = 'city'; }

        /* ---------- where ---------- */
        /** { lat, lon, source: 'gps' | 'saved' | 'city', name? } for the forecast now. */
        function where() {
            // выбранное «Местоположение»: 'gps' — за машиной, иначе встроенный город или любой город из списка настроек
            const mode = settings.get('location') || 'gps';
            if (mode !== 'gps') {
                if (CITIES[mode]) { const c = CITIES[mode]; return { lat: c[1], lon: c[2], source: 'city', name: c[0] }; }
                // город из пикера или нативных настроек: координаты из кэша, иначе геокодер в фоне
                const want = mode.replace(/\s*\([^)]*\)\s*$/, '');   // «Город (Регион)» — регион только для показа
                if (cityPos && cityName === want) return { lat: cityPos.lat, lon: cityPos.lon, source: 'city', name: want, custom: true };
                const g = cache.geo(want);
                if (g) { cityPos = g; cityName = want; return { lat: g.lat, lon: g.lon, source: 'city', name: g.found || want, custom: true }; }
                resolveCity(want);          // координаты запрашиваются; до ответа — GPS / запасной город
            }
            const f = gps.fix();
            if (f) return { lat: f.lat, lon: f.lon, source: gps.live() ? 'gps' : 'saved' };
            const fb = settings.get('fallback');
            if (CITIES[fb]) { const c = CITIES[fb]; return { lat: c[1], lon: c[2], source: 'city', name: c[0] }; }
            const gf = cache.geo(String(fb || '').replace(/\s*\([^)]*\)\s*$/, ''));
            if (gf) return { lat: gf.lat, lon: gf.lon, source: 'city', name: gf.found || fb, custom: true };
            const c = CITIES.yalta;
            return { lat: c[1], lon: c[2], source: 'city', name: c[0] };
        }

        /* ---------- геокодер городов ---------- */
        // Координаты для любого города из настроек: кэш, иначе запрос к геокодеру Open-Meteo
        // по названию (weather.js, geocode); ответ запоминается.
        let cityName = null, cityPos = null;
        let resolving = null, geoNext = 0;

        /** Название города -> координаты; ответ запоминается, повторный запрос — не раньше чем через минуту. */
        function resolveCity(name, force) {
            if (resolving === name) return;
            if (!force && Date.now() < geoNext) return;
            resolving = name; geoNext = Date.now() + 60e3;
            W8.geocode(name, lang(), { key: KEYS.geocoder }).then((r) => {
                resolving = null;
                if (!r) { log.warn('city not found: ' + name); return; }
                cache.addGeo(name, { lat: r.lat, lon: r.lon, found: r.name || name });
                if (name === (settings.get('location') || '').replace(/\s*\([^)]*\)\s*$/, '')) {
                    cityName = name; cityPos = cache.geo(name);
                    st.nextTry = 0; update('city');
                }
            }, (e) => { resolving = null; log.warn('geocode: ' + e.message); });
        }

        // город, выбранный раньше (старый ключ 'city'): переносим в 'location'
        const legacyCity = settings.get('city');
        if (legacyCity) { settings.set('location', legacyCity); settings.set('city', ''); }
        const savedCity = settings.get('location');
        if (savedCity && savedCity !== 'gps' && !CITIES[savedCity]) {
            const w0 = savedCity.replace(/\s*\([^)]*\)\s*$/, '');
            const g0 = cache.geo(w0); if (g0) { cityName = w0; cityPos = g0; } else resolveCity(w0);
        }

        /* ---------- updates ---------- */
        const intervalMs = () => (Number(settings.get('refresh')) || 30) * 60e3;
        function due(now) {
            if (demo || st.busy || now < st.nextTry) return false;
            if (!st.fc) return true;
            if (now - st.fc.at >= intervalMs()) return true;
            const w = where();
            // moved on (GPS), or the place chosen in Settings changed
            if (!st.forPos || W8.km(w, st.forPos) > (w.source === 'city' ? 1 : MOVED_KM)) return true;
            return false;
        }
        async function update(why) {
            if (st.busy || demo) return;
            st.busy = true; redraw();
            const w = where();
            log.info('update (' + why + '): ' + w.source + ' ' + w.lat.toFixed(2) + ',' + w.lon.toFixed(2));
            try {
                const fc = await W8.fetchForecast(w.lat, w.lon, { key: KEYS.weather, lang: lang() });
                let name = w.name || cache.place(w, lang());
                if (!name) {
                    try { name = await W8.placeName(w.lat, w.lon, lang(), { key: KEYS.geocoder }); if (name) cache.addPlace(w, lang(), name); } catch (e) { log.warn('place name: ' + e.message); }
                }
                name = W8.cleanPlace(name) || null;   // cached names may still carry the type prefix: «город Ялта»
                fc.where = { lat: Math.round(w.lat * 1000) / 1000, lon: Math.round(w.lon * 1000) / 1000, source: w.source, name: name || null };
                cache.setForecast(fc);
                st.fc = fc; st.place = name; st.forPos = fc.where; st.source = w.source;
                st.error = null; st.failures = 0; st.nextTry = 0;
            } catch (e) {
                st.error = e.message || String(e);
                st.nextTry = Date.now() + RETRY_MS[Math.min(st.failures, RETRY_MS.length - 1)];
                st.failures++;
                log.warn('update failed (' + st.failures + '): ' + st.error + (ctx.uplink ? '; ' + ctx.uplink.describe() : ''));
            }
            st.busy = false; redraw();
        }
        // the place's name in the other language when the setting changes
        async function rename() {
            if (!st.forPos || demo) return;
            const w = st.forPos;
            if (w.source === 'city') { const c = Object.keys(CITIES).map((k) => CITIES[k]).find((x) => W8.km({ lat: x[1], lon: x[2] }, w) < 1); st.place = c ? c[0] : st.place; redraw(); return; }
            const known = cache.place(w, lang());
            if (known) { st.place = W8.cleanPlace(known) || known; redraw(); return; }
            try { const n = await W8.placeName(w.lat, w.lon, lang(), { key: KEYS.geocoder }); if (n) { cache.addPlace(w, lang(), n); st.place = n; redraw(); } } catch (e) { /* keep the old one */ }
        }
        setInterval(() => { if (due(Date.now())) update('timer'); }, 20e3);
        gps.onFix(() => { if (due(Date.now())) update('moved'); });
        gps.start().catch((e) => log.warn('gps: ' + e));

        // the car's own outside temperature (0.5 deg C per bit from -40, 255 = none), sent on change only
        if (onCar) {
            ctx.signals.watch('de.bmw.infrastructure.EnvironmentalInformation', '1', {
                ExteriorTemperature: (v) => { const r = v && v.temperatureExterior; if (isNum(r) && r !== 255) { st.outside = r * 0.5 - 40; st.outsideAt = Date.now(); } },
            }, log).catch(() => {});
        }

        /* ---------- the forecast, cut to now ---------- */
        function nowUnix() { return Math.floor(Date.now() / 1000); }
        /** hourly entries from the current hour on */
        function hoursAhead(n) {
            const fc = st.fc; if (!fc) return [];
            const now = nowUnix(), i = Math.max(0, fc.hourly.findIndex((h) => h.t + 3600 > now));
            return fc.hourly.slice(i, i + n);
        }
        /** daily entries from today (the place's day) on */
        function daysAhead() {
            const fc = st.fc; if (!fc) return [];
            const now = nowUnix();
            const i = fc.daily.findIndex((d) => d.t + 86400 > now);
            return i < 0 ? [] : fc.daily.slice(i);
        }
        function dayName(d, i) {
            if (i === 0) return tr('Today');
            if (i === 1) return tr('Tomorrow');
            return T.day(lang(), local(d.t, st.fc.offset).getUTCDay());
        }
        function ageText() {
            if (!st.fc) return '';
            const m = Math.round((Date.now() - st.fc.at) / 60e3);
            if (m < 1) return tr('just now');
            const l = lang();
            const v = m < 60 ? m + (l === 'ru' ? ' мин' : ' min') : m < 48 * 60 ? Math.round(m / 60) + (l === 'ru' ? ' ч' : ' h') : Math.round(m / 1440) + (l === 'ro' ? ' zile' : l === 'ru' ? ' дней' : ' days');
            return l === 'ro' ? 'acum ' + v : v + ' ' + tr('ago');
        }
        function sourceText() {
            const s = st.source;
            return s === 'gps' ? tr('Car GPS') : s === 'saved' ? tr('Last GPS position') : tr('Fixed city');
        }
        function statusText() {
            if (demo) return tr('Demo data');
            if (st.busy) return tr('Updating...');
            if (st.error) {
                const online = ctx.uplink && ctx.uplink.isOnlineSync && ctx.uplink.isOnlineSync();
                return st.fc ? tr('No internet: showing the last forecast') + ' (' + ageText() + ')' : online ? st.error : tr('Waiting for internet...');
            }
            return st.fc ? tr('Updated') + ' ' + ageText() : '';
        }

        /* ---------- pages ---------- */
        function noData(cv, t) {
            G.panel(cv, t, 24, TOP, 1552, 468, tr('No forecast yet'), true);
            cv.text(st.busy ? tr('Updating...') : st.error ? tr('No internet yet') : tr('Updating...'), 800, 250, 40, t.text, Object.assign({ align: 'center' }, LB));
            cv.text(tr('Install mgu-uplink and connect the car to the internet'), 800, 310, 26, t.dim, Object.assign({ align: 'center' }, L));
            if (st.error) cv.text(fit(cv, st.error, 1400, 20, L), 800, 360, 20, t.dim, Object.assign({ align: 'center' }, L));
        }

        function drawNow(cv, t) {
            const fc = st.fc, c = fc.current, today = daysAhead()[0] || {};
            // left: the weather now
            const left = G.panel(cv, t, 24, TOP, 760, 468, fit(cv, st.place || sourceText(), 700, 26, LB), true);
            const ey = Math.round((left.h - 468) / 2);
            icons.draw(cv, c.weather_code, c.is_day, 170, 210 + ey, 210);
            const tw = cv.text(isNum(c.temperature_2m) ? String(Math.round(c.temperature_2m)) : '--', 300, 262 + ey, 150, t.text, { font: 'num', literal: true });
            cv.text('°C', 306 + tw, 172 + ey, 40, t.dim, LB);
            cv.text(fit(cv, T.weather(lang(), c.weather_code), 440, 34, LB), 300, 316 + ey, 34, t.text, LB);
            cv.text(tr('Feels like') + ' ' + deg(c.apparent_temperature), 300, 356 + ey, 26, t.dim, L);
            const hl = tr('max') + ' ' + deg(today.temperature_2m_max) + '   ' + tr('min') + ' ' + deg(today.temperature_2m_min);
            cv.text(hl, 48, 420 + ey * 2, 28, t.text, LB);
            if (st.outsideAt) cv.text(tr('Outside (car)') + ' ' + (Math.round(st.outside * 10) / 10).toFixed(1) + '°', 760, 420 + ey * 2, 24, t.dim, Object.assign({ align: 'right' }, L));
            cv.text(fit(cv, sourceText() + '  ·  ' + statusText(), 712, 20, L), 48, 470 + ey * 2, 20, st.error ? t.warn : t.dim, L);

            // right: the details, two columns
            const right = G.panel(cv, t, 808, TOP, 768, 468, T.weather(lang(), c.weather_code) === '--' ? '' : tr('Now'), true);
            const ry = Math.round((right.h - 468) / 5);
            cv.text(attribution(fc), 1552, 86, 15, t.dim, Object.assign({ align: 'right' }, L));
            // (Unix seconds with timeformat=unixtime; an ISO local time "2026-12-09T07:48" is read as well)
            const clock = (v) => (isNum(v) ? hhmm(local(v, fc.offset)) : typeof v === 'string' && /T(\d\d:\d\d)/.test(v) ? v.match(/T(\d\d:\d\d)/)[1] : '--');
            const sr = clock(today.sunrise), ss = clock(today.sunset);
            const wind = isNum(c.wind_speed_10m) ? Math.round(c.wind_speed_10m) + ' km/h ' + T.compass(lang(), c.wind_direction_10m) : '--';
            const rows = [
                [tr('Humidity'), isNum(c.relative_humidity_2m) ? Math.round(c.relative_humidity_2m) + ' %' : '--'],
                [tr('Wind'), wind],
                [tr('Gusts'), isNum(c.wind_gusts_10m) ? Math.round(c.wind_gusts_10m) + ' km/h' : '--'],
                [tr('Precipitation'), isNum(c.precipitation) ? c.precipitation.toFixed(1) + ' mm' : '--'],
                [tr('Pressure'), isNum(c.pressure_msl) ? Math.round(c.pressure_msl) + ' hPa' : '--'],
                [tr('Cloud cover'), isNum(c.cloud_cover) ? Math.round(c.cloud_cover) + ' %' : '--'],
                [tr('UV index'), isNum(today.uv_index_max) ? today.uv_index_max.toFixed(1) : '--'],
                [tr('Chance of rain'), isNum(today.precipitation_probability_max) ? Math.round(today.precipitation_probability_max) + ' %' : '--'],
                [tr('Sunrise'), sr],
                [tr('Sunset'), ss],
            ];
            rows.forEach((r, i) => {
                const col = i % 2, row = Math.floor(i / 2);
                const x = 832 + col * 372, y = 130 + row * (76 + ry);
                cv.text(r[0], x, y, 20, t.dim, LB);
                cv.text(r[1], x, y + 34, 30, t.text, LB);
            });
        }

        function drawHourly(cv, t) {
            const fc = st.fc, hs = hoursAhead(24);
            const p = G.panel(cv, t, 24, TOP, 1552, 468, tr('Next 24 hours') + '  ·  ' + (st.place || ''), true);
            const ey = p.h - 468;
            // every second hour: time, symbol, temperature, chance of rain
            const cols = hs.filter((h, i) => i % 2 === 0).slice(0, 12), cw = 1504 / 12;
            cols.forEach((h, i) => {
                const x = 48 + cw * i + cw / 2;
                cv.text(i === 0 ? tr('Now') : hhmm(local(h.t, fc.offset)), x, 120, 22, t.dim, Object.assign({ align: 'center' }, LB));
                icons.draw(cv, h.weather_code, h.is_day, x, 166, 60);
                cv.text(deg(h.temperature_2m), x, 236, 32, t.text, Object.assign({ align: 'center' }, LB));
                const pp = h.precipitation_probability;
                cv.text(isNum(pp) ? Math.round(pp) + ' %' : '', x, 266, 20, isNum(pp) && pp >= 50 ? icons.COLORS.rain : t.dim, Object.assign({ align: 'center' }, LB));
            });
            // hour by hour: chance of rain as bars, the temperature as a line over them
            const cx = 48, cy = 292, cwid = 1504, ch = 170 + ey;
            const temps = hs.map((h) => h.temperature_2m).filter(isNum);
            if (temps.length < 2) return;
            let lo = Math.floor(Math.min.apply(null, temps)) - 1, hi = Math.ceil(Math.max.apply(null, temps)) + 1;
            if (hi - lo < 6) { const m = (hi + lo) / 2; lo = Math.floor(m - 3); hi = Math.ceil(m + 3); }
            const n = hs.length, X = (i) => cx + cwid * (i + 0.5) / n, Y = (v) => cy + ch - 24 - (v - lo) / (hi - lo) * (ch - 40);
            cv.fillRect(cx, cy + ch - 24, cwid, 1, withAlpha(t.tick, 0.6));
            const mmMax = Math.max.apply(null, hs.map((h) => (isNum(h.precipitation) ? h.precipitation : 0)).concat([0.5]));
            hs.forEach((h, i) => {
                const pp = h.precipitation_probability;
                if (isNum(pp) && pp > 0) {
                    const bh = (ch - 40) * pp / 100;
                    cv.roundRect(X(i) - cwid / n * 0.32, cy + ch - 24 - bh, cwid / n * 0.64, bh, 3, withAlpha(icons.COLORS.rain, 0.35));
                } else if (isNum(h.precipitation) && h.precipitation > 0) {
                    // the Yandex REST API gives no per-hour probability: the mm of the hour as the bar instead
                    const bh2 = (ch - 40) * Math.min(1, h.precipitation / mmMax);
                    cv.roundRect(X(i) - cwid / n * 0.32, cy + ch - 24 - bh2, cwid / n * 0.64, bh2, 3, withAlpha(icons.COLORS.rain, 0.35));
                }
                if (i % 3 === 0) cv.text(hhmm(local(h.t, fc.offset)).slice(0, 2), X(i), cy + ch - 2, 16, t.dim, Object.assign({ align: 'center' }, L));
            });
            const pts = hs.map((h, i) => [X(i), Y(h.temperature_2m)]).filter((q) => isNum(q[1]));
            cv.polyline(pts, 3, t.warn);
            // the highest and lowest of the 24 hours, marked
            const iMax = hs.findIndex((h) => h.temperature_2m === Math.max.apply(null, temps)), iMin = hs.findIndex((h) => h.temperature_2m === Math.min.apply(null, temps));
            [[iMax, -10], [iMin, 26]].forEach((m) => {
                if (m[0] < 0) return;
                cv.circle(X(m[0]), Y(hs[m[0]].temperature_2m), 5, t.warn);
                cv.text(deg(hs[m[0]].temperature_2m), X(m[0]), Y(hs[m[0]].temperature_2m) + m[1], 18, t.text, Object.assign({ align: 'center' }, LB));
            });
            cv.text(tr('Temperature'), cx + cwid, cy + 4, 16, t.warn, Object.assign({ align: 'right' }, LB));
            cv.text(tr('Chance of rain'), cx + cwid, cy + 24, 16, icons.COLORS.rain, Object.assign({ align: 'right' }, LB));
        }

        function drawDays(cv, t) {
            const fc = st.fc, ds = daysAhead().slice(0, 7);
            const p = G.panel(cv, t, 24, TOP, 1552, 468, tr('7 days') + '  ·  ' + (st.place || ''), true);
            const ey = p.h - 468;
            const all = ds.reduce((a, d) => a.concat([d.temperature_2m_min, d.temperature_2m_max]), []).filter(isNum);
            const lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
            const cw = 1504 / 7;
            ds.forEach((d, i) => {
                const x = 48 + cw * i + cw / 2, dt = local(d.t, fc.offset);
                if (i > 0) cv.fillRect(48 + cw * i, 100, 1, 382 + ey, withAlpha('#ffffff', 0.08));
                cv.text(dayName(d, i), x, 124, 24, i === 0 ? t.text : t.dim, Object.assign({ align: 'center' }, LB));
                cv.text(dt.getUTCDate() + ' ' + T.monthShort(lang(), dt.getUTCMonth()), x, 150, 18, t.dim, Object.assign({ align: 'center' }, L));
                icons.draw(cv, d.weather_code, 1, x, 206, 80);
                cv.text(fit(cv, T.weather(lang(), d.weather_code), cw - 16, 17, L), x, 272, 17, t.dim, Object.assign({ align: 'center' }, L));
                // high over low, with a bar for the day's range on the week's scale
                cv.text(deg(d.temperature_2m_max), x, 316, 36, t.text, Object.assign({ align: 'center' }, LB));
                const bx = x - 6, top = 330, bh = 66 + ey * 0.5;
                const Y = (v) => top + bh - (v - lo) / Math.max(1, hi - lo) * bh;
                cv.roundRect(bx, top, 12, bh, 6, withAlpha('#ffffff', 0.08));
                if (isNum(d.temperature_2m_max) && isNum(d.temperature_2m_min)) {
                    const y1 = Y(d.temperature_2m_max), y2 = Y(d.temperature_2m_min);
                    cv.roundRect(bx, y1, 12, Math.max(12, y2 - y1), 6, t.warn);
                }
                cv.text(deg(d.temperature_2m_min), x, top + bh + 34, 28, t.dim, Object.assign({ align: 'center' }, LB));
                const pp = d.precipitation_probability_max, mm = d.precipitation_sum;
                const rain = (isNum(pp) ? Math.round(pp) + ' %' : '--') + (isNum(mm) && mm >= 0.1 ? '  ' + mm.toFixed(1) + ' mm' : '');
                cv.text(rain, x, top + bh + 68, 18, isNum(pp) && pp >= 50 ? icons.COLORS.rain : t.dim, Object.assign({ align: 'center' }, LB));
                cv.text(isNum(d.wind_speed_10m_max) ? Math.round(d.wind_speed_10m_max) + ' km/h' : '', x, top + bh + 94, 16, t.dim, Object.assign({ align: 'center' }, L));
            });
        }

        /* ---------- frame ---------- */
        let shown = false;
        async function render() {
            const t = ctx.theme();
            const cv = ctx.canvas(W, H).clear(t.bg);
            if (!st.fc) noData(cv, t);
            else if (page === 0) drawNow(cv, t);
            else if (page === 1) drawHourly(cv, t);
            else drawDays(cv, t);
            const badges = [demo ? { text: 'DEMO', color: 'warn' } : st.busy ? { text: '···', color: 'dim' } : st.error ? { text: tr('NO INTERNET'), color: 'warn' } : null,
                st.source === 'gps' ? { text: 'GPS', color: 'ok' } : null];
            G.frame(cv, t, PAGES.map(tr), page, badges);
            await ui.image('MAIN_GFX', cv);
            shown = true;
        }
        function redraw() { if (ui.isVisible && ui.isVisible('MAIN')) render().catch((e) => log.error('render', e)); }
        let lastSig = '', lastDraw = 0;
        function sig() { return [page, lang(), settings.get('theme'), st.fc && st.fc.at, st.busy, st.error, st.place, st.source, Math.round(st.outside || 0)].join('|'); }
        ctx.loop('MAIN', 2, () => {
            // an unchanged page is drawn again once a minute (the age, the hour moving on)
            if (sig() === lastSig && Date.now() - lastDraw < 60e3) return Promise.resolve();
            lastSig = sig(); lastDraw = Date.now();
            return render();
        }, { maxFps: 4 });

        function labels() {
            ui.text('BTN_REFRESH', tr('Refresh'));
            ui.text('BTN_PAGE', tr('Next page'));
            ui.text('BTN_REPORT', tr('Report'));
        }
        ui.onClick('BTN_PAGE', () => { page = (page + 1) % PAGES.length; return render(); });
        ui.onClick('BTN_REFRESH', () => { st.nextTry = 0; return update('button'); });
        ui.onClick('BTN_REPORT', () => { ui.text('BTN_REPORT', tr('Report') + '...'); return report('button'); });

        /*
         * report() - the report dispatcher («Report» in the app's bar): what the app can reach,
         * whether a USB stick is mounted and writable, which collector artifacts already sit in the
         * data dir - then export: to the stick, or POSTed to keys.report.url (the user's own endpoint;
         * nothing leaves the car while it is empty). Details: data/report.json and the log.
         * The collector itself is kit/tools/hmi-collect.sh: run as root over SSH, it runs the layout
         * scanner (or packs its input files) straight into the app's data dir, so the report can
         * forward it - the app cannot read the HMI folders itself (EACCES, measured).
         */
        function report(src) {
            const R = { src: src || 'auto', at: new Date().toISOString(), version: ctx.spec.version };
            const fs2 = require('fs'), path2 = require('path');
            const reach = {};
            const probe = (name, p) => {
                const info = { path: p };
                try {
                    const st = fs2.statSync(p);
                    info.dir = st.isDirectory();
                    if (info.dir) {
                        try { info.entries = fs2.readdirSync(p).slice(0, 12); } catch (e) { info.err = String(e.code || e); }
                    } else {
                        info.bytes = st.size;
                        try { fs2.closeSync(fs2.openSync(p, 'r')); info.read = true; } catch (e) { info.read = false; info.err = String(e.code || e); }
                    }
                } catch (e) { info.err = String(e.code || e); }
                reach[name] = info;
            };
            probe('cwd', process.cwd());
            probe('HmiMain3D', '/usr/bin/HmiMain3D');
            probe('hmi1', '/mnt/dataro/dataro1/hmi');
            probe('hmi2', '/mnt/dataro/data/hmi');
            R.reach = reach;
            R.usb = [];
            try {
                const lines = fs2.readFileSync('/proc/mounts', 'utf8').split('\n');
                for (const line of lines) {
                    const p = line.split(' ');
                    if (p.length < 4 || p[0].charAt(0) !== '/') continue;
                    const mp = p[1], type = p[2];
                    if (!/vfat|exfat|ntfs|udf|fuseblk|sdcardfs/.test(type)) continue;
                    if (!/^\/(media|run\/media|mnt|var\/media)/.test(mp)) continue;
                    const u = { mount: mp, type: type, ok: false };
                    try { fs2.writeFileSync(mp + '/.fa_wx_probe', 'probe'); fs2.unlinkSync(mp + '/.fa_wx_probe'); u.ok = true; } catch (e) { u.err = String(e.code || e); }
                    R.usb.push(u);
                }
            } catch (e) { R.usb.push({ err: String(e) }); }
            R.artifacts = {};
            ['widget-layouts.txt', 'widget-drive-recorder.txt', 'hmi-report.txt', 'hmi-dump.tgz'].forEach((f) => {
                try { R.artifacts[f] = fs2.statSync(path2.join(ctx.dataDir, f)).size; } catch (e) {}
            });
            try { R.logTail = fs2.readFileSync(path2.join(ctx.dataDir, ctx.spec.id + '.log'), 'utf8').slice(-4000); } catch (e) { R.logTail = ''; }
            try { fs2.writeFileSync(path2.join(ctx.dataDir, 'report.json'), JSON.stringify(R, null, 1)); } catch (e) {}
            return exportReport(R);
        }

        function exportReport(R) {
            const fs2 = require('fs'), path2 = require('path'), https2 = require('https');
            let tls2 = null;
            try { tls2 = require('./kit/tls_dates'); } catch (e) {}
            const status = [];
            const SMALL = 8 * 1024 * 1024, BIG = 150 * 1024 * 1024;
            const files = ['report.json', 'widget-layouts.txt', 'widget-drive-recorder.txt', 'hmi-report.txt'];
            const done = (mark) => {
                const label = (tr('Report') + ' ' + mark).trim();
                ui.text('BTN_REPORT', label.length > 24 ? label.slice(0, 24) : label);
                log.info('report: ' + (status.join('; ') || 'nothing to export'));
            };
            let jobs = [];
            const usb = R.usb.filter((u) => u.ok)[0];
            if (usb) {
                let n = 0;
                files.forEach((f) => {
                    const p = path2.join(ctx.dataDir, f);
                    try { if (fs2.statSync(p).size <= SMALL) { fs2.copyFileSync(p, usb.mount + '/' + f); n++; } } catch (e) {}
                });
                const dump = path2.join(ctx.dataDir, 'hmi-dump.tgz');
                try { if (fs2.statSync(dump).size <= BIG) { fs2.copyFileSync(dump, usb.mount + '/hmi-dump.tgz'); status.push('usb:dump'); n++; } } catch (e) {}
                if (n) status.push('usb:' + usb.mount);
            }
            const kp = (KEYS && KEYS.report) || {};
            if (kp.url) {
                files.push('hmi-dump.tgz');
                files.forEach((f) => {
                    let buf = null;
                    try { buf = fs2.readFileSync(path2.join(ctx.dataDir, f)); } catch (e) { return; }
                    const cap = (f === 'hmi-dump.tgz' && kp.postBig) ? BIG : SMALL;
                    if (buf.length > cap) { status.push(f + ':skip'); return; }
                    jobs.push(post(kp, f, buf, https2, tls2).then(
                        (code) => { status.push(f + ':HTTP ' + code); },
                        (e) => { status.push(f + ':FAIL'); log.warn('report post ' + f + ': ' + e); }));
                });
            }
            if (jobs.length) {
                return Promise.all(jobs).then(() => {
                    const ok = status.every((x) => x.indexOf('FAIL') < 0);
                    done(ok ? 'ok' : 'err');
                });
            }
            return Promise.resolve().then(() => done(usb ? 'ok' : R.artifacts['hmi-dump.tgz'] ? 'saved' : 'none'));
        }

        function post(kp, name, buf, https2, tls2) {
            return new Promise((res, rej) => {
                const u = new (require('url').URL)(kp.url);
                const headers = { 'content-type': 'application/octet-stream', 'x-file-name': name, 'content-length': buf.length };
                if (kp.token) headers.authorization = 'Bearer ' + kp.token;
                const opts = { hostname: u.hostname, port: u.port || 443, path: u.pathname + (u.search || ''), method: 'POST', headers: headers, timeout: 60000 };
                const req = (tls2 ? tls2.request : https2.request)(opts, (r) => { r.resume(); r.on('end', () => res(r.statusCode)); r.on('error', rej); });
                req.on('error', rej);
                req.on('timeout', () => { req.abort(); rej(new Error('timed out')); });
                req.end(buf);
            });
        }
        ctx.onTab((i) => { page = i; return render(); });
        if (ctx.onLayout) ctx.onLayout(redraw);
        settings.onChange((key) => {
            if (key === 'language') { labels(); rename(); }
            if (key === 'location' || key === 'fallback') { st.nextTry = 0; update('setting'); }
            lastSig = ''; redraw();
        });
        labels();

        /* ---------- home-screen widget ---------- */
        if (ctx.widget) {
            const spec = ctx.spec.startWidget || {};
            const ws = spec.size || [384, 256], k = spec.scale || 2, safe = spec.safe || [0.09, 0.17];
            const wc = new ScaledCanvas(ws[0], ws[1], k);
            const drawn = {};
            const wsig = () => [lang(), st.fc && st.fc.at, st.place, st.error ? 1 : 0, Math.floor(Date.now() / 600e3)].join('|');
            // (the kit writes the layout's fixed cells, app.json startWidget.cells, to each placed widget itself)
            ctx.widget.loop(1, (inst) => {
                widgetCells(inst, smallLines, bigLines);
                if (!inst.big) return null;
                const s = wsig();
                if (drawn[inst.spawnId] === s) return null;      // unchanged: nothing to push
                drawn[inst.spawnId] = s;
                return drawWidget(wc, ws[0], ws[1], safe).canvas;
            });
            // placed, shown again, resized: draw it afresh (and update if the forecast is old)
            ctx.widget.onChange(() => { Object.keys(drawn).forEach((k2) => delete drawn[k2]); Object.keys(wtext).forEach((k2) => delete wtext[k2]); if (due(Date.now())) update('widget'); });
        }
        /*
         * The small widget (a single tile, like Media/Radio) shows no picture: the layout's own text lines instead.
         * The big one gets only the title (drawn sharp by the HMI above the picture, whose top it fades).
         */
        const wtext = {};
        function widgetCells(inst, small, big) {
            const lines = inst.big ? big() : small();
            const cells = { Title: lines.title || '', TextRecordings: lines.line1 || '', TextCam: lines.line2 || '',
                TimeElapsed: lines.left || '', TimeRemaining: lines.right || '' };
            const prev = wtext[inst.spawnId] || (wtext[inst.spawnId] = {});
            Object.keys(cells).forEach((k) => {
                if (prev[k] === cells[k]) return;
                prev[k] = cells[k];
                ctx.widget.set(inst.spawnId, k, cells[k], 'Text');
            });
            if (prev.ProgressbarVisible !== false) { prev.ProgressbarVisible = false; ctx.widget.set(inst.spawnId, 'ProgressbarVisible', false, 'Bool'); }
        }
        /*
         * Once per version, on the car: which home-screen widget layouts the HMI has and whether it draws their
         * picture through the dark-edged mask (kit/hmi_widgets.js, read-only). The result goes to the log and to
         * widget-layouts.txt, to look for a layout that shows the picture as it is.
         */
        if (!demo) setTimeout(() => {
            const fs = require('fs'), path = require('path');
            const mark = path.join(ctx.dataDir, 'widget-layouts.txt');
            try { if (fs.readFileSync(mark, 'utf8').indexOf('version ' + ctx.spec.version + '\n') === 0) return; } catch (e) { /* not yet */ }
            const HW = require('./kit/hmi_widgets');
            HW.scan({}).then((r) => {
                const txt = HW.text(r);
                try { fs.writeFileSync(mark, 'version ' + ctx.spec.version + '\n' + txt); } catch (e) { /* the log has it */ }
                txt.split('\n').filter((l) => l.trim()).slice(0, 400).forEach((l) => log.info('widget layouts: ' + l));
            }, (e) => log.warn('widget layouts: ' + e));
        }, 90000);
        function bigLines() {
            // the text goes into the layout's own cells as well: the HMI draws them with BMW's font,
            // sharp like the home tiles. If the car shows them over the picture, the picture can keep
            // only the icon and the texts move here for good.
            // two rows when the city and the short condition fit the big row together (~20 glyphs, measured
            // on the car), three rows otherwise: the long city moves the full condition down. The data line
            // «макс … мин …, Ощущ. как …» is exactly the measured 31-glyph capacity of a small cell; on frost
            // every minus costs a glyph, so the word shortens to «Ощ.» to keep the line intact. Connection
            // problems go to the bottom row — the big row is too short for them (mock 25.12).
            const place = st.place || sourceText();
            const t = {};
            if (st.fc) {
                const c = st.fc.current, today = daysAhead()[0] || {};
                const dc = (v) => (isNum(v) ? Math.round(v) + '°' : '--');
                const maxmin = tr('max') + ' ' + dc(today.temperature_2m_max) + ' ' + tr('min') + ' ' + dc(today.temperature_2m_min);
                const frost = [c.apparent_temperature, today.temperature_2m_max, today.temperature_2m_min].some((v) => isNum(v) && v < 0);
                const data = maxmin + ', ' + tr(frost ? 'Feel' : 'Feels') + ' ' + dc(c.apparent_temperature);
                // IMG_8438 measured: the big row fits ~30 glyphs (25.6 px/glyph, ~765 px free), so the full
                // wording rides the big row with a short city; longer ones move it to a small row below
                const cond = T.weather(lang(), c.weather_code);
                if (place.length + cond.length + 2 <= 28) {
                    t.title = place + '  ' + cond;
                    t.line1 = data;
                    t.line2 = st.error ? tr('no internet') : '';
                } else {
                    t.title = place;
                    t.line1 = cond;
                    t.line2 = st.error ? tr('no internet') : data;
                }
            } else {
                t.title = place;
                t.line1 = st.error ? tr('no internet') : tr('No forecast yet');
            }
            return t;
        }
        function smallLines() {
            if (!st.fc) return { title: tr('Weather'), line1: tr('No forecast yet'), line2: tr('Waiting for internet...') };
            const c = st.fc.current, today = daysAhead()[0] || {};
            // (the cells' own font shows the degree sign on this build)
            const dc = (v) => (isNum(v) ? Math.round(v) + '°' : '--');
            return {
                title: dc(c.temperature_2m) + '  ' + T.weatherShort(lang(), c.weather_code),
                line1: tr('max') + ' ' + dc(today.temperature_2m_max) + '  ' + tr('min') + ' ' + dc(today.temperature_2m_min) + '  ·  ' + tr('Feels like') + ' ' + dc(c.apparent_temperature),
                line2: (st.place || sourceText()) + '  ·  ' + (st.error ? tr('no internet') : ageText()),
            };
        }
        /*
         * The HMI shows the widget's picture faded (more towards the edges, the top most) over the tile: white text,
         * light grey instead of the theme's dim, bold, larger, and everything a little further in from the top.
         */
        const WC = { text: '#ffffff', soft: '#e2e2e2', warn: '#ffb43c', line: withAlpha('#ffffff', 0.35) };
        // The car's picture treatment eats thin strokes: measured on IMG_8438/IMG_8436 the 88pt digit keeps
        // ~0.9 of the native brightness, the 16pt cell temps only ~0.5, the 26pt icons ~0.35. Fatten the
        // small text (double draw with an offset) and enlarge the small icons to survive it.
        function fatText(cv, str, x, y, size, c, opts) {
            // the real 800-weight glyphs ('black' atlas) instead of two overlapping copies:
            // at +-0.8 the copies read as a doubled image on the panel (the degree ring especially)
            const dx = Math.max(0.35, size * 0.02);   // tiny overlap (0.7 logical) so the copies merge invisibly
            const o = Object.assign({}, opts, { font: 'black' });
            if (!o.align) o.align = 'center';   // callers that pin alignment opt out
            cv.text(str, x - dx, y, size, c, o);
            cv.text(str, x + dx, y, size, c, o);
        }
        const WIDGET_ICON = {};                          // no lift: the car mask dims by only ~7%, extra whiteness read as «дымка»
        function drawWidget(cv, w, h, safe) {
            cv.clear([0, 0, 0, 0]);
            const x0 = Math.round(w * (safe[0] + 0.05)), x1 = w - x0, y0 = Math.round(h * (safe[1] + 0.08)), y1 = h - Math.round(h * safe[1] * 0.7);
            const iw = x1 - x0;
            if (!st.fc) {
                cv.text(tr('No forecast yet'), w / 2, h / 2, 20, WC.text, Object.assign({ align: 'center' }, LB));
                cv.text(tr('Waiting for internet...'), w / 2, h / 2 + 26, 16, WC.soft, Object.assign({ align: 'center' }, LB));
                return cv;
            }
            const c = st.fc.current;
            // the texts live in the layout's own cells, drawn by the HMI in BMW's font above the picture:
            // Title = the place, TextRecordings = the condition, TextCam = max/min/feels-like.
            // The picture keeps only the icon, the temperature and the hourly row, below the native lines.
            const hs = hoursAhead(13).filter((x, i) => i > 0 && i % 3 === 0).slice(0, 4), cw = iw / 4, by = y1 - 52;   // row lifted: IMG_8445 showed the temps at by+35 in the strongest fade band (p99 ~0.6 of native)
            // the layout follows the user's mock: a big temperature on the left, the big icon to the
            // right of it. The overcast glyph is top-heavy (double cloud), the rainy ones grow down
            // (drops), so the two kinds get different centres; both stay clear of the native lines
            // above and of the divider below.
            const kd = icons.kind(c.weather_code, c.is_day);
            const big = kd === 'cloud';
            icons.draw(cv, c.weather_code, c.is_day, x1 - 100, big ? by - 41 : by - 56, big ? 92 : 90, WIDGET_ICON);
            const my = y0 + 92;
            const tw = cv.text(isNum(c.temperature_2m) ? String(Math.round(c.temperature_2m)) : '--', x0 + 24, my, 88, WC.text, { font: 'num', literal: true });
            fatText(cv, '°', x0 + 26 + tw, my - 44, 32, WC.text, { literal: true, align: 'left' });
            cv.fillRect(x0, by - 8, iw, 1.5, WC.line);
            hs.forEach((hr, i) => {
                const x = x0 + cw * i + cw / 2;
                fatText(cv, hhmm(local(hr.t, st.fc.offset)), x, by + 8, 15, WC.text, LB);
                icons.draw(cv, hr.weather_code, hr.is_day, x - 19, by + 25, 30, WIDGET_ICON);
                fatText(cv, deg(hr.temperature_2m), x + 16, by + 34, 18, WC.text, LB);
            });
            return cv;
        }
        // exposed for the preview tool (kit/tools/preview_widget.js)
        if (process.env.WEATHER_WIDGET_OUT) {
            const spec = ctx.spec.startWidget || {}, ws = spec.size || [384, 256];
            const png = drawWidget(new ScaledCanvas(ws[0], ws[1], spec.scale || 2), ws[0], ws[1], spec.safe || [0.09, 0.17]).canvas.png();
            require('fs').writeFileSync(process.env.WEATHER_WIDGET_OUT, png);
        }

        if (due(Date.now())) update('start');
        await render();
        log.info('Weather ready (' + (demo ? 'sample data' : st.fc ? 'forecast from ' + new Date(st.fc.at).toISOString() : 'no forecast yet') + ')');
    },
});
