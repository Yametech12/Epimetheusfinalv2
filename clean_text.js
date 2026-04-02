const fs = require('fs');
const path = require('path');

const filesToClean = [
  'src/data/personalityTypes.ts',
  'src/data/guideSections.ts',
  'src/pages/DecryptorPage.tsx'
];

filesToClean.forEach(file => {
  const filePath = path.join(__dirname, file);
  if (fs.existsSync(filePath)) {
    let content = fs.readFileSync(filePath, 'utf8');
    // Replace ** with nothing
    content = content.replace(/\*\*/g, '');
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Cleaned ${file}`);
  } else {
    console.log(`File not found: ${file}`);
  }
});
