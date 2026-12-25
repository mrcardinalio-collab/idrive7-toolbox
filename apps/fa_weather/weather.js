'use strict';
/**
 * weather.js - the forecast from the Yandex Weather API (api.weather.yandex.ru/v2/forecast, a key
 * from keys.js) and the place's name from the Yandex Geocoder (geocode-maps.yandex.ru/v1, its own
 * key from keys.js). Without keys, or when Yandex refuses, the same functions fall back to
 * Open-Meteo (open-meteo.com: free, no key, data CC BY 4.0) and OpenStreetMap's Nominatim, over
 * the internet mgu-uplink gives the app (package.json "mguInternet": the kit resolves names
 * through the uplink's DNS, kit/runtime/uplink.js). HTTPS through kit/runtime/tls_dates.js: a head
 * unit whose clock is off still connects, every certificate is checked all the same. Node 8.
 *
 *   fetchForecast(lat, lon, { key, lang }) -> Promise<forecast>   (parse()/yaParse() for its shape)
 *   placeName(lat, lon, lang, { key })     -> Promise<string|null>
 *   geocode(name, lang, { key })           -> Promise<{ lat, lon, name }|null>
 *   Cache(dataDir)                          the last forecast and the place names, kept between starts
 *
 * Times come as Unix seconds plus the place's UTC offset, so days and hours are the place's own,
 * whatever time zone the head unit's clock is set to. Every forecast carries src: 'yandex' | 'open-meteo'.
 */
const fs = require('fs');
const path = require('path');
let tls = null;
try { tls = require('./kit/tls_dates'); } catch (e) { tls = null; }
const https = require('https');
const { URL } = require('url');     // (Node 8: not a global yet)

const UA = 'idrive7-weather/1.0 (BMW iDrive 7 head-unit weather app)';
const TIMEOUT_MS = 20000;

function getJson(url, headers) {
    return new Promise((resolve, reject) => {
        const u = new URL(url);
        const opts = { hostname: u.hostname, port: 443, path: u.pathname + u.search, method: 'GET', timeout: TIMEOUT_MS,
            headers: Object.assign({ 'User-Agent': UA, Accept: 'application/json' }, headers || {}) };
        let done = false;
        const fail = (e) => { if (!done) { done = true; reject(e); } };
        const req = (tls ? tls.request : https.request)(opts, (res) => {
            const chunks = [];
            let size = 0;
            res.on('data', (c) => { size += c.length; if (size > 2 * 1024 * 1024) { req.abort(); fail(new Error('answer too big')); } else chunks.push(c); });
            res.on('end', () => {
                if (done) return;
                const body = Buffer.concat(chunks).toString('utf8');
                if (res.statusCode !== 200) { done = true; return reject(new Error('HTTP ' + res.statusCode + ' ' + body.slice(0, 160))); }
                try { done = true; resolve(JSON.parse(body)); } catch (e) { reject(new Error('bad JSON: ' + e.message)); }
            });
            res.on('error', fail);
        });
        req.on('error', fail);
        req.on('timeout', () => { req.abort(); fail(new Error('timed out')); });
        req.end();
    });
}

const isNum = (v) => typeof v === 'number' && isFinite(v);
const num = (v) => (isNum(v) ? v : null);

/* ---------- Open-Meteo (the free fallback without a Yandex key) ---------- */

const CURRENT = ['temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'is_day', 'precipitation', 'weather_code',
    'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m'];
const HOURLY = ['temperature_2m', 'precipitation_probability', 'precipitation', 'weather_code', 'is_day'];
const DAILY = ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'sunrise', 'sunset', 'uv_index_max',
    'precipitation_sum', 'precipitation_probability_max', 'wind_speed_10m_max'];

function forecastUrl(lat, lon) {
    const r = (x) => (Math.round(x * 100) / 100).toFixed(2);      // about 1 km: the model grid is coarser anyway
    return 'https://api.open-meteo.com/v1/forecast?latitude=' + r(lat) + '&longitude=' + r(lon) +
        '&current=' + CURRENT.join(',') + '&hourly=' + HOURLY.join(',') + '&daily=' + DAILY.join(',') +
        '&timezone=auto&timeformat=unixtime&forecast_days=7&wind_speed_unit=kmh';
}

