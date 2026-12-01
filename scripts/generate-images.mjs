// Recrée en haute définition les images 3D déformées par l'agrandissement,
// à partir des originales de images-source/ (API d'images d'OpenAI, payante à l'image).
//
//   node scripts/generate-images.mjs coach-melissa exo-squats   essais dans images-source/hd/
//   node scripts/generate-images.mjs --all                      toutes celles qui manquent
//   node scripts/generate-images.mjs --apply [noms]             copie les essais validés dans public/images/3d/
//   --force : régénère même si l'image HD existe déjà
//
// La clé vient de OPENAI_API_KEY (variable d'environnement ou .env.local, jamais dans git).

import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { setDefaultResultOrder } from 'node:dns';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

setDefaultResultOrder('ipv4first');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = join(ROOT, 'images-source');
const HD = join(SOURCE, 'hd');
const PUBLIC = join(ROOT, 'public', 'images', '3d');

const MODEL = process.env.IMAGE_MODEL || 'gpt-image-2.5-sunburst';
const SIZE = '1200x960';
const PARALLEL = 3;
// Tarifs publics en dollars par million de jetons (estimation affichée, la facture OpenAI fait foi).
const PRICE = { text: 5, image: 8, output: 30 };

const PROMPT = [
  'Remaster the reference image in crisp high definition. It is a small, low resolution 3D character render.',
  'Keep exactly the same composition, framing, camera angle, pose, characters, face shapes, skin tones,',
  'hairstyles, clothing, objects, background, colors, lighting and soft clay / Pixar-like material.',
  'Do not add, remove or move anything, and do not zoom.',
  'Only restore clean detail: natural symmetrical eyes looking in the same direction, well-formed faces and',
  'teeth, hands with correct fingers, correctly shaped equipment and objects, smooth clean edges.',
  'No outlines, no over-sharpening, no added text, logo or watermark.',
].join(' ');

async function apiKey() {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  const file = join(ROOT, '.env.local');
  const text = existsSync(file) ? await readFile(file, 'utf8') : '';
  const match = text.match(/^\s*OPENAI_API_KEY\s*=\s*["']?([^"'\r\n]+)/m);
  if (!match) throw new Error('OPENAI_API_KEY absente (.env.local).');
  return match[1].trim();
}

/** Noms des images de l'application qui ont une originale dans images-source/. */
async function allNames() {
  const used = (await readdir(PUBLIC)).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4));
  return used.filter((name) => existsSync(join(SOURCE, `${name}.png`)));
}

async function generate(name, key) {
  const source = join(SOURCE, `${name}.png`);
  if (!existsSync(source)) throw new Error(`originale introuvable : images-source/${name}.png`);
  const bytes = await readFile(source);

  for (let attempt = 1; ; attempt++) {
    const form = new FormData();
    form.set('model', MODEL);
    form.set('prompt', PROMPT);
    form.set('size', SIZE);
    form.set('quality', 'high');
    form.set('output_format', 'jpeg');
    form.set('output_compression', '90');
    form.set('image', new Blob([bytes], { type: 'image/png' }), `${name}.png`);

    const res = await fetch('https://api.openai.com/v1/images/edits', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(300_000),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.data?.[0]?.b64_json) {
      await writeFile(join(HD, `${name}.jpg`), Buffer.from(body.data[0].b64_json, 'base64'));
      return cost(body.usage);
    }
    const code = body.error?.code ?? '';
    const noCredit = ['credit_balance_exhausted', 'insufficient_quota', 'billing_hard_limit_reached'].includes(code);
    const temporary = (res.status === 429 && !noCredit) || res.status >= 500;
    if (temporary && attempt < 5) {
      await new Promise((r) => setTimeout(r, attempt * 15_000));
      continue;
    }
    const error = new Error(`${res.status} ${code} ${body.error?.message ?? 'réponse sans image'}`);
    // Sans crédit ou sans accès, inutile d'essayer les images suivantes.
    error.fatal = res.status === 401 || res.status === 403 || noCredit;
    throw error;
  }
}

function cost(usage) {
  if (!usage) return null;
  const image = usage.input_tokens_details?.image_tokens ?? 0;
  const text = usage.input_tokens_details?.text_tokens ?? (usage.input_tokens ?? 0) - image;
  return (text * PRICE.text + image * PRICE.image + (usage.output_tokens ?? 0) * PRICE.output) / 1_000_000;
}

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
let names = args.filter((a) => !a.startsWith('--'));

await mkdir(HD, { recursive: true });

if (flags.has('--apply')) {
  if (!names.length) names = (await readdir(HD)).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4));
  for (const name of names) await copyFile(join(HD, `${name}.jpg`), join(PUBLIC, `${name}.jpg`));
  console.log(`${names.length} image(s) copiée(s) dans public/images/3d/`);
} else {
  if (flags.has('--all')) names = await allNames();
  if (!names.length) throw new Error('Indique des noms d\'images ou --all.');
  if (!flags.has('--force')) names = names.filter((name) => !existsSync(join(HD, `${name}.jpg`)));

  const key = await apiKey();
  const queue = [...names];
  let done = 0;
  let total = 0;
  let failed = 0;
  let stop = false;

  console.log(`${queue.length} image(s) à générer avec ${MODEL} (${SIZE})`);
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (queue.length && !stop) {
        const name = queue.shift();
        try {
          const dollars = await generate(name, key);
          done++;
          total += dollars ?? 0;
          console.log(`ok     ${name}  ${dollars === null ? '' : `~${dollars.toFixed(3)} $`}`);
        } catch (error) {
          failed++;
          if (error.fatal) stop = true;
          console.log(`ÉCHEC  ${name}  ${error.message}`);
        }
      }
    }),
  );
  console.log(`Terminé : ${done} réussie(s), ${failed} échec(s), coût estimé ${total.toFixed(2)} $`);
  if (failed) process.exitCode = 1;
}
