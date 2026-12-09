export type Profile = {
  id: string;
  username: string | null;
  avatar_path: string | null;
  created_at: string;
  updated_at: string;
};

export type Space = {
  id: string;
  created_by: string;
  member_count: number;
  created_at: string;
};

export type SpaceMember = {
  space_id: string;
  user_id: string;
  role: "owner" | "partner";
  joined_at: string;
};

export type Invitation = {
  id: string;
  space_id: string;
  code: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
  used_by: string | null;
};

export type MessageKind = "text" | "image";

export type ChatMessage = {
  id: string;
  seq: number;
  space_id: string;
  sender_id: string;
  body: string;
  kind: MessageKind;
  /** Object path inside the private `chat-images` bucket (image messages). */
  storage_path: string | null;
  attachment_name: string | null;
  attachment_mime: string | null;
  attachment_bytes: number | null;
  created_at: string;
  delivered_at: string | null;
  read_at: string | null;
};

export type MemberView = {
  id: string;
  username: string | null;
  avatarUrl: string | null;
  role: "owner" | "partner";
  joinedAt: string;
};

export type SpaceContext = {
  space: Space;
  members: MemberView[];
  partner: MemberView | null;
  me: MemberView;
  invitation: Invitation | null;
  isActive: boolean;
};
