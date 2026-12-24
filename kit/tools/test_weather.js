'use strict';
/**
 * test_weather.js - checks for apps/fa_weather without a car or the internet:
 * the GPS decoding, Open-Meteo's answer parsed, the place cache, the texts in both languages,
 * the weather symbols drawn for every code, and that the app's code parses as the head unit's
 * Node 8 can run it (ES2018 at most: no optional chaining, no "catch {}" without a name).
 *
 *   node kit/tools/test_weather.js            (needs: npm i acorn, for the Node 8 check; skipped without it)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const ROOT = path.resolve(__dirname, '..', '..');
const APP = path.join(ROOT, 'apps', 'fa_weather');
// the app requires './kit/...' as it is laid out in the package: point that at kit/runtime
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, parent, ...rest) {
    if (req.startsWith('./kit/') && parent && parent.filename && parent.filename.startsWith(APP)) {
        return origResolve.call(this, path.join(ROOT, 'kit', 'runtime', req.slice(6)), parent, ...rest);
    }
    return origResolve.call(this, req, parent, ...rest);
};

let fails = 0, n = 0;
function ok(cond, what) { n++; if (!cond) { fails++; console.log('  FAIL ' + what); } }
function near(a, b, eps) { return Math.abs(a - b) <= (eps || 1e-6); }

/* ---------- gps.js ---------- */
console.log('gps decode');
const { decode, Gps } = require(path.join(APP, 'gps.js'));
let d = decode({ latitude: 44.4268, longitude: 26.1025, coordinatesValid: true, heading: 90 }, 'currentLocation');
ok(near(d.lat, 44.4268) && near(d.lon, 26.1025), 'flat currentLocation');
d = decode({ position: { wgs84Coordinate: { latitude: 45.1, longitude: 25.2 } }, coordinatesValid: true }, 'currentLocation');
ok(near(d.lat, 45.1) && near(d.lon, 25.2), 'nested currentLocation');
d = decode({ latitude: 444268000, longitude: 261025000 }, 'currentLocation');
ok(near(d.lat, 44.4268) && near(d.lon, 26.1025), 'scaled 1e7');
ok(decode({ latitude: 44, longitude: 26, coordinatesValid: false }, 'currentLocation').error, 'invalid flag refused');
ok(decode({ latitude: 0, longitude: 0 }, 'currentLocation').error === 'zero', '0,0 refused');
ok(decode({ fixType: 'NO_FIX', position: { latitude: 44, longitude: 26 } }, 'rawPositionData').error === 'no fix', 'no fix refused');
d = decode({ fixType: 'FIX_3D', position: { latitude: 46.77, longitude: 23.62 } }, 'rawPositionData');
ok(near(d.lat, 46.77), 'rawPositionData 3D fix');
ok(decode(null, 'currentLocation').error === 'empty', 'empty');
ok(decode({ entrancePoints: [{ latitude: 1, longitude: 2 }] }, 'currentLocation').error === 'no coordinates', 'arrays are not searched');

console.log('gps class');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fa_weather-'));
const quiet = { info() {}, warn() {}, error() {}, debug() {} };
let g = new Gps(null, quiet, tmp);
ok(g.fix() === null, 'no fix at first');
g._sample('currentLocation', { latitude: 44.43, longitude: 26.1 });
ok(g.fix() && g.fix().source === 'currentLocation' && g.live(), 'live fix from currentLocation');
g._sample('rawPositionData', { fixType: 3, position: { latitude: 50, longitude: 10 } });
ok(near(g.fix().lat, 44.43), 'backup ignored while the primary is fresh');
const saved = JSON.parse(fs.readFileSync(path.join(tmp, 'last-position.json'), 'utf8'));
ok(saved.lat === 44.43 && saved.lon === 26.1, 'position saved (rounded)');
g = new Gps(null, quiet, tmp);
ok(g.fix() && g.fix().source === 'saved' && !g.live(), 'saved position after a restart, not live');

/* ---------- weather.js ---------- */
console.log('weather');
const W8 = require(path.join(APP, 'weather.js'));
const url = W8.forecastUrl(44.42681, 26.10251);
ok(/latitude=44\.43&longitude=26\.10/.test(url), 'position rounded to 0.01 in the URL');
['current=', 'hourly=', 'daily=', 'timeformat=unixtime', 'timezone=auto', 'forecast_days=7', 'wind_gusts_10m', 'precipitation_probability_max']
    .forEach((p) => ok(url.indexOf(p) >= 0, 'URL has ' + p));