/** Open-Meteo's answer -> { at, src, lat, lon, offset, tz, current, hourly: [..], daily: [..] }. */
function parse(j, now) {
    const cols = (block, names) => {
        const b = j[block] || {}, t = b.time || [];
        return t.map((time, i) => {
            const o = { t: time };
            names.forEach((n) => { o[n] = b[n] ? b[n][i] : null; });
            return o;
        });
    };
    const c = j.current || {};
    const cur = { t: c.time };
    CURRENT.forEach((n) => { cur[n] = c[n] != null ? c[n] : null; });
    return {
        at: now || Date.now(), src: 'open-meteo', lat: j.latitude, lon: j.longitude, elevation: j.elevation,
        offset: j.utc_offset_seconds || 0, tz: j.timezone || '',
        current: cur, hourly: cols('hourly', HOURLY), daily: cols('daily', DAILY),
    };
}

/* ---------- Yandex Weather (api.weather.yandex.ru/v2/forecast) ---------- */

const YA_LANG = { ru: 'ru_RU', en: 'en_US', ro: 'en_US' };   // the API has no Romanian: English instead
const YA_CONDS = {
    'clear': 0, 'partly-cloudy': 1, 'cloudy': 2, 'overcast': 3,
    'light-rain': 61, 'rain': 63, 'heavy-rain': 65, 'showers': 81,
    'wet-snow': 66, 'light-snow': 71, 'snow': 73, 'snow-showers': 85,
    'hail': 99, 'thunderstorm': 95, 'thunderstorm-with-rain': 96, 'thunderstorm-with-hail': 99,
};
const YA_WIND = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 };   // 'c' (calm) -> null
const YA_PARTS = ['night', 'morning', 'day', 'evening'];
const MMHG_TO_HPA = 1.33322;      // pressure_mm -> hPa, as pressure_msl

/** A Yandex point (fact / hour / part) -> the WMO code the app draws with. */
function yaCode(f) {
    if (!f) return null;
    if (f.is_thunder) return (f.prec_type === 4 || (f.condition || '') === 'thunderstorm-with-hail') ? 99 : 95;
    let c = YA_CONDS[f.condition];
    if (c == null) {
        const cn = Number(f.cloudness);
        c = isFinite(cn) ? [0, 1, 2, 2, 3][Math.max(0, Math.min(4, Math.round(cn * 4)))] : null;
    }
    return c == null ? null : c;
}

/** 'HH:MM' of a day whose local midnight is at unix ts -> unix seconds; null if not given. */
function yaClock(ts, str) {
    if (typeof str !== 'string') return null;
    const m = str.match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    return (ts || 0) + Number(m[1]) * 3600 + Number(m[2]) * 60;
}

/** Is the hour in daylight: between the day's sunrise and sunset; 1 when those are not given. */
function yaIsDay(f, h) {
    const sr = yaClock(f.date_ts, f.sunrise), ss = yaClock(f.date_ts, f.sunset);
    const t = num(h.hour_ts) != null ? h.hour_ts : h.t;
    if (sr != null && ss != null) return t >= sr && t < ss ? 1 : 0;
    return 1;
}

const yaParts = (f) => YA_PARTS.map((k) => (f && f.parts && f.parts[k]) || null).filter(Boolean);
const yaMax = (arr) => { let v = null; (arr || []).forEach((x) => { if (isNum(x) && (v == null || x > v)) v = x; }); return v; };
const yaMin = (arr) => { let v = null; (arr || []).forEach((x) => { if (isNum(x) && (v == null || x < v)) v = x; }); return v; };
const yaSum = (arr) => { let s = null; (arr || []).forEach((x) => { if (isNum(x)) s = (s == null ? 0 : s) + x; }); return s == null ? null : Math.round(s * 100) / 100; };

