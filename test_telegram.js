const https = require('https');

const options = {
  hostname: 'api.telegram.org',
  port: 443,
  path: '/bot9123041533:AAFH57OZucc0LSlUYzv-IiWf4CrJEApRUU0/getMe',
  method: 'GET',
  timeout: 10000,
  rejectUnauthorized: false,
};

const req = https.request(options, (res) => {
  let data = '';
  res.on('data', (chunk) => { data += chunk; });
  res.on('end', () => {
    console.log('STATUS:', res.statusCode);
    console.log('BODY:', data);
  });
});

req.on('error', (e) => {
  console.error('ERROR:', e.code, e.message);
});

req.on('timeout', () => {
  console.error('TIMEOUT');
  req.destroy();
});

req.end();