const answer = {
    latitude: 44.4987, longitude: 34.1663, utc_offset_seconds: 10800, timezone: 'Europe/Simferopol', elevation: 10,
    current: { time: 1765270800, temperature_2m: 3.1, weather_code: 61, is_day: 1, wind_speed_10m: 11.2, wind_direction_10m: 200 },
    hourly: { time: [1765270800, 1765274400], temperature_2m: [3.1, 3.6], weather_code: [61, 63], precipitation_probability: [60, 75], is_day: [1, 1] },
    daily: { time: [1765231200], temperature_2m_max: [5.2], temperature_2m_min: [-1.4], sunrise: [1765258080], sunset: [1765293720], weather_code: [63] },
};
const fc = W8.parse(answer, 1000);
ok(fc.at === 1000 && fc.offset === 10800 && fc.tz === 'Europe/Simferopol', 'parse: header');
ok(fc.current.temperature_2m === 3.1 && fc.current.weather_code === 61 && fc.current.pressure_msl === null, 'parse: current (missing = null)');
ok(fc.hourly.length === 2 && fc.hourly[1].precipitation_probability === 75 && fc.hourly[1].precipitation === null, 'parse: hourly');
ok(fc.daily.length === 1 && fc.daily[0].temperature_2m_min === -1.4 && fc.daily[0].sunrise === 1765258080, 'parse: daily');
ok(near(W8.km({ lat: 44.4987, lon: 34.1663 }, { lat: 44.9521, lon: 34.1029 }), 51, 5), 'km Yalta - Simferopol about 51');

/* ---------- the Yandex mapping (no network: yaParse on a stub answer) ---------- */
console.log('yandex');
const yaAnswer = {
    now: 1766084400,
    info: { lat: 44.4987, lon: 34.1663, tzinfo: { offset: 10800, name: 'Europe/Simferopol' } },
    fact: { temp: 5, feels_like: 2, condition: 'light-snow', wind_speed: 4, wind_gust: 9, wind_dir: 'nw',
        pressure_mm: 755, humidity: 85, daytime: 'd', obs_time: 1766084400, cloudness: 1 },
    forecasts: [ {
        date: '2025-12-19', date_ts: 1766084400, sunrise: '07:30', sunset: '16:40',
        parts: { night: { temp_min: -2, temp_max: 0, condition: 'cloudy', wind_speed: 3, prec_mm: 0.2, prec_prob: 60 },
                 day: { temp_min: 1, temp_max: 6, condition: 'light-rain', wind_speed: 5, prec_mm: 1.4, prec_prob: 80, uv_index: 1 } },
        hours: [ { hour: '10', hour_ts: 1766122200, temp: 4, condition: 'light-rain', wind_speed: 5, prec_mm: 0.3, cloudness: 1 },
                 { hour: '22', hour_ts: 1766163600, temp: 0, condition: 'light-snow', wind_speed: 2, prec_mm: 0, cloudness: 1 } ],
    } ],
};
ok(W8.yaCode({ condition: 'clear' }) === 0 && W8.yaCode({ condition: 'overcast' }) === 3 &&
   W8.yaCode({ condition: 'thunderstorm-with-rain' }) === 96 && W8.yaCode({ is_thunder: true }) === 95 &&
   W8.yaCode({ cloudness: 0.5 }) === 2 && W8.yaCode({ condition: 'hail' }) === 99, 'yaCode: conditions');
const yf = W8.yaParse(yaAnswer, 1000);
ok(yf.src === 'yandex' && yf.at === 1000 && yf.offset === 10800 && yf.tz === 'Europe/Simferopol', 'yaParse: header');
ok(yf.current.temperature_2m === 5 && yf.current.weather_code === 71 && yf.current.is_day === 1 && yf.current.cloud_cover === 100, 'yaParse: fact');
ok(near(yf.current.wind_speed_10m, 14.4) && near(yf.current.pressure_msl, 1006.6, 0.5) && yf.current.wind_direction_10m === 315, 'yaParse: units m/s and mmHg');
ok(yf.daily.length === 1 && yf.daily[0].temperature_2m_max === 6 && yf.daily[0].temperature_2m_min === -2 && yf.daily[0].weather_code === 61, 'yaParse: day min/max/code');
ok(yf.daily[0].sunrise === 1766084400 + 7 * 3600 + 30 * 60 && yf.daily[0].sunset === 1766084400 + 16 * 3600 + 40 * 60, 'yaParse: sunrise/sunset as unix seconds');
ok(yf.daily[0].precipitation_sum === 1.6 && yf.daily[0].precipitation_probability_max === 80 && yf.daily[0].uv_index_max === 1 && yf.daily[0].wind_speed_10m_max === 18, 'yaParse: day sums');
ok(yf.hourly.length === 2 && yf.hourly[0].weather_code === 61 && yf.hourly[0].precipitation_probability === null && yf.hourly[0].is_day === 1 && yf.hourly[1].is_day === 0, 'yaParse: hours');

