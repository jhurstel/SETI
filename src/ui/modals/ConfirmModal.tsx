/** Confirmation d'une action qui ferait perdre quelque chose au joueur */
export const ConfirmModal = ({ message, onConfirm, onCancel }: { message: string, onConfirm: () => void, onCancel: () => void }) => {
  return (
    <div className="seti-modal-overlay">
      <div className="seti-modal-content-small confirm-modal">
        <h3 className="confirm-modal-title">Attention</h3>
        <p className="confirm-modal-message">{message}</p>
        <div className="confirm-modal-actions">
          <button onClick={onCancel} className="confirm-modal-cancel">Annuler</button>
          <button onClick={onConfirm} className="confirm-modal-confirm">Continuer quand même</button>
        </div>
      </div>
    </div>
  );
};
