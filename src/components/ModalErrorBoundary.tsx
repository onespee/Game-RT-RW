import React from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';

interface ModalErrorBoundaryProps {
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
}

interface ModalErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ModalErrorBoundary extends React.Component<
  ModalErrorBoundaryProps,
  ModalErrorBoundaryState
> {
  state: ModalErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ModalErrorBoundaryState {
    const msg = error instanceof Error ? error.message : 'Terjadi kendala saat memuat tampilan.';
    return { hasError: true, message: msg };
  }

  componentDidCatch(error: unknown) {
    console.error('[ModalErrorBoundary]', error);
  }

  private handleClose = () => {
    this.setState({ hasError: false, message: '' });
    this.props.onClose();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="w-full max-w-[340px] rounded-2xl border border-amber-400/35 bg-[#171c22] p-5 text-center text-[#f4f6f8] shadow-2xl">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-amber-500/15 text-amber-300">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h3 className="font-display text-base font-bold">
            {this.props.title || 'Gagal membuka fitur'}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-white/70">
            {this.state.message || 'Coba tutup lalu buka lagi, atau muat ulang halaman.'}
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={this.handleClose}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/15"
            >
              <X className="h-3.5 w-3.5" />
              <span>Tutup</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#f59e0b] px-3 py-2.5 text-xs font-bold text-[#12161c] active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
