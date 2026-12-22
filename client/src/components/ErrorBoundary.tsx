import { Component, type ReactNode } from 'react';

export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        if (!this.state.failed) return this.props.children;
        return (
            <main className="min-h-dvh grid place-items-center p-6">
                <div className="panel p-8 max-w-sm text-center">
                    <h1 className="text-2xl font-extrabold mb-2">Something broke</h1>
                    <p className="text-uno-muted mb-6">Reload to get back to your game. Your seat and cards are kept.</p>
                    <button className="btn bg-uno-yellow w-full" onClick={() => window.location.reload()}>Reload</button>
                </div>
            </main>
        );
    }
}
