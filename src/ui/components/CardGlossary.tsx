import React, { useEffect, useState } from 'react';
import { DataLoader } from '../../core/DataLoader';
import { Card } from '../../core/types';
import { AgencyFace, QuickStartFace } from './AgencyFace';
import { ExplorationCardLarge } from './ArkhosBoard';
import { securityCardColor } from '../../core/arkhos';
import { LifeTraceType } from '../../core/types';
import { CardFace } from './CardFace';
import { CardPreview } from '../modals/CardPreview';
import { MOBILE_LAYOUT_QUERY, useMediaQuery } from '../hooks/useMediaQuery';

/** Groupes de la planche du paquet de base, dans l'ordre du glossaire */
/** Fichier de cartes de chaque espèce (public/cards/) */
const SPECIES_FILES: Record<string, string> = {
  Mascamites: 'mascamites', Anomalies: 'anomalies', Oumuamua: 'oumuamua', Centauriens: 'centauriens', Exertiens: 'exertiens',
  Glyphides: 'glyphides', Amibe: 'amibe', Arkhos: 'arkhos_securite',
};

/** Numéro d'une carte pour le tri (« 12 », « ET.7 », « EXT.3 ») */
const cardNumber = (card: Card): number => Number(card.id.replace(/^EXT?\./, '')) || 0;
const byNumber = (a: Card, b: Card) => cardNumber(a) - cardNumber(b);

/** Cartes d'un fichier CSV, chargées une fois par fichier (le glossaire peut être rouvert) */
const cache = new Map<string, Promise<Card[]>>();
const loadCards = (file: string): Promise<Card[]> => {
  if (!cache.has(file)) cache.set(file, DataLoader.loadCards(`cards/${file}.csv`));
  return cache.get(file)!;
};

const useCards = (file: string | undefined): Card[] | null => {
  const [cards, setCards] = useState<Card[] | null>(null);
  useEffect(() => {
    if (!file) return;
    let alive = true;
    loadCards(file).then(loaded => { if (alive) setCards([...loaded].sort(byNumber)); });
    return () => { alive = false; };
  }, [file]);
  return cards;
};

/** Planche de cartes ; sur mobile (cartes réduites, 4 par ligne), un appui ouvre la carte en grand */
const Plate: React.FC<{ cards: Card[] }> = ({ cards }) => {
  const isMobile = useMediaQuery(MOBILE_LAYOUT_QUERY);
  const [preview, setPreview] = useState<Card | null>(null);
  return (
    <>
      <div className="seti-card-plate">
        {cards.map(card => isMobile
          ? <div key={card.id} className="seti-card-plate-item" onClick={() => setPreview(card)}><CardFace card={card} /></div>
          : <CardFace key={card.id} card={card} />)}
      </div>
      {preview && <CardPreview card={preview} onClose={() => setPreview(null)} />}
    </>
  );
};

/** Planche du paquet de base (glossaire 3.2, sans sous-section) : toutes les cartes, par numéro */
export const CardGlossary: React.FC = () => {
  const cards = useCards('main');
  if (!cards) return <div className="seti-glossary-text">Chargement des cartes…</div>;
  return <div className="seti-glossary"><Plate cards={cards} /></div>;
};

/** Planche du paquet principal de l'extension (documentation 3.8, {{cartes-extension}}) : EXT.1 à EXT.42 */
export const ExpansionCardGlossary: React.FC = () => {
  const cards = useCards('main_ext1');
  if (!cards) return <div className="seti-glossary-text">Chargement des cartes…</div>;
  return <div className="seti-glossary"><Plate cards={cards} /></div>;
};

/** Matériel de l'extension (agences, cartes Démarrage rapide, cartes Exploration d'Arkhos), chargé une fois */
type ExpansionMaterial = Awaited<ReturnType<typeof DataLoader.loadExpansion>>;
let expansionMaterial: Promise<ExpansionMaterial> | null = null;

const useExpansionMaterial = () => {
  const [material, setMaterial] = useState<ExpansionMaterial | null>(null);
  useEffect(() => {
    let alive = true;
    expansionMaterial ??= DataLoader.loadExpansion();
    expansionMaterial.then(loaded => { if (alive) setMaterial(loaded); });
    return () => { alive = false; };
  }, []);
  return material;
};

/** Cartes Exploration d'Arkhos, au format d'une carte : récompense mineure en haut, majeure en bas */
const ExplorationPlate: React.FC = () => {
  const material = useExpansionMaterial();
  if (!material) return <div className="seti-glossary-text">Chargement des cartes Exploration…</div>;
  return <div className="seti-card-plate">{material.explorations.map(card => <ExplorationCardLarge key={card.id} card={card} />)}</div>;
};

/** Arkhos : cartes Sécurité regroupées par couleur, puis les cartes Exploration */
const SECURITY_GROUPS: { color: LifeTraceType; title: string }[] = [
  { color: LifeTraceType.RED, title: 'Cartes Sécurité rouges' },
  { color: LifeTraceType.YELLOW, title: 'Cartes Sécurité jaunes' },
  { color: LifeTraceType.BLUE, title: 'Cartes Sécurité bleues' },
];

/** Planche des cartes d'une espèce (section de l'espèce en 3.5, masquée tant qu'elle n'est pas débloquée) */
export const SpeciesCardGlossary: React.FC<{ species: string }> = ({ species }) => {
  const cards = useCards(SPECIES_FILES[species]);
  if (!SPECIES_FILES[species]) return null;
  if (!cards) return <div className="seti-glossary-text">Chargement des cartes…</div>;
  if (species === 'Arkhos') {
    return (
      <div className="seti-glossary">
        {SECURITY_GROUPS.map(group => (
          <React.Fragment key={group.color}>
            <h4>{group.title}</h4>
            <Plate cards={cards.filter(card => securityCardColor(card) === group.color)} />
          </React.Fragment>
        ))}
        <h4>Cartes Exploration</h4>
        <ExplorationPlate />
      </div>
    );
  }
  return <div className="seti-glossary"><Plate cards={cards} /></div>;
};

/** Planche des agences de l'extension (documentation 3.6, {{agences}}) */
export const AgencyGlossary: React.FC = () => {
  const material = useExpansionMaterial();
  if (!material) return <div className="seti-glossary-text">Chargement des agences…</div>;
  return <div className="seti-glossary"><div className="seti-card-plate">{material.agencies.map(agency => <AgencyFace key={agency.id} agency={agency} />)}</div></div>;
};

/** Planche des cartes Démarrage rapide de l'extension (documentation 3.7, {{demarrage-rapide}}) */
export const QuickStartGlossary: React.FC = () => {
  const material = useExpansionMaterial();
  if (!material) return <div className="seti-glossary-text">Chargement des cartes…</div>;
  return <div className="seti-glossary"><div className="seti-card-plate">{material.quickStarts.map(card => <QuickStartFace key={card.id} card={card} />)}</div></div>;
};
