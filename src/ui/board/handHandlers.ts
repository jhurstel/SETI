import { CardSystem } from '../../systems/CardSystem';
import { actingPlayer, confirmLostBonus, HandlerContext } from './handlerContext';

/** Cartes de la main : sélection (défausse, réservation, échange) et actions gratuites */
export function handHandlers(ctx: HandlerContext) {
  const { game, interactionState, localMode, setLocalMode, selection, setSelection, run, choose } = ctx;

  const toggle = (selected: string[], cardId: string, max: number) =>
    selected.includes(cardId) ? selected.filter(id => id !== cardId) : max === 1 ? [cardId] : selected.length < max ? [...selected, cardId] : selected;

  const handleCardClick = (cardId: string) => {
    if (!game) return;
    if (localMode?.type === 'DISCARDING_CARD') {
      const max = CardSystem.cardsToDiscardAtPass(actingPlayer(game, interactionState));
      setLocalMode({ ...localMode, selectedCards: toggle(localMode.selectedCards, cardId, Math.max(max, 2)).slice(0, max) });
    } else if (localMode?.type === 'TRADING_CARD') {
      setLocalMode({ ...localMode, selectedCards: toggle(localMode.selectedCards, cardId, Math.max(localMode.count, 2)).slice(0, localMode.count) });
    } else if (interactionState.type === 'RESERVING_CARD' || interactionState.type === 'DISCARDING_FOR_SIGNAL') {
      setSelection(toggle(selection, cardId, interactionState.count));
    }
  };

  // Confirmer la défausse : fin de manche (mode local), ou défausse pour signaux (interaction de la partie)
  const handleConfirmDiscard = () => {
    if (!game) return;
    if (localMode?.type === 'DISCARDING_CARD') {
      const hand = CardSystem.getHandCards(game.players[game.currentPlayerIndex]);
      const cardsToKeep = hand.filter(c => !localMode.selectedCards.includes(c.id)).map(c => c.id);
      setLocalMode(null);
      run({ type: 'PASS', cardsToKeep });
    } else if (interactionState.type === 'DISCARDING_FOR_SIGNAL') {
      choose({ kind: 'CARDS', cardIds: selection });
    }
  };

  const handleConfirmReservation = (cardIds?: string[]) => {
    if (interactionState.type !== 'RESERVING_CARD') return;
    const cards = cardIds ?? selection;
    if (cards.length > 0) choose({ kind: 'CARDS', cardIds: cards });
  };

  const handleTradeCardAction = (targetGain?: string) => {
    if (interactionState.type !== 'IDLE' || !targetGain) return;
    setLocalMode({ type: 'TRADING_CARD', count: 2, targetGain, selectedCards: [] });
  };

  const handleConfirmTrade = () => {
    if (localMode?.type !== 'TRADING_CARD') return;
    run({ type: 'TRADE', spend: 'card', gain: localMode.targetGain, cardIds: localMode.selectedCards }).then(done => { if (done) setLocalMode(null); });
  };

  const handleDiscardCardAction = (cardId: string) => {
    if (interactionState.type !== 'IDLE' || !game) return;
    const discard = () => run({ type: 'DISCARD_FOR_FREE_ACTION', cardId });
    // Carte Glyphides : un symbole non déchiffré ne rapporte rien, la défausse demande confirmation
    const card = game.players[game.currentPlayerIndex].cards.find(c => c.id === cardId);
    const gain = card ? CardSystem.freeActionGain(card.freeAction) : undefined;
    if (!gain?.glyph || !confirmLostBonus(ctx, gain, discard)) discard();
  };

  const handleBuyCardAction = () => {
    if (interactionState.type === 'IDLE') run({ type: 'BUY_CARD' });
  };

  const handleDirectTrade = (spend: string, gain: string) => {
    if (interactionState.type === 'IDLE') run({ type: 'TRADE', spend, gain });
  };

  const handleTransferData = (slotId: string) => {
    if (interactionState.type === 'IDLE') run({ type: 'TRANSFER_DATA', slotId });
  };

  return {
    handleCardClick,
    handleConfirmDiscard,
    handleConfirmReservation,
    handleTradeCardAction,
    handleConfirmTrade,
    handleDiscardCardAction,
    handleBuyCardAction,
    handleDirectTrade,
    handleTransferData,
  };
}
