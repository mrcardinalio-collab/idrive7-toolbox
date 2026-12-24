'use strict';
/**
 * keys.js - OPTIONAL keys of the Yandex sources. The default works without them: the forecast
 * comes from Open-Meteo (free, no key, non-commercial use is fine) and the place's name from
 * OpenStreetMap's Nominatim. Delete this file or leave the strings empty for that.
 *
 * weather: the key of the Yandex Weather API (api.weather.yandex.ru), issued in the developer
 *   office (https://developer.tech.yandex.ru/services/) after a tariff is connected. It is a paid
 *   service: the free "Test" tariff runs 7 days once (up to 10,000 requests a month), then the
 *   tariffs start at 54,000 RUB a month. When the API refuses (403) the app quietly falls back
 *   to Open-Meteo, so a key is only worth it if you really intend to pay.
 * geocoder: the key of the Yandex Geocoder API (geocode-maps.yandex.ru) from the same office.
 */
module.exports = {
    weather: '',     // X-Yandex-Weather-Key (optional)
    geocoder: '',    // Geocoder apikey (optional)
};