/* ---------- the whole Russian list is baked (city choice works offline) ---------- */
console.log('cities');
const appSrc = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');
const citiesBlock = appSrc.match(/const CITIES = \{[\s\S]*?\n\};/);
ok(!!citiesBlock, 'CITIES block found in main.js');
const BAKED = citiesBlock ? new Function('return (' + citiesBlock[0].replace(/^const CITIES = /, '').replace(/;\s*$/, '') + ')')() : {};
const CITIES_JS = require(path.join(APP, 'cities.js'));
const LATIN9 = { '\u042f\u043b\u0442\u0430': 'yalta', '\u0421\u0438\u043c\u0444\u0435\u0440\u043e\u043f\u043e\u043b\u044c': 'simferopol', '\u0421\u0435\u0432\u0430\u0441\u0442\u043e\u043f\u043e\u043b\u044c': 'sevastopol', '\u0410\u043b\u0443\u0448\u0442\u0430': 'alushta', '\u0421\u0443\u0434\u0430\u043a': 'sudak', '\u0424\u0435\u043e\u0434\u043e\u0441\u0438\u044f': 'feodosia', '\u0415\u0432\u043f\u0430\u0442\u043e\u0440\u0438\u044f': 'evpatoria', '\u041a\u0435\u0440\u0447\u044c': 'kerch', '\u0411\u0430\u0445\u0447\u0438\u0441\u0430\u0440\u0430\u0439': 'bakhchisaray' };
const keys = {};
let listed = 0;
const missCities = [];
for (const fo of Object.keys(CITIES_JS)) for (const region of Object.keys(CITIES_JS[fo])) {
    const v = CITIES_JS[fo][region];
    (typeof v === 'string' ? [v] : Object.keys(v)).forEach((city) => {
        const names = LATIN9[city] ? [LATIN9[city]] : (city === '\u0416\u0435\u043b\u0435\u0437\u043d\u043e\u0433\u043e\u0440\u0441\u043a')
            ? [city + ' (\u041a\u0443\u0440\u0441\u043a\u0430\u044f \u043e\u0431\u043b\u0430\u0441\u0442\u044c)', city + ' (\u041a\u0440\u0430\u0441\u043d\u043e\u044f\u0440\u0441\u043a\u0438\u0439 \u043a\u0440\u0430\u0439)'] : [city];
        names.forEach((key) => {
            listed++;
            const c = BAKED[key];
            if (!c) { missCities.push(key); return; }
            keys[key] = 1;
            ok(c.length === 3 && typeof c[1] === 'number' && typeof c[2] === 'number' && c[1] >= 41 && c[1] <= 82 && c[2] >= 19 && c[2] <= 180, 'coords of ' + key + ' look like Russia');
        });
    });
}
ok(missCities.length === 0, 'every city of cities.js is baked' + (missCities.length ? ': ' + missCities.join(', ') : ''));
ok(Object.keys(keys).length === 332 && listed === 334, '332 CITIES keys cover all 332 listed cities (both Zheleznogorsks included)');
const appJson = JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8'));
const lists = appJson.settings.filter((s) => s.key === 'location' || s.key === 'fallback');
ok(lists.length === 2, 'location and fallback settings exist');
ok(lists[0].options.every((o) => o[0] === 'gps' || BAKED[o[0]]), 'every location option is baked or gps');
ok(lists[1].options.every((o) => BAKED[o[0]]), 'every fallback option is baked');

const cache = new W8.Cache(tmp, quiet);
cache.addPlace({ lat: 44.4987, lon: 34.1663 }, 'ru', 'Ялта');
ok(cache.place({ lat: 44.501, lon: 34.168 }, 'ru') === 'Ялта', 'place found within 2 km');
ok(cache.place({ lat: 44.4987, lon: 34.1663 }, 'en') === null, 'place per language');
ok(cache.place({ lat: 44.7, lon: 34.1 }, 'ru') === null, 'not 23 km away');
cache.setForecast(fc);
ok(new W8.Cache(tmp, quiet).forecast.current.temperature_2m === 3.1, 'forecast kept between starts');

