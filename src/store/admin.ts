import { Partner } from "@/types/partner";
import type {
  CuelinksReport,
  FunnelReport,
  HealthItem,
  HealthReport,
  ReportRange,
} from "@/types/affiliateReport";
import type { AdminClaimDetail, CampaignAdminReport, CampaignRange, FestiveUserRow } from "@/types/rewards";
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
  useGetCampaignReportQuery,
  useGetCampaignUsersQuery,
  useLazyGetCampaignClaimsByPhoneQuery,
  useIssueCampaignVoucherMutation,
  useGetAffiliateReportQuery,
  useGetAffiliateCuelinksQuery,
  useGetAffiliateHealthQuery,
  useCheckAffiliateHealthMutation,
  useGetWhatsAppMessagesQuery,
  useGetEmailMessagesQuery,
} = admin;
