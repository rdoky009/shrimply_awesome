import { Modal } from './Modal';

interface WelcomeModalProps {
  onStartTour: () => void;
  onOpenHandbook: () => void;
  onClose: () => void;
}

export function WelcomeModal({
  onStartTour,
  onOpenHandbook,
  onClose,
}: WelcomeModalProps) {
  return (
    <Modal title="Welcome to your shrimp room" onClose={onClose}>
      <div className="welcome-modal">
        <p className="handbook-copy">
          You&apos;re set up with a working starter tank. Here&apos;s what you need to know
          before you dive in:
        </p>
        <ul className="welcome-card-list">
          <li className="welcome-info-card">
            <strong>Tank #1 is ready</strong>
            <p className="muted-note">
              It&apos;s already cycled and home to 4 Red Cherry shrimp. Feed them, test the
              water, and let them settle in.
            </p>
          </li>
          <li className="welcome-info-card">
            <strong>Day Book = next steps</strong>
            <p className="muted-note">
              The Breeder&apos;s Day Book watches your tank and suggests up to 3 useful
              actions. Press its button to jump straight to the right tool.
            </p>
          </li>
          <li className="welcome-info-card">
            <strong>Tools live in the dock</strong>
            <p className="muted-note">
              Net inspects shrimp, Feed drops food, Test reveals water readings, Water
              handles water changes and cycling, and Tools covers the Algae Scraper and
              Hardware.
            </p>
          </li>
        </ul>
        <div className="welcome-actions">
          <button
            type="button"
            className="btn-small btn-accent welcome-action-primary"
            onClick={onStartTour}
          >
            Take the 60-second tour
          </button>
          <button type="button" className="btn-small" onClick={onOpenHandbook}>
            Open Breeder&apos;s Handbook
          </button>
          <button type="button" className="btn-small welcome-skip-btn" onClick={onClose}>
            Start with my tank
          </button>
        </div>
      </div>
    </Modal>
  );
}