/** Yandex's answer -> the same shape parse() returns, with src: 'yandex'. */
function yaParse(j, now) {
    const info = (j && j.info) || {}, tz = info.tzinfo || {};
    const offset = num(tz.offset) || 0;
    const fact = (j && j.fact) || {};
    const cur = {
        t: fact.obs_time != null ? fact.obs_time : (j && j.now),
        temperature_2m: num(fact.temp),
        relative_humidity_2m: num(fact.humidity),
        apparent_temperature: num(fact.feels_like),
        is_day: fact.daytime === 'n' ? 0 : 1,
        precipitation: num(fact.prec_mm),
        weather_code: yaCode(fact),
        cloud_cover: num(fact.cloudness) == null ? null : fact.cloudness * 100,
        pressure_msl: num(fact.pressure_mm) == null ? null : fact.pressure_mm * MMHG_TO_HPA,
        wind_speed_10m: num(fact.wind_speed) == null ? null : fact.wind_speed * 3.6,
        wind_direction_10m: YA_WIND[fact.wind_dir] != null ? YA_WIND[fact.wind_dir] : null,
        wind_gusts_10m: num(fact.wind_gust) == null ? null : fact.wind_gust * 3.6,
    };
    const forecasts = (j && j.forecasts) || [];
    const hourly = [], daily = [];
    forecasts.forEach((f) => {
        if (!f) return;
        ((f.hours) || []).forEach((h) => {
            if (!h) return;
            hourly.push({
                t: h.hour_ts,
                temperature_2m: num(h.temp),
                precipitation_probability: null,      // the REST API gives no per-hour probability
                precipitation: num(h.prec_mm),
                weather_code: yaCode(h),
                is_day: yaIsDay(f, h),
            });
        });
        const parts = yaParts(f);
        const p = (f.parts || {});
        const dsrc = p.day || p.day_short || p.morning || p.evening || p.night || parts[0] || null;
        daily.push({
            t: f.date_ts,
            weather_code: yaCode(dsrc),
            temperature_2m_max: yaMax(parts.map((x) => x.temp_max)),
            temperature_2m_min: yaMin(parts.map((x) => x.temp_min)),
            sunrise: yaClock(f.date_ts, f.sunrise),
            sunset: yaClock(f.date_ts, f.sunset),
            uv_index_max: yaMax(parts.map((x) => x.uv_index)),
            precipitation_sum: yaSum(parts.map((x) => x.prec_mm)),
            precipitation_probability_max: yaMax(parts.map((x) => x.prec_prob)),
            wind_speed_10m_max: (function () { const w = yaMax(parts.map((x) => x.wind_speed)); return w == null ? null : w * 3.6; })(),
        });
    });
    return {
        at: now || Date.now(), src: 'yandex', lat: info.lat, lon: info.lon, elevation: null,
        offset: offset, tz: tz.name || '',
        current: cur, hourly: hourly, daily: daily,
    };
}

function forecastUrlYa(lat, lon, lang) {
    const r = (x) => (Math.round(x * 100) / 100).toFixed(2);
    return 'https://api.weather.yandex.ru/v2/forecast?lat=' + r(lat) + '&lon=' + r(lon) +
        '&lang=' + (YA_LANG[lang] || 'ru_RU') + '&limit=7&hours=true&extra=true';
}

async function fetchForecast(lat, lon, opts) {
    opts = opts || {};
    if (opts.key) {
        try {
            const j = await getJson(forecastUrlYa(lat, lon, opts.lang), { 'X-Yandex-Weather-Key': String(opts.key) });
            return yaParse(j);
        } catch (e) {
            // the key is wrong, the tariff has run out or the network failed: the forecast is not lost
            const fc = await fetchForecast(lat, lon, {});
            fc.fellBack = String(e.message || e);
            return fc;
        }
    }
    return getJson(forecastUrl(lat, lon)).then((j) => {
        if (j.error) throw new Error(j.reason || 'Open-Meteo error');
        return parse(j);
    });
}

/* ---------- place names: the Yandex Geocoder, else Nominatim ---------- */

const YA_GEO_LANG = { ru: 'ru_RU', en: 'en_US', ro: 'en_US' };
const GEO_URL = 'https://geocode-maps.yandex.ru/v1/';

/** The Yandex Geocoder's answer -> the locality's name; null if none. */
function yaPlace(j) {
    const o = j && j.response && j.response.GeoObjectCollection;
    const g = o && o.featureMember && o.featureMember.length && o.featureMember[0].GeoObject;
    if (!g) return null;
    const md = g.metaDataProperty && g.metaDataProperty.GeocoderMetaData;
    const comps = md && md.Address && md.Address.Components;
    if (comps) { const loc = comps.filter((c) => c.kind === 'locality').pop(); if (loc && loc.name) return loc.name; }
    if (md && md.text) { const a = md.text.split(','); return (a[1] || a[0] || '').trim() || null; }
    return null;
}

