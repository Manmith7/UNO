import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Card from './Card';
import type { GameCard } from '../types';

interface HandProps {
    cards: GameCard[];
    selectedIds: number[];
    drawnCardId: number | null;
    canSelect: boolean;
    onToggle: (card: GameCard) => void;
}

const GAP = 6;
const MIN_VISIBLE = 34; // narrowest tappable strip of an overlapped card

// Overlaps the cards just enough to fit, and starts another row before the
// strips get too narrow to tap, so the hand never scrolls sideways.
export default function Hand({ cards, selectedIds, drawnCardId, canSelect, onToggle }: HandProps) {
    const ref = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);

    useEffect(() => {
        if (!ref.current) return;
        const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, []);

    const cardWidth = width < 560 ? 66 : 88;
    const cardHeight = cardWidth * 1.5;
    const perRow = Math.max(1, Math.floor((width - cardWidth) / MIN_VISIBLE) + 1);
    const rows = Math.max(1, Math.ceil(cards.length / perRow));
    const rowLength = Math.ceil(cards.length / rows);
    const step = rowLength > 1 ? Math.min(cardWidth + GAP, (width - cardWidth) / (rowLength - 1)) : 0;
    const rowOffset = cardHeight * 0.62;

    return (
        <div ref={ref} role="group" aria-label="Your cards" className="relative w-full"
            style={{ height: cardHeight + (rows - 1) * rowOffset + 22 }}>
            {width > 0 && (
                <AnimatePresence>
                    {cards.map((card, i) => {
                        const row = Math.floor(i / rowLength);
                        const inRow = Math.min(rowLength, cards.length - row * rowLength);
                        const left = (width - (cardWidth + step * (inRow - 1))) / 2 + (i % rowLength) * step;
                        const selected = selectedIds.includes(card.id);
                        const isNew = card.id === drawnCardId;
                        return (
                            <motion.button
                                key={card.id}
                                type="button"
                                aria-pressed={selected}
                                disabled={!canSelect}
                                onClick={() => onToggle(card)}
                                initial={{ x: left, y: 90, opacity: 0 }}
                                animate={{ x: left, y: 20 + row * rowOffset - (selected ? 18 : 0), opacity: 1 }}
                                exit={{ y: -60, opacity: 0, transition: { duration: 0.18 } }}
                                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                                style={{ width: cardWidth, zIndex: i }}
                                className={`absolute left-0 top-0 rounded-xl ${selected || isNew ? 'ring-4 ring-uno-yellow' : ''}`}
                            >
                                <Card color={card.color} value={card.value} className="w-full" />
                            </motion.button>
                        );
                    })}
                </AnimatePresence>
            )}
        </div>
    );
}
