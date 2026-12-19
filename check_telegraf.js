const t = require('telegraf');
console.log('KEYS:', Object.keys(t).join(','));
const p = require('telegraf/package.json');
console.log('MAIN:', p.main);
console.log('TYPES:', p.types);
console.log('VERSION:', p.version);
