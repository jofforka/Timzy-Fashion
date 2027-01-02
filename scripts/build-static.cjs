/* Reproducible no-dependency, static hosting package. Run at repository root. */
const fs=require('node:fs'),path=require('node:path');
const root=process.cwd(),out=path.join(root,'dist');
const allowed=new Set(['.html','.css','.js','.json','.svg','.png','.jpg','.jpeg','.webp','.ico','.gif','.avif','.woff','.woff2','.ttf','.mp4','.webm','.glb','.gltf','.bin','.txt','.xml']);
const rootFiles=[...fs.readdirSync(root).filter(f=>f.endsWith('.html')),'sitemap.xml','robots.txt','favicon.ico'];
if(fs.existsSync(out))fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
let count=0,bytes=0;
function copy(rel){
 const src=path.join(root,rel),dst=path.join(out,rel);
 if(!fs.existsSync(src))return;
 const stat=fs.lstatSync(src);
 if(stat.isSymbolicLink())throw Error('Symlink not allowed in hosting output: '+rel);
 if(stat.isDirectory()){for(const f of fs.readdirSync(src)){if(f.startsWith('.')||f==='node_modules')continue;copy(path.join(rel,f));}return;}
 if(!allowed.has(path.extname(rel).toLowerCase())||/(^|\/)(?:credentials|secrets?|\.env|service-account)(?:\.|\/|$)/i.test(rel))return;
 if(stat.size>25*1024*1024)throw Error('Cloudflare static asset exceeds 25 MiB: '+rel);
 fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(src,dst);count++;bytes+=stat.size;
}
for(const f of rootFiles)copy(f);
for(const dir of ['assets','admin','data'])copy(dir);
for(const required of ['index.html','shop.html','product.html','checkout.html','policies.html','admin/index.html','admin/business-desk.js','assets/js/app.js'])if(!fs.existsSync(path.join(out,required)))throw Error('Missing required static asset: '+required);
if(count>19999)throw Error('Free static hosting file limit exceeded');
fs.writeFileSync(path.join(out,'_headers'),`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: camera=(), microphone=(), geolocation=()
/admin/*
  Cache-Control: no-cache
  X-Robots-Tag: noindex, nofollow
/checkout.html
  Cache-Control: no-cache
  X-Robots-Tag: noindex, nofollow
/assets/img/*
  Cache-Control: public, max-age=86400
`);
console.log('Static release: '+count+' files, '+bytes+' bytes. No Firebase rules, tests, workflows or private exports packaged.');
