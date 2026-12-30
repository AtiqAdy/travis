import { Routes } from '@angular/router';
import { roleGuard } from './core/auth';

export const routes: Routes = [
  { path: '', pathMatch: 'full', title: 'Live traffic | TRAVIS', loadComponent: () => import('./pages/commuter').then((m) => m.CommuterPage) },
  {
    path: 'admin/login', title: 'Admin sign in | TRAVIS',
    data: { audience: 'admin' },
    loadComponent: () => import('./pages/login').then((m) => m.LoginPage),
  },
  {
    path: 'admin',
    canActivate: [roleGuard('role_admin')],
    loadComponent: () => import('./pages/staff-layout').then((m) => m.StaffLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      { path: 'account', title: 'My account | TRAVIS', loadComponent: () => import('./pages/account').then((m) => m.AccountPage) },
      { path: 'overview', title: 'Overview | TRAVIS', loadComponent: () => import('./pages/admin/overview').then((m) => m.OverviewPage) },
      { path: 'trends', title: 'Trend analysis | TRAVIS', loadComponent: () => import('./pages/admin/trends').then((m) => m.TrendsPage) },
      { path: 'sensors', title: 'Sensor nodes | TRAVIS', loadComponent: () => import('./pages/admin/sensors').then((m) => m.SensorsPage) },
      { path: 'locations', title: 'Locations | TRAVIS', loadComponent: () => import('./pages/admin/locations').then((m) => m.LocationsPage) },
      { path: 'thresholds', title: 'Thresholds | TRAVIS', loadComponent: () => import('./pages/admin/thresholds').then((m) => m.ThresholdsPage) },
      { path: 'reports', title: 'Reports | TRAVIS', loadComponent: () => import('./pages/reports').then((m) => m.ReportsPage) },
      { path: 'notices', title: 'Road notices | TRAVIS', loadComponent: () => import('./pages/notices').then((m) => m.NoticesPage) },
      { path: 'alerts', title: 'Alerts | TRAVIS', loadComponent: () => import('./pages/admin/alerts').then((m) => m.AlertsPage) },
      { path: 'activity', title: 'Activity log | TRAVIS', loadComponent: () => import('./pages/admin/activity').then((m) => m.ActivityPage) },
      { path: 'approvals', title: 'Access approvals | TRAVIS', loadComponent: () => import('./pages/admin/approvals').then((m) => m.ApprovalsPage) },
    ],
  },
  {
    path: 'authorities/login', title: 'Authorities sign in | TRAVIS',
    data: { audience: 'authority' },
    loadComponent: () => import('./pages/login').then((m) => m.LoginPage),
  },
  { path: 'authorities/register', title: 'Request access | TRAVIS', loadComponent: () => import('./pages/register').then((m) => m.RegisterPage) },
  { path: 'authorities/verify', title: 'Verify your email | TRAVIS', loadComponent: () => import('./pages/verify').then((m) => m.VerifyPage) },
  {
    path: 'authorities/dashboard',
    canActivate: [roleGuard('role_authority')],
    loadComponent: () => import('./pages/staff-layout').then((m) => m.StaffLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'reports' },
      { path: 'reports', title: 'Reports | TRAVIS', loadComponent: () => import('./pages/reports').then((m) => m.ReportsPage) },
      { path: 'notices', title: 'Road notices | TRAVIS', loadComponent: () => import('./pages/notices').then((m) => m.NoticesPage) },
      { path: 'account', title: 'My account | TRAVIS', loadComponent: () => import('./pages/account').then((m) => m.AccountPage) },
    ],
  },
  { path: 'forgot-password', title: 'Forgot password | TRAVIS', loadComponent: () => import('./pages/forgot').then((m) => m.ForgotPage) },
  { path: 'reset-password', title: 'Reset password | TRAVIS', loadComponent: () => import('./pages/reset').then((m) => m.ResetPage) },
  { path: 'unauthorized', title: 'Access denied | TRAVIS', loadComponent: () => import('./pages/unauthorized').then((m) => m.UnauthorizedPage) },
  { path: '**', redirectTo: '' },
];
