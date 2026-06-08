import fs from 'fs';
import path from 'path';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';

function getFiles(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const name = path.join(dir, file);
    if (fs.statSync(name).isDirectory()) {
      if (file !== 'node_modules' && file !== '.git' && file !== '.react-router') {
        getFiles(name, fileList);
      }
    } else if (file.endsWith('.css')) {
      fileList.push(name);
    }
  }
  return fileList;
}

const cssFiles = getFiles('frontend');
console.log(`Found ${cssFiles.length} CSS files. Testing parsing and compiling...`);

for (const file of cssFiles) {
  try {
    const css = fs.readFileSync(file, 'utf8');
    
    // Test basic parsing
    postcss().process(css, { from: file }).css;
    
    // Test tailwind compilation
    await postcss([tailwindcss]).process(css, { from: file });
    
    console.log(`✅ ${file} parsed and compiled successfully`);
  } catch (err) {
    console.error(`❌ Error in ${file}:`);
    console.error(err.message);
    if (err.showSourceCode) {
      console.error(err.showSourceCode());
    }
  }
}