/* ---------- the requests, answered by a stub (no internet here) ---------- */
async function requests() {
    console.log('requests');
    const tlsMod = require(path.join(ROOT, 'kit', 'runtime', 'tls_dates.js'));
    const { EventEmitter } = require('events');
    const real = tlsMod.request, seen = [];
    const reply = (status, body) => (opts, cb) => {
        seen.push(opts);
        const req = new EventEmitter();
        req.end = () => setImmediate(() => {
            const res = new EventEmitter(); res.statusCode = status; cb(res);
            res.emit('data', Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))); res.emit('end');
        });
        req.abort = () => {};
        return req;
    };
    tlsMod.request = reply(200, answer);
    const f = await W8.fetchForecast(44.43, 26.1);
    ok(f.current.temperature_2m === 3.1 && f.daily.length === 1, 'fetchForecast parses the answer');
    ok(seen[0].hostname === 'api.open-meteo.com' && seen[0].port === 443 && /^\/v1\/forecast\?/.test(seen[0].path), 'asks api.open-meteo.com over HTTPS');
    ok(/idrive7-weather/.test(seen[0].headers['User-Agent']), 'sends a User-Agent');
    tlsMod.request = reply(200, { address: { town: 'Berceni', county: 'Ilfov' } });
    ok(await W8.placeName(44.31, 26.18, 'ro') === 'Berceni', 'placeName: town');
    tlsMod.request = reply(200, { address: { city: 'город Ялта' } });
    ok(await W8.placeName(44.4987, 34.1663, 'ru') === 'Ялта', 'placeName: the city type prefix is dropped');
    ok(/accept-language=ro/.test(seen[1].path) && seen[1].hostname === 'nominatim.openstreetmap.org', 'placeName asks Nominatim in the language');
    tlsMod.request = reply(400, { error: true, reason: 'bad' });
    let err = null; try { await W8.fetchForecast(1, 2); } catch (e) { err = e; }
    ok(err && /HTTP 400/.test(err.message), 'an HTTP error is an error');
    tlsMod.request = reply(200, 'not json');
    err = null; try { await W8.fetchForecast(1, 2); } catch (e) { err = e; }
    ok(err && /bad JSON/.test(err.message), 'bad JSON is an error');

    const yaGeoAnswer = { response: { GeoObjectCollection: { featureMember: [ { GeoObject: {
        metaDataProperty: { GeocoderMetaData: { text: 'Россия, Ялта, Крым',
            Address: { Components: [ { kind: 'country', name: 'Россия' }, { kind: 'locality', name: 'Ялта' } ] } } },
        Point: { pos: '34.1663 44.4987' } } } ] } } };
    tlsMod.request = reply(200, yaAnswer);
    const fy = await W8.fetchForecast(44.5, 34.17, { key: 'k', lang: 'ru' });
    ok(fy.src === 'yandex' && fy.current.weather_code === 71, 'fetchForecast: with a key asks the Yandex API');
    ok(seen[seen.length - 1].hostname === 'api.weather.yandex.ru' && seen[seen.length - 1].headers['X-Yandex-Weather-Key'] === 'k' && /limit=7/.test(seen[seen.length - 1].path), 'Yandex call: host, key header, limit');
    let seen2 = [];
    const sw = (opts, cb) => { seen2.push(opts); return (opts.hostname === 'api.weather.yandex.ru' ? reply(403, 'forbidden') : reply(200, answer))(opts, cb); };
    tlsMod.request = sw;
    const fb = await W8.fetchForecast(44.5, 34.17, { key: 'k', lang: 'ru' });
    ok(fb.src === 'open-meteo' && fb.current.temperature_2m === 3.1 && !!fb.fellBack, 'Yandex refused: Open-Meteo fallback');
    ok(seen2.length >= 2 && seen2[0].hostname === 'api.weather.yandex.ru' && seen2[1].hostname === 'api.open-meteo.com', 'fallback order');
    tlsMod.request = reply(200, yaGeoAnswer);
    const pn = await W8.placeName(44.4987, 34.1663, 'ru', { key: 'g' });
    ok(pn === 'Ялта', 'placeName: Yandex Geocoder locality');
    ok(W8.cleanPlace('город Ялта') === 'Ялта' && W8.cleanPlace('городской округ Симферополь') === 'Симферополь', 'cleanPlace: type prefixes dropped for cached names');
    ok(seen[seen.length - 1].hostname === 'geocode-maps.yandex.ru' && /apikey=g/.test(seen[seen.length - 1].path) && /kind=locality/.test(seen[seen.length - 1].path), 'Geocoder call: apikey, kind');
    const gc = await W8.geocode('Ялта', 'ru', { key: 'g' });
    ok(near(gc.lat, 44.4987) && near(gc.lon, 34.1663) && gc.name === 'Ялта', 'geocode: Yandex Geocoder');
    tlsMod.request = real;
}

