export type MediaKind = "image" | "video";
export interface MediaItem {
  id: string;
  kind: MediaKind;
  src: string;
  poster?: string;
  alt: string;
  name?: string;
} // src "" = tệp người dùng chọn, không lưu
export type ApprovalStatus = "pending" | "approved" | "suspended";
export interface Contractor {
  id: string;
  name: string;
  area: string;
  services: string[];
  phone: string;
  zaloUrl: string;
  summary: string;
  approval: ApprovalStatus;
}
export interface Post {
  id: string;
  contractorId: string;
  title: string;
  detail: string;
  media: MediaItem[];
  revision: number;
  createdAt: string;
}
export interface Comment {
  id: string;
  postId: string;
  author: string;
  text: string;
  media: MediaItem[];
  createdAt: string;
}
export type VerificationStatus = "pending" | "confirmed" | "declined";
export interface VerificationRequest {
  id: string;
  postId: string;
  revision: number;
  customerId: string;
  status: VerificationStatus;
}
export interface Milestone {
  id: string;
  label: string;
  date: string;
  done: boolean;
  note: string;
}
export interface PublicProgress {
  publicId: string;
  projectName: string;
  contractorId: string;
  milestones: Milestone[];
}
export interface Demand {
  id: string;
  title: string;
  area: string;
  status: "new" | "assigned" | "quoted";
  assignedContractorId?: string;
  quoteTotal?: number;
}
export type Role = "customer" | "contractor" | "admin";
export interface DemoAccount {
  id: string;
  role: Role;
  name: string;
  contractorId?: string;
}
export interface DemoState {
  version: 1;
  contractors: Contractor[];
  posts: Post[];
  comments: Comment[];
  verifications: VerificationRequest[];
  progress: PublicProgress[];
  demands: Demand[];
  favoritesByAccount: Record<string, string[]>;
}
