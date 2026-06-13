import fs from 'fs';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';

const file = 'frontend/app/globals.css';
const css = fs.readFileSync(file, 'utf8');

postcss([tailwindcss])
  .process(css, { from: file })
  .then(result => {
    console.log('✅ CSS compiled successfully');
  })
  .catch(err => {
    console.error('❌ Compilation failed:');
    console.error(err.message);
    if (err.showSourceCode) {
      console.error(err.showSourceCode());
    }
  });