/* ---------- texts.js ---------- */
console.log('texts');
const T = require(path.join(APP, 'texts.js'));
ok(T.tr('ro', 'Feels like') === 'Se simte ca' && T.tr('en', 'Feels like') === 'Feels like', 'tr');
ok(T.weather('ro', 95) === 'Furtună' && T.weather('en', 0) === 'Clear sky', 'weather words');
ok(T.compass('ro', 270) === 'V' && T.compass('en', 315) === 'NW' && T.compass('ro', 359) === 'N', 'compass');
ok(T.day('ro', 6) === 'Sâmbătă' && T.dayShort('en', 1) === 'Mon', 'days');
// every string main.js asks for has a Romanian text
const main = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');
const asked = new Set();
main.replace(/\btr\('([^']+)'\)/g, (m, s) => asked.add(s));
['Now', 'Hourly', '7 days'].forEach((s) => asked.add(s));
asked.forEach((s) => ok(Object.prototype.hasOwnProperty.call(T.RO, s), 'Romanian text for "' + s + '"'));
// and the fonts have every letter of them
const fonts = ['label', 'bold'].map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'kit', 'runtime', 'fonts', f + '.json'), 'utf8')));
const letters = new Set();
Object.keys(T.RO).forEach((k) => { for (const ch of T.RO[k]) letters.add(ch); });
Object.keys(T.WMO).forEach((k) => { for (const ch of T.WMO[k][1]) letters.add(ch); });
['Duminică', 'Marți', 'Ялта', 'Симферополь', 'Севастополь', 'Алушта', 'Судак', 'Феодосия', 'Евпатория', 'Керчь', 'Бахчисарай', 'ACUM', 'PE ORE', '7 ZILE']
    .forEach((w) => { for (const ch of w) letters.add(ch); });
fonts.forEach((f) => f.sizes.filter((s) => s.glyphs[String('q'.codePointAt(0))]).forEach((s) => {
    letters.forEach((ch) => ok(s.glyphs[String(ch.codePointAt(0))], f.family + ' ' + s.size + ' has "' + ch + '"'));
}));

/* ---------- icons.js: every code draws on both canvases ---------- */
console.log('icons');
const icons = require(path.join(APP, 'icons.js'));
const { Canvas, ScaledCanvas } = require(path.join(ROOT, 'kit', 'runtime', 'canvas.js'));
const codes = [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99, null, 7];
[new Canvas(200, 200), new ScaledCanvas(100, 100, 2)].forEach((cv) => codes.forEach((c) => [0, 1].forEach((day) => {
    let err = null;
    try { cv.clear([0, 0, 0, 0]); icons.draw(cv, c, day, 50, 50, 80); } catch (e) { err = e; }
    ok(!err, 'icon ' + c + (day ? ' day' : ' night') + (err ? ': ' + err.message : ''));
})));
ok(icons.kind(0, 0) === 'moon' && icons.kind(0, 1) === 'sun' && icons.kind(95, 1) === 'storm', 'kinds');
// the GPU recorder has quad, circle, line, roundRect: icons.js must use nothing else
const src = fs.readFileSync(path.join(APP, 'icons.js'), 'utf8');
ok(!/cv\.(convex|triangle|stroke)\(/.test(src), 'icons use only calls the GPU recorder has');

/* ---------- Node 8 ---------- */
console.log('node 8 syntax');
let acorn = null;
try { acorn = require('acorn'); } catch (e) { console.log('  (acorn not installed: skipped)'); }
if (acorn) {
    fs.readdirSync(APP).filter((f) => f.endsWith('.js')).forEach((f) => {
        let err = null;
        try { acorn.parse(fs.readFileSync(path.join(APP, f), 'utf8'), { ecmaVersion: 2018, sourceType: 'script' }); } catch (e) { err = e; }
        ok(!err, f + ' parses as ES2018' + (err ? ': ' + err.message : ''));
    });
    // and no globals or methods Node 8 lacks (URL is fine once required from 'url')
    fs.readdirSync(APP).filter((f) => f.endsWith('.js')).forEach((f) => {
        const s = fs.readFileSync(path.join(APP, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
        ok(!/\bnew URL\(/.test(s) || /require\('url'\)/.test(s), f + ': URL required from url');
        ok(!/\b(URLSearchParams|fetch\(|globalThis|structuredClone|Object\.fromEntries)|\.(flat|flatMap|matchAll)\(|\.at\(-/.test(s), f + ': no API newer than Node 8');
    });
}

requests().catch((e) => ok(false, 'requests: ' + e.stack)).then(() => {
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fails ? fails + ' of ' + n + ' checks FAILED' : 'all ' + n + ' checks passed');
process.exit(fails ? 1 : 0);
});
