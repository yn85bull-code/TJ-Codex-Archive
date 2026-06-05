import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase-server";

export type TjosRole =
  | "admin"
  | "headquarters"
  | "sales_manager"
  | "store_manager"
  | "sales_staff"
  | "office"
  | "accounting"
  | "hr";

export type NavItem = {
  href: string;
  label: string;
  roles?: TjosRole[];
};

export const navItems: NavItem[] = [
  { href: "/", label: "ホーム" },
  {
    href: "/imports/vehicles",
    label: "CSV取込",
    roles: ["admin", "headquarters", "office"],
  },
  { href: "/vehicles", label: "車両進捗管理" },
  { href: "/performance", label: "実績管理" },
  { href: "/purchase-details", label: "買取詳細" },
  { href: "/sales-details", label: "販売詳細" },
  { href: "/delivery-applications", label: "納車申請" },
  { href: "/fleet", label: "代車管理" },
  { href: "/cc-reservations", label: "CC予約管理" },
  {
    href: "/employees",
    label: "社員名簿",
    roles: ["admin", "headquarters", "hr", "office"],
  },
  { href: "/analytics", label: "分析" },
  { href: "/bulletins", label: "速報" },
  { href: "/daily-reports", label: "日報" },
  { href: "/settings", label: "設定" },
];

export type CurrentUserProfile = {
  id: string;
  email: string;
  full_name: string;
  role: TjosRole;
  sales_department_id: string | null;
  store_id: string | null;
} | null;

export async function getCurrentUserProfile(): Promise<CurrentUserProfile> {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const service = createSupabaseServiceClient();
  const { data } = await service
    .from("users")
    .select("id, email, full_name, role, sales_department_id, store_id")
    .eq("id", user.id)
    .maybeSingle();

  if (!data) {
    return {
      id: user.id,
      email: user.email || "",
      full_name: user.email || "ログインユーザー",
      role: "sales_staff",
      sales_department_id: null,
      store_id: null,
    };
  }

  return data as CurrentUserProfile;
}

export function canUseNavItem(profile: CurrentUserProfile, item: NavItem) {
  if (!item.roles || item.roles.length === 0) return true;
  if (!profile) return true;
  return item.roles.includes(profile.role);
}

export function roleLabel(role?: string | null) {
  const labels: Record<string, string> = {
    admin: "管理者",
    headquarters: "本部",
    sales_manager: "営業部長",
    store_manager: "店舗責任者",
    sales_staff: "営業",
    office: "事務",
    accounting: "経理",
    hr: "人事",
  };

  return role ? labels[role] || role : "未ログイン";
}
