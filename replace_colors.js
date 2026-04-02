const fs = require('fs');
const path = require('path');

function replaceInFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  let originalContent = content;

  // Replace hardcoded dark colors with semantic theme colors
  content = content.replace(/bg-\[\#151619\]/g, 'bg-mystic-900');
  content = content.replace(/bg-\[\#0a0a0a\]/g, 'bg-mystic-950');
  content = content.replace(/bg-\[\#020617\]/g, 'bg-mystic-950');
  content = content.replace(/bg-\[\#1a1b1e\]/g, 'bg-mystic-800');

  if (content !== originalContent) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Updated ${filePath}`);
  }
}

function walkDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      walkDir(filePath);
    } else if (filePath.endsWith('.tsx') || filePath.endsWith('.ts')) {
      replaceInFile(filePath);
    }
  }
}

walkDir('./src');
console.log('Done replacing hardcoded colors.');