/** The town (or village, municipality) at a position, in the app's language; null if none. */
// OSM and Yandex sometimes return the locality with its type: «город Ялта»,
// «городской округ Симферополь». The widget title wants only the name.
const PLACE_TYPE = new RegExp('^(\u0433\u043e\u0440\u043e\u0434\u0441\u043a\u043e\u0439 \u043e\u043a\u0440\u0443\u0433|\u0433\u043e\u0440\u043e\u0434|city|ora\u015f)\\s+', 'i');
function cleanPlace(n) { return n ? String(n).replace(PLACE_TYPE, '') : n; }
async function placeName(lat, lon, lang, opts) {
    opts = opts || {};
    if (opts.key) {
        try {
            const url = GEO_URL + '?apikey=' + encodeURIComponent(String(opts.key)) +
                '&geocode=' + lon.toFixed(5) + ',' + lat.toFixed(5) + '&sco=longlat&kind=locality&results=1&format=json&lang=' + (YA_GEO_LANG[lang] || 'ru_RU');
            const j = await getJson(url);
            return cleanPlace(yaPlace(j));
        } catch (e) { /* fall back to Nominatim below */ }
    }
    const url = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&addressdetails=1&lat=' +
        lat.toFixed(3) + '&lon=' + lon.toFixed(3) + '&accept-language=' + (lang === 'en' ? 'en' : lang === 'ru' ? 'ru' : 'ro');
    return getJson(url).then((j) => {
        const a = (j && j.address) || {};
        return cleanPlace(a.city || a.town || a.village || a.municipality || a.suburb || a.county || (j && j.name) || null);
    });
}

/** Город по названию -> координаты; the Yandex Geocoder with a key, else Open-Meteo geocoding. */
async function geocode(name, lang, opts) {
    opts = opts || {};
    if (opts.key) {
        try {
            const url = GEO_URL + '?apikey=' + encodeURIComponent(String(opts.key)) +
                '&geocode=' + encodeURIComponent(String(name || '') + ', \u0420\u043e\u0441\u0441\u0438\u044f') +
                '&results=1&format=json&lang=' + (YA_GEO_LANG[lang] || 'ru_RU');
            const j = await getJson(url);
            const o = j && j.response && j.response.GeoObjectCollection;
            const g = o && o.featureMember && o.featureMember.length && o.featureMember[0].GeoObject;
            const pos = g && g.Point && g.Point.pos;
            if (pos) {
                const p = String(pos).split(' ');
                if (p.length === 2) return { lat: Number(p[1]), lon: Number(p[0]), name: yaPlace(j) || String(name) };
            }
            return null;
        } catch (e) { /* fall back to Open-Meteo below */ }
    }
    const url = 'https://geocoding-api.open-meteo.com/v1/search?count=5&language=' +
        (lang === 'en' ? 'en' : lang === 'ru' ? 'ru' : 'ro') + '&name=' + encodeURIComponent(String(name || ''));
    return getJson(url).then((j) => {
        const r = (j && j.results && j.results[0]) || null;
        return r ? { lat: r.latitude, lon: r.longitude, name: r.name } : null;
    });
}

/** Distance in km between two positions (haversine). */
function km(a, b) {
    if (!a || !b) return Infinity;
    const R = 6371, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** The last forecast and the place names looked up, in data/forecast.json and data/places.json. */
class Cache {
    constructor(dataDir, log) {
        this.dir = dataDir; this.log = log;
        this.forecast = this._read('forecast.json');
        this.places = this._read('places.json') || [];
        this.geos = this._read('geos.json') || {};
    }
    _read(f) { try { return JSON.parse(fs.readFileSync(path.join(this.dir, f), 'utf8')); } catch (e) { return null; } }
    _write(f, v) {
        if (!this.dir) return;
        try { const p = path.join(this.dir, f); fs.writeFileSync(p + '.tmp', JSON.stringify(v)); fs.renameSync(p + '.tmp', p); } catch (e) { if (this.log) this.log.warn('save ' + f + ': ' + e); }
    }
    setForecast(fc) { this.forecast = fc; this._write('forecast.json', fc); }
    /** A name already looked up within 2 km of here, in this language. */
    place(pos, lang) { const p = this.places.find((x) => x.lang === lang && km(x, pos) < 2); return p ? cleanPlace(p.name) : null; }
    addPlace(pos, lang, name) {
        this.places = [{ lat: Math.round(pos.lat * 1000) / 1000, lon: Math.round(pos.lon * 1000) / 1000, lang, name }]
            .concat(this.places.filter((x) => !(x.lang === lang && km(x, pos) < 2))).slice(0, 40);
        this._write('places.json', this.places);
    }
    /** Coordinates of a city picked in the app earlier, or null. */
    geo(name) { const g = this.geos[String(name || '').toLowerCase()]; return g || null; }
    addGeo(name, g) {
        this.geos[String(name || '').toLowerCase()] = { lat: Math.round(g.lat * 1000) / 1000, lon: Math.round(g.lon * 1000) / 1000, found: g.found || null };
        this._write('geos.json', this.geos);
    }
}

module.exports = { fetchForecast, placeName, geocode, cleanPlace, parse, yaParse, yaCode, forecastUrl, forecastUrlYa, km, Cache, getJson };
