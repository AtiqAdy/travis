import { Component, input } from '@angular/core';

/** The TRAVIS mark: the three traffic status shapes side by side, in the colour of the text around it. */
@Component({
  selector: 'app-signs',
  host: { class: 'inline-block shrink-0' },
  template: `
    <svg [attr.height]="size()" viewBox="0 0 58 16" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" />
      <path d="M29 1.8L36 14.2H22z" stroke-linejoin="round" />
      <rect x="43.5" y="1.8" width="12.5" height="12.5" />
    </svg>
  `,
})
export class Signs {
  readonly size = input(14);
}
