import Dialog from './Dialog';
import type { Player, RoundRecord } from '../types';

interface ScoreSheetProps {
    rounds: RoundRecord[];
    players: Player[];
    me: Player;
    scoreLimit: number;
    onClose: () => void;
}

export default function ScoreSheet({ rounds, players, me, scoreLimit, onClose }: ScoreSheetProps) {
    return (
        <Dialog title="Score sheet" onClose={onClose}>
            <p className="text-uno-muted font-medium mb-4">
                {rounds.length === 0 ? 'No rounds finished yet.' : `Yellow marks whoever scored 0. Out at ${scoreLimit}.`}
            </p>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scores by round">
                <table className="w-full tabular-nums text-right">
                    <thead className="text-sm">
                        <tr>
                            <th scope="col" className="sticky left-0 bg-white text-left font-semibold text-uno-muted pr-3 pb-2">Round</th>
                            {players.map(p => (
                                <th key={p.name} scope="col" className="font-bold pb-2 px-2">
                                    <span className="inline-block max-w-20 truncate align-bottom" title={p.name}>{p === me ? 'You' : p.name}</span>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rounds.map((round, i) => (
                            <tr key={i} className="border-t-2 border-uno-cream">
                                <th scope="row" className="sticky left-0 bg-white text-left font-semibold pr-3 py-2">{i + 1}</th>
                                {players.map(p => {
                                    const score = round.scores[p.name];
                                    const wrongKnock = round.reason === 'wrong_knock' && round.knocker === p.name;
                                    return (
                                        <td key={p.name} className="px-2 py-2 font-semibold">
                                            <span className={`inline-block min-w-9 rounded-lg px-1.5 text-center ${score === 0 ? 'bg-uno-yellow' : wrongKnock ? 'text-uno-red' : ''}`}
                                                title={wrongKnock ? 'Wrong knock' : undefined}>
                                                {score ?? '–'}
                                            </span>
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr className="border-t-3 border-uno-ink text-lg font-extrabold">
                            <th scope="row" className="sticky left-0 bg-white text-left pr-3 pt-2">Total</th>
                            {players.map(p => (
                                <td key={p.name} className={`px-2 pt-2 ${p.isEliminated ? 'text-uno-red' : ''}`}>
                                    <span className="inline-block min-w-9 text-center">
                                        {p.totalScore}
                                        {p.isEliminated && <span className="block text-xs">Out</span>}
                                    </span>
                                </td>
                            ))}
                        </tr>
                    </tfoot>
                </table>
            </div>
        </Dialog>
    );
}
