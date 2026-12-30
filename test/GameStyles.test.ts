import * as fs from 'fs';
import * as path from 'path';

const UI = path.join(__dirname, '../src/ui');

/** Feuilles hors de la liste : importées ensuite par main.tsx, ou chargées avec leur fenêtre (React.lazy) */
const ELSEWHERE = ['styles.css', 'styles/components.css', 'modals/DocumentationModal.css', 'modals/OnlineModal.css'];

function styleSheets(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return styleSheets(file);
    return entry.name.endsWith('.css') ? [path.relative(UI, file).replace(/\\/g, '/')] : [];
  });
}

describe('ordre des feuilles de style (ui/gameStyles)', () => {
  test('chaque feuille y est, une fois : sinon son ordre dépendrait du découpage en morceaux', () => {
    const source = fs.readFileSync(path.join(UI, 'gameStyles.ts'), 'utf8');
    const listed = [...source.matchAll(/^import '\.\/(.+\.css)';/gm)].map(match => match[1]);
    expect([...listed].sort()).toEqual(styleSheets(UI).filter(file => !ELSEWHERE.includes(file)).sort());
  });

  test('main.tsx les importe avant BoardUI', () => {
    const main = fs.readFileSync(path.join(UI, '../main.tsx'), 'utf8');
    expect(main.indexOf("'./ui/gameStyles'")).toBeGreaterThan(0);
    expect(main.indexOf("'./ui/gameStyles'")).toBeLessThan(main.indexOf("'./ui/BoardUI'"));
  });
});
