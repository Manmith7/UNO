import { motion } from 'framer-motion';

export type CardColor = 'red' | 'blue' | 'green' | 'yellow' | 'wild';
export type CardValue = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'skip' | 'reverse' | 'wild';

interface CardProps {
    color: CardColor;
    value: CardValue;
    onClick?: () => void;
    disabled?: boolean;
    isLarge?: boolean;
    isFaceDown?: boolean;
    isSmall?: boolean;
}

const colorMap = {
    red: 'bg-uno-red',
    blue: 'bg-uno-blue',
    green: 'bg-uno-green',
    yellow: 'bg-yellow-400',
    wild: 'bg-gray-900'
};

// Point values displayed on each card
const pointValue = (v: CardValue): string => {
    if (v === 'skip' || v === 'reverse') return '10';
    if (v === 'wild') return '0';
    return v;
};

// Center symbol
const centerSymbol = (v: CardValue): string => {
    if (v === 'skip') return '⊘';
    if (v === 'reverse') return '⇄';
    if (v === 'wild') return 'W';
    return v;
};

// Corner label
const cornerLabel = (v: CardValue): string => {
    if (v === 'skip') return 'SKIP';
    if (v === 'reverse') return 'REV';
    if (v === 'wild') return 'WILD';
    return v;
};

const Card = ({ color, value, onClick, disabled, isLarge, isFaceDown, isSmall }: CardProps) => {
    const sizeClass = isLarge ? 'w-32 h-48' : isSmall ? 'w-10 h-14' : 'w-24 h-36';

    if (isFaceDown) {
        return (
            <div
                className={`
                    relative shrink-0 select-none
                    ${sizeClass}
                    bg-gray-800
                    border-2 border-white/20 rounded-xl shadow-lg
                    flex items-center justify-center overflow-hidden
                `}
            >
                <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent pointer-events-none" />
                <div className="w-[80%] h-[70%] bg-white/5 rounded-[100%] border border-white/10 flex items-center justify-center transform -rotate-15">
                    <span className="font-black italic tracking-tighter text-white/20 text-xl">UNO</span>
                </div>
                <div className="absolute inset-0 opacity-10" style={{
                    backgroundImage: 'repeating-linear-gradient(45deg, white 0, white 1px, transparent 0, transparent 50%)',
                    backgroundSize: '8px 8px'
                }} />
            </div>
        );
    }

    return (
        <motion.div
            whileHover={!disabled ? { y: -20, scale: 1.05, rotate: 2 } : {}}
            whileTap={!disabled ? { scale: 0.95 } : {}}
            onClick={!disabled ? onClick : undefined}
            className={`
                relative shrink-0 cursor-pointer select-none
                ${sizeClass}
                ${colorMap[color]}
                border-3 border-white rounded-xl shadow-lg
                flex items-center justify-center overflow-hidden
                ${disabled ? 'cursor-not-allowed' : 'hover:z-50'}
            `}
        >
            {/* Glossy overlay */}
            <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent pointer-events-none" />

            {/* Center Oval */}
            <div className="absolute w-[85%] h-[75%] bg-white/10 rounded-[100%] border border-white/20 flex items-center justify-center transform -rotate-15">
                <span className={`font-black italic tracking-tighter text-white ${isLarge ? 'text-4xl' : isSmall ? 'text-xs' : 'text-3xl'}`}>
                    {centerSymbol(value)}
                </span>
            </div>

            {/* Corner Labels + point value */}
            {!isSmall && (
                <>
                    {/* Top-left: symbol label */}
                    <div className="absolute top-1 left-1.5 flex flex-col items-start leading-none">
                        <span className="font-bold text-white text-xs">{cornerLabel(value)}</span>
                        {/* Show point value for special cards */}
                        {(value === 'skip' || value === 'reverse' || value === 'wild') && (
                            <span className="text-white/60 text-[9px] font-bold">{pointValue(value)}pt</span>
                        )}
                    </div>
                    {/* Bottom-right: rotated */}
                    <div className="absolute bottom-1 right-1.5 rotate-180 flex flex-col items-start leading-none">
                        <span className="font-bold text-white text-xs">{cornerLabel(value)}</span>
                        {(value === 'skip' || value === 'reverse' || value === 'wild') && (
                            <span className="text-white/60 text-[9px] font-bold">{pointValue(value)}pt</span>
                        )}
                    </div>
                </>
            )}
        </motion.div>
    );
};

export default Card;
