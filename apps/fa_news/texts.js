'use strict';
/** texts.js - the app's words in Romanian and English (setting "language", switched at once). */

const RO = {
    'All': 'Toate',
    'Romania': 'România',
    'Auto & Tech': 'Auto & Tech',
    'World': 'Internațional',
    'Sport': 'Sport',
    'Next category': 'Categoria următoare',
    'Next story': 'Următoarea',
    'Open': 'Deschide',
    'Back': 'Înapoi',
    'Settings': 'Setări',
    'Refresh': 'Actualizează',
    'Updating...': 'Se actualizează...',
    'Updated': 'Actualizat',
    'No news yet': 'Încă nu există știri',
    'No news in this category': 'Nicio știre în această categorie',
    'Turn sources on in Settings': 'Activează surse din Setări',
    'Waiting for internet...': 'Se așteaptă internetul...',
    'No internet: showing the saved news': 'Fără internet: știrile salvate',
    'Install mgu-uplink and connect the car to the internet': 'Instalează mgu-uplink și conectează mașina la internet',
    'Scan to read the full story on your phone': 'Scanează pentru articolul complet pe telefon',
    'No summary in the feed': 'Fluxul nu are rezumat pentru această știre',
    'just now': 'chiar acum',
    'ago': 'în urmă',
    'stories': 'știri',
    'sources failed': 'surse nu au răspuns',
    'Demo data': 'Date demo',
    'Mine': 'Ale mele',
    '+ RSS': '+ RSS',
    'My feeds': 'Feed-urile mele',
    'Feeds': 'Feed-uri',
    'mine': 'ale mele',
    'built in': 'incluse',
    'RESTORE': 'RESTAUREAZĂ',
    '+ ADD FEED': '+ ADAUGĂ FEED',
    "No feed added yet. Press + ADD FEED and type the site (for example digi24.ro) or the feed's address.":
        'Niciun feed adăugat. Apasă + ADAUGĂ FEED și scrie site-ul (de exemplu digi24.ro) sau adresa feed-ului.',
    'off': 'oprit',
    'Error': 'Eroare',
    'waiting for the next update': 'se încarcă la următoarea actualizare',
    'ON': 'PORNIT',
    'OFF': 'OPRIT',
    'REMOVE': 'ȘTERGE',
    'SURE?': 'SIGUR?',
    'Add an RSS feed': 'Adaugă un feed RSS',
    'Feeds can be added only with the car standing': 'Feed-urile se adaugă doar cu mașina oprită',
    'site or feed address, e.g. digi24.ro': 'site sau adresa feed-ului, de ex. digi24.ro',
    '< DELETE': '< ȘTERGE',
    'Cancel': 'Renunță',
    'ADD': 'ADAUGĂ',
    'Searching...': 'Caut...',
    'Looking for the feed...': 'Caut feed-ul...',
    'Not added': 'Nu s-a adăugat',
};
/* the reasons myfeeds.js gives, in Romanian */
const WHY = {
    'not a web address': 'nu e o adresă web',
    'no feed found on this site': 'n-am găsit niciun feed pe acest site',
    'the feed has no stories': 'feed-ul nu are știri',
    'already added': 'e deja adăugat',
    'timed out': 'nu răspunde (timp depășit)',
};
function why(m) {
    if (WHY[m]) return WHY[m];
    if (/^at most \d+ feeds$/.test(m)) return 'cel mult ' + m.replace(/\D+/g, '') + ' feed-uri';
    if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/.test(m)) return 'site-ul nu există sau nu e internet';
    return m;
}

const GROUP_NAMES = { all: 'All', ro: 'Romania', autotech: 'Auto & Tech', world: 'World', sport: 'Sport', mine: 'Mine', feeds: '+ RSS' };

const lang = (l) => (l === 'en' ? 'en' : 'ro');
function tr(l, s) { return lang(l) === 'ro' && Object.prototype.hasOwnProperty.call(RO, s) ? RO[s] : s; }

/** "5 min", "3 h", "2 days" ago, in the language. */
function age(l, at, now) {
    const m = Math.max(0, Math.round(((now || Date.now()) - at) / 60e3));
    if (m < 1) return tr(l, 'just now');
    const v = m < 60 ? m + ' min' : m < 48 * 60 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + (lang(l) === 'ro' ? ' zile' : ' days');
    return lang(l) === 'ro' ? 'acum ' + v : v + ' ' + tr(l, 'ago');
}

module.exports = { tr, age, RO, GROUP_NAMES, why };
