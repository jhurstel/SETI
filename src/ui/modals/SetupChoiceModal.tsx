import React, { useState } from 'react';
import { Game, Player } from '../../core/types';
import { AgencySystem } from '../../systems/AgencySystem';
import { CardSystem } from '../../systems/CardSystem';
import { EXPANSION_SETUP } from '../../core/expansion';
import { ChoiceModal, ChoiceFooterButton } from './ChoiceModal';
import { AgencyFace, QuickStartFace } from '../components/AgencyFace';
import { ChoiceCardTile } from './CardPickModal';
import { setActiveTooltip } from '../tooltipStore';

/**
 * Mise en place de l'extension : le joueur garde 1 agence sur 2 et 2 cartes Démarrage rapide sur 3, en voyant ses
 * 4 cartes du paquet principal (et le plateau, marqueurs neutres compris, par « Voir le plateau »). Le choix est secret.
 */
export const SetupChoiceModal: React.FC<{
  game: Game;
  player: Player;
  onConfirm: (agencyId: string, quickStartIds: string[]) => void;
}> = ({ game, player, onConfirm }) => {
  const offer = player.setupOffer!;
  const [agencyId, setAgencyId] = useState<string>();
  const [quickStartIds, setQuickStartIds] = useState<string[]>([]);
  const toggleQuickStart = (id: string) => setQuickStartIds(current => current.includes(id)
    ? current.filter(x => x !== id)
    : current.length < EXPANSION_SETUP.QUICK_STARTS_KEPT ? [...current, id] : [...current.slice(1), id]);
  const complete = !!agencyId && quickStartIds.length === EXPANSION_SETUP.QUICK_STARTS_KEPT;

  return (
    <ChoiceModal
      wide
      title="Mise en place"
      subtitle="Gardez 1 agence et 2 cartes Démarrage rapide. Votre choix reste secret jusqu'à ce que tous aient choisi."
      status={`Agence : ${agencyId ? AgencySystem.agency(game, agencyId)?.name : 'à choisir'} · Démarrage rapide : ${quickStartIds.length} / ${EXPANSION_SETUP.QUICK_STARTS_KEPT}`}
      footer={<ChoiceFooterButton onClick={() => complete && onConfirm(agencyId!, quickStartIds)} disabled={!complete}>Valider</ChoiceFooterButton>}
    >
      {/* Agences l'une au-dessus de l'autre à gauche ; à droite, les cartes Démarrage rapide puis la main */}
      <div className="seti-setup-layout">
        <div className="seti-setup-section">
          <div className="seti-setup-section-title">Agences</div>
          <div className="seti-setup-column">
            {offer.agencyIds.map(id => {
              const agency = AgencySystem.agency(game, id);
              return agency && (
                <button key={id} type="button" className={`seti-setup-agency ${agencyId === id ? 'selected' : ''}`} onClick={() => setAgencyId(id)} aria-pressed={agencyId === id}>
                  <AgencyFace agency={agency} />
                </button>
              );
            })}
          </div>
        </div>
        <div className="seti-setup-column">
          <div className="seti-setup-section">
            <div className="seti-setup-section-title">Démarrage rapide</div>
            <div className="seti-setup-row">
              {offer.quickStartIds.map(id => {
                const card = AgencySystem.quickStart(game, id);
                // Survol : la carte en grand dans l'infobulle
                return card && (
                  <span key={id} onMouseEnter={e => setActiveTooltip({ content: <QuickStartFace card={card} />, rect: e.currentTarget.getBoundingClientRect() })}
                    onMouseLeave={() => setActiveTooltip(null)}>
                    <QuickStartFace card={card} compact selected={quickStartIds.includes(id)} onClick={() => toggleQuickStart(id)} />
                  </span>
                );
              })}
            </div>
          </div>
          <div className="seti-setup-section">
            <div className="seti-setup-section-title">Main</div>
            <div className="seti-setup-row">
              {CardSystem.getHandCards(player).map(card => <ChoiceCardTile key={card.id} card={card} selected={false} highlightedAttribute="revenue" onClick={() => {}} onHover={setActiveTooltip} />)}
            </div>
          </div>
        </div>
      </div>
    </ChoiceModal>
  );
};
