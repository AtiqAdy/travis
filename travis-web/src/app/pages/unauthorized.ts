import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthCard } from '../ui/auth-card';

@Component({
  selector: 'app-unauthorized',
  imports: [AuthCard, RouterLink],
  template: `
    <app-auth-card heading="Access denied" subtitle="Your account does not have permission to open this page.">
      <a routerLink="/" class="btn btn-primary">Go to live traffic</a>
    </app-auth-card>
  `,
})
export class UnauthorizedPage {}
