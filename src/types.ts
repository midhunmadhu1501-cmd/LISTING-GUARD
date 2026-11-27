export type Lang = 'en' | 'hi' | 'mr';
export type Role = 'r' | 'h' | 'a';
export type ThemeMode = 'light' | 'dark';

export type TabId =
  | 'a'   // Analyzer
  | 'ml'  // My Listings
  | 'bl'  // Browse
  | 'v'   // Verify & Visit
  | 'ho'  // Host Check
  | 'tr'  // Trends
  | 'clc' // Close Calls
  | 's'   // Spot-the-Scam
  | 'adm'; // Admin KYC Panel

export type KycStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface KycInfo {
  status: KycStatus;
  ts: number;
  mode: 'video' | 'demo';
  snapshot?: string;
  videoData?: string;
  challenges?: string[];
  reviewedAt?: number;
  reviewedBy?: string;
  reviewNote?: string;
}

export interface KycRequestRecord extends KycInfo {
  email: string;
}

export interface UserSession {
  email: string;
  role: Role;
  kyc: KycInfo | null;
}

export interface Listing {
  id: string;
  owner?: string;
  title: string;
  area: string;
  rent: number;
  dep: number;
  lock: number;
  extras: string;
  desc: string;
  score: number;
  kyc?: boolean | number;
  syn?: boolean | number;
  photos?: string[];
}

export interface CloseCallReport {
  id?: string;
  type: 'scam' | 'good';
  area: string;
  flags: string[];
  txt: string;
  listingId?: string;
  listingTitle?: string;
  status?: 'open' | 'removed' | 'dismissed';
  syn?: boolean | number;
}

export interface SignalHit {
  score: number;
  title: string;
  reason: string;
  matchedText?: string;
}

export interface AnalysisResult {
  score: number;
  level: 'Low risk' | 'Medium risk' | 'High risk';
  colorVar: string;
  hits: SignalHit[];
}
