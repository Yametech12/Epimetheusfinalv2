import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let errorMessage = "Something went wrong. Please try again later.";
      let indexUrl = null;
      
      try {
        if (this.state.error?.message) {
          const parsedError = JSON.parse(this.state.error.message);
          if (parsedError.error && parsedError.operationType) {
            errorMessage = `Database error during ${parsedError.operationType}: ${parsedError.error}`;
            
            // Check for missing index URL
            const urlMatch = parsedError.error.match(/(https:\/\/console\.firebase\.google\.com[^\s]+)/);
            if (urlMatch) {
              indexUrl = urlMatch[1];
              errorMessage = "This page requires a database index to load properly.";
            }
          }
        }
      } catch (e) {
        // Not a JSON error, use default or raw message
        if (this.state.error?.message) {
          errorMessage = this.state.error.message;
          const urlMatch = errorMessage.match(/(https:\/\/console\.firebase\.google\.com[^\s]+)/);
          if (urlMatch) {
            indexUrl = urlMatch[1];
            errorMessage = "This page requires a database index to load properly.";
          }
        }
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-mystic-950 p-4">
          <div className="max-w-md w-full bg-mystic-900 rounded-2xl shadow-xl p-8 text-center border border-white/10">
            <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
              <AlertTriangle className="w-8 h-8 text-red-500" />
            </div>
            <h1 className="text-2xl font-bold text-white mb-4">Application Error</h1>
            <p className="text-slate-300 mb-8 leading-relaxed break-words">
              {errorMessage}
            </p>
            
            {indexUrl && (
              <div className="mb-8 p-4 bg-accent-primary/10 border border-accent-primary/20 rounded-xl">
                <p className="text-sm text-slate-300 mb-3">
                  Click the button below to create the required database index in your Firebase Console. It may take a few minutes to build.
                </p>
                <a 
                  href={indexUrl} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="inline-block w-full px-4 py-2 bg-accent-primary text-white rounded-lg font-medium hover:bg-accent-hover transition-colors"
                >
                  Create Database Index
                </a>
              </div>
            )}

            <button
              onClick={this.handleReset}
              className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-white/5 text-white rounded-xl font-medium hover:bg-white/10 transition-colors border border-white/10"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
