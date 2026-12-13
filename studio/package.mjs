// Create a double-clickable editor with the same scripts, artwork and typeface.
import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

function read(file, encoding = 'utf8') {
  return readFileSync(new URL(file,import.meta.url),encoding);
}
const iconURL = 'data:image/svg+xml;base64,'+read('../favicon.svg','base64');
const fontURL = 'data:font/woff2;base64,'+read('../inter.woff2','base64');
const css = read('studio.css').replace('../inter.woff2',fontURL);
const scripts = [];
const html = read('index.html')
  .replaceAll('../favicon.svg',iconURL)
  .replace('<link rel="stylesheet" href="studio.css">',()=>'<style>'+css+'</style>')
  .replace(/ *<script src="([a-z]+\.js)" defer><\/script>\s*/g,(_,file)=>{
    scripts.push('<script>\n'+read(file).replace(/<\/script/gi,'<\\/script')+'\n</script>');
    return '';
  })
  .replace('</body>',()=>scripts.join('\n')+'\n</body>');
const path = resolve(process.argv[2] || 'Website Assistant.html');
writeFileSync(path,html);
console.log('Portable editor written to', path);
