import { motion } from 'framer-motion';
import { type CardColor } from './Card';

interface ColorPickerProps {
    onSelect: (color: CardColor) => void;
}

const colors: { name: CardColor; bg: string }[] = [
    { name: 'red', bg: 'bg-uno-red' },
    { name: 'blue', bg: 'bg-uno-blue' },
    { name: 'green', bg: 'bg-uno-green' },
    { name: 'yellow', bg: 'bg-yellow-400' },
];

const ColorPicker = ({ onSelect }: ColorPickerProps) => {
    return (
        <div className="flex flex-col items-center gap-6 p-8 bg-black/80 backdrop-blur-2xl rounded-[40px] border border-white/20 shadow-2xl">
            <h3 className="text-2xl font-black uppercase tracking-widest text-white">Choose Color</h3>
            <div className="grid grid-cols-2 gap-4">
                {colors.map((color) => (
                    <motion.button
                        key={color.name}
                        whileHover={{ scale: 1.1, rotate: 5 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={() => onSelect(color.name)}
                        className={`w-24 h-24 rounded-3xl ${color.bg} border-4 border-white/20 shadow-lg cursor-pointer transition-all hover:border-white`}
                    />
                ))}
            </div>
        </div>
    );
};

export default ColorPicker;
