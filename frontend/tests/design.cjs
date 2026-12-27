const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const ts = require('typescript');
const source = path.resolve(__dirname, '../src');
function files(dir = source) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const p = path.join(dir, entry.name);
    return entry.isDirectory() ? files(p) : /\.(tsx|css)$/.test(p) ? [p] : [];
  });
}
function signature(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  let data = text;
  if (file.endsWith('.tsx')) {
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const structure = [];
    function visit(node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const styles = node.attributes.properties.filter(p => ts.isJsxAttribute(p) && ['className', 'style'].includes(p.name.getText(tree)))
          .map(p => p.getText(tree).replace(/\s+/g, ' '));
        structure.push([ts.isJsxSelfClosingElement(node) ? 'self' : 'open', node.tagName.getText(tree), styles]);
      } else if (ts.isJsxClosingElement(node)) structure.push(['close', node.tagName.getText(tree)]);
      ts.forEachChild(node, visit);
    }
    visit(tree);
    data = JSON.stringify(structure);
  }
  return createHash('sha256').update(data).digest('hex');
}
function current() {
  return Object.fromEntries(files().sort().map(file => [path.relative(source, file).replaceAll('\\', '/'), signature(file)]));
}
if (require.main === module) {
  const expected = JSON.parse(fs.readFileSync(path.join(__dirname, 'design-baseline.json'), 'utf8'));
  assert.deepEqual(current(), expected, 'JSX component structure, styling, or CSS differs from the approved frontend');
  console.log('Design guard passed: JSX structure, className/style attributes, and CSS unchanged.');
}
module.exports = { current };
