import { Component, DestroyRef, ElementRef, afterNextRender, afterRenderEffect, inject, input, output, viewChild } from '@angular/core';
import { focusPageTitle } from '../core/ui-state';
import { Icon } from './icon';

/** Modal dialog. The browser keeps focus inside; on closing, focus returns to the control that opened it. */
@Component({
  selector: 'app-modal',
  imports: [Icon],
  template: `
    <dialog
      #box
      class="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-surface p-6 text-ink shadow-xl backdrop:bg-black/60"
      aria-labelledby="dialog-title"
      (cancel)="$event.preventDefault(); closed.emit()"
    >
      <div class="mb-4 flex items-center justify-between gap-4">
        <h2 #title id="dialog-title" tabindex="-1" class="text-lg font-bold">{{ heading() }}</h2>
        <button
          type="button"
          class="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-accent-soft"
          aria-label="Close"
          (click)="closed.emit()"
        >
          <app-icon name="close" />
        </button>
      </div>
      <ng-content />
    </dialog>
  `,
})
export class Modal {
  readonly heading = input.required<string>();
  readonly closed = output<void>();
  private readonly box = viewChild.required<ElementRef<HTMLDialogElement>>('box');
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly opener = document.activeElement as HTMLElement | null;

  constructor() {
    afterNextRender(() => {
      const dialog = this.box().nativeElement;
      dialog.showModal();
      (dialog.querySelector<HTMLElement>('input:not(:disabled), select') ?? this.title().nativeElement).focus();
    });
    // When the content is swapped for another step, start again at its title
    let shown = '';
    afterRenderEffect(() => {
      const heading = this.heading();
      if (shown && heading !== shown) this.title().nativeElement.focus();
      shown = heading;
    });
    inject(DestroyRef).onDestroy(() =>
      setTimeout(() => {
        if (this.opener?.isConnected && this.opener !== document.body) this.opener.focus();
        else focusPageTitle();
      }),
    );
  }
}
