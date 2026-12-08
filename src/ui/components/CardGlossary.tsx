import React, { useEffect, useState } from 'react';
import { DataLoader } from '../../core/DataLoader';
import { Agency, Card, QuickStartCard } from '../../core/types';
import { AgencyFace, QuickStartFace } from './AgencyFace';
import { CardFace } from './CardFace';

/** Groupes de la planche du paquet de base, dans l'ordre du glossaire */
/** Fichier de cartes de chaque espèce (public/cards/) */
const SPECIES_FILES: Record<string, string> = {
  Mascamites: 'mascamites', Anomalies: 'anomalies', Oumuamua: 'oumuamua', Centauriens: 'centauriens', Exertiens: 'exertiens',
  Glyphides: 'glyphides', Amibe: 'amibe',
};

/** Numéro d'une carte pour le tri (« 12 », « ET.7 ») */
const cardNumber = (card: Card): number => Number(card.id.replace(/^ET\./, '')) || 0;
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

const Plate: React.FC<{ cards: Card[] }> = ({ cards }) => (
  <div className="seti-card-plate">
    {cards.map(card => <CardFace key={card.id} card={card} />)}
  </div>
);

/** Planche du paquet de base (glossaire 3.2, sans sous-section) : toutes les cartes, par numéro */
export const CardGlossary: React.FC = () => {
  const cards = useCards('main');
  if (!cards) return <div className="seti-glossary-text">Chargement des cartes…</div>;
  return <div className="seti-glossary"><Plate cards={cards} /></div>;
};

/** Planche des cartes d'une espèce (section de l'espèce en 3.5, masquée tant qu'elle n'est pas débloquée) */
export const SpeciesCardGlossary: React.FC<{ species: string }> = ({ species }) => {
  const cards = useCards(SPECIES_FILES[species]);
  if (!SPECIES_FILES[species]) return null;
  if (!cards) return <div className="seti-glossary-text">Chargement des cartes…</div>;
  return <div className="seti-glossary"><Plate cards={cards} /></div>;
};

/** Matériel de l'extension, chargé une fois */
let expansionMaterial: Promise<{ agencies: Agency[]; quickStarts: QuickStartCard[] }> | null = null;

const useExpansionMaterial = () => {
  const [material, setMaterial] = useState<{ agencies: Agency[]; quickStarts: QuickStartCard[] } | null>(null);
  useEffect(() => {
    let alive = true;
    expansionMaterial ??= DataLoader.loadExpansion();
    expansionMaterial.then(loaded => { if (alive) setMaterial(loaded); });
    return () => { alive = false; };
  }, []);
  return material;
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
