'use strict';
const mgu = require('./kit/mgu');
const G = require('./kit/gauges');
const { ScaledCanvas, withAlpha } = require('./kit/canvas');
const T = require('./texts');
const icons = require('./icons');
const W8 = require('./weather');
const { Gps } = require('./gps');
const sample = require('./sample');
const cities = require('./cities.json');  // Импорт файла с городами

const W = 1600, H = 520, TOP = 44;
const PAGES = ['Now', 'Hourly', '7 days'];
const L = { literal: true };
const LB = { literal: true, font: 'bold' };
const RETRY_MS = [60e3, 120e3, 300e3, 600e3];
const MOVED_KM = 8;

let searchQuery = '';

// Функция фильтрации городов
function filterCities(query) {
    const lowerQuery = query.toLowerCase();
    return Object.entries(cities).reduce((acc, [region, regions]) => {
        const filteredRegion = Object.entries(regions).reduce((regionAcc, [cityGroup, cities]) => {
            if (typeof cities === 'string') {
                if (cities.toLowerCase().includes(lowerQuery)) {
                    regionAcc[cityGroup] = cities;
                }
            } else {
                const filteredCities = Object.fromEntries(
                    Object.entries(cities).filter(([city, name]) => name.toLowerCase().includes(lowerQuery))
                );
                if (Object.keys(filteredCities).length > 0) {
                    regionAcc[cityGroup] = filteredCities;
                }
            }
            return regionAcc;
        }, {});
        if (Object.keys(filteredRegion).length > 0) {
            acc[region] = filteredRegion;
        }
        return acc;
    }, {});
}

// Отрисовка меню регионов
function renderRegionMenu() {
    const filteredCities = filterCities(searchQuery);
    const menuItems = [];
    
    Object.entries(filteredCities).forEach(([region, regions]) => {
        menuItems.push({
            title: tr(region),
            items: renderRegionItems(regions)
        });
    });
    
    ui.setMenuItems(menuItems);
}

// Формирование списка городов
function renderRegionItems(regions) {
    const items = [];
    
    Object.entries(regions).forEach(([cityGroup, cities]) => {
        if (typeof cities === 'string') {
            items.push({
                title: tr(cities),
                action: () => selectCity(cities)
            });
        } else {
            items.push({
                title: tr(cityGroup),
                items: Object.entries(cities).map(([code, name]) => ({
                    title: tr(name),
                    action: () => selectCity(name)
                }))
            });
        }
    });
    
    return items;
}

// Сохранение выбранного города
function selectCity(cityName) {
    settings.set('location', cityName.toLowerCase());
    ui.navigate('MAIN');
    redraw();
}

// Обработка действий экрана выбора города
function handleCitySelect(action) {
    switch (action) {
        case 'search_city':
            showSearchScreen();
            break;
        case 'select_region':
            showRegionScreen();
            break;
        default:
            ui.navigate('MAIN');
    }
}

// Экран поиска
function showSearchScreen() {
    ui.navigate('CITY_SELECT');
    ui.setTextInput(searchQuery, handleSearchInput);
}

// Экран выбора региона
function showRegionScreen() {
    ui.navigate('CITY_SELECT');
    renderRegionMenu();
}

// Обработка ввода в поиске
function handleSearchInput(query) {
    searchQuery = query;
    redraw();
}

mgu.run({
    async start(ctx) {
        const { ui, settings, log } = ctx;
        const lang = () => (settings.get('language') === 'en' ? 'en' : settings.get('language') === 'ru' ? '
