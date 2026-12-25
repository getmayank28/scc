import { Partner } from "@/types/partner";
import type {
  CuelinksReport,
  FunnelReport,
  HealthItem,
  HealthReport,
  ReportRange,
} from "@/types/affiliateReport";
import type { AdminClaimDetail, CampaignAdminReport, CampaignRange, FestiveUserRow } from "@/types/rewards";
import type {
  InboxConversation,
  InboxConversationDetail,
  InboxMessage,
  InboxTemplate,
  InboxView,
  TemplatePreview,
} from "@/types/whatsappInbox";
import type { CashKaroOverview, MisOverview, ReviewAction, ReviewResult } from "@/types/cashkaro";
import type { CatalogueSyncResult } from "@/lib/cashkaro/sync";
import type { GroMoAction, GroMoActionResult, GroMoOverview } from "@/types/gromo";
import type { SignupCampaign, SignupQuery, SignupReport } from "@/types/signups";
import type { ShareCard, ShareLink } from "@/types/shareLink";
import api from "./api";

export const admin = api.injectEndpoints({
  endpoints: (builder) => ({
    getAffiliateReport: builder.query<FunnelReport, ReportRange>({
      query: (range) => `/admin/affiliate/report?range=${range}`,
      transformResponse: (res: { result: FunnelReport }) => res.result,
    }),
    getAffiliateCuelinks: builder.query<CuelinksReport, ReportRange>({
      query: (range) => `/admin/affiliate/cuelinks?range=${range}`,
      transformResponse: (res: { result: CuelinksReport }) => res.result,
    }),

    getAffiliateHealth: builder.query<HealthReport, void>({
      query: () => `/admin/affiliate/health`,
      transformResponse: (res: { result: HealthReport }) => res.result,
    }),
    checkAffiliateHealth: builder.mutation<HealthItem, string>({
      query: (key) => ({ url: `/admin/affiliate/health`, method: "POST", body: { key } }),
      transformResponse: (res: { result: HealthItem }) => res.result,
    }),

    getGroMoCards: builder.query<GroMoOverview, void>({
      query: () => `/admin/affiliate/gromo`,
      transformResponse: (res: { result: GroMoOverview }) => res.result,
      providesTags: ["GroMo"],
    }),
    groMoAction: builder.mutation<GroMoActionResult, GroMoAction>({
      query: (body) => ({ url: `/admin/affiliate/gromo`, method: "POST", body }),
      transformResponse: (res: { result: GroMoActionResult }) => res.result,
      invalidatesTags: ["GroMo"],
    }),
    getCashKaroCards: builder.query<CashKaroOverview, void>({
      query: () => `/admin/affiliate/cashkaro`,
      transformResponse: (res: { result: CashKaroOverview }) => res.result,
      providesTags: ["CashKaro"],
    }),
    reviewCashKaroCards: builder.mutation<ReviewResult, ReviewAction>({
      query: (body) => ({ url: `/admin/affiliate/cashkaro`, method: "POST", body }),
      transformResponse: (res: { result: ReviewResult }) => res.result,
      invalidatesTags: ["CashKaro"],
    }),
    getCashKaroReports: builder.query<MisOverview, void>({
      query: () => `/admin/affiliate/cashkaro/reports`,
      transformResponse: (res: { result: MisOverview }) => res.result,
      providesTags: ["CashKaro"],
    }),
    syncCashKaroCatalogue: builder.mutation<CatalogueSyncResult, void>({
      query: () => ({ url: `/admin/affiliate/cashkaro`, method: "POST", body: { action: "sync" } }),
      transformResponse: (res: { result: CatalogueSyncResult }) => res.result,
      invalidatesTags: ["CashKaro"],
    }),

    getSignupCampaigns: builder.query<SignupCampaign[], void>({
      query: () => `/admin/signups/campaigns`,
      transformResponse: (res: { result: SignupCampaign[] }) => res.result,
    }),
    getSignupReport: builder.query<SignupReport, SignupQuery>({
      query: (q) => ({ url: `/admin/signups`, params: { ...q, clicked: String(q.clicked) } }),
      transformResponse: (res: { result: SignupReport }) => res.result,
    }),

    getShareCards: builder.query<ShareCard[], void>({
      query: () => `/admin/share-link/cards`,
      transformResponse: (res: { result: ShareCard[] }) => res.result,
    }),
    getShareLink: builder.query<ShareLink, { slug: string; phone?: string }>({
      query: ({ slug, phone }) => ({ url: `/admin/share-link`, params: { slug, ...(phone ? { phone } : {}) } }),
      transformResponse: (res: { result: ShareLink }) => res.result,
      keepUnusedDataFor: 0,
    }),

    getCampaignReport: builder.query<CampaignAdminReport, CampaignRange>({
      query: (range) => `/admin/campaign?range=${range}`,
      transformResponse: (res: { result: CampaignAdminReport }) => res.result,
      providesTags: ["Rewards"],
    }),
    getCampaignUsers: builder.query<FestiveUserRow[], CampaignRange>({
      query: (range) => `/admin/campaign/users?range=${range}`,
      transformResponse: (res: { result: FestiveUserRow[] }) => res.result,
      providesTags: ["Rewards"],
    }),
    getCampaignClaimsByPhone: builder.query<AdminClaimDetail[], string>({
      query: (phone) => `/admin/campaign/claims?phone=${encodeURIComponent(phone)}`,
      transformResponse: (res: { result: AdminClaimDetail[] }) => res.result,
      providesTags: ["Rewards"],
    }),
    issueCampaignVoucher: builder.mutation<
      void,
      { id: string; brand: string; code: string; pin?: string; expiry?: string }
    >({
      query: ({ id, ...body }) => ({ url: `/admin/campaign/claims/${id}/issue`, method: "POST", body }),
      invalidatesTags: ["Rewards"],
    }),

    getAffiliateOverview: builder.query({
      query: () => `/admin/affiliate`,
      transformResponse: (res: { result?: unknown }) => res.result,
    }),

    getAllTickets: builder.query({
      query: () => `/admin/get-all-tickets`,
    }),

    getAllLinks: builder.query({
      query: (params) => ({
        url: `admin/links`,
        params,
      }),
      providesTags: ["Links"],
    }),
    getPartners: builder.query<Partner[], void>({
      query: () => "/admin/partners",
      providesTags: ["Partner"],
    }),

    getBanks: builder.query({
      query: () => `/admin/banks/get-all`,
    }),

    deleteLink: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `/admin/links`,
        method: "DELETE",
        params: {
          id,
        },
      }),
      invalidatesTags: ["Links"],
    }),
    createLink: builder.mutation<Partner, Partial<Partner>>({
      query: (body) => ({
        url: "/admin/links",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Links"],
    }),
    getGiftors: builder.query({
      query: () => "/admin/giftors",
      providesTags: ["Giftor"],
    }),

    getGiftorsByCardSlug: builder.query({
      query: (slug: string) => `/admin/giftors/${slug}?id=${slug}`,
      providesTags: ["Giftor"],
    }),

    // CREATE
    createGiftor: builder.mutation({
      query: (body) => ({
        url: "/admin/giftors",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Giftor"],
    }),

    // UPDATE
    updateGiftor: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/admin/giftors/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Giftor", id },
        "Giftor",
      ],
    }),
    // DELETE
    deleteGiftor: builder.mutation({
      query: (id: string) => ({
        url: `admin/giftors/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Giftor"],
    }),

    getPortals: builder.query({
      query: () => "admin/portals",
      providesTags: ["Portal"],
    }),
    // CREATE
    createPortal: builder.mutation({
      query: (body) => ({
        url: "admin/portals",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Portal"],
    }),

    // UPDATE
    updatePortal: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `admin/portals/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Portal", id },
        "Portal",
      ],
    }),

    // DELETE
    deletePortal: builder.mutation({
      query: (id: string) => ({
        url: `admin/portals/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Portal"],
    }),

    getWhatsAppMessages: builder.query({
      query: ({
        direction,
        page,
        status,
        templateId,
        from,
        to,
      }: {
        direction: "outbound" | "inbound";
        page: number;
        status?: string;
        templateId?: string;
        from?: string;
        to?: string;
      }) => ({
        url: "admin/whatsapp",
        params: { direction, page, limit: 50, status, templateId, from, to },
      }),
      providesTags: ["WhatsApp"],
    }),

    // ── WhatsApp inbox ──
    getWaConversations: builder.query<
      { conversations: InboxConversation[]; hasMore: boolean },
      { view: InboxView; q?: string; limit: number }
    >({
      query: ({ view, q, limit }) => ({ url: "admin/whatsapp/conversations", params: { view, q: q || undefined, limit } }),
      providesTags: [{ type: "WhatsApp", id: "LIST" }],
    }),
    getWaConversation: builder.query<InboxConversationDetail, string>({
      query: (phone) => `admin/whatsapp/conversations/${phone}`,
      providesTags: (_r, _e, phone) => [{ type: "WhatsApp", id: phone }],
    }),
    getWaMessages: builder.query<
      { messages: InboxMessage[]; hasMore: boolean },
      { phone: string; limit: number }
    >({
      query: ({ phone, limit }) => ({ url: `admin/whatsapp/conversations/${phone}/messages`, params: { limit } }),
      providesTags: (_r, _e, { phone }) => [{ type: "WhatsApp", id: `MSG-${phone}` }],
    }),
    getWaUnreadCount: builder.query<{ count: number }, void>({
      query: () => "admin/whatsapp/unread",
      providesTags: [{ type: "WhatsApp", id: "UNREAD" }],
    }),
    sendWaText: builder.mutation<{ ok: true; id: string | null }, { phone: string; text: string }>({
      query: ({ phone, text }) => ({ url: "admin/whatsapp/send", method: "POST", body: { phone, kind: "text", text } }),
      invalidatesTags: (_r, _e, { phone }) => [
        { type: "WhatsApp", id: "LIST" },
        { type: "WhatsApp", id: "UNREAD" },
        { type: "WhatsApp", id: phone },
        { type: "WhatsApp", id: `MSG-${phone}` },
      ],
    }),
    markWaRead: builder.mutation<{ ok: true }, string>({
      query: (phone) => ({ url: `admin/whatsapp/conversations/${phone}/read`, method: "POST" }),
      invalidatesTags: (_r, _e, phone) => [
        { type: "WhatsApp", id: "LIST" },
        { type: "WhatsApp", id: "UNREAD" },
        { type: "WhatsApp", id: phone },
      ],
    }),
    getWaTemplates: builder.query<
      { templates: InboxTemplate[]; lastSyncedAt: string | null; syncConfigured: boolean },
      void
    >({
      query: () => "admin/whatsapp/templates",
      providesTags: [{ type: "WhatsApp", id: "TEMPLATES" }],
    }),
    syncWaTemplates: builder.mutation<{ total: number; added: number; removed: number }, void>({
      query: () => ({ url: "admin/whatsapp/templates/sync", method: "POST" }),
      invalidatesTags: [{ type: "WhatsApp", id: "TEMPLATES" }],
    }),
    updateWaTemplate: builder.mutation<{ ok: true }, { templateId: string; variables: string[] }>({
      query: ({ templateId, variables }) => ({
        url: `admin/whatsapp/templates/${encodeURIComponent(templateId)}`,
        method: "PATCH",
        body: { variables },
      }),
      invalidatesTags: [{ type: "WhatsApp", id: "TEMPLATES" }],
    }),
    previewWaTemplate: builder.query<TemplatePreview, { phone: string; templateId: string }>({
      query: (body) => ({ url: "admin/whatsapp/templates/preview", method: "POST", body }),
      keepUnusedDataFor: 0,
    }),
    sendWaTemplate: builder.mutation<
      { ok: true; id: string | null },
      { phone: string; templateId: string; params: string[] }
    >({
      query: ({ phone, templateId, params }) => ({
        url: "admin/whatsapp/send",
        method: "POST",
        body: { phone, kind: "template", templateId, params },
      }),
      invalidatesTags: (_r, _e, { phone }) => [
        { type: "WhatsApp", id: "LIST" },
        { type: "WhatsApp", id: "UNREAD" },
        { type: "WhatsApp", id: phone },
        { type: "WhatsApp", id: `MSG-${phone}` },
      ],
    }),
    lookupWaUsers: builder.query<
      { users: { userId: string; name: string | null; email: string | null; phone: string }[] },
      string
    >({
      query: (q) => ({ url: "admin/whatsapp/lookup", params: { q } }),
    }),
    updateWaConversation: builder.mutation<
      { ok: true },
      { phone: string; status?: "open" | "waiting" | "closed"; notes?: string }
    >({
      query: ({ phone, ...body }) => ({ url: `admin/whatsapp/conversations/${phone}`, method: "PATCH", body }),
      invalidatesTags: (_r, _e, { phone }) => [
        { type: "WhatsApp", id: "LIST" },
        { type: "WhatsApp", id: phone },
      ],
    }),

    getEmailMessages: builder.query({
      query: ({
        page,
        status,
        templateId,
      }: {
        page: number;
        status?: string;
        templateId?: string;
      }) => ({
        url: "admin/email",
        params: { page, limit: 50, status, templateId },
      }),
      providesTags: ["Email"],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetAllTicketsQuery,
  useGetAllLinksQuery,
  useGetPartnersQuery,
  useCreateLinkMutation,
  useGetBanksQuery,
  useDeleteLinkMutation,
  useGetGiftorsQuery,
  useCreateGiftorMutation,
  useDeleteGiftorMutation,
  useGetPortalsQuery,
  useCreatePortalMutation,
  useDeletePortalMutation,
  useLazyGetGiftorsByCardSlugQuery,
  useGetAffiliateOverviewQuery,
  useGetSignupCampaignsQuery,
  useGetSignupReportQuery,
  useGetShareCardsQuery,
  useLazyGetShareLinkQuery,
  useGetCampaignReportQuery,
  useGetCampaignUsersQuery,
  useLazyGetCampaignClaimsByPhoneQuery,
  useIssueCampaignVoucherMutation,
  useGetAffiliateReportQuery,
  useGetAffiliateCuelinksQuery,
  useGetAffiliateHealthQuery,
  useCheckAffiliateHealthMutation,
  useGetGroMoCardsQuery,
  useGroMoActionMutation,
  useGetCashKaroCardsQuery,
  useReviewCashKaroCardsMutation,
  useSyncCashKaroCatalogueMutation,
  useGetCashKaroReportsQuery,
  useGetWhatsAppMessagesQuery,
  useGetWaConversationsQuery,
  useGetWaConversationQuery,
  useGetWaMessagesQuery,
  useGetWaUnreadCountQuery,
  useSendWaTextMutation,
  useMarkWaReadMutation,
  useUpdateWaConversationMutation,
  useGetWaTemplatesQuery,
  useSyncWaTemplatesMutation,
  useUpdateWaTemplateMutation,
  usePreviewWaTemplateQuery,
  useSendWaTemplateMutation,
  useLookupWaUsersQuery,
  useGetEmailMessagesQuery,
} = admin;
