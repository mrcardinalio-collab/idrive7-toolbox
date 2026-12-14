// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Robert Nisipeanu (Cluster-apps' apps/robertn_waze_cluster/tools/build.js), adapted for idrive7-toolbox
'use strict';
/**
 * Packs Cluster functions' staged tree (cluster/robertn_waze_cluster, the package as TheoneLT83/Cluster-apps
 * publishes it) into its OAP tgz with oap_pack.js's writer: every file, sorted, byte for byte the same on any machine,
 * the same bytes as Cluster-apps' release. The MGU Store runs it on the head unit (mgu-repo.json):
 *
 *   node cluster/tools/build.js <id>     ->  dist/<id>@<version>.tgz
 *
 * The package has no node_modules/oap-sdk: the Store's deploy tool generates it on the head unit. Node 8.
 */
const fs = require('fs');
const path = require('path');
const { tgz, MTIME } = require('./oap_pack.js');

const ROOT = path.join(__dirname, '..', '..');

function files(dir, rel) {
    return fs.readdirSync(path.join(dir, rel)).sort().reduce((out, n) => {
        const r = rel ? rel + '/' + n : n;
        const st = fs.lstatSync(path.join(dir, r));
        return st.isDirectory() ? out.concat(files(dir, r)) : st.isFile() && n !== '.DS_Store' && !n.startsWith('._') ? out.concat(r) : out;
    }, []);
}

try {
    const id = process.argv[2] || 'robertn_waze_cluster';
    // an install beside another source's copy builds under <id>2: its folder is a copy named for it
    const dir = fs.existsSync(path.join(ROOT, 'cluster', id)) ? path.join(ROOT, 'cluster', id) : path.join(ROOT, 'cluster', 'robertn_waze_cluster');
    const version = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version;
    const outDir = path.join(ROOT, 'dist');
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);
    const out = path.join(outDir, id + '@' + version + '.tgz');
    const list = files(dir, '');
    fs.writeFileSync(out, tgz(list.map((rel) => ({ name: rel, data: fs.readFileSync(path.join(dir, rel)), mode: 0o644 })), MTIME));
    console.log(JSON.stringify({ tgz: path.relative(ROOT, out), files: list.length }));
} catch (e) {
    console.error('build: ' + e.message);
    process.exitCode = 1;
}
