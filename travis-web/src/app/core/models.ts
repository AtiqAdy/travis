export type Role = 'role_admin' | 'role_authority';
export type Status = 'Free Flow' | 'Moderate' | 'Heavy' | 'No data';
export type DeviceType = 'esp32' | 'ultrasonic' | 'lcd' | 'other';

export interface User {
  id: number;
  full_name: string;
  organization: string | null;
  email: string;
  role: Role;
  created_at: number;
  last_sign_in: number | null;
}

export interface Thresholds {
  free_max: number;
  moderate_max: number;
}

export interface TrafficLocation {
  code: string;
  name: string;
  description: string;
  latitude: number;
  longitude: number;
  vehicles: number;
  hasData: boolean;
  pct: number;
  status: Status;
}

export interface Sensor {
  id: string;
  location_code: string;
  type: DeviceType;
  max_capacity: number | null;
  reports: boolean;
  ago: number | null;
  online: boolean;
  status: 'Online' | 'Offline' | 'Waiting' | 'N/A';
  signal: string | null;
  battery: number | null;
  count: number;
}

export interface PublicLive {
  locations: TrafficLocation[];
  thresholds: Thresholds;
}

export interface AdminLive extends PublicLive {
  sensors: Sensor[];
  canSimulate: boolean;
}

export interface Pattern {
  location_code: string;
  hour: number;
  congestion: number;
}

export interface Trends {
  today: { hour: number; congestion: number }[];
  days: { day: string; congestion: number }[];
}

export interface AccessRequest {
  id: number;
  full_name: string;
  organization: string | null;
  email: string;
  approval_status: 'pending' | 'approved' | 'rejected';
  email_verified: boolean;
  requested_at: number;
  reviewed_at: number | null;
}

export type NoticeType = 'closure' | 'accident' | 'roadworks' | 'event' | 'other';

export interface RoadNotice {
  id: number;
  location_code: string | null;
  location_name: string | null;
  type: NoticeType;
  message: string;
  starts_at: number;
  ends_at: number | null;
}

export interface StaffNotice extends RoadNotice {
  author: string | null;
  state: 'active' | 'upcoming' | 'ended';
  can_end: boolean;
}

export interface Outlook {
  location_code: string;
  /** This hour first, then the next ones */
  hours: { hour: number; congestion: number | null }[];
}

export interface Report {
  average: number | null;
  previous_average: number | null;
  readings: number;
  locations: {
    code: string;
    name: string;
    average: number;
    readings: number;
    heavy_share: number;
    peak_hour: number;
    peak_congestion: number;
  }[];
  /** weekday 0 = Monday */
  week: { weekday: number; hour: number; congestion: number }[];
  days: { day: string; congestion: number }[];
}

export interface Alert {
  id: number;
  kind: 'offline' | 'battery' | 'heavy';
  subject: string;
  message: string;
  acknowledged_by: string | null;
  opened_at: number;
  resolved_at: number | null;
}

export interface Activity {
  id: number;
  user_email: string;
  action: string;
  at: number;
}
