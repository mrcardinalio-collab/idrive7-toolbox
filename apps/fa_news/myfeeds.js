'use strict';
/**
 * myfeeds.js - the feeds the driver adds in the car (the "My feeds" tab), kept in data/myfeeds.json:
 * { feeds: [{ id, name, url, on }] }, at most MAX.
 *
 *   find(text, fetchText)  what was typed -> { url, name, count }: a feed's address as it is, or a site's address or
 *                          name ("digi24.ro"): the feed its home page names (<link rel="alternate" type="...rss/atom">),
 *                          else the usual places (/feed, /rss, /rss.xml, /atom.xml, /index.xml, /feed.xml)
 *   MyFeeds(dataDir)       list(), add({ url, name }), toggle(id), remove(id); the built-in sources (sources.js)
 *                          the driver removed: hide(id), isHidden(id), hidden(), restore()
 */
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const F = require('./feeds');

const MAX = 20;
const GUESSES = ['/feed', '/rss', '/rss.xml', '/feed/', '/atom.xml', '/index.xml', '/feed.xml', '/feeds/posts/default'];

/** What was typed as an address: https:// added when there is no scheme; null when it is no web address. */
function normalize(text) {
    let s = String(text || '').trim().replace(/\s+/g, '');
    if (!s) return null;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
    let u;
    try { u = new URL(s); } catch (e) { return null; }
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || !/\./.test(u.hostname)) return null;
    return u.toString();
}

/** The feed addresses a web page names in its head (alternate links of an RSS or Atom type), absolute. */
function linked(html, base) {
    const out = [], re = /<link\b([^>]*)>/gi;
    let m;
    while ((m = re.exec(String(html || '').slice(0, 300000)))) {
        const a = m[1];
        if (!/rel\s*=\s*["']?[^"'>]*alternate/i.test(a) || !/type\s*=\s*["']?application\/(rss|atom)\+xml/i.test(a)) continue;
        const h = /href\s*=\s*["']([^"']+)["']/i.exec(a);
        if (!h) continue;
        try { out.push(new URL(h[1].replace(/&amp;/g, '&'), base).toString()); } catch (e) { /* a bad one */ }
    }
    return out;
}

async function tryFeed(url, fetchText) {
    const xml = await fetchText(url);
    if (!F.isFeed(xml)) return { page: xml };
    const items = F.parse(xml, { id: 'x', name: '', url, group: 'mine' }, Date.now());
    if (!items.length) throw new Error('the feed has no stories');
    let name = F.feedTitle(xml);
    if (!name) { try { name = new URL(url).hostname.replace(/^www\./, ''); } catch (e) { name = url; } }
    return { feed: { url, name, count: items.length } };
}

/** Finds the feed for what was typed (see the top). Rejects with a short reason in English. */
async function find(text, fetchText) {
    fetchText = fetchText || F.fetchText;
    const url = normalize(text);
    if (!url) throw new Error('not a web address');
    let first;
    try { first = await tryFeed(url, fetchText); } catch (e) {
        // a site name typed without www. that does not answer: once more with it
        const u = new URL(url);
        if (/^www\./.test(u.hostname) || u.pathname !== '/') throw e;
        u.hostname = 'www.' + u.hostname;
        first = await tryFeed(u.toString(), fetchText);
    }
    if (first.feed) return first.feed;
    const tried = new Set([url]);
    for (const f of linked(first.page, url)) {
        if (tried.has(f)) continue;
        tried.add(f);
        try { const r = await tryFeed(f, fetchText); if (r.feed) return r.feed; } catch (e) { /* the next */ }
    }
    const origin = new URL(url).origin;
    for (const g of GUESSES) {
        const f = origin + g;
        if (tried.has(f)) continue;
        tried.add(f);
        try { const r = await tryFeed(f, fetchText); if (r.feed) return r.feed; } catch (e) { /* the next */ }
    }
    throw new Error('no feed found on this site');
}

class MyFeeds {
    constructor(dataDir, log) {
        this.file = dataDir ? path.join(dataDir, 'myfeeds.json') : null; this.log = log;
        this.feeds = []; this.removed = [];
        try {
            const j = JSON.parse(fs.readFileSync(this.file, 'utf8'));
            this.feeds = (j.feeds || []).filter((f) => f && f.id && f.url);
            this.removed = (j.removed || []).filter((x) => typeof x === 'string');
        } catch (e) { /* none yet */ }
    }
    _save() {
        if (!this.file) return;
        try { fs.writeFileSync(this.file + '.tmp', JSON.stringify({ feeds: this.feeds, removed: this.removed }, null, 1)); fs.renameSync(this.file + '.tmp', this.file); } catch (e) { if (this.log) this.log.warn('save my feeds: ' + e); }
    }
    list() { return this.feeds.slice(); }
    /** the sources of the feeds switched on, as sources.js has them */
    sources() { return this.feeds.filter((f) => f.on !== false).map((f) => ({ id: f.id, name: f.name, group: 'mine', url: f.url })); }
    add(feed) {
        if (this.feeds.some((f) => f.url === feed.url)) throw new Error('already added');
        if (this.feeds.length >= MAX) throw new Error('at most ' + MAX + ' feeds');
        const f = { id: 'my_' + F.hash(feed.url), name: String(feed.name || feed.url).slice(0, 60), url: feed.url, on: true };
        this.feeds.push(f);
        this._save();
        return f;
    }
    toggle(id) { const f = this.feeds.find((x) => x.id === id); if (f) { f.on = f.on === false; this._save(); } return f; }
    hide(id) { if (this.removed.indexOf(id) < 0) { this.removed.push(id); this._save(); } }
    isHidden(id) { return this.removed.indexOf(id) >= 0; }
    hidden() { return this.removed.slice(); }
    restore() { if (this.removed.length) { this.removed = []; this._save(); } }
    remove(id) { const n = this.feeds.length; this.feeds = this.feeds.filter((x) => x.id !== id); if (this.feeds.length !== n) this._save(); }
}

module.exports = { find, normalize, linked, MyFeeds, MAX };
