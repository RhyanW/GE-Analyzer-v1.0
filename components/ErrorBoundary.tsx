import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface Props {
    children: React.ReactNode;
    /** Changing this (e.g. the current route) clears the error. */
    resetKey?: string;
}

interface State {
    error: Error | null;
}

/** Shows a message instead of unmounting the whole app when a page throws while rendering. */
class ErrorBoundary extends React.Component<Props, State> {
    state: State = { error: null };

    static getDerivedStateFromError(error: Error): State {
        return { error };
    }

    componentDidCatch(error: Error, info: React.ErrorInfo) {
        console.error('Page crashed:', error, info.componentStack);
    }

    componentDidUpdate(prev: Props) {
        if (this.state.error && prev.resetKey !== this.props.resetKey) {
            this.setState({ error: null });
        }
    }

    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div className="max-w-xl mx-auto mt-16 bg-red-900/40 border border-red-500 text-red-200 p-6 rounded-lg text-center">
                <AlertTriangle className="w-10 h-10 mx-auto mb-3 text-red-400" />
                <p className="font-bold text-lg mb-1">Something went wrong on this page</p>
                <p className="text-sm text-red-300 mb-4">{this.state.error.message}</p>
                <button
                    onClick={() => this.setState({ error: null })}
                    className="px-4 py-2 rounded bg-osrs-gold text-black font-bold hover:brightness-110"
                >
                    Try again
                </button>
            </div>
        );
    }
}

export default ErrorBoundary;
