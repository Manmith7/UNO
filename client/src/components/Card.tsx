import type { CardColor, CardValue } from '../types';
import { cardScore } from '../rules';

export type { CardColor, CardValue } from '../types';

const FILL: Record<CardColor, string> = {
    red: '#d92d32',
    blue: '#1f63d6',
    green: '#1b8243',
    yellow: '#ffc61a',
    wild: '#17140f',
};
const YELLOW_INK = '#6b4b00';

function Symbol({ value, color }: { value: CardValue; color: string }) {
    const stroke = { fill: 'none', stroke: color, strokeWidth: 7, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
    if (value === 'skip') {
        return <g {...stroke}><circle cx="50" cy="75" r="19" /><path d="M37 88 63 62" /></g>;
    }
    if (value === 'reverse') {
        return <g {...stroke}><path d="M35 66h29M54 54l12 12-12 12M65 87H36M46 75 34 87l12 12" /></g>;
    }
    if (value === 'wild') {
        return (
            <g transform="rotate(25 50 75)">
                <path d="M50 75V32A27 43 0 0 1 77 75Z" fill={FILL.blue} />
                <path d="M50 75H77A27 43 0 0 1 50 118Z" fill={FILL.green} />
                <path d="M50 75V118A27 43 0 0 1 23 75Z" fill={FILL.yellow} />
                <path d="M50 75H23A27 43 0 0 1 50 32Z" fill={FILL.red} />
            </g>
        );
    }
    return (
        <>
            <text x="50" y="94" textAnchor="middle" fontSize="54" fontWeight="900" fill={color}>{value}</text>
            {(value === '6' || value === '9') && <path d="M39 102h22" stroke={color} strokeWidth="5" strokeLinecap="round" />}
        </>
    );
}

interface CardProps {
    color?: CardColor;
    value?: CardValue;
    faceDown?: boolean;
    className?: string;
}

// Scales to whatever width its class sets. The corners show the card's points,
// because points are what has to match.
export default function Card({ color = 'wild', value = 'wild', faceDown, className = 'w-20' }: CardProps) {
    const label = faceDown ? 'Face-down card'
        : value === 'wild' ? 'Wild, 0 points'
            : `${color} ${value}, ${cardScore(value)} points`;
    const cornerInk = color === 'yellow' ? '#17140f' : '#fff';
    const points = cardScore(value);

    return (
        <svg viewBox="0 0 100 150" role="img" aria-label={label} className={`block shrink-0 select-none ${className}`}>
            <rect x="1.5" y="1.5" width="97" height="147" rx="13" fill="#fff" stroke="#17140f" strokeWidth="3" />
            <rect x="8" y="8" width="84" height="134" rx="8" fill={faceDown ? '#17140f' : FILL[color]} />
            {faceDown ? (
                <g transform="rotate(-25 50 75)">
                    <ellipse cx="50" cy="75" rx="40" ry="24" fill={FILL.red} />
                    <text x="50" y="85" textAnchor="middle" fontSize="29" fontWeight="900" fill={FILL.yellow}>UNO</text>
                </g>
            ) : (
                <>
                    <ellipse cx="50" cy="75" rx="31" ry="48" transform="rotate(25 50 75)" fill="#fff" />
                    <Symbol value={value} color={color === 'yellow' ? YELLOW_INK : FILL[color]} />
                    <text x="14" y="29" fontSize="20" fontWeight="800" fill={cornerInk}>{points}</text>
                    <text x="14" y="29" fontSize="20" fontWeight="800" fill={cornerInk} transform="rotate(180 50 75)">{points}</text>
                </>
            )}
        </svg>
    );
}
