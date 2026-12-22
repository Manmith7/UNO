import Dialog from './Dialog';
import { DRAW_SECONDS, DROP_SECONDS, KNOCK_LIMIT } from '../rules';

export default function HowToPlay({ onClose }: { onClose: () => void }) {
    return (
        <Dialog title="How to play" onClose={onClose}>
            <p className="mb-4">Finish each round holding as few points as you can. The points are in the corner of every card.</p>
            <ol className="list-decimal pl-5 space-y-3 marker:font-bold">
                <li><b>Drop.</b> Play one card, or several worth the same points. Colour doesn't matter.</li>
                <li><b>Draw.</b> Take a card from the deck, or the card that was on top before your drop. If your drop matched that card's points, you skip the draw. Match with your last cards and you win the round.</li>
                <li><b>Knock.</b> Start your turn with {KNOCK_LIMIT} points or less and you can end the round. If anyone has the same or fewer points, you take 40 and they score 0.</li>
            </ol>
            <p className="mt-4">Number cards are worth their number, Skip and Reverse are worth 10, and Wild is worth 0. Skip and Reverse don't change whose turn it is.</p>
            <p className="mt-4">Round points add up. Reach the limit and you're out. The last player in wins.</p>
            <p className="mt-4 text-uno-muted">You get {DROP_SECONDS} seconds to drop and {DRAW_SECONDS} to draw. Run out and a card is drawn for you.</p>
        </Dialog>
    );
}
