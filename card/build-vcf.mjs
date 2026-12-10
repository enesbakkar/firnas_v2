// Rebuilds the three vCards (TR / EN / AR) with the embedded photo.
// Edit the fields below, then run:  node card/build-vcf.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const common = {
  phone: '+905525548125',
  email: 'firnastechno@gmail.com',
  org: 'Firnas Technologies',
  web: 'https://firnastechnologies.com',
  card: 'https://firnastechnologies.com/card/',
};

const cards = {
  'enes-bakkar.vcf': {           // Turkish
    first: 'Enes', last: 'Bakkar', title: 'Kurucu & CEO',
    note: 'Firnas Technologies - otonom sistemler, İHA ve FiCo STEM eğitim ekosistemi.',
  },
  'anas-bakkar.vcf': {           // English
    first: 'Anas', last: 'Bakkar', title: 'Founder & CEO',
    note: 'Firnas Technologies - autonomous systems, UAVs and the FiCo STEM education ecosystem.',
  },
  'anas-bakkar-ar.vcf': {        // Arabic
    first: 'أنس', last: 'بكار', title: 'المؤسس والرئيس التنفيذي',
    note: 'فرناس تكنولوجيز - الأنظمة الذاتية والطائرات المسيّرة ومنظومة FiCo للتعليم في مجالات العلوم والتكنولوجيا.',
  },
};

// vCard escaping for text values, and line folding at 75 octets-ish.
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;');
const photo = readFileSync(join(here, 'enes.jpg')).toString('base64').match(/.{1,74}/g).join('\r\n ');

for (const [file, c] of Object.entries(cards)) {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${esc(c.last)};${esc(c.first)};;;`,
    `FN:${esc(`${c.first} ${c.last}`)}`,
    `ORG:${esc(common.org)}`,
    `TITLE:${esc(c.title)}`,
    `TEL;TYPE=CELL,VOICE:${common.phone}`,
    `EMAIL;TYPE=INTERNET,WORK:${common.email}`,
    `URL;TYPE=WORK:${common.web}`,
    `URL:${common.card}`,
    'X-SOCIALPROFILE;TYPE=linkedin:https://www.linkedin.com/in/ens-bkkr/',
    'X-SOCIALPROFILE;TYPE=instagram:https://www.instagram.com/ens_bkkr/',
    'X-SOCIALPROFILE;TYPE=twitter:https://x.com/ens_bkkr',
    `NOTE:${esc(c.note)}`,
    `PHOTO;ENCODING=b;TYPE=JPEG:${photo}`,
    'END:VCARD',
  ];
  writeFileSync(join(here, file), lines.join('\r\n') + '\r\n', 'utf8');
  console.log('wrote', file);
}
