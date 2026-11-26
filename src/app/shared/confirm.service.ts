import { Injectable, signal } from '@angular/core';

export interface ConfirmRequest { title: string; message?: string; confirmLabel: string; cancelLabel: string; danger?: boolean }
interface OpenRequest extends ConfirmRequest { resolve: (ok: boolean) => void }

/** In-app confirmation sheet replacing the blocking, unstyled window.confirm(). */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly current = signal<OpenRequest | null>(null);
  ask(request: ConfirmRequest): Promise<boolean> {
    this.current()?.resolve(false);
    return new Promise<boolean>(resolve => this.current.set({ ...request, resolve }));
  }
  answer(ok: boolean): void {
    const open = this.current();
    if (!open) return;
    this.current.set(null);
    open.resolve(ok);
  }
}
