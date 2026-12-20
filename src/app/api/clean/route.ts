import sharp from 'sharp';
import { randomFillSync } from 'node:crypto';

export async function POST(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const strong = params.get('mode') === 'Strong';
    const source = sharp(Buffer.from(await request.arrayBuffer()));
    const meta = await source.metadata();
    if (!['jpeg','webp','png'].includes(meta.format) || (meta.pages ?? 1)>1) throw Error();
    const format = params.get('format')?.toLowerCase();
    const output = ['jpeg','webp','png'].includes(format || '') ? format! : meta.format;
    const {width,height} = meta.autoOrient;
    const max = Number(params.get('size'));
    const scale = [1024,2048].includes(max) ? Math.min(1,max/Math.max(width,height)) : 1;
    const w = Math.max(1,Math.round(width*scale)), h = Math.max(1,Math.round(height*scale));
    const factor = strong ? .9 : .98;
    const reduced = await source.autoOrient().resize(Math.max(1,Math.round(w*factor)),Math.max(1,Math.round(h*factor)),{fit:'fill'}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const pixels = await sharp(reduced.data,{raw:reduced.info}).resize(w,h,{fit:'fill'}).sharpen({sigma:strong?.75:.45}).raw().toBuffer();
    const noise = randomFillSync(Buffer.alloc(w*h));
    for(let i=0;i<noise.length;i++) {
      const grain = Math.round((noise[i]-127.5)*(strong?.035:.012));
      for(let j=i*4;j<i*4+3;j++) pixels[j] = Math.min(255,Math.max(0,pixels[j]+grain));
    }
    const result = sharp(pixels,{raw:{width:w,height:h,channels:4}});
    const encoded = await (output==='jpeg'?result.flatten({background:'#fff'}).jpeg({quality:strong?91:97}):output==='webp'?result.webp({quality:strong?91:97}):result.png()).toBuffer();
    return new Response(new Uint8Array(encoded),{headers:{'Content-Type':`image/${output}`,'Cache-Control':'no-store'}});
  } catch {
    return new Response('Unable to process this file. Try a smaller, still PNG, JPEG or WebP image.',{status:422});
  }
}
