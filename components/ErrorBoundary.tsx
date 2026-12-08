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
            <div className="panel max-w-xl mx-auto mt-16 border-osrs-red/40 p-8 text-center">
                <AlertTriangle className="w-10 h-10 mx-auto mb-3 text-osrs-red" />
                <p className="font-fantasy text-xl font-semibold text-osrs-text mb-1">Something went wrong on this page</p>
                <p className="text-sm text-gray-400 mb-5">{this.state.error.message}</p>
                <button
                    onClick={() => this.setState({ error: null })}
                    className="btn-primary"
                >
                    Try again
                </button>
            </div>
        );
    }
}

export default ErrorBoundary;
