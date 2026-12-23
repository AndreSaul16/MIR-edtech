import { cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { resolve } from 'node:path';

const appDirectory = fileURLToPath(new URL('../', import.meta.url));

export async function stageContent(source = resolve(appDirectory, '../../content'), destination = resolve(appDirectory, 'public/content')) {
  let files;
  try {
    files = await readdir(source);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await rm(destination, { recursive: true, force: true });
    console.log('Sin content/: se usará el cuaderno de demostración.');
    return;
  }
  // Remove obsolete files too, so removed explanations/images cannot survive staging.
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  await cp(source, destination, { recursive: true });
  const years = files.flatMap((name) => {
    const match = /^preguntas-(\d{4})\.json$/.exec(name);
    return match ? [{ year: Number(match[1]), explanations: files.includes(`explicaciones-${match[1]}.json`) }] : [];
  }).sort((a, b) => b.year - a.year);
  const extras = ['parejas', 'enlaces3d', 'recortes'].filter((nombre) => files.includes(`${nombre}.json`));
  await writeFile(resolve(destination, 'manifest.json'), `${JSON.stringify({ years, extras }, null, 2)}\n`);
  console.log(`Contenido preparado: ${years.map(({ year }) => year).join(', ')}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await stageContent();
}
